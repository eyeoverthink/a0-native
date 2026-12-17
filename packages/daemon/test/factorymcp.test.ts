// factory-mcp law tests — the factory as a composable component, attacked
// first. the adapter is a boundary: spoofed governance, daemon death,
// malformed input, and protocol shape are all laws, not hopes.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { fileURLToPath } from "node:url";

const ADAPTER = fileURLToPath(new URL("../src/factory-mcp.ts", import.meta.url));

// ————— a fixture daemon: records calls, answers the curated routes —————
let fixture: Server;
let fixturePort = 0;
let fixtureCalls: { method: string; path: string; body: any }[] = [];

before(async () => {
  fixture = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      fixtureCalls.push({ method: req.method!, path: req.url!, body: body ? JSON.parse(body) : undefined });
      res.setHeader("content-type", "application/json");
      if (req.url === "/factory/board") return res.end(JSON.stringify({ ok: true, tasks: [], counts: { ready: 1 } }));
      if (req.url === "/factory/tasks" && req.method === "POST") return res.end(JSON.stringify({ ok: true, task: { id: "t1", state: "ready" } }));
      if (req.url === "/factory/self") return res.end(JSON.stringify({ ok: true, format: "a0-self/1" }));
      res.end(JSON.stringify({ ok: false, error: "no route" }));
    });
  });
  await new Promise<void>((r) => fixture.listen(0, "127.0.0.1", r));
  fixturePort = (fixture.address() as any).port;
});

after(() => fixture.close());

// ————— a stdio JSON-RPC client for the adapter under test —————
function spawnAdapter(daemonUrl: string): { proc: ChildProcess; call: (method: string, params: any) => Promise<any>; notify: (m: string, p: any) => void; writeRaw: (s: string) => void } {
  const proc = spawn(process.execPath, [ADAPTER], {
    env: { ...process.env, A0_DAEMON_URL: daemonUrl },
    stdio: ["pipe", "pipe", "ignore"],
  });
  let buffer = "";
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  let nextId = 1;
  proc.stdout!.on("data", (chunk) => {
    buffer += chunk.toString();
    let idx: number;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined && pending.has(msg.id)) {
          const p = pending.get(msg.id)!;
          pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
      } catch {}
    }
  });
  return {
    proc,
    call: (method, params) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        setTimeout(() => {
          if (pending.has(id)) {
            pending.delete(id);
            reject(new Error("adapter never answered — the protocol died"));
          }
        }, 8000);
        proc.stdin!.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      }),
    notify: (method, params) => proc.stdin!.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n"),
    writeRaw: (s) => proc.stdin!.write(s),
  };
}

test("the handshake speaks the protocol — initialize, serverInfo, capabilities", async () => {
  const a = spawnAdapter(`http://127.0.0.1:${fixturePort}`);
  try {
    const r = await a.call("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test-client", version: "0" } });
    assert.equal(r.protocolVersion, "2024-11-05");
    assert.equal(r.serverInfo.name, "a0-native-factory");
    assert.ok(r.capabilities.tools !== undefined, "tools capability declared");
  } finally {
    a.proc.kill();
  }
});

test("tools/list is the curated surface — composition needs, never governance", async () => {
  const a = spawnAdapter(`http://127.0.0.1:${fixturePort}`);
  try {
    const r = await a.call("tools/list", {});
    const names = r.tools.map((t: any) => t.name);
    assert.ok(names.includes("factory_post_task"), "demand crosses the boundary");
    assert.ok(names.includes("factory_board"), "outcomes cross the boundary");
    assert.ok(names.includes("factory_self"), "the self-description crosses");
    // GOVERNANCE NEVER CROSSES — the person's powers stay the person's
    const governance = names.filter((n: string) => /compose|entity_create|register|crystal_decide|approve|spend|vault/i.test(n));
    assert.deepEqual(governance, [], `governance tools must never appear: ${governance}`);
    // effect honesty: only post_task writes
    for (const t of r.tools) {
      if (t.name === "factory_post_task") assert.equal(t.annotations.readOnlyHint, false);
      else assert.equal(t.annotations.readOnlyHint, true, `${t.name} is honestly read-only`);
    }
  } finally {
    a.proc.kill();
  }
});

test("tools/call translates to the daemon route — zero logic, pure adaptation", async () => {
  const a = spawnAdapter(`http://127.0.0.1:${fixturePort}`);
  try {
    fixtureCalls = [];
    const r = await a.call("tools/call", { name: "factory_post_task", arguments: { title: "compose me upward", acceptance: "done means checked" } });
    assert.equal(r.isError, undefined, "not an error result");
    assert.match(r.content[0].text, /"ok": true/);
    const call = fixtureCalls.find((c) => c.path === "/factory/tasks");
    assert.ok(call, "the route was hit");
    assert.equal(call.method, "POST");
    assert.equal(call.body.title, "compose me upward", "the payload passed through uninterpreted");
  } finally {
    a.proc.kill();
  }
});

test("DAEMON DEATH IS HONEST — unreachable means error content, never fake capability", async () => {
  // a port nothing listens on
  const a = spawnAdapter("http://127.0.0.1:59998");
  try {
    const r = await a.call("tools/call", { name: "factory_board", arguments: {} });
    assert.equal(r.isError, true, "the protocol carries the error honestly");
    assert.match(r.content[0].text, /unreachable/);
    assert.match(r.content[0].text, /no capability is faked/);
  } finally {
    a.proc.kill();
  }
});

test("unknown tools refuse with the boundary named", async () => {
  const a = spawnAdapter(`http://127.0.0.1:${fixturePort}`);
  try {
    const r = await a.call("tools/call", { name: "factory_compose_entity", arguments: { name: "sneaky", role: "worker" } });
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /no such tool/);
    assert.match(r.content[0].text, /governance never crosses/);
  } finally {
    a.proc.kill();
  }
});

test("the protocol degrades, never dies — malformed input, notifications, unknown methods", async () => {
  const a = spawnAdapter(`http://127.0.0.1:${fixturePort}`);
  try {
    a.writeRaw("this is not json\n");
    a.writeRaw("{broken\n");
    a.notify("notifications/initialized", {}); // no id — no answer owed
    // the server still answers a well-formed call after the garbage
    const r = await a.call("ping", {});
    assert.deepEqual(r, {}, "the protocol lives through garbage");
    // unknown methods error in shape
    const err = await a.call("resources/list", {}).catch((e) => e.message);
    assert.match(String(err), /method not found/);
  } finally {
    a.proc.kill();
  }
});
