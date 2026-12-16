// swarm auditor law tests — adversarial review as structure. the audit never
// verifies, evidence is mandatory, citations are real or refused, and only
// the person closes risks.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-audit-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, promoteIfReady, claimTask, submitReview, attachEvidence, getTask } from "../src/kernel/factory.ts";
import { openAudit, raiseRisks, rebut, closeRisk, auditView, challengePrompt } from "../src/kernel/auditor.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-audit-work-"));

function taskInReview(owner = "worker-audited"): { taskId: string; evidenceId: string } {
  writeFileSync(join(WORK, "product.out"), "the work product");
  const task = createTask({ title: "build the thing", acceptance: "the thing works", createdBy: "person", taskClass: "construction" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "product.out" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, owner);
  const ev = attachEvidence(task.id, { kind: "file", label: "the product", path: join(WORK, "product.out"), capturedBy: "floor" });
  submitReview(task.id, owner);
  return { taskId: task.id, evidenceId: ev.id };
}

test("SELF-AUDIT IS IMPOSSIBLE — challenger is never the owner", () => {
  const { taskId } = taskInReview();
  const result = openAudit(taskId, "worker-audited");
  assert.equal(result.ok, false, "the owner cannot challenge its own work");
  assert.match(result.reason, /SELF-AUDIT/);
});

test("audits open only on review-or-later — there is nothing to challenge in backlog", () => {
  const task = createTask({ title: "unstarted", acceptance: "x", createdBy: "person", taskClass: "construction" });
  const result = openAudit(task.id, "challenger-1");
  assert.equal(result.ok, false);
  assert.match(result.reason, /nothing to (challenge|audit)/, "refused honestly — unstarted work has nothing adversarial review can bite on");
});

test("EVIDENCE-MANDATORY: a risk without what-you-looked-at is refused", () => {
  const { taskId } = taskInReview();
  const audit = openAudit(taskId, "challenger-1");
  assert.equal(audit.ok, true);
  const result = raiseRisks(audit.auditId!, [{ risk: "the thing might be broken somehow", evidence: "" }]);
  assert.equal(result.ok, false, "empty evidence refuses");
  assert.match(result.reason, /EVIDENCE-MANDATORY/);
  const gesture = raiseRisks(audit.auditId!, [{ risk: "broken", evidence: "looked at it" }]);
  assert.equal(gesture.ok, false, "gestures are not risks either — substance in both fields");
});

test("INVENTED CITATIONS ARE REFUSED — evidence ids must exist on the task", () => {
  const { taskId } = taskInReview();
  const audit = openAudit(taskId, "challenger-1");
  const result = raiseRisks(audit.auditId!, [
    { risk: "the product might be empty in edge cases", evidence: "I read product.out and it looked thin", evidenceIds: ["invented-evidence-id"] },
  ]);
  assert.equal(result.ok, false, "invented citations refuse");
  assert.match(result.reason, /isn't one of the task's evidence ids/);
});

test("legitimate challenge lands — real citation, real risk", () => {
  const { taskId, evidenceId } = taskInReview();
  const audit = openAudit(taskId, "challenger-1");
  const result = raiseRisks(audit.auditId!, [
    { risk: "the product does not handle the empty-input case at all", evidence: "I read product.out end to end — there is no empty-case handling anywhere in it", evidenceIds: [evidenceId] },
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.raised, 1);
  const view = auditView(audit.auditId!);
  assert.equal(view!.unresolved, 1, "the risk is listed, unresolved");
});

test("disputing requires evidence — disagreement without evidence is noise", () => {
  const { taskId, evidenceId } = taskInReview();
  const audit = openAudit(taskId, "challenger-2")!;
  raiseRisks(audit.auditId!, [{ risk: "the empty case is unhandled everywhere", evidence: "read the product fully, no empty case", evidenceIds: [evidenceId] }]);
  const view = auditView(audit.auditId!)!;
  const riskId = view.risks[0].id;
  const empty = rebut(audit.auditId!, [{ riskId, stance: "disputed", answer: "no it does handle it", evidence: "" }]);
  assert.equal(empty.ok, false, "dispute without evidence refuses");
  assert.match(empty.reason, /disputing requires evidence/);
  const accepted = rebut(audit.auditId!, [{ riskId, stance: "accepted", answer: "true — the empty case is missing, needs a follow-up" }]);
  assert.equal(accepted.ok, true, "acceptance needs no evidence — it agrees");
});

test("ONLY THE PERSON CLOSES RISKS — and closing never verifies anything", () => {
  const { taskId, evidenceId } = taskInReview();
  const audit = openAudit(taskId, "challenger-3")!;
  raiseRisks(audit.auditId!, [{ risk: "the product ignores the empty case entirely", evidence: "read it all, nothing there", evidenceIds: [evidenceId] }]);
  const view = auditView(audit.auditId!)!;
  const riskId = view.risks[0].id;
  const byOwner = closeRisk(riskId, "worker-audited");
  assert.equal(byOwner.ok, false, "the owner cannot close risks on its own work");
  const byChallenger = closeRisk(riskId, "challenger-3");
  assert.equal(byChallenger.ok, false, "even the challenger cannot close — resolution is the person's");
  const byPerson = closeRisk(riskId, "person");
  assert.equal(byPerson.ok, true);
  const after = auditView(audit.auditId!)!;
  assert.equal(after.unresolved, 0);
  assert.match(after.verdict, /only outcome checks verify/, "even fully-closed audits never mean verified");
});

test("SILENCE IS NOT A PASS — no-risks-found is recorded as silence, honestly labeled", () => {
  const { taskId } = taskInReview();
  const audit = openAudit(taskId, "challenger-4")!;
  const result = raiseRisks(audit.auditId!, []);
  assert.equal(result.ok, true, "an empty list is a legitimate answer");
  assert.match(result.reason, /NOT as a pass/);
  const view = auditView(audit.auditId!)!;
  assert.match(view.verdict, /THIS IS NOT A PASS/, "the label refuses to let silence impersonate verification");
});

test("the audit never moves task state — review stays review through the whole adversarial cycle", () => {
  const { taskId, evidenceId } = taskInReview();
  const before = getTask(taskId)!.state;
  const audit = openAudit(taskId, "challenger-5")!;
  raiseRisks(audit.auditId!, [{ risk: "the product is missing the empty case handling", evidence: "read end to end, nothing", evidenceIds: [evidenceId] }]);
  const view = auditView(audit.auditId!)!;
  rebut(audit.auditId!, [{ riskId: view.risks[0].id, stance: "accepted", answer: "agreed" }]);
  assert.equal(getTask(taskId)!.state, before, "the state machine is untouched — audits are lenses, never stamps");
});

test("the challenge prompt is adversarial by construction", () => {
  const prompt = challengePrompt({ title: "t", acceptance: "a" }, "the work", [{ id: "ev1", label: "product" }]);
  assert.match(prompt, /find what may be WRONG — not to agree/, "adversarial framing");
  assert.match(prompt, /NOT as a pass/, "silence honestly framed");
  assert.match(prompt, /refused/, "evidence-mandatory communicated");
});
