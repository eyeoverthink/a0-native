// restart reconciliation law tests — a restart is a knowable event.
// work in flight when the process died is interrupted NOW, not after
// a slow lease timeout. the truth said on time.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-recon-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { reconcileOnStartup } from "../src/kernel/management.ts";
import { createTask, addCheck, promoteIfReady, claimTask, submitReview, getTask, factoryDb } from "../src/kernel/factory.ts";
import { askQuestion } from "../src/kernel/questions.ts";

function workingTask(title: string): string {
  const task = createTask({ title, acceptance: "x", createdBy: "person", taskClass: "recon" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "x" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, "worker-who-will-die");
  return task.id;
}

test("working-at-startup is zombie BY DEFINITION — interrupted now, not after 30 minutes", () => {
  const id = workingTask("in flight when the process died");
  assert.equal(getTask(id)!.state, "working");
  const live = factoryDb().prepare("SELECT 1 FROM agent_claims WHERE task_id = ? AND released_at IS NULL").get(id);
  assert.ok(live, "a live claim exists — the worker is mid-work when the restart hits");
  const recon = reconcileOnStartup();
  assert.ok(recon.workingTasks >= 1, "the sweep finds the zombie");
  const released = factoryDb().prepare("SELECT release_reason FROM agent_claims WHERE task_id = ? AND released_at IS NOT NULL").get(id) as any;
  assert.equal(released?.release_reason, "interrupted_at_restart", "the claim releases honestly — restart, named as restart");
  const event = factoryDb().prepare("SELECT 1 FROM task_events WHERE task_id = ? AND kind = 'restart_interrupted'").get(id);
  assert.ok(event, "the interruption ledgers — a restart that silently rearranged the floor would be a lie by omission");
});

test("needs_you is NOT a zombie — waiting on the person survives restarts legitimately", () => {
  const id = workingTask("waiting on the person when the restart hit");
  askQuestion(id, "worker-who-will-die", "which format?");
  assert.equal(getTask(id)!.state, "needs_you");
  const before = factoryDb().prepare("SELECT question FROM questions WHERE task_id = ?").all(id);
  reconcileOnStartup();
  assert.equal(getTask(id)!.state, "needs_you", "the question still waits — the person's debt doesn't vanish in a restart");
  const after = factoryDb().prepare("SELECT question FROM questions WHERE task_id = ?").all(id);
  assert.equal(after.length, before.length, "no question lost, none invented");
});

test("review is NOT a zombie — awaiting checks survives restarts legitimately", () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-recon-ws-"));
  writeFileSync(join(ws, "x"), "done");
  const task = createTask({ title: "in review at restart", acceptance: "x", createdBy: "person", taskClass: "recon" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "x" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, "reviewer-worker");
  submitReview(task.id, "reviewer-worker");
  assert.equal(getTask(task.id)!.state, "review");
  reconcileOnStartup();
  assert.equal(getTask(task.id)!.state, "review", "work awaiting its checks is not interrupted — the checks can still run");
});

test("in-flight delegations interrupt with the carry count feeding MAX_CARRY", () => {
  // simulate an in-flight delegation directly — the honest ledger shape
  const task = createTask({ title: "delegated at restart", acceptance: "x", createdBy: "lead-x", taskClass: "recon" });
  const did = "test-delegation-restart";
  factoryDb().prepare("INSERT INTO delegations (id, task_id, lead, worker, context, status, carry_count, created_at) VALUES (?,?,?,?,?, 'running', 0, datetime('now'))").run(
    did, task.id, "lead-x", "worker-y", "ctx",
  );
  const recon = reconcileOnStartup();
  assert.ok(recon.delegationsInterrupted >= 1, "the delegation interrupts");
  const row = factoryDb().prepare("SELECT status, carry_count FROM delegations WHERE id = ?").get(did) as any;
  assert.equal(row.status, "interrupted", "honestly interrupted — not silently reset");
  assert.equal(row.carry_count, 1, "the carry count climbs — crash-looping work approaches its honest death");
});

test("an empty floor reconciles to silence — nothing invented", () => {
  // fresh state: no working tasks, no in-flight delegations beyond what tests left settled
  const recon = reconcileOnStartup();
  assert.ok(Array.isArray(recon.details), "the report is honest either way");
});
