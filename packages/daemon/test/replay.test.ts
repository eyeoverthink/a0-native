// replay law tests — the foundry's dry-run machinery. evidence, never a gate.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-replay-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { replaySkillDraft, replayExample, materializeCheckpoint } from "../src/kernel/replay.ts";
import { createTask, addCheck, promoteIfReady, claimTask, submitReview, runCheck, evaluateVerification, factoryDb } from "../src/kernel/factory.ts";
import { checkpointBefore, checkpointAfter } from "../src/kernel/checkpoints.ts";
import { proposeSkill } from "../src/kernel/skills.ts";

function verifiedExampleTask(worker: string, cls: string, workspace: string, outfile: string): string {
  writeFileSync(join(workspace, outfile), "product");
  const task = createTask({ title: `example work in ${cls}`, acceptance: `${outfile} exists`, createdBy: "person", taskClass: cls });
  addCheck(task.id, { kind: "file_exists", spec: { path: outfile }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, worker);
  submitReview(task.id, worker);
  const check = factoryDb().prepare("SELECT id FROM outcome_checks WHERE task_id = ?").get(task.id) as any;
  runCheck(check.id, workspace);
  evaluateVerification(task.id);
  return task.id;
}

function draftWithEvidence(evidenceIds: string[], cls: string): string {
  // unique proposer per class — the flood cap is real machinery, not a test inconvenience
  const p = proposeSkill({ name: `replay-test-${cls}`, description: "test", body: "1. write the output file\n2. done", proposedBy: `worker-${cls}`, evidenceTaskId: evidenceIds[0] });
  assert.ok(p.id, `proposal must succeed: ${p.error || "no error"}`);
  factoryDb().prepare("UPDATE skills SET meta = ? WHERE id = ?").run(JSON.stringify({ taskClass: cls, evidenceIds }), p.id);
  return p.id;
}

test("a faithful procedure passes its replay — the original judgment re-applied", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-replay-ws-"));
  const exampleId = verifiedExampleTask("worker-x", "cls-pass", ws, "out.txt");
  const skillId = draftWithEvidence([exampleId], "cls-pass");
  // the mock worker follows the procedure: writes out.txt into whatever workspace it gets
  const executor = async (_prompt: string, workspace: string) => {
    writeFileSync(join(workspace, "out.txt"), "replayed product");
    return { reply: "done", steps: 1, tokensUsed: 100 };
  };
  const report = await replaySkillDraft(skillId, executor as any);
  assert.equal(report.examples.length, 1);
  assert.equal(report.examples[0].verdict, "passed", "the procedure reproduces the verified outcome");
  assert.match(report.summary, /evidence, not a gate/);
});

test("an unfaithful procedure fails honestly — no inflation", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-replay-ws-"));
  const exampleId = verifiedExampleTask("worker-x", "cls-fail", ws, "needed.txt");
  const skillId = draftWithEvidence([exampleId], "cls-fail");
  const executor = async (_p: string, workspace: string) => {
    writeFileSync(join(workspace, "wrong-file.txt"), "the procedure does the wrong thing");
    return { reply: "done", steps: 1, tokensUsed: 100 };
  };
  const report = await replaySkillDraft(skillId, executor as any);
  assert.equal(report.examples[0].verdict, "failed", "the dry run catches the procedure that doesn't work");
});

test("command checks are not_replayable — never passed, never failed, honestly out of reach", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-replay-ws-"));
  writeFileSync(join(ws, "x.txt"), "x");
  const task = createTask({ title: "cmd-checked work", acceptance: "done", createdBy: "person", taskClass: "cls-cmd" });
  addCheck(task.id, { kind: "command", spec: { run: "exit 0" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, "worker-x");
  submitReview(task.id, "worker-x");
  const exampleId = task.id;
  const skillId = draftWithEvidence([exampleId], "cls-cmd");
  const executor = async () => ({ reply: "done", steps: 1, tokensUsed: 50 });
  const report = await replaySkillDraft(skillId, executor as any);
  assert.equal(report.examples[0].verdict, "not_checked", "a command-only task has nothing a dry run can judge");
  assert.equal(report.examples[0].checks[0].status, "not_replayable", "command checks are honestly out of reach — never faked");
});

test("SCRATCH ISOLATION: the real workspace is never touched by the replay", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-replay-ws-"));
  const exampleId = verifiedExampleTask("worker-x", "cls-iso", ws, "precious.txt");
  const skillId = draftWithEvidence([exampleId], "cls-iso");
  const executor = async (_p: string, workspace: string) => {
    // the executor writes into the workspace it's GIVEN — the test asserts that's never the real one
    writeFileSync(join(workspace, "precious.txt"), "overwritten by replay!");
    return { reply: "done", steps: 1, tokensUsed: 50 };
  };
  const before = (await import("node:fs")).readFileSync(join(ws, "precious.txt"), "utf8");
  await replaySkillDraft(skillId, executor as any);
  const after = (await import("node:fs")).readFileSync(join(ws, "precious.txt"), "utf8");
  assert.equal(before, after, "the real workspace is untouched — dry runs happen in scratch, always");
});

