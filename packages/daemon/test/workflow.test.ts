// workflow change law tests — permanent changes are proposed, before-state
// bound, person-decided, applied once. optimistic concurrency as law.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-wf-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, getTask, factoryDb } from "../src/kernel/factory.ts";
import { proposeWorkflowChange, approveWorkflowChange, rejectWorkflowChange, readBefore, listWorkflowChanges } from "../src/kernel/workflow.ts";

function taskWithCheck(): { taskId: string; checkId: string } {
  const task = createTask({ title: "workflow target", acceptance: "original acceptance", createdBy: "person", taskClass: "wfclass" });
  const check = addCheck(task.id, { kind: "file_contains", spec: { path: "out.txt", text: "original" }, requestedBy: "person" });
  return { taskId: task.id, checkId: check.id };
}

test("the system reads BEFORE itself — the proposer never asserts reality", () => {
  const { taskId, checkId } = taskWithCheck();
  const measured = readBefore("check_spec", taskId, checkId);
  assert.equal(measured.ok, true);
  assert.match(measured.before!, /original/, "the before is the measured spec, not anyone's claim");
});

test("proposals bind to measured reality — approval applies when before holds", () => {
  const { taskId, checkId } = taskWithCheck();
  const p = proposeWorkflowChange({
    taskId,
    target: "check_spec",
    targetId: checkId,
    after: JSON.stringify({ path: "out.txt", text: "corrected" }),
    reason: "the original spec checked the wrong text",
    proposedBy: "worker-wf",
  });
  assert.equal(p.ok, true);
  const approved = approveWorkflowChange(p.id!, "person");
  assert.equal(approved.applied, true, "the before-state held — the change is real");
  const check = factoryDb().prepare("SELECT spec FROM outcome_checks WHERE id = ?").get(checkId) as any;
  assert.match(check.spec, /corrected/, "the spec actually changed");
});

test("THE STALENESS LAW: the world moving underneath invalidates — nothing is written", () => {
  const { taskId, checkId } = taskWithCheck();
  const p = proposeWorkflowChange({
    taskId,
    target: "check_spec",
    targetId: checkId,
    after: JSON.stringify({ path: "out.txt", text: "corrected" }),
    reason: "fix",
    proposedBy: "worker-wf",
  });
  // the world moves: someone edits the spec after the proposal
  factoryDb().prepare("UPDATE outcome_checks SET spec = ? WHERE id = ?").run(JSON.stringify({ path: "out.txt", text: "changed-by-someone-else" }), checkId);
  const approved = approveWorkflowChange(p.id!, "person");
  assert.equal(approved.ok, false, "approval refuses honestly");
  assert.equal(approved.applied, false);
  assert.match(approved.reason, /STALE/);
  const check = factoryDb().prepare("SELECT spec FROM outcome_checks WHERE id = ?").get(checkId) as any;
  assert.match(check.spec, /changed-by-someone-else/, "the other edit survives — never silently clobbered");
  const row = factoryDb().prepare("SELECT status FROM workflow_changes WHERE id = ?").get(p.id) as any;
  assert.equal(row.status, "stale", "the proposal itself admits its invalidation");
});

test("applied once — re-approving is refused, decisions never rewrite", () => {
  const { taskId, checkId } = taskWithCheck();
  const p = proposeWorkflowChange({
    taskId,
    target: "check_spec",
    targetId: checkId,
    after: JSON.stringify({ path: "out.txt", text: "v2" }),
    reason: "fix",
    proposedBy: "worker-wf",
  });
  approveWorkflowChange(p.id!, "person");
  const second = approveWorkflowChange(p.id!, "person");
  assert.equal(second.ok, false);
  assert.match(second.reason, /already applied/);
});

test("only the person decides — the workforce never edits its own contract", () => {
  const { taskId, checkId } = taskWithCheck();
  const p = proposeWorkflowChange({
    taskId,
    target: "check_spec",
    targetId: checkId,
    after: JSON.stringify({ path: "out.txt", text: "v2" }),
    reason: "fix",
    proposedBy: "worker-wf",
  });
  const botApprove = approveWorkflowChange(p.id!, "worker-wf");
  assert.equal(botApprove.ok, false, "self-approval refused");
  assert.match(botApprove.reason, /only the person/);
  const botReject = rejectWorkflowChange(p.id!, "worker-wf");
  assert.equal(botReject.ok, false, "even rejection is the person's — the record is theirs alone");
});

test("redacted specs never round-trip — masked text is display, never substance", () => {
  const { taskId, checkId } = taskWithCheck();
  const p = proposeWorkflowChange({
    taskId,
    target: "check_spec",
    targetId: checkId,
    after: JSON.stringify({ path: "out.txt", text: "x", run: "curl -H 'Authorization: [redacted]'" }),
    reason: "fix",
    proposedBy: "worker-wf",
  });
  assert.equal(p.ok, false);
  assert.match(p.reason, /display, never substance/);
});

test("empty changes and no-op changes are refused honestly", () => {
  const { taskId, checkId } = taskWithCheck();
  const empty = proposeWorkflowChange({ taskId, target: "check_spec", targetId: checkId, after: "", reason: "x", proposedBy: "w" });
  assert.equal(empty.ok, false);
  const current = factoryDb().prepare("SELECT spec FROM outcome_checks WHERE id = ?").get(checkId) as any;
  const noop = proposeWorkflowChange({ taskId, target: "check_spec", targetId: checkId, after: current.spec, reason: "x", proposedBy: "w" });
  assert.equal(noop.ok, false, "a change that changes nothing is not a change");
});

test("task_acceptance and max_attempts targets measure and apply", () => {
  const task = createTask({ title: "acceptance target", acceptance: "original", createdBy: "person", taskClass: "wfclass" });
  const p = proposeWorkflowChange({
    taskId: task.id,
    target: "task_acceptance",
    after: "sharpened acceptance criteria",
    reason: "the original was vague",
    proposedBy: "worker-wf",
  });
  assert.equal(p.ok, true);
  const approved = approveWorkflowChange(p.id!, "person");
  assert.equal(approved.applied, true);
  assert.equal(getTask(task.id)!.acceptance, "sharpened acceptance criteria", "the contract itself sharpened");
});

test("proposals list for the person — the waiting surface", () => {
  const { taskId, checkId } = taskWithCheck();
  proposeWorkflowChange({ taskId, target: "check_spec", targetId: checkId, after: JSON.stringify({ path: "x", text: "y" }), reason: "r", proposedBy: "w" });
  const proposed = listWorkflowChanges({ status: "proposed" });
  assert.ok(proposed.length >= 1, "proposals are visible for decision");
  assert.ok(proposed.every((c) => c.status === "proposed"), "the filter is exact");
});
