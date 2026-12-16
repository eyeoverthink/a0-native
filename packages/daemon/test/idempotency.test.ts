// idempotency law tests — a retried mutation is not a new mutation.
// the network failing halfway must never double-create.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-idem-home-"));

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createDaemon } from "../src/server.ts";
import { listTasks, factoryDb } from "../src/kernel/factory.ts";

let server: any;
let port: number;

before(async () => {
  server = createDaemon();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  port = server.address().port;
});

after(() => server.close());

async function post(path: string, body: object, key?: string): Promise<{ status: number; json: any; headers: any }> {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { "idempotency-key": key } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json(), headers: res.headers };
}

test("THE DOUBLE-CREATE ATTACK: same key twice creates exactly ONE task", async () => {
  const before = listTasks({}).length;
  const key = `idem-${Date.now()}-a`;
  const first = await post("/factory/tasks", { title: "idempotent creation target", acceptance: "x" }, key);
  const second = await post("/factory/tasks", { title: "idempotent creation target", acceptance: "x" }, key);
  const afterCount = listTasks({}).length;
  assert.equal(afterCount - before, 1, "the network retry did NOT double-create — exactly one task exists");
  assert.equal(second.headers.get("idempotent-replayed"), "true", "the replay is honestly marked");
  assert.equal(first.status, second.status, "the replay is faithful — same status");
});

test("the replay returns the SAME response — the client learns what actually happened", async () => {
  const key = `idem-${Date.now()}-b`;
  const first = await post("/factory/tasks", { title: "replay fidelity target", acceptance: "x" }, key);
  const second = await post("/factory/tasks", { title: "replay fidelity target", acceptance: "x" }, key);
  assert.equal(JSON.stringify(second.json), JSON.stringify(first.json), "byte-faithful — including the created id");
});

test("the key scopes to method AND path — same key elsewhere is a different operation", async () => {
  const key = `idem-${Date.now()}-c`;
  const first = await post("/factory/tasks", { title: "scoping target one", acceptance: "x" }, key);
  assert.ok(first.status < 300);
  // same key, different path — must NOT replay the task creation
  const other = await post("/factory/automation/scan", {}, key);
  assert.equal(other.headers.get("idempotent-replayed"), null, "different route — different operation, no false replay");
});

test("different keys execute independently — idempotency never over-collapses", async () => {
  const before = listTasks({}).length;
  await post("/factory/tasks", { title: "independent one", acceptance: "x" }, `idem-${Date.now()}-d1`);
  await post("/factory/tasks", { title: "independent two", acceptance: "x" }, `idem-${Date.now()}-d2`);
  assert.equal(listTasks({}).length - before, 2, "two genuinely different operations both happen");
});

test("no key, no interference — idempotency is offered, never imposed", async () => {
  const before = listTasks({}).length;
  await post("/factory/tasks", { title: "keyless one", acceptance: "x" });
  await post("/factory/tasks", { title: "keyless two", acceptance: "x" });
  assert.equal(listTasks({}).length - before, 2, "keyless requests behave exactly as before");
});

test("replayed errors are faithful too — even failure outcomes don't re-execute", async () => {
  const key = `idem-${Date.now()}-e`;
  // an invalid request — the error itself is stored and replayed
  const first = await post("/factory/tasks", {}, key);
  const second = await post("/factory/tasks", {}, key);
  assert.equal(first.status, second.status, "the error replays faithfully");
  if (first.status >= 400) {
    assert.equal(second.headers.get("idempotent-replayed"), "true", "even failures are honestly replayed, not re-executed");
  }
});
