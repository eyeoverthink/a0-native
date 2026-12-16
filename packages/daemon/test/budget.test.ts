// budget law tests — cost is measured truth, enforcement at the gate of work,
// overshoot honest. budgets are first-class contract data, never vibes.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-budget-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, promoteIfReady, claimTask, getTask, runTaskCycle, factoryDb } from "../src/kernel/factory.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-budget-work-"));

function budgetedTask(budget: number): string {
  writeFileSync(join(WORK, "b.out"), "output");
  const task = createTask({ title: "budgeted work", acceptance: "done", createdBy: "person", taskClass: "metered", budgetTokens: budget } as any);
  addCheck(task.id, { kind: "file_exists", spec: { path: "b.out" }, requestedBy: "person" });
  return task.id;
}

test("measured tokens charge the task — cost is accounting, not vibes", async () => {
  const taskId = budgetedTask(10000);
  const executor = async () => ({ reply: "worked", steps: 1, tokensUsed: 4200 });
  await runTaskCycle(taskId, "worker-metered", WORK, executor as any);
  const after = getTask(taskId)!;
  // 4200 for the work + 4200 for the audit challenge: observe-tier work earns
  // automatic scrutiny, and scrutiny is honestly priced — never hidden as free
  assert.equal(after.spent_tokens, 8400, "the charge is the measured truth: work + scrutiny, both visible");
});

test("charges roll up to the mission — allocation is visible at every level", async () => {
  const db = factoryDb();
  const missionId = "mission-rollup-test";
  db.prepare("INSERT INTO missions (id, title, goal, status, created_by, created_at) VALUES (?, 'rollup', 'test', 'active', 'person', datetime('now'))").run(missionId);
  const taskId = budgetedTask(10000);
  db.prepare("UPDATE tasks SET mission_id = ? WHERE id = ?").run(missionId, taskId);
  const executor = async () => ({ reply: "worked", steps: 1, tokensUsed: 1500 });
  await runTaskCycle(taskId, "worker-rollup", WORK, executor as any);
  const mission = db.prepare("SELECT spent_tokens FROM missions WHERE id = ?").get(missionId) as any;
  // work + audit scrutiny both roll up — the mission ledger hides nothing
  assert.equal(mission.spent_tokens, 3000, "the mission ledger carries the sum, scrutiny included");
});

test("BUDGET EXHAUSTION: claims refuse when nothing is left to spend", async () => {
  const taskId = budgetedTask(1000);
  const executor = async () => ({ reply: "expensive work", steps: 1, tokensUsed: 1000 });
  await runTaskCycle(taskId, "worker-spender", WORK, executor as any);
  // the task was verified — make a second one, spend its budget to exhaustion without finishing
  const task2 = budgetedTask(500);
  db_charge(task2, 500);
  promoteIfReady(task2);
  assert.throws(() => {
    claimTask(task2, "worker-fresh");
  }, /budget exhausted/, "an exhausted budget refuses claims — enforcement at the gate of work");
});

function db_charge(taskId: string, tokens: number) {
  factoryDb().prepare("UPDATE tasks SET spent_tokens = ? WHERE id = ?").run(tokens, taskId);
}

test("overshoot honesty: one turn CAN overshoot — recorded visibly, never hidden", async () => {
  const taskId = budgetedTask(100);
  // the single turn costs 250 — over the 100 budget, because counting happens
  // when the call returns. the overshoot must be ledgered, not spread or hidden
  const executor = async () => ({ reply: "one expensive turn", steps: 1, tokensUsed: 250 });
  await runTaskCycle(taskId, "worker-overshoot", WORK, executor as any);
  const task = getTask(taskId)!;
  // 250 for the work + 250 for the audit scrutiny — observe-tier work is
  // automatically challenged and scrutiny is honestly priced. total 500,
  // against a budget of 100: nothing clamped, nothing hidden
  assert.equal(task.spent_tokens, 500, "the true cost is recorded — work + scrutiny, never clamped to budget");
  const events = factoryDb().prepare("SELECT * FROM task_events WHERE task_id = ? AND kind = 'budget_exceeded'").all(taskId) as any[];
  assert.equal(events.length, 1, "the overshoot is ledgered as an event");
  const detail = JSON.parse(events[0].detail);
  assert.equal(detail.overshoot, 150, "the event records the exact crossing moment — work alone already broke the budget");
});

test("zero budget means unlimited — honest absence of a ceiling", async () => {
  writeFileSync(join(WORK, "u.out"), "x");
  const task = createTask({ title: "unlimited", acceptance: "done", createdBy: "person", taskClass: "metered" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "u.out" }, requestedBy: "person" });
  db_charge(task.id, 999999);
  promoteIfReady(task.id);
  // no throw — zero budget is no limit, not zero spending permission
  claimTask(task.id, "worker-unlimited");
});

test("unmeasured providers charge nothing — honest zero, never an estimate", async () => {
  const taskId = budgetedTask(10000);
  const executor = async () => ({ reply: "worked", steps: 1 }); // no tokensUsed — provider didn't count
  await runTaskCycle(taskId, "worker-unmeasured", WORK, executor as any);
  assert.equal(getTask(taskId)!.spent_tokens, 0, "zero means the provider did not count — estimation would be invention");
});
