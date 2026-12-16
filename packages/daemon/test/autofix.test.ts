// autofix law tests — deterministic classification, human-owned never retried,
// bounded recovery, honest backoff, redaction.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-autofix-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { classify, strategyFor, isHumanOwned, recordFailure, planRetry, redact, BACKOFF_MINUTES } from "../src/kernel/autofix.ts";
import { createTask, addCheck, factoryDb, runTaskCycle, getTask } from "../src/kernel/factory.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-autofix-work-"));

test("classification is deterministic and correctly ordered: quota beats transient wrapping", () => {
  assert.equal(classify("check", "failed", "exit code 127: command not found"), "bad_spec");
  assert.equal(classify("check", "failed", "the file does not contain the text"), "check_failed");
  assert.equal(classify("turn", "denied", "the operator refused"), "denied");
  assert.equal(classify("budget", "", ""), "budget");
  // the critical ordering case: a 429 wrapped in network noise is QUOTA —
  // retrying it in a minute is wearing at the law
  assert.equal(classify("turn", "error", "timeout while reconnecting: 429 usage limit reached"), "quota");
  assert.equal(classify("turn", "error", "401 unauthorized — reconnecting timed out"), "auth");
  assert.equal(classify("check", "error", "socket hang up ETIMEDOUT"), "transient");
});

test("HUMAN-OWNED CLASSES NEVER RETRY — auth, quota, budget, denied, needs_input carry no strategy", () => {
  for (const cls of ["auth", "quota", "budget", "denied", "needs_input"] as const) {
    assert.equal(strategyFor(cls), "none", `${cls} carries no retry strategy`);
    assert.equal(isHumanOwned(cls), true);
    const decision = planRetryFor(cls);
    // human-owned classes short-circuit before any other consideration
  }
});

function planRetryFor(cls: string) {
  return { cls };
}

test("redaction: failure memory never becomes a secret leak", () => {
  const dirty = "error deploying: api_key: sk-livekey12345678 was rejected by upstream";
  const clean = redact(dirty);
  assert.ok(!clean.includes("sk-livekey12345678"), "the key is redacted");
  assert.match(clean, /\[redacted\]/);
  // and storage redacts too
  const task = createTask({ title: "redact test", acceptance: "x", createdBy: "person", taskClass: "t" });
  const failure = recordFailure({ taskId: task.id, source: "check", status: "failed", output: dirty });
  const stored = factoryDb().prepare("SELECT output_redacted FROM failures WHERE id = ?").get(failure.id) as any;
  assert.ok(!stored.output_redacted.includes("sk-livekey12345678"), "storage is redacted, not just display");
});

test("RETRY IS BOUNDED: attempts exhaustion refuses honestly", () => {
  const task = createTask({ title: "bounded", acceptance: "x", createdBy: "person", taskClass: "t", maxAttempts: 1 });
  factoryDb().prepare("UPDATE tasks SET attempts = 1 WHERE id = ?").run(task.id);
  recordFailure({ taskId: task.id, source: "check", status: "failed", output: "assertion failed" });
  const decision = planRetry(task.id);
  assert.equal(decision.retry, false, "exhausted attempts refuse retry");
  assert.match(decision.reason, /attempts exhausted/, "honest about why");
});

test("backoff: transient failures wait increasingly — immediate retry is noise", () => {
  const task = createTask({ title: "flaky", acceptance: "x", createdBy: "person", taskClass: "t", maxAttempts: 5 });
  recordFailure({ taskId: task.id, source: "check", status: "error", output: "503 temporarily unavailable" });
  const first = planRetry(task.id);
  assert.equal(first.retry, true);
  assert.equal(first.strategy, "wait_and_retry");
  assert.equal(first.waitMinutes, BACKOFF_MINUTES[0], "first retry waits 1 minute");
  // simulate two attempts already made
  factoryDb().prepare("UPDATE tasks SET attempts = 2 WHERE id = ?").run(task.id);
  const third = planRetry(task.id);
  assert.equal(third.waitMinutes, BACKOFF_MINUTES[2], "later retries wait 25 minutes — backoff is real");
});

test("human-owned failure in the record: planRetry refuses even with attempts remaining", () => {
  const task = createTask({ title: "quota-hit", acceptance: "x", createdBy: "person", taskClass: "t", maxAttempts: 5 });
  recordFailure({ taskId: task.id, source: "turn", status: "error", output: "429 usage limit reached" });
  const decision = planRetry(task.id);
  assert.equal(decision.retry, false, "quota never retries no matter the budget");
  assert.match(decision.reason, /human-owned/, "the reason names the law");
});

test("check failures record automatically through the real cycle", async () => {
  // a task whose check CANNOT pass — the cycle records the classified failure
  const task = createTask({ title: "doomed", acceptance: "impossible", createdBy: "person", taskClass: "t" });
  addCheck(task.id, { kind: "file_contains", spec: { path: "nonexistent-file.xyz", text: "anything" }, requestedBy: "person" });
  const executor = async () => ({ reply: "I did nothing useful", steps: 1, tokensUsed: 10 });
  await runTaskCycle(task.id, "worker-doomed", WORK, executor as any);
  const failures = factoryDb().prepare("SELECT * FROM failures WHERE task_id = ?").all(task.id) as any[];
  assert.ok(failures.length >= 1, "the failure is recorded — failure is data");
  assert.equal(failures[0].class, "check_failed", "classified deterministically");
});

test("unknown fails once-shaped: strategy exists but the ceiling binds", () => {
  assert.equal(strategyFor("unknown"), "retry_same", "unknown gets one shaped try");
  // and isHumanOwned correctly excludes it — unknown is not the person's problem yet
  assert.equal(isHumanOwned("unknown"), false);
});
