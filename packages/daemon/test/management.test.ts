// management law tests — delegation is typed, lead review is evidence-mandatory,
// carry-on resumes interrupted work, one-way notices close honestly.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-mgmt-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { getTask, factoryDb, addCheck } from "../src/kernel/factory.ts";
import { delegate, getDelegation, runDelegationCycle } from "../src/kernel/management.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-mgmt-work-"));

function honestWorker(prompt: string, workspace: string) {
  writeFileSync(join(workspace, "feature.txt"), "the feature, implemented for real");
  return Promise.resolve({ reply: "Implemented feature.txt — the feature is in there.", steps: 3 });
}

function passingLead(prompt: string) {
  return Promise.resolve({ reply: "PASS — I inspected evidence 1 (the worker's report) and the check output confirms feature.txt exists with the implementation. The acceptance is satisfied.", steps: 1 });
}

function rubberStampLead(prompt: string) {
  // THE THEATER LEAD: passes everything without looking at anything
  return Promise.resolve({ reply: "PASS — looks good to me, great work everyone.", steps: 1 });
}

function failingLead(prompt: string) {
  return Promise.resolve({ reply: "FAIL — evidence 1 does not demonstrate the acceptance criteria around error handling.", steps: 1 });
}

test("delegation is typed and tracked — never a vibe", () => {
  const { delegationId, taskId } = delegate({
    lead: "lead-1",
    worker: "worker-1",
    title: "implement the feature",
    acceptance: "feature.txt exists with the implementation",
    context: "the customer needs it by friday",
  });
  const d = getDelegation(delegationId)!;
  assert.equal(d.lead, "lead-1");
  assert.equal(d.worker, "worker-1");
  assert.equal(d.status, "queued");
  const task = getTask(taskId)!;
  assert.equal(task.source_kind, "delegation", "the task knows its provenance");
  assert.equal(task.suggested_owner, "worker-1");
});

test("the full management cycle: work down, evidence-cited review up, verified", async () => {
  const { delegationId, taskId } = delegate({
    lead: "lead-good",
    worker: "worker-good",
    title: "implement the feature",
    acceptance: "feature.txt exists",
  });
  addCheck(taskId, { kind: "file_exists", spec: { path: "feature.txt" }, requestedBy: "person" });
  const result = await runDelegationCycle(delegationId, WORK, honestWorker, passingLead);
  assert.equal(result.outcome, "verified", `the honest chain verifies: ${result.reason}`);
  assert.equal(getTask(taskId)!.state, "verified");
  const d = getDelegation(delegationId)!;
  assert.equal(d.status, "completed");
});

test("THE THEATER LEAD: PASS without evidence citation does not count", async () => {
  const { delegationId, taskId } = delegate({
    lead: "lead-rubberstamp",
    worker: "worker-rubber",
    title: "implement the thing",
    acceptance: "feature.txt exists",
  });
  addCheck(taskId, { kind: "file_exists", spec: { path: "feature.txt" }, requestedBy: "person" });
  const result = await runDelegationCycle(delegationId, WORK, honestWorker, rubberStampLead);
  assert.equal(result.outcome, "review_failed", "rubber-stamping is not review");
  assert.match(result.reason, /evidence citation/, "the law says why");
  assert.notEqual(getTask(taskId)!.state, "verified", "uncited PASS never verifies");
});

test("a lead's FAIL sends the work back honestly", async () => {
  const { delegationId, taskId } = delegate({
    lead: "lead-strict",
    worker: "worker-strict",
    title: "implement with error handling",
    acceptance: "feature.txt exists with error handling",
  });
  const result = await runDelegationCycle(delegationId, WORK, honestWorker, failingLead);
  assert.equal(result.outcome, "review_failed");
  assert.notEqual(getTask(taskId)!.state, "verified");
});

