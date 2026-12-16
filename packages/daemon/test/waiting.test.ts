// waiting-check law tests — the third verdict state. exit 75 means
// not-ready-yet: waiting costs nothing, never counts as passing, has a
// deadline, and only the person outlives patience.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-wait-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, promoteIfReady, claimTask, submitReview, runCheck, evaluateVerification, recheckWaitingChecks, factoryDb, getTask } from "../src/kernel/factory.ts";
import { classify, strategyFor } from "../src/kernel/autofix.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-wait-work-"));

function taskInReviewWithCommand(command: string): { taskId: string; checkId: string } {
  const task = createTask({ title: "waiting-test", acceptance: "x", createdBy: "person", taskClass: "waiting" });
  const check = addCheck(task.id, { kind: "command", spec: { command }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, "worker-waiting");
  submitReview(task.id, "worker-waiting");
  return { taskId: task.id, checkId: check.id };
}

test("exit 75 is WAITING, not failure — the third verdict state", () => {
  const { checkId } = taskInReviewWithCommand("exit 75");
  const result = runCheck(checkId, WORK);
  assert.equal(result.status, "waiting", "not-ready-yet is its own honest state");
  const row = factoryDb().prepare("SELECT * FROM outcome_checks WHERE id = ?").get(checkId) as any;
  assert.ok(row.waiting_since, "the first not-yet timestamp is set");
  assert.ok(row.next_run_at, "the recheck is scheduled");
  assert.ok(row.wait_until, "the deadline exists");
  assert.equal(row.runs, 1, "the run counted");
});

test("WAITING COSTS NOTHING: no failure rows, no autofix attempts", () => {
  const { checkId, taskId } = taskInReviewWithCommand("exit 75");
  runCheck(checkId, WORK);
  const failures = factoryDb().prepare("SELECT COUNT(*) c FROM failures WHERE task_id = ?").get(taskId) as any;
  assert.equal(failures.c, 0, "waiting is not failure — no failure memory formed");
  // but the output IS evidence — patience is not blindness
  const evidence = factoryDb().prepare("SELECT COUNT(*) c FROM evidence WHERE task_id = ? AND kind = 'check_output'").get(taskId) as any;
  assert.ok(evidence.c >= 1, "every run stores its output as evidence");
});

test("WAITING NEVER VERIFIES: the task stays in review — patience is not passage", () => {
  const { checkId, taskId } = taskInReviewWithCommand("exit 75");
  runCheck(checkId, WORK);
  const verdict = evaluateVerification(taskId);
  assert.notEqual(verdict.verdict, "verified", "a waiting check is not a passing check — ever");
  assert.equal(getTask(taskId)!.state, "review", "held in review, honestly");
});

test("waiting does not fail either — no send-back while the thing is still becoming ready", () => {
  const { checkId, taskId } = taskInReviewWithCommand("exit 75");
  runCheck(checkId, WORK);
  const verdict = evaluateVerification(taskId);
  assert.match(verdict.reason, /unfinished|still/i, "the verdict is patience, not punishment");
  assert.notEqual(getTask(taskId)!.state, "ready", "not sent back — the work may be fine");
});

test("THE DEADLINE: patience ends honestly as error — never as pass", () => {
  const { checkId, taskId } = taskInReviewWithCommand("exit 75");
  runCheck(checkId, WORK);
  // force the deadline into the past
  factoryDb().prepare("UPDATE outcome_checks SET waiting_since = '2020-01-01 00:00:00', wait_until = '2020-01-02 00:00:00' WHERE id = ?").run(checkId);
  const result = runCheck(checkId, WORK);
  assert.equal(result.status, "error", "patience past its deadline ends as error");
  assert.match(result.output, /waited too long/, "the output says what happened");
  // and the failure class is right: waited_too_long, never retryable
  const failures = factoryDb().prepare("SELECT * FROM failures WHERE task_id = ?").all(taskId) as any[];
  assert.ok(failures.length >= 1, "the end of patience is recorded");
  assert.equal(failures[0].class, "waited_too_long");
  assert.equal(strategyFor("waited_too_long"), "none", "autofix NEVER retries waited-out checks — only the person can wait longer or verify by hand");
});

test("the classification boundary: wait+waited_too_long is its own class, not check_failed", () => {
  assert.equal(classify("wait", "waited_too_long", "deadline passed"), "waited_too_long");
});

test("recheck machinery: due waiting checks run again through the tick, errors never crash it", () => {
  const { checkId } = taskInReviewWithCommand("exit 75");
  runCheck(checkId, WORK);
  // make it due
  factoryDb().prepare("UPDATE outcome_checks SET next_run_at = '2020-01-01 00:00:00' WHERE id = ?").run(checkId);
  const result = recheckWaitingChecks(() => WORK);
  assert.equal(result.rechecked, 1, "the due check ran again");
  const row = factoryDb().prepare("SELECT runs FROM outcome_checks WHERE id = ?").get(checkId) as any;
  assert.equal(row.runs, 2, "the second run counted");
  // and checks belonging to non-review tasks are left alone
  const leftovers = recheckWaitingChecks(() => WORK);
  assert.equal(leftovers.rechecked, 0, "nothing due twice in the same instant");
});

test("a waiting check that passes later verifies normally — patience rewarded honestly", () => {
  // first: a command that waits; then: replace with a passing command
  const task = createTask({ title: "patience-test", acceptance: "x", createdBy: "person", taskClass: "waiting" });
  const check = addCheck(task.id, { kind: "command", spec: { command: "exit 75" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, "worker-patient");
  submitReview(task.id, "worker-patient");
  runCheck(check.id, WORK);
  assert.equal(getTask(task.id)!.state, "review");
  // the world becomes ready — the check now passes
  factoryDb().prepare("UPDATE outcome_checks SET spec = ? WHERE id = ?").run(JSON.stringify({ command: "echo ready" }), check.id);
  runCheck(check.id, WORK);
  const verdict = evaluateVerification(task.id);
  assert.equal(verdict.verdict, "verified", `verified when the check truly passes — ${verdict.reason}`);
});
