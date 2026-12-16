// crystal route integration laws — the economy's API surface: the sheet is
// served measured, cover assignment validates, refusal shapes are honest.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-crystal-routes-home-"));

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { Server } from "node:http";
import { createDaemon } from "../src/server.ts";
import type { AddressInfo } from "node:net";
import { seedComponents, registerWorkflow } from "../src/kernel/components.ts";
import { createTask, factoryDb } from "../src/kernel/factory.ts";

let daemon: Server;
let port: number;

const api = async (path: string, method = "GET", body?: unknown) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

before(async () => {
  seedComponents();
  const WORK = mkdtempSync(join(tmpdir(), "a0-crystal-routes-work-"));
  registerWorkflow({
    name: "route-writer",
    chain: [{ use: "text.trim" }, { use: "file.write-output" }],
    sampleInput: "  proof  ",
    createdBy: "person",
    workspace: WORK,
  });
  daemon = createDaemon();
  await new Promise<void>((resolve) => {
    daemon.listen(0, "127.0.0.1", () => resolve());
  });
  port = (daemon.address() as AddressInfo).port;
});

after(() => {
  daemon.close();
});

test("the balance sheet rides the board — measured shape, honest fields", async () => {
  const r = await api("/factory/board");
  assert.equal(r.status, 200);
  assert.ok(r.body.crystal, "the economy is on the board");
  assert.equal(typeof r.body.crystal.tokensSpent, "number");
  assert.equal(typeof r.body.crystal.deterministicRuns, "number");
  assert.ok("deterministicShare" in r.body.crystal, "the share field exists even when null — null is honest, missing is hidden");
});

test("the crystal endpoint serves the scan and the lattice", async () => {
  const r = await api("/factory/crystal");
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.scan), "the scan is there — cost concentration as evidence");
  assert.ok(Array.isArray(r.body.workflows), "the lattice is visible");
  assert.ok(r.body.workflows.some((w: any) => w.name === "route-writer"), "the registered workflow shows");
});

test("cover assignment: the happy path covers, and the event is witnessed", async () => {
  const task = createTask({ title: "coverable", acceptance: "x", createdBy: "person", taskClass: "route-class" });
  const r = await api("/factory/crystal/cover", "POST", { taskId: task.id, workflow: "route-writer" });
  assert.equal(r.status, 200, `cover accepted: ${JSON.stringify(r.body).slice(0, 120)}`);
  assert.equal(r.body.workflow, "route-writer");
  const row = factoryDb().prepare("SELECT workflow_cover FROM tasks WHERE id = ?").get(task.id) as any;
  assert.ok(row.workflow_cover, "the cover persisted");
  const event = factoryDb().prepare("SELECT * FROM task_events WHERE task_id = ? AND kind = 'covered'").get(task.id) as any;
  assert.ok(event, "the coverage is witnessed in the append-only trail");
});

test("REFUSAL SHAPES: rumor workflows and missing fields refuse honestly", async () => {
  const task = createTask({ title: "x", acceptance: "y", createdBy: "person", taskClass: "route-class" });
  const rumor = await api("/factory/crystal/cover", "POST", { taskId: task.id, workflow: "does-not-exist" });
  assert.equal(rumor.status, 409, "conflict, not crash — the refusal is a first-class shape");
  assert.match(rumor.body.error, /no such workflow/);
  const missing = await api("/factory/crystal/cover", "POST", { taskId: task.id });
  assert.equal(missing.status, 400, "missing fields are a client error, honestly");
});

test("TASK CREATION CARRIES COVER INPUT AS DATA — the API never drops the payload silently", async () => {
  const r = await api("/factory/tasks", "POST", {
    title: "covered creation",
    acceptance: "x",
    taskClass: "route-standing",
    coverInput: "exact payload",
  });
  assert.equal(r.status, 200, `task created: ${JSON.stringify(r.body).slice(0, 120)}`);
  const row = factoryDb().prepare("SELECT cover_input FROM tasks WHERE id = ?").get(r.body.task.id) as any;
  assert.equal(JSON.parse(row.cover_input), "exact payload", "the payload persists as data — input is not a silent dead field");
});

test("class cover through the API: the standing decision, evidence-cited", async () => {
  const r = await api("/factory/crystal/cover-class", "POST", { taskClass: "route-standing", workflow: "route-writer", evidence: ["t1", "t2"] });
  assert.equal(r.status, 200);
  const row = factoryDb().prepare("SELECT * FROM class_covers WHERE task_class = ?").get("route-standing") as any;
  assert.equal(row.approved_by, "person", "person-owned — never the workforce");
  assert.deepEqual(JSON.parse(row.evidence_task_ids), ["t1", "t2"], "the evidence is cited");
});