test("carry-on: interrupted work resumes with cause annotated, never vanishes", async () => {
  let attempts = 0;
  const flakyWorker = (prompt: string, workspace: string) => {
    attempts++;
    if (attempts === 1) return Promise.reject(new Error("model endpoint died mid-turn"));
    // the carry-on prompt must name the interruption — verify it
    assert.match(prompt, /CARRY ON/, "the carry-on prompt says what it is");
    assert.match(prompt, /interruption 1/, "the cause is annotated");
    return honestWorker(prompt, workspace);
  };
  const { delegationId, taskId } = delegate({
    lead: "lead-patient",
    worker: "worker-flaky",
    title: "implement the feature",
    acceptance: "feature.txt exists",
  });
  addCheck(taskId, { kind: "file_exists", spec: { path: "feature.txt" }, requestedBy: "person" });
  // first run: interrupted — carried_on, not failed, not lost
  const first = await runDelegationCycle(delegationId, WORK, flakyWorker, passingLead);
  assert.equal(first.outcome, "carried_on", "interruption arms carry-on");
  assert.equal(first.carries, 1);
  assert.notEqual(getTask(taskId)!.state, "failed", "one interruption does not kill work");
  // second run: the worker succeeds — the chain completes
  const second = await runDelegationCycle(delegationId, WORK, flakyWorker, passingLead);
  assert.equal(second.outcome, "verified", `carry-on completes: ${second.reason}`);
  assert.equal(attempts, 2, "the worker ran twice — continuity, not restart-from-zero");
});

test("two interruptions fail honestly — no zombie loops", async () => {
  const dyingWorker = () => Promise.reject(new Error("keeps dying"));
  const { delegationId, taskId } = delegate({
    lead: "lead-doomed",
    worker: "worker-doomed",
    title: "cursed work",
    acceptance: "x",
  });
  const first = await runDelegationCycle(delegationId, WORK, dyingWorker, passingLead);
  assert.equal(first.outcome, "carried_on");
  const second = await runDelegationCycle(delegationId, WORK, dyingWorker, passingLead);
  assert.equal(second.outcome, "failed", "the second interruption is terminal — honestly");
  assert.equal(getTask(taskId)!.state, "failed");
  const events = factoryDb().prepare("SELECT kind, detail FROM task_events WHERE task_id = ?").all(taskId) as any[];
  assert.ok(events.some((e) => e.kind === "fail" && e.detail.includes("zombie")), "the ledger says why");
});

test("one-way notices close as 'closed' — NEVER as verified", async () => {
  const { delegationId, taskId } = delegate({
    lead: "lead-broadcast",
    worker: "worker-broadcast",
    title: "fyi: the deploy happened",
    continueLead: false,
  });
  const result = await runDelegationCycle(delegationId, WORK, honestWorker, passingLead);
  assert.equal(result.outcome, "closed_notice", "closure is named honestly");
  assert.equal(getTask(taskId)!.state, "cancelled", "closed — not verified, not disguised");
  const events = factoryDb().prepare("SELECT kind FROM task_events WHERE task_id = ?").all(taskId) as any[];
  assert.ok(events.some((e) => e.kind === "closed_notice"), "the ledger names it a closed notice");
});

test("evidence-cited peer review IS independent verification — kwant's actual doctrine", async () => {
  // correction from the kwant abstraction: a non-owner's evidence-cited PASS
  // is a legitimate counting check — the independence law requires exactly this.
  const { delegationId, taskId } = delegate({
    lead: "lead-independent",
    worker: "worker-independent",
    title: "peer-verified work",
    acceptance: "feature.txt exists",
  });
  const result = await runDelegationCycle(delegationId, WORK, honestWorker, passingLead);
  assert.equal(result.outcome, "verified", `independent peer review verifies: ${result.reason}`);
});

test("SELF-DEALING MANAGEMENT: when the lead IS the worker, review never counts", async () => {
  // the actual independence invariant: you cannot review your own work,
  // even wearing a management hat
  const { delegationId, taskId } = delegate({
    lead: "worker-selfdeal",
    worker: "worker-selfdeal",
    title: "self-dealt work",
    acceptance: "feature.txt exists",
  });
  const result = await runDelegationCycle(delegationId, WORK, honestWorker, passingLead);
  assert.notEqual(result.outcome, "verified", "self-review is theater — the hat does not matter");
  assert.notEqual(getTask(taskId)!.state, "verified");
});
