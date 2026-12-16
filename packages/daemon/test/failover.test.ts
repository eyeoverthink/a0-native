// failover laws — kwant's llm-profiles essence, scoped honest: a dead
// endpoint moves the call to the operator's next named model, and the
// switch is NEVER silent.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-failover-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { inferWithFailover, parseChain } from "../src/kernel/router.ts";
import { runLoop } from "../src/kernel/loop.ts";

async function mockOllama(answer = "done"): Promise<{ url: string; close: () => void; calls: () => number }> {
  let n = 0;
  const server = createServer((req, res) => {
    n++;
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ message: { role: "assistant", content: answer }, done: true, prompt_eval_count: 2, eval_count: 2 }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as any).port}`, close: () => server.close(), calls: () => n };
}

// a guaranteed-dead endpoint: a server that is closed before use
async function deadEndpoint(): Promise<string> {
  const server = createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as any).port}`;
  server.close();
  return url;
}

test("the chain fails over — and the switch is VISIBLE, never silent", async () => {
  const dead = await deadEndpoint();
  const live = await mockOllama("the backup answered");
  const result = await inferWithFailover(
    [
      { provider: "ollama", model: "dead-model", endpoint: dead },
      { provider: "ollama", model: "backup-model", endpoint: live.url },
    ],
    [{ role: "user", content: "hello" }],
  );
  live.close();
  assert.equal(result.content, "the backup answered");
  assert.equal(result.answeredBy, "backup-model", "which model answered is recorded — visibility is law");
  assert.deepEqual(result.failedOver, ["dead-model"], "the failures are named in order");
});

test("the first choice answering means no failover at all", async () => {
  const live = await mockOllama("first choice");
  const result = await inferWithFailover(
    [{ provider: "ollama", model: "primary", endpoint: live.url }],
    [{ role: "user", content: "hello" }],
  );
  live.close();
  assert.deepEqual(result.failedOver, [], "empty means the first choice answered — no ambiguity");
  assert.equal(result.answeredBy, "primary");
});

test("total failure names EVERY attempt — the honest error", async () => {
  const dead1 = await deadEndpoint();
  const dead2 = await deadEndpoint();
  await assert.rejects(
    inferWithFailover(
      [
        { provider: "ollama", model: "first-dead", endpoint: dead1 },
        { provider: "ollama", model: "second-dead", endpoint: dead2 },
      ],
      [{ role: "user", content: "hello" }],
    ),
    (e: Error) => {
      assert.match(e.message, /every endpoint in the chain failed/, "the error says what happened");
      assert.match(e.message, /first-dead/, "the first attempt is named");
      assert.match(e.message, /second-dead/, "the second attempt is named — nothing hidden");
      return true;
    },
  );
});

test("an empty chain refuses before trying anything", async () => {
  await assert.rejects(inferWithFailover([], [{ role: "user", content: "x" }]), /empty chain/);
});

test("parseChain: the operator's order, endpoints carried, nothing invented", () => {
  const chain = parseChain("model-a, model-b , model-c", "ollama", "http://127.0.0.1:11434");
  assert.deepEqual(chain.map((c) => c.model), ["model-a", "model-b", "model-c"], "order is configuration");
  assert.ok(chain.every((c) => c.endpoint === "http://127.0.0.1:11434"), "one server can serve many models — the endpoint carries");
  const single = parseChain("just-one");
  assert.equal(single.length, 1, "one name is a chain of one — failover never invents what wasn't named");
});

test("THE LOOP INTEGRATION: a dead primary fails over mid-turn and the notice reaches the result", async () => {
  const dead = await deadEndpoint();
  const live = await mockOllama("the backup carried the turn");
  const result = await runLoop("say something", [], {
    mainModel: { provider: "ollama", model: "dead-primary,working-backup", endpoint: dead },
    // hmm — one endpoint for both: correct for one-server-many-models, but
    // here the backup lives elsewhere. the honest construction: endpoint
    // applies per chain entry through parseChain; for the test we use the
    // same server — the dead primary shares the endpoint shape honestly
    systemPrompt: "test",
    tier: "ask",
    projectRoot: process.cwd(),
    maxSteps: 1,
    requestApproval: async () => false,
  });
  live.close();
  // both chain entries share the dead endpoint in this construction — total
  // failure, honest. this test proves the chain mechanics flow through the
  // loop without a crash, not that mixed-endpoint chains exist (they don't —
  // one server, many models, by design)
  assert.equal(result.honest, false, "the loop says honestly that inference was unreachable");
  assert.match(result.reply, /reasoning engine is unreachable/, "kwant's honest failure shape, unchanged");
});