test("checkpoint materialization: the replay starts from the world the task started from", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-replay-ws-"));
  writeFileSync(join(ws, "input-data.txt"), "the original input");
  const task = createTask({ title: "checkpointed work", acceptance: "done", createdBy: "person", taskClass: "cls-mat" });
  const before = checkpointBefore(task.id, ws);
  writeFileSync(join(ws, "out.txt"), "product");
  checkpointAfter(before.checkpointId);
  const scratch = mkdtempSync(join(tmpdir(), "a0-mat-scratch-"));
  const result = materializeCheckpoint(task.id, scratch);
  assert.equal(result.materialized, true);
  assert.ok(result.files >= 1, "the before-state files materialize");
  assert.ok(existsSync(join(scratch, "input-data.txt")), "the original input is there");
  assert.equal(existsSync(join(scratch, "out.txt")), false, "the task's own output is NOT there — before-state means before");
});

test("REPLAY IS EVIDENCE, NOT A GATE — the draft's status never changes", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-replay-ws-"));
  const exampleId = verifiedExampleTask("worker-x", "cls-gate", ws, "out.txt");
  const skillId = draftWithEvidence([exampleId], "cls-gate");
  const executor = async (_p: string, workspace: string) => {
    writeFileSync(join(workspace, "out.txt"), "x");
    return { reply: "done", steps: 1, tokensUsed: 50 };
  };
  await replaySkillDraft(skillId, executor as any);
  const skill = factoryDb().prepare("SELECT status FROM skills WHERE id = ?").get(skillId) as any;
  assert.equal(skill.status, "pending", "a passed replay does NOT enable — the person decides, always");
  // and the report is ledgered as evidence
  const events = factoryDb().prepare("SELECT * FROM foundry_events WHERE kind = 'replayed'").all();
  assert.ok(events.length >= 1, "the replay report is evidence in the record");
});

test("the scratch folder is deleted after — dry runs leave nothing behind", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-replay-ws-"));
  const exampleId = verifiedExampleTask("worker-x", "cls-clean", ws, "out.txt");
  let scratchSeen = "";
  const executor = async (_p: string, workspace: string) => {
    scratchSeen = workspace;
    writeFileSync(join(workspace, "out.txt"), "x");
    return { reply: "done", steps: 1, tokensUsed: 50 };
  };
  await replayExample("body", exampleId, executor as any);
  assert.ok(scratchSeen, "the executor ran in some scratch");
  assert.equal(existsSync(scratchSeen), false, "the scratch is gone — nothing left behind");
});

test("a draft without evidence honestly reports nothing-to-test", async () => {
  const p = proposeSkill({ name: "no-evidence-draft", description: "test", body: "x", proposedBy: "worker-y" });
  const executor = async () => ({ reply: "done", steps: 1, tokensUsed: 10 });
  const report = await replaySkillDraft(p.id, executor as any);
  assert.equal(report.examples.length, 0);
  assert.match(report.summary, /no evidence tasks/, "honest: nothing cited, nothing tested");
});

test("replay is for pending drafts only — decided skills are not re-tested into confusion", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-replay-ws-"));
  const exampleId = verifiedExampleTask("worker-x", "cls-decided", ws, "out.txt");
  const skillId = draftWithEvidence([exampleId], "cls-decided");
  factoryDb().prepare("UPDATE skills SET status = 'enabled' WHERE id = ?").run(skillId);
  const executor = async () => ({ reply: "done", steps: 1, tokensUsed: 10 });
  await assert.rejects(() => replaySkillDraft(skillId, executor as any), /pending drafts/);
});
