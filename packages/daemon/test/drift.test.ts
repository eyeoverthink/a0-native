// drift law tests — truth has a shelf life, flags never move state,
// only the person declares truth restored, redo forks forward.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-drift-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, getTask, promoteIfReady, claimTask, submitReview, addCheck, runCheck, evaluateVerification, attachEvidence, factoryDb, listTasks } from "../src/kernel/factory.ts";
import { scanDrift, openFlags, resolveFlag, forkForRedo } from "../src/kernel/drift.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-drift-work-"));
const DELIVERABLE = join(WORK, "drift-deliverable.txt");

async function makeVerifiedTask(title: string): Promise<string> {
  writeFileSync(DELIVERABLE, `content for ${title}`);
  const task = createTask({ title, acceptance: "deliverable exists", createdBy: "person" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "drift-deliverable.txt" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, `worker-${title}`);
  writeFileSync(DELIVERABLE, `content for ${title}`); // the worker really writes
  submitReview(task.id, `worker-${title}`);
  attachEvidence(task.id, { kind: "file", label: "the deliverable", path: DELIVERABLE, capturedBy: "kwant" });
  const db = factoryDb();
  const check = db.prepare("SELECT id FROM outcome_checks WHERE task_id = ?").get(task.id) as any;
  runCheck(check.id, WORK);
  const verdict = evaluateVerification(task.id);
  assert.equal(verdict.verdict, "verified", `setup verifies: ${verdict.reason}`);
  return task.id;
}

test("the scan is quiet when the world matches the verdict", async () => {
  await makeVerifiedTask("stable-work");
  const findings = scanDrift();
  assert.equal(findings.length, 0, "no drift when nothing changed");
});

test("DRIFT: changing the evidence file raises may_be_invalid — but NEVER moves state", async () => {
  const taskId = await makeVerifiedTask("drifted-work");
  writeFileSync(DELIVERABLE, "TAMPERED — the world moved after verification");
  const findings = scanDrift();
  const mine = findings.find((f) => f.taskId === taskId);
  assert.ok(mine, "the drift is detected");
  assert.equal(mine!.drift, "changed");
  assert.ok(mine!.flagRaised, "a flag was raised");
  // THE LAW: the task stays verified — the flag says truth may not hold,
  // it does not rewrite the past
  assert.equal(getTask(taskId)!.state, "verified", "state NEVER auto-changes");
  // rescanning does not duplicate the open flag
  const again = scanDrift();
  const dup = again.find((f) => f.taskId === taskId);
  assert.ok(!dup?.flagRaised, "an open flag never duplicates");
  assert.equal(openFlags(taskId).length, 1, "exactly one open flag");
});

test("vanished evidence is drift too", async () => {
  const taskId = await makeVerifiedTask("vanished-work");
  unlinkSync(DELIVERABLE);
  const findings = scanDrift();
  const mine = findings.find((f) => f.taskId === taskId);
  assert.equal(mine!.drift, "vanished");
});

test("flags never delete — the database refuses", async () => {
  const taskId = await makeVerifiedTask("undeletable-flag");
  writeFileSync(DELIVERABLE, "moved again");
  scanDrift();
  const flag = (openFlags(taskId) as any[])[0];
  const db = factoryDb();
  assert.throws(() => {
    db.prepare("DELETE FROM task_flags WHERE id = ?").run(flag.id);
  }, /never delete/, "DELETE aborted by trigger");
});

test("ONLY THE PERSON RESOLVES — resolve-once, then final", async () => {
  const taskId = await makeVerifiedTask("resolution-test");
  writeFileSync(DELIVERABLE, "moved yet again");
  scanDrift();
  const flag = (openFlags(taskId) as any[])[0];
  assert.ok(resolveFlag(flag.id, "the change was intended — still valid"), "person resolves");
  assert.equal(openFlags(taskId).length, 0, "no open flags after resolution");
  assert.equal(resolveFlag(flag.id, "trying to resolve again"), false, "resolve-once is final");
  // and the witness is in the ledger
  const events = factoryDb().prepare("SELECT kind FROM task_events WHERE task_id = ?").all(taskId) as any[];
  assert.ok(events.some((e) => e.kind === "flag_resolved"), "the resolution is ledgered");
});

test("a fresh drift after resolution raises a FRESH flag — truth keeps moving forward", async () => {
  const taskId = await makeVerifiedTask("redrift-test");
  writeFileSync(DELIVERABLE, "first change");
  scanDrift();
  const first = (openFlags(taskId) as any[])[0];
  resolveFlag(first.id, "acknowledged");
  writeFileSync(DELIVERABLE, "second change — moved again");
  const findings = scanDrift();
  const mine = findings.find((f) => f.taskId === taskId);
  assert.ok(mine!.flagRaised, "a NEW flag raises — resolution was about the old world");
});

test("forkForRedo: original untouched, copy fresh with checks reset", async () => {
  const taskId = await makeVerifiedTask("redo-test");
  const forkId = forkForRedo(taskId, "person")!;
  assert.ok(forkId, "the fork exists");
  assert.notEqual(forkId, taskId);
  const fork = getTask(forkId)!;
  assert.equal(fork.state, "backlog", "the fork starts over");
  assert.equal(fork.forked_from, taskId, "lineage recorded");
  assert.equal(fork.attempts, 0, "attempts reset — the redo is fresh work");
  const original = getTask(taskId)!;
  assert.equal(original.state, "verified", "the original is UNTOUCHED — history is not rewritten");
  // person-approved checks carry approval; the rest reset
  const checks = factoryDb().prepare("SELECT * FROM outcome_checks WHERE task_id = ?").all(forkId) as any[];
  assert.ok(checks.length > 0, "checks copied");
  assert.ok(checks.every((c) => c.status === "pending" || c.status === "needs_approval"), "all reset — re-verification required");
});
