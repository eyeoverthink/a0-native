// trust law tests — trust is a measurement, scorecards are re-derived,
// only the person grants, revocation is instant, no tier overrides the floor.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-trust-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, getTask, promoteIfReady, claimTask, submitReview, addCheck, runCheck, evaluateVerification, attachEvidence, factoryDb } from "../src/kernel/factory.ts";
import { scanDrift } from "../src/kernel/drift.ts";
import { scorecard, eligibility, grant, revoke, currentLevel, proposeTrust, decideProposal, effectiveTier, levelToTier } from "../src/kernel/trust.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-trust-work-"));

// helper: run a task to verified for a worker in a class, first-try clean
function verifyTaskFor(worker: string, taskClass: string, n: number) {
  writeFileSync(join(WORK, `out-${n}.txt`), `output ${n}`);
  const task = createTask({ title: `${taskClass} task ${n}`, acceptance: "done", createdBy: "person", taskClass });
  addCheck(task.id, { kind: "file_exists", spec: { path: `out-${n}.txt` }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, worker);
  submitReview(task.id, worker);
  const db = factoryDb();
  const check = db.prepare("SELECT id FROM outcome_checks WHERE task_id = ?").get(task.id) as any;
  runCheck(check.id, WORK);
  evaluateVerification(task.id);
  return task.id;
}

test("unknown workers start at observe — fail closed, always", () => {
  assert.equal(currentLevel("nobody", "general"), "observe");
  assert.equal(effectiveTier("nobody", "general"), "ask", "observe means every change cards");
});

test("the scorecard is computed fresh — measurement, not configuration", () => {
  verifyTaskFor("worker-measured", "reports", 1);
  verifyTaskFor("worker-measured", "reports", 2);
  const sc = scorecard("worker-measured", "reports");
  assert.equal(sc.verified, 2);
  assert.equal(sc.firstTryRate, 1, "clean first-tries");
  const empty = scorecard("worker-nothing", "reports");
  assert.equal(empty.firstTryRate, null, "n=0 is null, never a fake number");
});

test("eligibility re-derives: sandbox needs 3 verified, act needs 5 + 70% + zero false-success", () => {
  const w = "worker-climbing";
  assert.equal(eligibility(w, "code").sandbox, false, "no evidence yet");
  verifyTaskFor(w, "code", 1);
  verifyTaskFor(w, "code", 2);
  verifyTaskFor(w, "code", 3);
  assert.equal(eligibility(w, "code").sandbox, true, "3 verified earned sandbox");
  assert.equal(eligibility(w, "code").act, false, "but not act yet");
  verifyTaskFor(w, "code", 4);
  verifyTaskFor(w, "code", 5);
  assert.equal(eligibility(w, "code").act, true, "5 clean verified earned act eligibility");
});

test("ONLY THE PERSON GRANTS — the workforce never promotes itself", () => {
  const w = "worker-selfpromote";
  verifyTaskFor(w, "x", 1);
  verifyTaskFor(w, "x", 2);
  verifyTaskFor(w, "x", 3);
  const refused = grant(w, "x", "sandbox", "worker-selfpromote");
  assert.equal(refused.ok, false, "a worker granting itself is refused");
  assert.match(refused.reason, /only the person/);
});

test("granting re-verifies eligibility AT GRANT TIME — stale evidence is nothing", () => {
  const w = "worker-ineligible";
  const result = grant(w, "code", "act", "person");
  assert.equal(result.ok, false, "ineligible is refused even when the person asks — the evidence law binds everyone");
  assert.match(result.reason, /not eligible/);
});

test("the level is a ceiling mapped to tiers: observe=ask, sandbox=project_auto, act=full_agency", () => {
  assert.equal(levelToTier("observe"), "ask");
  assert.equal(levelToTier("sandbox"), "project_auto");
  assert.equal(levelToTier("act"), "full_agency");
});

test("false-success disqualifies act — drift-discovered errors are the harshest signal", () => {
  const w = "worker-falsesuccess";
  const ids = [1, 2, 3, 4, 5].map((n) => verifyTaskFor(w, "fragile", n));
  assert.equal(eligibility(w, "fragile").act, true, "eligible before drift");
  // the world moves under one verified task — evidence drift
  attachEvidence(ids[0], { kind: "file", label: "output", path: join(WORK, "out-1.txt"), capturedBy: "kwant" });
  writeFileSync(join(WORK, "out-1.txt"), "TAMPERED AFTER VERIFICATION");
  scanDrift();
  const elig = eligibility(w, "fragile");
  assert.equal(elig.act, false, "false-success discovered — act is off the table");
  const sc = scorecard(w, "fragile");
  assert.equal(sc.falseSuccess, 1, "measured from the floor's own rows");
});

test("revocation is instant — effective immediately, no reason needed", () => {
  const w = "worker-revocable";
  [1, 2, 3].forEach((n) => verifyTaskFor(w, "ops", n));
  grant(w, "ops", "sandbox", "person");
  assert.equal(currentLevel(w, "ops"), "sandbox");
  assert.ok(revoke(w, "ops", "misuse observed"), "the person revokes");
  assert.equal(currentLevel(w, "ops"), "observe", "instantly back to observe — the very next claim feels it");
});

test("proposals: a worker may ask, the person decides, eligibility re-verified", () => {
  const w = "worker-proposing";
  const proposal = proposeTrust(w, "docs", "act", "I have been reliable");
  assert.equal(proposal.status, "pending");
  // granting through the proposal fails — the worker has NO evidence
  const declined = decideProposal(proposal.id, "grant");
  assert.equal(declined.ok, false, "even a person-approved grant fails without evidence — re-verified NOW");
  // build evidence, propose again, grant succeeds
  [1, 2, 3, 4, 5].forEach((n) => verifyTaskFor(w, "docs", n));
  const p2 = proposeTrust(w, "docs", "act", "now with evidence");
  const granted = decideProposal(p2.id, "grant");
  assert.equal(granted.ok, true, "evidence-backed proposal grants");
  assert.equal(currentLevel(w, "docs"), "act");
});

test("trust history never deletes — revocation yes, erasure no", () => {
  const w = "worker-history";
  [1, 2, 3].forEach((n) => verifyTaskFor(w, "h", n));
  grant(w, "h", "sandbox", "person");
  revoke(w, "h");
  const db = factoryDb();
  assert.throws(() => {
    db.prepare("DELETE FROM trust_grants WHERE worker = ?").run(w);
  }, /never deletes/, "the trigger refuses erasure");
  // the history is still there — both the grant and its revocation
  const rows = db.prepare("SELECT * FROM trust_grants WHERE worker = ?").all(w) as any[];
  assert.equal(rows.length, 1);
  assert.ok(rows[0].revoked_at, "the revocation is recorded, not erased");
});
