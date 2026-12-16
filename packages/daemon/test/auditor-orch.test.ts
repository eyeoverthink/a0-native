// audit orchestration law tests — scrutiny follows measurement, challenges
// parse strictly, malformed replies never become passes.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-orch-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, promoteIfReady, claimTask, submitReview, attachEvidence, runCheck, evaluateVerification, factoryDb } from "../src/kernel/factory.ts";

import { shouldAudit, autoAudit, parseChallengeReply, auditView } from "../src/kernel/auditor.ts";
import { grant } from "../src/kernel/trust.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-orch-work-"));

// trust is earned measurement — a worker verifies its way up honestly
function earnTrust(worker: string, taskClass: string, n = 3): void {
  for (let i = 0; i < n; i++) {
    writeFileSync(join(WORK, `${worker}-${taskClass}-${i}.out`), "x");
    const t = createTask({ title: `earn ${i}`, acceptance: "done", createdBy: "person", taskClass });
    addCheck(t.id, { kind: "file_exists", spec: { path: `${worker}-${taskClass}-${i}.out` }, requestedBy: "person" });
    promoteIfReady(t.id);
    claimTask(t.id, worker);
    submitReview(t.id, worker);
    const check = factoryDb().prepare("SELECT id FROM outcome_checks WHERE task_id = ?").get(t.id) as any;
    runCheck(check.id, WORK);
    evaluateVerification(t.id);
  }
  const g = grant(worker, taskClass, "sandbox", "person");
  assert.equal(g.ok, true, `earned sandbox honestly: ${g.reason}`);
}

function reviewableTask(owner: string, priority = 1, taskClass = "orchclass"): string {
  writeFileSync(join(WORK, "w.out"), "product");
  const task = createTask({ title: "orch test task", acceptance: "done", createdBy: "person", taskClass, priority });
  addCheck(task.id, { kind: "file_exists", spec: { path: "w.out" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, owner);
  attachEvidence(task.id, { kind: "note", label: "work report by " + owner, text: "I did the work and here is how", capturedBy: owner });
  submitReview(task.id, owner);
  return task.id;
}

test("scrutiny follows measurement: observe-tier owners earn audits, proven workers don't", () => {
  const lowConfidence = reviewableTask("observe-worker", 1, "unproven-class");
  const verdict = shouldAudit(lowConfidence);
  assert.equal(verdict.audit, true, "observe-tier earns adversarial review");
  assert.match(verdict.reason, /observe-tier/);
});

test("high-priority work earns audits regardless of trust", () => {
  // isolate the impact path with EARNED trust
  earnTrust("impact-proven", "impact-class");
  const highImpact = reviewableTask("impact-proven", 3, "impact-class");
  const verdict = shouldAudit(highImpact);
  assert.equal(verdict.audit, true, "priority 3 is high-impact even with measured trust");
  assert.match(verdict.reason, /high-impact/);
});

test("parseChallengeReply: strict parsing, honest categories", () => {
  assert.equal(parseChallengeReply("NO RISKS FOUND"), "none");
  assert.equal(parseChallengeReply("I looked and everything seems fine honestly"), "malformed", "prose is not a challenge");
  const parsed = parseChallengeReply("RISK: the empty case is unhandled | EVIDENCE: read product.out fully, nothing handles empty | IDS: ev-123");
  assert.ok(Array.isArray(parsed), "structured lines parse");
  assert.equal((parsed as any[])[0].risk, "the empty case is unhandled");
  assert.deepEqual((parsed as any[])[0].evidenceIds, ["ev-123"]);
  const noIds = parseChallengeReply("RISK: thin error handling | EVIDENCE: read it all | IDS: none");
  assert.equal((noIds as any[])[0].evidenceIds, undefined, "'none' ids means no citation, not a fake citation");
});

test("the full orchestration: low-confidence work gets challenged, risks land evidence-mandatory", async () => {
  const taskId = reviewableTask("orch-observe-worker", 1, "fresh-class");
  // a challenger model that finds a real risk with evidence
  const executor = async () => "RISK: the output may be empty in edge cases | EVIDENCE: read the work report and the product — no edge case handling anywhere | IDS: none";
  const result = await autoAudit(taskId, "challenger-bot", executor);
  assert.equal(result.audited, true);
  assert.equal(result.risksRaised, 1, "the risk landed");
  const view = auditView(result.auditId!)!;
  assert.equal(view.unresolved, 1, "listed unresolved for the person");
});

test("malformed challenges never become passes — honest about the failure", async () => {
  const taskId = reviewableTask("orch-worker-2", 1, "fresh-class-2");
  const executor = async () => "well I dunno looks fine to me";
  const result = await autoAudit(taskId, "challenger-bot", executor);
  assert.equal(result.audited, true, "the audit happened — the challenge was just malformed");
  assert.match(result.reason, /malformed/, "honest: malformed, NOT silence, NOT a pass");
  assert.match(result.reason, /NOT as a pass/);
});

test("NO RISKS FOUND records silence honestly — labeled, never a pass", async () => {
  const taskId = reviewableTask("orch-worker-3", 1, "fresh-class-3");
  const executor = async () => "NO RISKS FOUND";
  const result = await autoAudit(taskId, "challenger-bot", executor);
  assert.equal(result.risksRaised, 0);
  const view = auditView(result.auditId!)!;
  assert.match(view.verdict, /THIS IS NOT A PASS/, "silence carries its honest label into the audit record");
});

test("proven-trust boundary: priority 1 with sandbox+ level earns no audit — measurement allocates scrutiny", () => {
  // earn the measured level, then prove the boundary flips
  earnTrust("proven-worker", "proven-class");
  const taskId = reviewableTask("proven-worker", 1, "proven-class");
  const verdict = shouldAudit(taskId);
  assert.equal(verdict.audit, false, "sandbox-tier at normal priority — measured trust means no pointless audit");
});

test("challenger is never the owner — orchestration refuses structurally", async () => {
  const taskId = reviewableTask("orch-worker-5", 1, "fresh-class-5");
  const executor = async () => "NO RISKS FOUND";
  const result = await autoAudit(taskId, "orch-worker-5", executor);
  assert.equal(result.audited, false, "self-audit refused even through orchestration");
});
