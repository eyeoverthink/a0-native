// executive law tests — executives plan, the person commits, reports cite
// floor truth, malformed plans refuse honestly.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-exec-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { getTask, factoryDb, createTask } from "../src/kernel/factory.ts";
import { createDivision, createMission, activateMission, parsePlan, runExecutiveCycle, divisionReport, getMission } from "../src/kernel/executive.ts";

const GOOD_PLAN = `Here is my plan:
[
  {"title": "write the spec", "acceptance": "spec.md exists with the API contract", "assignee": "worker-a0", "taskClass": "docs", "checks": [{"kind": "file_exists", "spec": {"path": "spec.md"}}]},
  {"title": "implement the endpoint", "acceptance": "server.ts responds to /api", "taskClass": "code"}
]`;

function goodExecutive() {
  return Promise.resolve({ reply: GOOD_PLAN, steps: 1 });
}

function nonsenseExecutive() {
  return Promise.resolve({ reply: "I believe in synergy and moving fast. Let's circle back.", steps: 1 });
}

test("the executive cycle produces a DRAFT — nothing runs until the person commits", async () => {
  const divId = createDivision("platform", "make the API reliable", "exec-1");
  const result = await runExecutiveCycle(divId, goodExecutive, ["worker-a0"]);
  assert.equal(result.outcome, "draft_created");
  assert.equal(result.taskIds.length, 2, "both planned tasks created");
  const mission = getMission(result.missionId!);
  assert.equal(mission.status, "draft", "DRAFT — the executive never commits");
  for (const tid of result.taskIds) {
    assert.equal(getTask(tid)!.state, "backlog", "inert until the person commits");
  }
});

test("ONLY THE PERSON ACTIVATES — executives never commit, workers never either", () => {
  const missionId = createMission({ title: "test mission", goal: "g", createdBy: "exec-1" });
  const byExec = activateMission(missionId, "exec-1");
  assert.equal(byExec.ok, false, "the executive cannot activate its own plan");
  assert.match(byExec.reason, /only the person/);
  const byWorker = activateMission(missionId, "worker-a0");
  assert.equal(byWorker.ok, false);
  const byPerson = activateMission(missionId, "person");
  assert.equal(byPerson.ok, true, "the person commits");
  assert.equal(getMission(missionId).status, "active");
  assert.equal(activateMission(missionId, "person").ok, false, "activation is once");
});

test("ACTIVATION FLOWS WORK — the commit promotes unblocked tasks out of backlog", async () => {
  const divId = createDivision("flowtest", "test flow", "exec-flow");
  const plan = JSON.stringify([
    { title: "flow task one", acceptance: "done", checks: [{ kind: "file_exists", spec: { path: "x.txt" } }] },
    { title: "flow task two", acceptance: "done" },
  ]);
  const fakeExec = async () => ({ reply: plan, executorCalls: [] });
  const result = await runExecutiveCycle(divId, fakeExec as any);
  assert.equal(result.outcome, "draft_created");
  for (const tid of result.taskIds) {
    assert.equal(getTask(tid)!.state, "backlog", "inert in draft");
  }
  const act = activateMission(result.missionId!, "person");
  assert.equal(act.ok, true);
  assert.match(act.reason, /2\/2 tasks ready/, "the commit reports what flowed");
  for (const tid of result.taskIds) {
    assert.equal(getTask(tid)!.state, "ready", "READY — the person's yes moves the floor, or it means nothing");
  }
});

test("malformed plans refuse honestly — never a guess", () => {
  assert.ok(parsePlan("I think we should maybe do some stuff").error, "no JSON at all");
  assert.ok(parsePlan('[{"title": "x"}]').error, "missing acceptance");
  assert.ok(parsePlan("[]").error, "empty plan");
  assert.ok(parsePlan('[{"title": "x", "acceptance": "y"}'.slice(0, 30)).error, "broken JSON");
  assert.ok(parsePlan(`[${Array.from({ length: 25 }, (_, i) => `{"title":"t${i}","acceptance":"a"}`).join(",")}]`).error, "unbounded decomposition refused");
  const good = parsePlan(GOOD_PLAN);
  assert.equal(good.error, undefined);
  assert.equal(good.tasks.length, 2);
  assert.equal(good.tasks[0].checks!.length, 1, "checks parsed through");
});

test("an executive producing nonsense is refused, not obeyed", async () => {
  const divId = createDivision("synergy", "leverage leverage", "exec-nonsense");
  const result = await runExecutiveCycle(divId, nonsenseExecutive, []);
  assert.equal(result.outcome, "plan_refused", "vibes are not plans");
  assert.equal(result.taskIds.length, 0, "no tasks created from noise");
});

test("executive-planned checks start unapproved — the person's commit covers them at activation", async () => {
  const divId = createDivision("infra", "keep the lights on", "exec-2");
  const result = await runExecutiveCycle(divId, goodExecutive, ["worker-a0"]);
  assert.equal(result.outcome, "draft_created");
  const specTask = result.taskIds[0];
  const rows = factoryDb().prepare("SELECT * FROM outcome_checks WHERE task_id = ?").all(specTask) as any[];
  assert.equal(rows.length, 1, "the planned check exists");
  assert.equal(rows[0].approved, 0, "unapproved until the person commits the mission");
  assert.equal(rows[0].status, "needs_approval");
});

test("the division report cites floor truth — verified counts, not vibes", async () => {
  const divId = createDivision("reporting", "test division", "exec-3");
  const missionId = createMission({ title: "report test mission", goal: "g", createdBy: "exec-3" });
  createTaskForTest(missionId, "exec-3");
  const report = divisionReport(divId);
  assert.match(report, /report test mission/, "the mission is in the report");
  assert.match(report, /0\/1 verified/, "honest counts — nothing verified yet");
  assert.match(report, /FLOOR TRUTH/, "measured truth section exists");
});

function createTaskForTest(missionId: string, createdBy: string) {
  return createTask({ title: "mission task", acceptance: "x", missionId, createdBy });
}
