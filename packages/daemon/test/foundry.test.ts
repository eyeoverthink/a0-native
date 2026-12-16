// foundry law tests — skill clusters from evidence only, drafts cite their
// sources, the person still holds the keys, rejection never nags.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-foundry-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, claimTask, submitReview, addCheck, runCheck, evaluateVerification, promoteIfReady, factoryDb } from "../src/kernel/factory.ts";
import { scanClusters, runFoundry, foundryPrompt, recordRejection } from "../src/kernel/foundry.ts";
import { listSkills } from "../src/kernel/skills.ts";

// walk a task through the full real lifecycle to verified
const WORK = mkdtempSync(join(tmpdir(), "a0-foundry-work-"));
let weldCount = 0;
function verifyTaskAs(worker: string, taskClass: string, title: string): string {
  const n = ++weldCount;
  writeFileSync(join(WORK, `weld-${n}.out`), `output ${n}`);
  const t = createTask({ title, acceptance: "done", createdBy: "person", taskClass });
  addCheck(t.id, { kind: "file_exists", spec: { path: `weld-${n}.out` }, requestedBy: "person" });
  promoteIfReady(t.id);
  claimTask(t.id, worker);
  submitReview(t.id, worker);
  const check = factoryDb().prepare("SELECT id FROM outcome_checks WHERE task_id = ?").get(t.id) as any;
  runCheck(check.id, WORK);
  evaluateVerification(t.id);
  return t.id;
}

function weldsDone(n: number): string[] {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) ids.push(verifyTaskAs("smith", "welding", `weld joint number ${i}`));
  return ids;
}

test("clusters form ONLY from verified evidence — unverified work mints nothing", () => {
  // one incomplete task — no cluster possible
  createTask({ title: "unfinished weld", createdBy: "person", taskClass: "welding" });
  assert.equal(scanClusters().length, 0, "unverified work is not evidence");
  weldsDone(3);
  const clusters = scanClusters();
  assert.equal(clusters.length, 1, "three verified welds cluster");
  assert.equal(clusters[0].worker, "smith");
  assert.equal(clusters[0].taskClass, "welding");
  assert.equal(clusters[0].verified, 3);
  assert.equal(clusters[0].evidenceTaskIds.length, 3, "the cluster carries its evidence");
});

test("the prompt demands procedure-from-evidence, not best practices", () => {
  const prompt = foundryPrompt("smith", "welding", [{ title: "weld x", acceptance: "x holds" }]);
  assert.match(prompt, /ACTUALLY did/, "not best practices — what actually happened");
  assert.match(prompt, /verification step/, "the skill must include how done-ness was known");
  assert.match(prompt, /NAME:/, "strict output format for parseability");
});

test("the foundry drafts, cites evidence, and the skill lands PENDING — the person still decides", async () => {
  weldsDone(3); // total 6 welds now — cluster is strong
  const fakeDraft = async () => ({
    reply: "NAME: joint-welding\nDESCRIPTION: how to weld joints that hold\nBODY:\n1. clean the joint\n2. weld it\n3. verify by the file check — done means checked",
    executorCalls: [],
  });
  const result = await runFoundry(fakeDraft as any);
  assert.equal(result.drafted.length, 1, "one cluster drafted");
  const skill = listSkills().find((s) => s.id === result.drafted[0].skillId);
  assert.ok(skill, "the skill exists");
  assert.equal(skill!.status, "pending", "the foundry proposes — only the person enables. the keys never move");
  assert.ok(skill!.evidence_task_id, "evidence cited — the draft names the task it generalized from");
  assert.match(skill!.name, /welding/, "class-prefixed for traceability");
});

test("malformed drafts are refused — never guessed into skills", async () => {
  // fresh cluster under a different worker/class
  for (let i = 0; i < 3; i++) verifyTaskAs("riveter", "riveting", `rivet plate ${i}`);
  const badDraft = async () => ({ reply: "sure here is how to rivet or whatever", executorCalls: [] });
  const result = await runFoundry(badDraft as any);
  const riveting = result.skipped.find((s) => s.taskClass === "riveting");
  assert.ok(riveting, "the malformed draft was skipped");
  assert.match(riveting!.reason, /malformed/, "refused honestly");
  assert.equal(listSkills().filter((s) => s.name.includes("riveting")).length, 0, "no riveting skill exists — refused means refused");
});

test("existing skills suppress re-drafting — the foundry does not duplicate", async () => {
  // welding already has a pending skill from the earlier test.
  // the draft is deliberately malformed so NO new skills form in this pass —
  // isolating the suppression behavior itself
  const result = await runFoundry((async () => ({ reply: "no structure here at all", executorCalls: [] })) as any);
  const welding = result.skipped.find((s) => s.taskClass === "welding");
  assert.ok(welding, "welding was skipped");
  assert.match(welding!.reason, /already exists/, "no duplication");
  assert.equal(result.drafted.length, 0, "nothing drafted — suppression is total");
});

test("rejection starts the cooldown — the foundry never nags", async () => {
  recordRejection("riveter", "riveting");
  const clusters = scanClusters();
  const riveting = clusters.find((c) => c.taskClass === "riveting");
  assert.equal(riveting!.inCooldown, true, "cooldown recorded");
  const result = await runFoundry((async () => ({ reply: "NAME: x\nBODY:\ny", executorCalls: [] })) as any);
  const skip = result.skipped.find((s) => s.taskClass === "riveting");
  assert.match(skip!.reason, /cooldown/, "rejection means silence for 30 days");
});
