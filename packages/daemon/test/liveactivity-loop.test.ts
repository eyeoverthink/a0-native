// live activity × the loop — the integration proof: a real loop run with a
// scripted model produces honest activity: thinking steps, tool steps with
// measured durations, declined honesty when the operator says no, and the
// crash law ending everything when the turn ends.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-liveact-loop-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { runLoop } from "../src/kernel/loop.ts";
import { liveActivity, resetActivity } from "../src/kernel/liveactivity.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-liveact-work-"));

async function mockOllama(script: object[]): Promise<{ url: string; close: () => void }> {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const step = script.shift();
      const message = step
        ? { role: "assistant", content: "", tool_calls: (step as any).toolCalls }
        : { role: "assistant", content: "done — nothing more to do" };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ model: "mock", message, done: true, prompt_eval_count: 3, eval_count: 3 }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as any).port;
  return { url: `http://127.0.0.1:${port}`, close: () => server.close() };
}

const toolCall = (name: string, args: object) => [{ function: { name, arguments: args } }];

function loopCfg(url: string, approve?: (q: string) => Promise<boolean>) {
  return {
    mainModel: { provider: "ollama" as const, model: "mock", endpoint: url },
    systemPrompt: "test",
    tier: "project_auto" as const,
    projectRoot: WORK,
    maxSteps: 4,
    requestApproval: approve ?? (async () => true),
    agentId: "test-worker",
    taskId: "live-task-1",
  };
}

test("a loop run produces honest activity — thinking, tools, measured endings", async () => {
  resetActivity();
  writeFileSync(join(WORK, "probe.txt"), "hello");
  const mock = await mockOllama([
    { toolCalls: toolCall("fs.read", { path: "probe.txt" }) },
  ]);
  const result = await runLoop("read the file", [], loopCfg(mock.url));
  mock.close();
  assert.equal(result.honest, true);
  const live = liveActivity();
  const ex = live.find((e) => e.key === "live-task-1");
  assert.ok(ex, "the execution registered under its task key");
  const kinds = ex!.steps.map((s) => s.kind);
  assert.ok(kinds.includes("thinking"), "thinking steps recorded");
  assert.ok(kinds.includes("tool"), "tool steps recorded");
  const tool = ex!.steps.find((s) => s.kind === "tool")!;
  assert.equal(tool.tool, "fs.read");
  assert.equal(tool.status, "ok");
  assert.ok(typeof tool.duration_ms === "number", "the ending measured itself");
  // the turn ended — nothing stays open
  assert.ok(ex!.steps.every((s) => s.ended_at), "the crash law: nothing stays running when nothing is");
});

test("a refused approval ends 'declined' with kwant's exact words — never 'failed'", async () => {
  resetActivity();
  const mock = await mockOllama([
    { toolCalls: toolCall("shell.exec", { command: "rm -rf /important" }) },
  ]);
  const result = await runLoop("delete it", [], loopCfg(mock.url, async () => false));
  mock.close();
  const ex = liveActivity().find((e) => e.key === "live-task-1");
  assert.ok(ex);
  const approval = ex!.steps.find((s) => s.kind === "approval")!;
  assert.equal(approval.status, "declined");
  assert.equal(approval.detail, "you said no; nothing ran");
  const tool = ex!.steps.find((s) => s.kind === "tool")!;
  assert.equal(tool.status, "declined", "nothing failing is different from nothing being allowed");
  assert.notEqual(tool.status, "failed");
  void result;
});

test("an approved card ends 'done' — the loop proceeds under authority, visibly", async () => {
  resetActivity();
  const mock = await mockOllama([
    { toolCalls: toolCall("shell.exec", { command: "git status" }) },
  ]);
  await runLoop("check status", [], loopCfg(mock.url, async () => true));
  mock.close();
  const ex = liveActivity().find((e) => e.key === "live-task-1");
  // git status is read-class — no card at all. use an irreversible for the card proof
  const approval = ex!.steps.find((s) => s.kind === "approval");
  assert.equal(approval, undefined, "read-class commands never card — activity agrees");
});

test("an approved irreversible: the approval step ends 'done', the tool runs after", async () => {
  resetActivity();
  const mock = await mockOllama([
    { toolCalls: toolCall("shell.exec", { command: "git push origin main" }) },
  ]);
  await runLoop("push it", [], loopCfg(mock.url, async () => true));
  mock.close();
  const ex = liveActivity().find((e) => e.key === "live-task-1");
  const approval = ex!.steps.find((s) => s.kind === "approval")!;
  assert.equal(approval.status, "done");
  assert.match(approval.detail!, /approved/);
  const tool = ex!.steps.find((s) => s.kind === "tool" && s.status !== "declined")!;
  assert.ok(tool.ended_at, "the tool ran and ended after approval");
});

test("the interactive session keys honestly — no task means 'interactive'", async () => {
  resetActivity();
  const mock = await mockOllama([]);
  const cfg = loopCfg(mock.url);
  delete (cfg as any).taskId;
  delete (cfg as any).agentId;
  await runLoop("just chat", [], cfg);
  mock.close();
  const ex = liveActivity().find((e) => e.key === "interactive");
  assert.ok(ex, "the operator's own conversation is activity too");
});
