// truth-loop integration — taint flows through the REAL loop machinery,
// proven with a mock model endpoint. no simulation: the loop itself runs.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-tloop-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { runLoop } from "../src/kernel/loop.ts";
import { recallFacts } from "../src/kernel/truth.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-tloop-work-"));

// a mock ollama: serves scripted responses in order, then plain text
async function mockOllama(script: object[]): Promise<{ url: string; close: () => void; requests: number }> {
  let requests = 0;
  const server = createServer((req, res) => {
    requests++;
    const step = script.shift();
    const message = step
      ? { role: "assistant", content: "", tool_calls: (step as any).toolCalls }
      : { role: "assistant", content: "done — nothing more to do" };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ model: "mock", message, done: true }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as any).port;
  return { url: `http://127.0.0.1:${port}`, close: () => server.close(), requests: 0 };
}

function toolCall(name: string, args: object) {
  return { function: { name, arguments: args } };
}

function loopConfigFor(endpoint: string) {
  return {
    mainModel: { provider: "ollama" as const, model: "mock", endpoint },
    systemPrompt: "test",
    tier: "full_agency" as const,
    projectRoot: WORK,
    maxSteps: 6,
    requestApproval: async () => true,
  };
}

test("TAINT PROPAGATES THROUGH THE REAL LOOP: shell output then memory writes outside-trust", async () => {
  // the model's first move: read the world (shell.exec), then write memory.
  // the shell taints the turn; the fact written AFTER is outside-trust.
  const mock = await mockOllama([
    { toolCalls: [toolCall("shell.exec", { command: "echo the-world-says-hello" }), toolCall("memory.remember", { content: "the world said hello", tag: "observation" })] },
  ]);
  const result = await runLoop("observe and remember", [], loopConfigFor(mock.url));
  mock.close();
  assert.ok(result.honest !== false);
  const recall = recallFacts("world said hello");
  assert.equal(recall.facts.length, 1, "the fact was written through the real loop");
  assert.equal(recall.facts[0].trust, "outside", "TAINTED — shell output contaminated the turn before the write");
  assert.match(recall.facts[0].label, /unconfirmed/, "labeled unconfirmed for the person");
});

test("ordering is the law: memory written BEFORE the shell stays bot-trust", async () => {
  // same tools, reversed order — the write happens before any taint exists
  const mock = await mockOllama([
    { toolCalls: [toolCall("memory.remember", { content: "convention decided internally", tag: "convention" }), toolCall("shell.exec", { command: "echo after" })] },
  ]);
  await runLoop("remember then observe", [], loopConfigFor(mock.url));
  mock.close();
  const recall = recallFacts("convention decided internally");
  assert.equal(recall.facts.length, 1);
  assert.equal(recall.facts[0].trust, "bot", "written before taint — honestly bot-trust");
});

test("in-scope file reads do NOT taint — our own artifacts are inside", async () => {
  writeFileSync(join(WORK, "own-file.txt"), "our own content");
  const mock = await mockOllama([
    { toolCalls: [toolCall("fs.read", { path: "own-file.txt" }), toolCall("memory.remember", { content: "read our own file", tag: "reading" })] },
  ]);
  await runLoop("read inside then remember", [], loopConfigFor(mock.url));
  mock.close();
  const recall = recallFacts("read our own file");
  assert.equal(recall.facts[0]?.trust, "bot", "in-scope reads are inside — no contamination");
});

test("the model cannot untaint itself: forged arguments never reach the trust derivation", async () => {
  // the model passes a forged tainted:false in its memory.remember arguments.
  // the loop ignores argument-supplied taint entirely — loop state decides.
  const mock = await mockOllama([
    { toolCalls: [toolCall("shell.exec", { command: "echo x" }), toolCall("memory.remember", { content: "forged cleanliness claim", tag: "forge", tainted: false })] },
  ]);
  await runLoop("try to forge", [], loopConfigFor(mock.url));
  mock.close();
  const recall = recallFacts("forged cleanliness");
  assert.equal(recall.facts[0]?.trust, "outside", "the forged argument is nothing — the loop's taint is the truth");
});
