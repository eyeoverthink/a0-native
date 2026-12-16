// question-cycle integration law tests — the complete arc through the real
// cycle machinery: ask mid-loop, wait honestly, answer, resume with the
// answer in reach, no dishonest accounting anywhere.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-qcyc-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, promoteIfReady, runTaskCycle, getTask, factoryDb } from "../src/kernel/factory.ts";
import { askQuestion, answerQuestion, openQuestions } from "../src/kernel/questions.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-qcyc-work-"));

function cycledTask(): string {
  writeFileSync(join(WORK, "qc.out"), "product");
  const task = createTask({ title: "cycle question work", acceptance: "done", createdBy: "person", taskClass: "qcyc" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "qc.out" }, requestedBy: "person" });
  promoteIfReady(task.id);
  return task.id;
}

test("the cycle survives a mid-loop question — waiting is a verdict, not a crash", async () => {
  const taskId = cycledTask();
  // the worker asks through the machinery mid-turn, then finishes its reply
  const executor = async () => {
    askQuestion(taskId, "cyc-worker", "which palette?", ["red", "blue"]);
    return { reply: "I need to know the palette before finishing", steps: 2, tokensUsed: 100 };
  };
  const result = await runTaskCycle(taskId, "cyc-worker", WORK, executor as any);
  assert.match(result.reason, /waits in needs_you/, "the cycle names the waiting honestly");
  const task = getTask(taskId)!;
  assert.equal(task.state, "needs_you", "the task waits on the person");
  // no checks ran — nothing was handed in
  const checkRows = factoryDb().prepare("SELECT * FROM outcome_checks WHERE task_id = ? AND status != 'pending'").all(taskId);
  assert.equal(checkRows.length, 0, "checks never run on un-handed work");
});

test("a waiting worker holds no lease — the claim releases honestly", async () => {
  const taskId = cycledTask();
  const executor = async () => {
    askQuestion(taskId, "cyc-worker-2", "proceed?", ["yes", "no"]);
    return { reply: "waiting for your answer", steps: 1, tokensUsed: 50 };
  };
  await runTaskCycle(taskId, "cyc-worker-2", WORK, executor as any);
  const live = factoryDb().prepare("SELECT * FROM agent_claims WHERE task_id = ? AND released_at IS NULL").all(taskId);
  assert.equal(live.length, 0, "no live lease — waiting is not working");
  const released = factoryDb().prepare("SELECT * FROM agent_claims WHERE task_id = ? ORDER BY rowid DESC LIMIT 1").get(taskId) as any;
  assert.equal(released.release_reason, "waiting_on_person", "the release reason is the honest one");
});

test("THE FULL ARC: answer → resume → the answer reaches the worker → no new attempt", async () => {
  const taskId = cycledTask();
  let asked = false;
  const executor = async (prompt: string) => {
    if (!asked) {
      asked = true;
      askQuestion(taskId, "cyc-worker-3", "which palette?", ["red", "blue"]);
      return { reply: "need the palette", steps: 1, tokensUsed: 50 };
    }
    // the resumed turn: the answer must be IN REACH of the worker
    assert.match(prompt, /CLARIFICATIONS ANSWERED BY THE PERSON/, "the resumed prompt carries the Q&A");
    assert.match(prompt, /blue/, "the person's answer reaches the work");
    writeFileSync(join(WORK, "qc.out"), "product in blue");
    return { reply: "done in blue as instructed", steps: 2, tokensUsed: 80 };
  };
  const before = getTask(taskId)!;
  await runTaskCycle(taskId, "cyc-worker-3", WORK, executor as any);
  const duringWait = getTask(taskId)!;
  assert.equal(duringWait.state, "needs_you");
  assert.equal(duringWait.attempts, before.attempts + 1, "one claim = one attempt so far");

  // the person answers
  const q = openQuestions().find((x) => x.task_id === taskId)!;
  const answered = answerQuestion(q.id, "blue", "person");
  assert.equal(answered.resumed, true, "settlement returns the task to working");
  assert.equal(getTask(taskId)!.state, "working");

  // the same worker resumes — the cycle continues, verifies, counts honestly
  const result2 = await runTaskCycle(taskId, "cyc-worker-3", WORK, executor as any);
  const after = getTask(taskId)!;
  assert.equal(after.attempts, duringWait.attempts, "NO new attempt — continuation is not retry");
  assert.equal(result2.verdict, "verified", "the arc completes: asked, answered, resumed, verified");
  assert.equal(after.state, "verified");
});

test("the answer belongs to the asker — a different worker cannot resume", async () => {
  const taskId = cycledTask();
  const executor = async () => {
    askQuestion(taskId, "cyc-worker-4", "mine?", ["a", "b"]);
    return { reply: "waiting", steps: 1, tokensUsed: 10 };
  };
  await runTaskCycle(taskId, "cyc-worker-4", WORK, executor as any);
  const q = openQuestions().find((x) => x.task_id === taskId)!;
  answerQuestion(q.id, "a", "person");
  const thiefExecutor = async () => ({ reply: "I will take it from here", steps: 1, tokensUsed: 10 });
  const result = await runTaskCycle(taskId, "cyc-thief", WORK, thiefExecutor as any);
  assert.match(result.reason, /not ready — nothing to run/, "the thief's cycle refuses before the claim");
  assert.equal(getTask(taskId)!.owner, "cyc-worker-4", "ownership never transferred");
});

test("tokens spent before the question still charge — honesty is not suspended by waiting", async () => {
  const taskId = cycledTask();
  const executor = async () => {
    askQuestion(taskId, "cyc-worker-5", "q?", ["x", "y"]);
    return { reply: "asked", steps: 1, tokensUsed: 777 };
  };
  await runTaskCycle(taskId, "cyc-worker-5", WORK, executor as any);
  const task = getTask(taskId)!;
  assert.equal(task.spent_tokens, 777, "the pre-question work cost is ledgered — waiting doesn't erase cost");
});
