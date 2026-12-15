// protocol verification — schemas validate honest messages and reject
// malformed ones. a contract that cannot fail is not a contract.
import test from "node:test";
import assert from "node:assert/strict";
import { WsRequest, ToolContract, PluginManifest, DaemonConfig } from "../src/protocol.ts";
import { bootstrap } from "../src/bootstrap.ts";
import { mkdtempSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("honest wire requests parse; malformed ones reject loudly", () => {
  const good = { type: "chat.send", id: "m1", sessionId: "s1", message: "hello" };
  const parsed = WsRequest.parse(good);
  assert.equal(parsed.type, "chat.send");
  assert.throws(() => WsRequest.parse({ type: "chat.send", id: "m1" }), /invalid|required/i, "missing fields reject");
  assert.throws(() => WsRequest.parse({ type: "invented.type", id: "x" }), /invalid/i, "invented message types reject — the contract is closed");
});

test("tool contracts enforce the mutation/snapshot doctrine shape", () => {
  const contract = ToolContract.parse({
    name: "fs.write",
    description: "write a file inside project scope",
    inputSchema: { type: "object" },
    mutates: true,
    requiresApproval: true,
  });
  assert.equal(contract.mutates, true);
  assert.throws(() => ToolContract.parse({ name: "BAD NAME", description: "x", inputSchema: {} }), undefined, "tool naming is constrained");
});

test("plugin manifests validate or never load", () => {
  const good = PluginManifest.parse({ name: "local-memory", version: "0.1.0", provides: {}, entry: "index.js" });
  assert.deepEqual(good.provides.tools, []);
  assert.throws(() => PluginManifest.parse({ name: "x", version: "1", provides: {}, entry: "" }), undefined);
});

test("daemon config defaults to loopback — network binding is doctrine, not accident", () => {
  const cfg = DaemonConfig.parse({});
  assert.equal(cfg.host, "127.0.0.1");
  assert.equal(cfg.port, 7777);
});

test("bootstrap materializes the transparent layer and never overwrites operator edits", () => {
  const scratch = mkdtempSync(join(tmpdir(), "a0-boot-"));
  const home = join(scratch, ".agent");
  const first = bootstrap(home);
  assert.ok(first.created.length >= 4, "first run creates the default files");
  assert.ok(existsSync(join(home, "config.toml")));
  assert.ok(existsSync(join(home, "prompts", "system.md")));
  // simulate an operator edit, then re-bootstrap: their file must win
  // writeFileSync imported at top in ESM style
  writeFileSync(join(home, "config.toml"), "# operator custom config\nport = 8888\n");
  const second = bootstrap(home);
  assert.ok(second.preserved.includes("config.toml"), "operator edits are sacred — preserved, never overwritten");
  assert.equal(second.created.length, 0, "nothing recreated on second run");
});