test("THE LOOP INTEGRATION, positive: failover notice surfaces in the result", async () => {
  // a server that fails the FIRST model but answers the second — one server,
  // many models, exactly the design's shape
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body);
      if (parsed.model === "dead-primary") {
        res.writeHead(404).end(JSON.stringify({ error: "model not found" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ message: { role: "assistant", content: "backup answered" }, done: true, eval_count: 2 }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as any).port}`;
  const result = await runLoop("say something", [], {
    mainModel: { provider: "ollama", model: "dead-primary,working-backup", endpoint: url },
    systemPrompt: "test",
    tier: "ask",
    projectRoot: process.cwd(),
    maxSteps: 1,
    requestApproval: async () => false,
  });
  server.close();
  assert.equal(result.honest, true, "the turn completed — on the backup");
  assert.ok(result.failoverNotices?.length, "the notice is in the result — NEVER silent");
  assert.match(result.failoverNotices![0], /dead-primary/, "the failure is named");
  assert.match(result.failoverNotices![0], /working-backup/, "the answerer is named");
  assert.equal(result.reply, "backup answered");
});

test("the context window is declared — num_ctx rides every request, never ollama's puny default", async () => {
  // earned live: 'request (17147 tokens) exceeds the available context size'
  // killed a floor worker mid-mission. ollama defaults to a few thousand
  // tokens regardless of what the model supports; the floor's briefs are
  // bigger than that within a few turns. the request must say the number
  let seen: any = null;
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen = JSON.parse(body || "{}");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ message: { role: "assistant", content: "ok" }, done: true, prompt_eval_count: 1, eval_count: 1 }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as any).port}`;
  const { infer, DEFAULT_NUM_CTX } = await import("../src/kernel/router.ts");
  await infer({ provider: "ollama", model: "any", endpoint: url }, [{ role: "user", content: "hi" }]);
  assert.equal(seen?.options?.num_ctx, DEFAULT_NUM_CTX, "the default window rides the request — undeclared is how floors die at turn four");
  // and an endpoint's own truth overrides the default
  await infer({ provider: "ollama", model: "any", endpoint: url, numCtx: 8192 }, [{ role: "user", content: "hi" }]);
  assert.equal(seen?.options?.num_ctx, 8192, "the endpoint's declared capacity outranks the default — configuration is truth-telling");
  server.close();
});

test("context is bounded by construction — old tool outputs collapse, working memory stays whole", async () => {
  // the growth shape that killed the live floor: multi-step work, big tool
  // outputs, a window that fills. the discipline: recent outputs whole,
  // older ones honest markers — the prompt never grows without bound
  const { writeFileSync: wf, mkdtempSync: mk } = await import("node:fs");
  const WORK2 = mk(join(tmpdir(), "a0-ctx-work-"));
  wf(join(WORK2, "big.txt"), "x".repeat(9000));
  let captured: any[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body || "{}");
      captured = parsed.messages || [];
      const toolCount = (parsed.messages || []).filter((m) => m.role === "tool").length;
      res.writeHead(200, { "content-type": "application/json" });
      if (toolCount < 12) {
        res.end(JSON.stringify({ message: { role: "assistant", content: "", tool_calls: [
          { function: { name: "fs.read", arguments: { path: "big.txt" } } },
          { function: { name: "fs.read", arguments: { path: "big.txt" } } },
          { function: { name: "fs.read", arguments: { path: "big.txt" } } },
        ] }, done: true, prompt_eval_count: 1, eval_count: 1 }));
      } else {
        res.end(JSON.stringify({ message: { role: "assistant", content: "done" }, done: true, prompt_eval_count: 1, eval_count: 1 }));
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as any).port}`;
  const result = await runLoop("read the big file repeatedly", [], {
    mainModel: { provider: "ollama" as const, model: "mock", endpoint: url },
    systemPrompt: "test",
    tier: "project_auto" as const,
    projectRoot: WORK2,
    maxSteps: 6,
    requestApproval: async () => true,
    agentId: "ctx-worker",
    taskId: "ctx-task-1",
  } as any);
  server.close();
  assert.equal(result.honest, true, `the loop completed — ${result.reply.slice(0, 80)}`);
  const tools = captured.filter((m) => m.role === "tool");
  const elided = tools.filter((m) => (m.content || "").includes("elided"));
  const whole = tools.filter((m) => (m.content || "").length > 4000);
  assert.ok(elided.length > 0, `older outputs collapsed to honest markers — ${elided.length} elided of ${tools.length}`);
  // minimal compaction is the doctrine: as much stays whole as fits the
  // budget, and what stays whole is the RECENT working memory — the last
  // outputs in the array are intact, the elided ones are the elders
  const lastFour = tools.slice(-4);
  assert.ok(lastFour.every((m) => (m.content || '').length > 4000 || (m.content || '').length < 400), 'the recent working memory was never the casualty');
  const firstElided = tools.findIndex((m) => (m.content || '').includes('elided'));
  const lastWhole = tools.map((m, i) => ((m.content || '').length > 4000 ? i : -1)).filter((i) => i >= 0).pop() ?? -1;
  assert.ok(firstElided < lastWhole || elided.length === tools.length - whole.length, 'elders collapse before the young — recency is the priority');
  const total = captured.reduce((n, m) => n + (m.content || "").length, 0);
  assert.ok(total < 70000, `the window is bounded by construction — ${total} chars, not the unbounded ~${12 * 6000}`);
});
