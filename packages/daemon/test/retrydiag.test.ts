// retry diagnostics law tests — a retried worker who doesn't know what
// failed is not recovering, just guessing again measurably.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-rdiag-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, retryDiagnostics, getTask, factoryDb } from "../src/kernel/factory.ts";
import { recordFailure } from "../src/kernel/autofix.ts";

test("first attempts carry NO diagnostics — silence is honest when nothing failed", () => {
  const task = createTask({ title: "fresh", acceptance: "x", createdBy: "person", taskClass: "rd" });
  assert.equal(retryDiagnostics(getTask(task.id)!), "", "no failure, no noise — the prompt stays clean");
});

test("retries say WHICH attempt and WHY — kwant's doctrine verbatim", () => {
  const task = createTask({ title: "retrying", acceptance: "x", createdBy: "person", taskClass: "rd" });
  recordFailure({ taskId: task.id, source: "check", status: "check_failed", output: "the file contained the wrong token entirely" });
  factoryDb().prepare("UPDATE tasks SET attempts = 1 WHERE id = ?").run(task.id);
  const diag = retryDiagnostics(getTask(task.id)!);
  assert.match(diag, /ATTEMPT 2/, "the attempt number is named");
  assert.match(diag, /wrong token entirely/, "the failure's own words reach the retry — redacted but real");
  assert.match(diag, /task\.ask/, "the escape hatch is named — asking is exactly what the machinery is for");
});

test("diagnostics never leak secrets — the redacted output is what rides", () => {
  const task = createTask({ title: "secret-bearing failure", acceptance: "x", createdBy: "person", taskClass: "rd" });
  recordFailure({ taskId: task.id, source: "check", status: "check_failed", output: "failed with api_key: sk-livekey123456789 in the command" });
  factoryDb().prepare("UPDATE tasks SET attempts = 1 WHERE id = ?").run(task.id);
  const diag = retryDiagnostics(getTask(task.id)!);
  assert.ok(!diag.includes("sk-livekey123456789"), "the secret never reaches the retry prompt — memory of a failure is not a leak");
});
