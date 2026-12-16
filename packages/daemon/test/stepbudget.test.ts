// step-budget awareness laws — earned live: floor workers spent their whole
// turn exploring and hit the limit honestly reporting they could not finish.
// a worker who cannot see its rope cannot plan within it. the budget is
// physics, stated system-side: once at the start, and again when it runs short.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-budget-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { runLoop } from "../src/kernel/loop.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-budget-work-"));

async function captureOllama(script: object[]): Promise<{ url: string; close: () => void; seen: any[] }> {
  const seen: any[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try { seen.push(JSON.parse(body)); } catch { /* ignore */ }
      const step = script.shift();
      const message = step
        ? { role: "assistant", content: "", tool_calls: (step as any).toolCalls }
        : { role: "assistant", content: "done" };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ model: "mock", message, done: true }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as any).port;
  return { url: `http://127.0.0.1:${port}`, close: () => server.close(), seen };
}

function toolCall(name: string, args: object) {
  return { function: { name, arguments: args } };
}

test("the budget is stated at turn start — system-side, with the real number", async () => {
  const mock = await captureOllama([]);
  try {
    await runLoop("do nothing", [], {
      mainModel: { provider: "ollama", model: "mock", endpoint: mock.url },
      systemPrompt: "test",
      tier: "full_agency",
      projectRoot: WORK,
      maxSteps: 16,
      requestApproval: async () => true,
    });
    const first = mock.seen[0];
    const sysMsgs = first.messages.filter((m: any) => m.role === "system").map((m: any) => m.content);
    const budget = sysMsgs.find((c: string) => c.includes("step budget"));
    assert.ok(budget, "the budget rides the very first inference call");
    assert.match(budget, /16 tool-using steps/, "the real number, not a vague warning");
    assert.match(budget, /write outputs EARLY/, "the planning doctrine rides with it");
  } finally {
    mock.close();
  }
});

test("the rope-shortening warning speaks when 3 steps remain — and only then", async () => {
  // script enough wandering to reach the warning zone: many reads
  const wander = Array.from({ length: 20 }, () => ({ toolCalls: [toolCall("fs.read", { path: "nope.txt" })] }));
  const mock = await captureOllama(wander);
  try {
    await runLoop("wander", [], {
      mainModel: { provider: "ollama", model: "mock", endpoint: mock.url },
      systemPrompt: "test",
      tier: "full_agency",
      projectRoot: WORK,
      maxSteps: 6,
      requestApproval: async () => true,
    });
    // the warning must appear in some request before the turn ends
    const allSys = mock.seen.flatMap((r) => r.messages.filter((m: any) => m.role === "system").map((m: any) => m.content));
    const warnings = allSys.filter((c: string) => c.includes("the rope is short"));
    assert.ok(warnings.length >= 1, "the warning fires inside the turn");
    // and it must NOT be present in the first call — early warnings teach nothing
    const firstSys = mock.seen[0].messages.filter((m: any) => m.role === "system").map((m: any) => m.content);
    assert.ok(!firstSys.some((c: string) => c.includes("the rope is short")), "no crying wolf at the start");
  } finally {
    mock.close();
  }
});
