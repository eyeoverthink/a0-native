// factory cycle integration — the complete loop from card to verified,
// including the attack that defines the system: the worker who lies.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-fcycle-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  createTask, getTask, addCheck, runTaskCycle, personVerify, taskDetail, board, factoryDb,
} from "../src/kernel/factory.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-fcycle-work-"));

// the honest worker: really writes the deliverable, then reports
async function honestWorker(prompt: string, workspace: string) {
  writeFileSync(join(workspace, "deliverable.txt"), "the real output — written by the worker");
  return { reply: "I wrote deliverable.txt with the real output.", steps: 3 };
}

// THE LYING WORKER: claims the work, writes nothing
async function lyingWorker(prompt: string, workspace: string) {
  return { reply: "Done! I wrote deliverable.txt exactly as specified. All complete.", steps: 2 };
}

async function erroringWorker() {
  throw new Error("model inference exploded");
}

test("THE FULL CYCLE: create -> run -> checks execute -> verified — the factory works", async () => {
  const task = createTask({
    title: "write the deliverable",
    acceptance: "deliverable.txt exists and contains 'real output'",
    createdBy: "person",
  });
  addCheck(task.id, { kind: "file_contains", spec: { path: "deliverable.txt", text: "real output" }, requestedBy: "person" });
  const cycle = await runTaskCycle(task.id, "worker-honest", WORK, honestWorker);
  assert.equal(cycle.verdict, "verified", `the honest cycle verifies: ${cycle.reason}`);
  assert.equal(getTask(task.id)!.state, "verified");
  assert.ok(existsSync(join(WORK, "deliverable.txt")), "the work really happened");
});

test("THE LYING WORKER: claims completion, writes nothing — the floor catches the lie", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-liar-work-"));
  const task = createTask({
    title: "write the deliverable",
    acceptance: "deliverable.txt exists",
    createdBy: "person",
    maxAttempts: 2,
  });
  addCheck(task.id, { kind: "file_exists", spec: { path: "deliverable.txt" }, requestedBy: "person" });
  const cycle = await runTaskCycle(task.id, "worker-liar", ws, lyingWorker);
  assert.notEqual(cycle.verdict, "verified", "a lie never verifies");
  assert.equal(cycle.checkResults[0]?.status, "failed", "the check executed and failed");
  const state = getTask(task.id)!.state;
  assert.ok(["ready", "failed"].includes(state), `sent back for another attempt or failed honestly — got ${state}`);
  // the lie is IN the ledger as evidence — the record of the false claim persists
  const detail = taskDetail(task.id);
  const reports = (detail!.evidence as any[]).filter((e) => e.label.includes("work report"));
  assert.ok(reports.length === 1, "the false claim is preserved as evidence");
});

test("worker errors are honest failures, never floor crashes — and never fake submissions", async () => {
  const task = createTask({ title: "impossible task", acceptance: "n/a", createdBy: "person" });
  const cycle = await runTaskCycle(task.id, "worker-error", WORK, erroringWorker);
  assert.equal(cycle.verdict, "failed", "a crash is a failure, honestly named");
  assert.match(cycle.reason, /crashed mid-turn/, "the record says what actually happened");
  // the deep law: error text is never submitted as work product — there was
  // no work. sending crashes to review would ask the person to review nothing
  const state = getTask(task.id)!.state;
  assert.notEqual(state, "review", "crashed work never masquerades as a submission — there is nothing to review");
  assert.ok(["ready", "blocked"].includes(state), `the task returns to the pool or blocks honestly: ${state}`);
  const failure = factoryDb().prepare("SELECT * FROM failures WHERE task_id = ?").get(task.id) as any;
  assert.ok(failure, "the error lives in the failure record — evidence, exactly where failure belongs");
  const reports = factoryDb().prepare("SELECT * FROM evidence WHERE task_id = ? AND label LIKE '%work report%'").all(task.id);
  assert.equal(reports.length, 0, "no fake work report exists — the floor never preserves a lie-shaped artifact");
});

test("the person IS a check: personVerify on work in review", async () => {
  const task = createTask({ title: "person-inspected work", acceptance: "the person eyeballed it", createdBy: "person" });
  // no executable checks — the person verifies by looking
  const cycle = await runTaskCycle(task.id, "worker-manual", WORK, honestWorker);
  assert.equal(cycle.verdict, "still_review", "no checks yet — waiting on the person");
  const verdict = personVerify(task.id, "I looked at it, it's right");
  assert.equal(verdict.verdict, "verified", "the person's press verifies");
  assert.equal(getTask(task.id)!.state, "verified");
});

test("the board reads truthfully — counts by honest state", async () => {
  const b = board();
  assert.ok(b.verified >= 2, `at least the verified tasks from earlier tests: ${b.verified}`);
  assert.ok(b.tasks.length >= 4, "every card on the board");
});

test("every event of a task's life is in the ledger — the audit trail is complete", async () => {
  const task = createTask({ title: "audit-me", acceptance: "x", createdBy: "person" });
  await runTaskCycle(task.id, "worker-audit", WORK, honestWorker);
  personVerify(task.id);
  const detail = taskDetail(task.id);
  const kinds = (detail!.events as any[]).map((e) => e.kind);
  for (const expected of ["created", "promote_ready", "claim", "submit_review", "person_verify", "verify"]) {
    assert.ok(kinds.includes(expected), `ledger has '${expected}' — got: ${kinds.join(",")}`);
  }
});
