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
    { title: "flow task one", acceptance: "x.txt exists with the result", checks: [{ kind: "file_exists", spec: { path: "x.txt" } }] },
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

test("the coherence law — a check the contract never names is a trap, and traps refuse", async () => {
  const { coherenceFailures } = await import("../src/kernel/executive.ts");
  // the live-fire disease, exactly: checks demanded files the acceptance never mentioned
  const trapped = [
    { title: "scan", acceptance: "All checks pass without producing any output files.", checks: [{ kind: "file_exists", spec: { path: "board.txt" } }] },
  ];
  const failures = coherenceFailures(trapped as any);
  assert.equal(failures.length, 1, "the trap is named");
  assert.match(failures[0], /board\.txt/);
  assert.match(failures[0], /never names/);
  // coherent plans pass — basename mention suffices
  const coherent = [
    { title: "scan", acceptance: "write board.txt with the scan results", checks: [{ kind: "file_exists", spec: { path: "out/board.txt" } }] },
  ];
  assert.equal(coherenceFailures(coherent as any).length, 0, "naming the file anywhere coherent counts");
  // tasks without file-checks cannot be trapped
  const uncheckable = [{ title: "think", acceptance: "insight delivered" }];
  assert.equal(coherenceFailures(uncheckable as any).length, 0);
});

test("the vocabulary law — a check kind the floor cannot execute is incoherence, named with the lawful kinds", async () => {
  const { coherenceFailures } = await import("../src/kernel/executive.ts");
  // earned live: gpt-oss planned "artifact_exists" — a kind the floor has never
  // heard — and the db constraint crashed materialization wholesale. invented
  // kinds are plan incoherence: they belong in the correction loop, never the db
  const invented = [
    { title: "scan", acceptance: "write out.txt with results", checks: [{ kind: "artifact_exists", spec: { path: "out.txt" } }] },
  ];
  const failures = coherenceFailures(invented as any);
  assert.equal(failures.length, 1, "the invented kind is named as incoherence");
  assert.match(failures[0], /artifact_exists/);
  assert.match(failures[0], /file_exists/, "the refusal names the lawful vocabulary so correction can speak it");
  // every lawful kind passes coherence
  const lawful = [
    { title: "t", acceptance: "write out.txt", checks: [
      { kind: "file_exists", spec: { path: "out.txt" } },
      { kind: "command", spec: { command: "echo ok" } },
      { kind: "http", spec: { url: "http://127.0.0.1/x" } },
      { kind: "file_contains", spec: { path: "out.txt", text: "x" } },
      { kind: "file_sha256", spec: { path: "out.txt", sha256: "00" } },
      { kind: "peer_review", spec: {} },
      { kind: "person", spec: {} },
    ] },
  ];
  assert.equal(coherenceFailures(lawful as any).length, 0, "the whole lawful vocabulary passes");
});

test("the workforce law — an assignee who does not exist is incoherence, named with the real roster", async () => {
  const { coherenceFailures } = await import("../src/kernel/executive.ts");
  // earned live: the production executive planned film-line-executor and
  // cinema-line-executor — workers who exist nowhere in the entity registry.
  // a plan that assigns to phantoms dooms its tasks to fallback roulette
  const phantom = [
    { title: "scan", acceptance: "write out.txt with results", assignee: "film-line-executor", checks: [{ kind: "file_exists", spec: { path: "out.txt" } }] },
  ];
  const roster = ["production-operations-lead", "media-lead"];
  const failures = coherenceFailures(phantom as any, roster);
  assert.equal(failures.length, 1, "the phantom assignee is named");
  assert.match(failures[0], /film-line-executor/);
  assert.match(failures[0], /production-operations-lead/, "the refusal names the real roster so correction can assign honestly");
  // real assignees pass; omitted assignees pass (measured fit decides)
  const real = [
    { title: "scan", acceptance: "write out.txt", assignee: "media-lead", checks: [{ kind: "file_exists", spec: { path: "out.txt" } }] },
    { title: "scan2", acceptance: "write out.txt", checks: [{ kind: "file_exists", spec: { path: "out.txt" } }] },
  ];
  assert.equal(coherenceFailures(real as any, roster).length, 0, "the real roster and omitted assignees pass");
  // backward compatibility: no roster given, no workforce validation
  assert.equal(coherenceFailures(phantom as any).length, 0, "without a roster the law does not fire");
});

test("incoherent plans get ONE correction pass with the incoherence named — never silent acceptance", async () => {
  const divId = createDivision("coherence-correction", "test correction", "exec-coh");
  let calls = 0;
  const incoherentThenCoherent = async () => {
    calls++;
    if (calls === 1) {
      return { reply: JSON.stringify([{ title: "t", acceptance: "do the thing", checks: [{ kind: "file_exists", spec: { path: "out.txt" } }] }]), steps: 1 };
    }
    return { reply: JSON.stringify([{ title: "t", acceptance: "write out.txt with the thing", checks: [{ kind: "file_exists", spec: { path: "out.txt" } }] }]), steps: 1 };
  };
  const result = await runExecutiveCycle(divId, incoherentThenCoherent as any);
  assert.equal(result.outcome, "draft_created", "the corrected plan becomes a draft");
  assert.equal(calls, 2, "exactly one correction pass — bounded, never a loop");
});

test("a plan incoherent even after correction REFUSES — better no mission than doomed workers", async () => {
  const divId = createDivision("coherence-refusal", "test refusal", "exec-ref");
  const alwaysIncoherent = async () => ({
    reply: JSON.stringify([{ title: "t", acceptance: "vague vibes", checks: [{ kind: "file_exists", spec: { path: "secret.txt" } }] }]),
    steps: 1,
  });
  const result = await runExecutiveCycle(divId, alwaysIncoherent as any);
  assert.equal(result.outcome, "plan_refused");
  assert.match(result.reason, /incoherent/);
  assert.match(result.reason, /secret\.txt/, "the refusal names the trap");
  assert.equal(result.taskIds.length, 0, "nothing is created");
});

test("ONLY THE PERSON CANCELS — a mission's death is as sovereign as its birth", async () => {
  const { cancelMission } = await import("../src/kernel/executive.ts");
  const missionId = createMission({ title: "doomed plan", goal: "g", createdBy: "exec-1" });
  const byExec = cancelMission(missionId, "exec-1", "the planner regrets");
  assert.equal(byExec.ok, false, "the executive cannot cancel its own plan — regret is not authority");
  assert.match(byExec.reason, /only the person/);
  const byPerson = cancelMission(missionId, "person", "superseded by the campaign");
  assert.equal(byPerson.ok, true, "the person discards");
  assert.equal(getMission(missionId).status, "cancelled");
  assert.equal(cancelMission(missionId, "person").ok, false, "cancellation is once — the dead stay dead");
  // a cancelled mission's tasks never flow: cancellation precedes activation or it is nothing
  const second = createMission({ title: "cancelled before birth", goal: "g", createdBy: "exec-1" });
  cancelMission(second, "person", "never wanted");
  const lateActivation = activateMission(second, "person");
  assert.equal(lateActivation.ok, false, "a cancelled mission cannot activate — the door closes both ways");
});
