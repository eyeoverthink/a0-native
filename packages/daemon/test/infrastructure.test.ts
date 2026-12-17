// infrastructure-honesty laws — earned live: contention killed the engine
// mid-attempt and the floor recorded it as work that failed verification.
// the model never speaking means nothing about the work was learned:
// the record must say infrastructure, the retry must not be lied to.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-infra-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, runTaskCycle, promoteIfReady, getTask, factoryDb, retryDiagnostics } from "../src/kernel/factory.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-infra-work-"));
writeFileSync(join(WORK, "input.txt"), "data");

function infraDeadExecutor() {
  return Promise.resolve({
    reply: "My reasoning engine is unreachable (fetch failed). I will not invent a reply.",
    steps: 1,
    engineUnreachable: true,
  });
}

test("engine death records INFRASTRUCTURE, never work failure — and never reaches review", async () => {
  const task = createTask({ title: "infra probe", acceptance: "out.txt written", createdBy: "person", workspace: WORK });
  promoteIfReady(task.id);
  const result = await runTaskCycle(task.id, "infra-worker", WORK, infraDeadExecutor as any);
  assert.match(result.reason, /infrastructure/);
  const failures = factoryDb().prepare("SELECT * FROM failures WHERE task_id = ?").all(task.id) as any[];
  assert.equal(failures.length, 1);
  assert.equal(failures[0].class, "infrastructure", "classed honestly — never verification");
  const t = getTask(task.id)!;
  assert.equal(t.state, "ready", "the task returns to the pool for the backoff-spaced retry");
  // and NOTHING was submitted — review never saw noise dressed as work
  const submits = factoryDb().prepare("SELECT COUNT(*) n FROM task_events WHERE task_id = ? AND kind = 'submit_review'").get(task.id) as any;
  assert.equal(submits.n, 0, "no submission — the work never happened");
});

test("the retry is NOT lied to — infrastructure death never masquerades as verification failure", async () => {
  const task = createTask({ title: "infra probe 2", acceptance: "out.txt written", createdBy: "person", workspace: WORK });
  promoteIfReady(task.id);
  await runTaskCycle(task.id, "infra-worker", WORK, infraDeadExecutor as any);
  const t = getTask(task.id)!;
  const diag = retryDiagnostics(t);
  assert.match(diag, /NEVER RAN/, "the truth: nothing ran");
  assert.doesNotMatch(diag, /FAILED verification/, "the lie is absent");
  assert.match(diag, /nothing to correct/, "the worker is told not to fix work that was never wrong");
});

test("the recovery budget still bounds infrastructure death — three strikes, honestly blocked", async () => {
  const task = createTask({ title: "infra probe 3", acceptance: "out.txt written", createdBy: "person", workspace: WORK });
  promoteIfReady(task.id);
  for (let i = 0; i < 3; i++) {
    await runTaskCycle(task.id, "infra-worker", WORK, infraDeadExecutor as any);
  }
  const t = getTask(task.id)!;
  assert.equal(t.state, "blocked", "bounded — a dead engine does not churn the floor forever");
  assert.match(t.blocked_reason || "", /unreachable/);
});
