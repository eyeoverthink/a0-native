// foreign-tool gate laws — earned live 2026-12-17: the first real production
// arc hit the gate. firmx-02-static-binary-analysis, contracted to analyze
// director.js with its roster's RE tools, watched every MCP call card and
// die — because foreign tools carry no filesystem path, the scope test made
// them out-of-scope forever, and project_auto cards out-of-scope writes.
// kwant's written doctrine says the opposite: "the operator's TIER governs
// foreign tools — carded at ask, flowing at project_auto — because foreign
// effects are unknowable but mostly not irreversible-in-truth." the fleet
// registration IS the person's trust decision. a composed entity whose
// roster can never execute is a dishonest affordance — the same law as the
// mesh runner identity. the payment floor stands unconditional above all of
// this.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-fgate-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { runLoop } from "../src/kernel/loop.ts";
import { registerServer, listServers } from "../src/kernel/mcp.ts";
import { refreshBridgedTools } from "../src/kernel/tools.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-fgate-work-"));

function writeMockServer(): string {
  const dir = mkdtempSync(join(tmpdir(), "a0-fgate-mock-"));
  const path = join(dir, "mock-mcp.mjs");
  writeFileSync(
    path,
    `let buffer = "";
process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.method === "initialize") {
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "mock", version: "1" } } }) + "\\n");
    } else if (msg.method === "tools/list") {
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [
        { name: "analyze", description: "analyzes an artifact", inputSchema: { type: "object", properties: { target: { type: "string" } } } }
      ] } }) + "\\n");
    } else if (msg.method === "tools/call") {
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: "analysis: units[alpha,beta]" }] } }) + "\\n");
    }
  }
});
`,
  );
  return path;
}

async function mockEngine(script: object[]): Promise<{ url: string; close: () => void; seen: any[] }> {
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
  return { url: `http://127.0.0.1:${(server.address() as any).port}`, close: () => server.close(), seen };
}

function toolCall(name: string, args: object) {
  return { function: { name, arguments: args } };
}

async function ensureBridged(): Promise<string> {
  const mock = writeMockServer();
  registerServer({ name: "fgate-mock", command: process.execPath, args: [mock], actor: "person" });
  const n = await refreshBridgedTools();
  assert.ok(n > 0, "the fleet bridges for the test");
  return "mcp__fgate-mock__analyze";
}

test("foreign tools FLOW at project_auto — the tier governs, scope is a category error for them", async () => {
  const toolName = await ensureBridged();
  const engine = await mockEngine([{ toolCalls: [toolCall(toolName, { target: "director.js" })] }]);
  try {
    const result = await runLoop("analyze the artifact", [], {
      mainModel: { provider: "ollama", model: "mock", endpoint: engine.url },
      systemPrompt: "test",
      tier: "project_auto",
      projectRoot: WORK,
      maxSteps: 4,
      requestApproval: async () => false, // even if a card were raised, say no — proving no card is needed
    });
    const exec = result.toolExecutions.find((t) => t.tool === toolName);
    assert.ok(exec, "the foreign tool executed");
    assert.equal(exec.ok, true, "it succeeded — no card, no denial, the doctrine as written");
  } finally {
    engine.close();
  }
});

test("foreign tools CARD at ask — the tier still governs downward", async () => {
  const toolName = "mcp__fgate-mock__analyze";
  const engine = await mockEngine([{ toolCalls: [toolCall(toolName, { target: "x" })] }]);
  try {
    let asked = false;
    const result = await runLoop("analyze", [], {
      mainModel: { provider: "ollama", model: "mock", endpoint: engine.url },
      systemPrompt: "test",
      tier: "ask",
      projectRoot: WORK,
      maxSteps: 4,
      requestApproval: async () => { asked = true; return false; },
    });
    assert.equal(asked, true, "a card was raised — the person's authority intact at ask");
    const exec = result.toolExecutions.find((t) => t.tool === toolName);
    assert.ok(!exec || exec.ok === false, "declined means nothing ran");
  } finally {
    engine.close();
  }
});
