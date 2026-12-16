// continuation law tests — regression coverage for a REAL bug the live-fire
// exposed: settlement after a question moved the task to 'working', but the
// runner only scanned 'ready' — the continuation was unreachable, a zombie
// by construction. the arc could never complete unpumped.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-cont-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, getTask, factoryDb, runTaskCycle, claimTask, addCheck } from "../src/kernel/factory.ts";
import { askQuestion, answerQuestion, openQuestions } from "../src/kernel/questions.ts";
import { runnerTick } from "../src/kernel/runner.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-cont-work-"));

async function settle(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

test("THE CONTINUATION LAW: the tick drives settled work — nobody cranks the factory", async () => {
  const task = createTask({ title: "continuation-proof", acceptance: "done", createdBy: "person", priority: 99, taskClass: "cont-proof" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(task.id);
  claimTask(task.id, "cont-worker");
  // the worker asks; the task waits; the person settles — the exact live arc
  askQuestion(task.id, "cont-worker", "which way?", ["left", "right"]);
  assert.equal(getTask(task.id)!.state, "needs_you");
  const q = openQuestions().find((x) => x.task_id === task.id)!;
  answerQuestion(q.id, "left", "person");
  assert.equal(getTask(task.id)!.state, "working", "settlement returns the task to working");
  // THE GAP WAS HERE: working, but nothing scans working. now the tick must
  const attemptsBefore = getTask(task.id)!.attempts;
  let ran = false;
  const executor = async () => {
    ran = true;
    return { reply: "resumed with the answer: left", steps: 1, tokensUsed: 5 };
  };
  const tick = await runnerTick(executor, () => WORK);
  assert.ok(tick.picked > 0, "the tick picks the continuation");
  await settle(400);
  assert.ok(ran, "the cycle actually RAN — settlement reaches machinery, not zombie states");
  assert.equal(getTask(task.id)!.attempts, attemptsBefore, "no new attempt — continuation is not retry, even through the tick");
});

test("a crashed executor holds NO claim — the zombie-shaped lie is impossible", async () => {
  const task = createTask({ title: "crash-proof", acceptance: "x", createdBy: "person", priority: 98, taskClass: "crash-proof" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(task.id);
  const crashingExecutor = async () => {
    throw new Error("the model endpoint died mid-turn");
  };
  await runnerTick(crashingExecutor, () => WORK);
  await settle(500);
  const after = getTask(task.id)!;
  assert.notEqual(after.state, "working", "nobody is working it — the state never lies about that");
  assert.ok(["ready", "blocked", "failed"].includes(after.state), `honest state: ${after.state}`);
  const claim = factoryDb().prepare("SELECT * FROM agent_claims WHERE task_id = ? AND released_at IS NULL").get(task.id);
  assert.equal(claim, undefined, "the claim released — a dead executor holds nothing");
  const failure = factoryDb().prepare("SELECT * FROM failures WHERE task_id = ?").get(task.id) as any;
  assert.ok(failure, "the crash is failure evidence — the backoff machinery now governs the retry");
});

test("crashed work backs off rather than hot-looping — crash recovery feeds the same law", async () => {
  // the crash-proof task from the previous test has a fresh failure row.
  // immediate re-pick would be the hot loop all over again
  const task = factoryDb().prepare("SELECT * FROM tasks WHERE title = 'crash-proof'").get() as any;
  if (task && task.state === "ready") {
    let picked = 0;
    const executor = async () => {
      picked++;
      return { reply: "x", steps: 1, tokensUsed: 1 };
    };
    await runnerTick(executor, () => WORK);
    assert.equal(picked, 0, "freshly crashed work waits the schedule — recovery, not noise");
  }
});
