// factory floor law tests — the state machine is law, verification is
// execution, independence is structural, the audit trail cannot be rewritten.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-factory-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  createTask, getTask, listTasks, promoteIfReady, claimTask, submitReview, evaluateVerification,
  addCheck, approveCheck, runCheck, attachEvidence, expireLeases, factoryDb, _closeFactoryForTests,
  TransitionRefused,
} from "../src/kernel/factory.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-factory-work-"));
writeFileSync(join(WORK, "report.md"), "p95 latency is 142ms — all checks passed");

function freshTask(over: Record<string, unknown> = {}) {
  return createTask({ title: `task-${randomish()}`, acceptance: "the report exists and says passed", createdBy: "person", ...over });
}
let n = 0;
function randomish() {
  return `${Date.now()}-${++n}`;
}

test("the state machine refuses illegal transitions", () => {
  const task = freshTask();
  assert.equal(task.state, "backlog");
  assert.throws(() => submitReview(task.id, "worker-1"), TransitionRefused, "cannot submit review from backlog");
});

test("the pipeline: create -> promote -> claim -> work -> review", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  assert.equal(getTask(task.id)!.state, "ready", "no dependencies — promotes");
  const { task: claimed } = claimTask(task.id, "worker-1");
  assert.equal(claimed.state, "working");
  assert.equal(claimed.owner, "worker-1");
  const reviewed = submitReview(task.id, "worker-1", "done, report written");
  assert.equal(reviewed.state, "review");
});

test("exclusive leases: one task, one holder; one agent, one task", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  claimTask(task.id, "worker-2");
  // the state machine itself enforces exclusivity: a claimed task is 'working',
  // so a second claim is impossible before the lease layer is even consulted
  assert.throws(() => claimTask(task.id, "worker-3"), /claim impossible|already claimed/);
  const task2 = freshTask();
  promoteIfReady(task2.id);
  assert.throws(() => claimTask(task2.id, "worker-2"), /already holds a live claim/);
});

test("dependencies gate the work: unverified deps block promotion and claim", () => {
  const parent = freshTask({ title: "parent must finish first" });
  const child = freshTask({ title: "child depends", dependsOn: [parent.id] });
  promoteIfReady(child.id);
  assert.equal(getTask(child.id)!.state, "backlog", "stays backlog — parent unverified");
  promoteIfReady(parent.id);
  claimTask(parent.id, "worker-4");
  submitReview(parent.id, "worker-4");
  // even in review, child can't start — parent is not VERIFIED yet
  assert.equal(getTask(child.id)!.state, "backlog");
});

test("THE INDEPENDENCE LAW: owner's own checks never verify — even when passing", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  claimTask(task.id, "owner-1");
  submitReview(task.id, "owner-1");
  // the owner adds a file_exists check for the file they wrote
  const check = addCheck(task.id, { kind: "file_exists", spec: { path: "report.md" }, requestedBy: "owner-1" });
  assert.equal(check.approved, false, "owner's check starts unapproved — anti-self-dealing");
  assert.equal(check.status, "needs_approval");
  // even after the person approves it, independence still requires a non-owner check
  approveCheck(check.id);
  runCheck(check.id, WORK);
  const result = evaluateVerification(task.id);
  assert.equal(result.verdict, "still_review");
  assert.match(result.reason, /owner's own|independence/);
});

test("VERIFIED: independent check passes — the system runs it, not the bot", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  claimTask(task.id, "owner-2");
  submitReview(task.id, "owner-2");
  const check = addCheck(task.id, { kind: "file_contains", spec: { path: "report.md", text: "passed" }, requestedBy: "person" });
  assert.equal(check.approved, true, "person-added checks are born approved");
  const run = runCheck(check.id, WORK);
  assert.equal(run.status, "passed", "the file really contains 'passed'");
  const result = evaluateVerification(task.id);
  assert.equal(result.verdict, "verified", result.reason);
  assert.equal(getTask(task.id)!.state, "verified");
});

