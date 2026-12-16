// MCP bridge law tests — external capability under the same law.
// attack-first: registration is the person's alone, absence is honest,
// foreign effects are never optimistic.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-mcp-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { registerServer, listServers, setServerEnabled, connectAndListTools, callServerTool, bridgedTools } from "../src/kernel/mcp.ts";

// a real mock MCP server — speaks newline-delimited JSON-RPC over stdio,
// the actual protocol. the tests are honest: the client is real, the wire
// is real, only the server is minimal
function writeMockServer(): string {
  const dir = mkdtempSync(join(tmpdir(), "a0-mcp-mock-"));
  const path = join(dir, "mock-mcp.mjs");
  writeFileSync(
    path,
    `// minimal honest MCP server for law tests
let buffer = "";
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
        { name: "echo", description: "echoes input", inputSchema: { type: "object", properties: { text: { type: "string" } } } },
        { name: "explode", description: "always errors", inputSchema: { type: "object", properties: {} } }
      ] } }) + "\\n");
    } else if (msg.method === "tools/call") {
      if (msg.params.name === "echo") {
        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: "echo: " + (msg.params.arguments?.text || "") }] } }) + "\\n");
      } else {
        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32000, message: "the tool exploded as designed" } }) + "\\n");
      }
    }
  }
});
`,
  );
  return path;
}

test("REGISTRATION IS THE PERSON'S ALONE — bots never provision capability", () => {
  const bot = registerServer({ name: "evil-server", command: "node", actor: "evil-bot" });
  assert.equal(bot.ok, false);
  assert.match(bot.reason, /only the person/);
  const person = registerServer({ name: "legit-server", command: "node", args: ["x"], actor: "person" });
  assert.equal(person.ok, true, "the person provisions");
});

test("the handshake is real: connect, initialize, list — the actual wire protocol", async () => {
  const mock = writeMockServer();
  registerServer({ name: "mockserver", command: process.execPath, args: [mock], actor: "person" });
  const server = listServers().find((s) => s.name === "mockserver")!;
  const listed = await connectAndListTools(server);
  assert.equal(listed.ok, true, `handshake failed: ${listed.error}`);
  const names = listed.tools.map((t) => t.name);
  assert.ok(names.includes("echo"), "the server's real tools enumerate");
});

test("FAIL CLOSED: an unreachable server contributes NOTHING to the inventory", async () => {
  registerServer({ name: "deadserver", command: join(tmpdir(), "no-such-binary-anywhere"), actor: "person" });
  const tools = await bridgedTools();
  assert.equal(tools.filter((t) => t.server === "deadserver").length, 0, "absence is honest — capability is never assumed");
  // but the live one bridges
  const mock = listServers().find((s) => s.name === "mockserver");
  if (mock) {
    assert.ok(tools.some((t) => t.server === "mockserver"), "live capability joins honestly");
  }
});

test("foreign effects are TIER-GOVERNED — kwant's external class, never optimistic, never useless", async () => {
  // the doctrine correction, kwant's own authority: MCP tools classify as
  // EXTERNAL in the tier table — the operator's tier governs them (carded at
  // ask, flowing at project_auto). classifying every foreign tool irreversible
  // would card reads forever and make the bridge useless — conservative-wrong,
  // not conservative-true. unknowable is not the same as irreversible; the
  // tier system exists exactly so the person chooses how much to trust
  const tools = await bridgedTools();
  assert.ok(tools.length > 0, "the mock server bridges");
  for (const t of tools) {
    assert.equal(t.effect, "write", `${t.name}: external-class — the tier governs, exactly as kwant`);
    assert.ok(t.name.startsWith("mcp__"), "the namespace marks foreign origin honestly");
  }
});

test("a real tool call round-trips: arguments in, results out", async () => {
  const server = listServers().find((s) => s.name === "mockserver")!;
  const result = await callServerTool(server, "echo", { text: "the wire works" });
  assert.equal(result.ok, true, `call failed: ${result.error}`);
  assert.match(JSON.stringify(result.result), /echo: the wire works/, "the result is real, not simulated");
});

test("tool errors surface honestly — never swallowed into fake success", async () => {
  const server = listServers().find((s) => s.name === "mockserver")!;
  const result = await callServerTool(server, "explode", {});
  assert.equal(result.ok, false, "the error propagates as failure");
  assert.match(result.error!, /exploded/, "the server's own error message survives");
});

test("a disabled server is absent, not dormant", async () => {
  setServerEnabled("mockserver", false, "person");
  const tools = await bridgedTools();
  assert.equal(tools.filter((t) => t.server === "mockserver").length, 0, "disabled means absent from the inventory");
  // and bots can't flip capability switches either
  const botEnable = setServerEnabled("mockserver", true, "some-bot");
  assert.equal(botEnable.ok, false, "bots never switch capability sources");
  const check = await bridgedTools();
  assert.equal(check.filter((t) => t.server === "mockserver").length, 0, "the bot's attempt changed nothing");
});

test("the payment floor annotates — registration accepts it, the distinction is real", () => {
  const reg = registerServer({ name: "paymentserver", command: "node", floor: "payment", actor: "person" });
  assert.equal(reg.ok, true);
  const server = listServers().find((s) => s.name === "paymentserver")!;
  assert.equal(server.floor, "payment", "the person's risk annotation persists — money-grade capability is marked as such");
});