test("evidence is witnessed by the system — never self-reported", () => {
  const task = freshTask();
  const ev = attachEvidence(task.id, { kind: "file", label: "the report", path: join(WORK, "report.md"), capturedBy: "owner-2" });
  assert.ok(ev.sha256, "system hashed the file itself");
  assert.equal(ev.bytes, 42, "system measured the bytes");
  assert.match(ev.sha256!, /^[0-9a-f]{64}$/);
});

test("failing checks send work back; exhaustion fails honestly", () => {
  const task = freshTask({ maxAttempts: 1 });
  promoteIfReady(task.id);
  claimTask(task.id, "owner-3");
  submitReview(task.id, "owner-3");
  const check = addCheck(task.id, { kind: "file_contains", spec: { path: "report.md", text: "NONEXISTENT-TEXT" }, requestedBy: "person" });
  runCheck(check.id, WORK);
  const result = evaluateVerification(task.id);
  assert.equal(result.verdict, "failed", "maxAttempts 1 — one failure is terminal");
  assert.equal(getTask(task.id)!.state, "failed");
});

test("THE APPEND-ONLY LAW: the audit trail cannot be rewritten even by the system", () => {
  const task = freshTask();
  const db = factoryDb();
  assert.throws(() => {
    db.prepare("UPDATE task_events SET kind = 'forged' WHERE task_id = ?").run(task.id);
  }, /append-only/, "UPDATE aborted by trigger");
  assert.throws(() => {
    db.prepare("DELETE FROM task_events WHERE task_id = ?").run(task.id);
  }, /append-only/, "DELETE aborted by trigger");
  // and the original event survives intact
  const rows = db.prepare("SELECT kind FROM task_events WHERE task_id = ?").all(task.id) as { kind: string }[];
  assert.ok(rows.some((r) => r.kind === "created"), "the truth is still there");
});

test("lease expiry: zombie work returns to the pool with attempts counted", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  // claim with zero-minute lease — already expired
  claimTask(task.id, "worker-zombie", 0);
  const returned = expireLeases();
  assert.ok(returned.includes(task.id), "the lease expired");
  const after = getTask(task.id)!;
  assert.equal(after.state, "ready", "work returned to the pool");
  assert.equal(after.attempts, 1, "the attempt counted");
});

test("command checks execute for real in the mission folder", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  claimTask(task.id, "owner-4");
  submitReview(task.id, "owner-4");
  const check = addCheck(task.id, {
    kind: "command",
    spec: { command: process.platform === "win32" ? "type report.md | findstr passed" : "grep -q passed report.md" },
    requestedBy: "person",
  });
  const run = runCheck(check.id, WORK);
  assert.equal(run.status, "passed", `command executed for real: ${run.output.slice(0, 80)}`);
});

test("unapproved checks never run — refusal before execution", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  claimTask(task.id, "owner-5");
  const check = addCheck(task.id, { kind: "command", spec: { command: "echo hi" }, requestedBy: "owner-5" });
  assert.throws(() => runCheck(check.id, WORK), /not approved/, "the gate refuses before execution");
});

test("the check path jail: traversal escapes error honestly — verification stays in the workspace", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  claimTask(task.id, "jailer-1");
  submitReview(task.id, "jailer-1", "done");
  const evil = addCheck(task.id, { kind: "file_exists", spec: { path: "../../../../../../windows/system32/drivers/etc/hosts" }, requestedBy: "person" });
  const run = runCheck(evil.id, WORK);
  assert.equal(run.status, "error", "traversal never executes — the check errors honestly");
  assert.match(run.output, /escapes the mission folder/);
});

test("workspace-rooted convention: leading slash means the mission folder, not the filesystem root", () => {
  const task = freshTask();
  promoteIfReady(task.id);
  claimTask(task.id, "jailer-2");
  submitReview(task.id, "jailer-2", "done");
  const check = addCheck(task.id, { kind: "file_contains", spec: { path: "/report.md", text: "passed" }, requestedBy: "person" });
  const run = runCheck(check.id, WORK);
  assert.equal(run.status, "passed", "'/report.md' reads <mission>/report.md — the convention executives actually write");
});
