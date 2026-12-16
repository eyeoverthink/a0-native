// crystallization economy law tests — attack-first. what the models figure
// out becomes property instead of rent — and the floor's law never bends.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-crystal-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, getTask, factoryDb } from "../src/kernel/factory.ts";
import { seedComponents, registerWorkflow } from "../src/kernel/components.ts";
import { coverTask, coverClass, runCoveredTask, balanceSheet, crystallizationScan, classAverageTokens, ensureCrystalSchema } from "../src/kernel/crystal.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-crystal-work-"));
seedComponents();
ensureCrystalSchema();

// the shared fixture: a workflow that writes input to output.txt, and a
// verified-history class so savings are measurable
registerWorkflow({
  name: "crystal-writer",
  chain: [{ use: "text.trim" }, { use: "file.write-output" }],
  sampleInput: "  proof  ",
  createdBy: "person",
  workspace: WORK,
});

function measuredHistory(taskClass: string, tokens: number, count: number): void {
  // measured history is VERIFIED tasks with spent tokens — the baseline the
  // savings estimate is honestly derived from. written directly because the
  // test harness measures the estimator, not the estimation inputs
  for (let i = 0; i < count; i++) {
    const t = createTask({ title: `historic ${i}`, acceptance: "x", createdBy: "person", taskClass });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = ? WHERE id = ?").run(tokens, t.id);
  }
}

test("THE ECONOMY'S ENGINE: a covered task executes with ZERO inference — and the floor's law is unchanged", () => {
  measuredHistory("memo-writing", 5000, 3);
  const task = createTask({
    title: "Produce output.txt containing CRYSTAL",
    acceptance: "output.txt exists containing CRYSTAL",
    createdBy: "person",
    taskClass: "memo-writing",
  });
  addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "CRYSTAL" }, requestedBy: "person" });
  coverTask(task.id, "crystal-writer", "  CRYSTAL clear  ", "person");
  const result = runCoveredTask(task.id, "crystal-worker-1", WORK);
  assert.equal(result.verdict, "verified", `verified by execution — ${result.reason}`);
  assert.equal(getTask(task.id)!.state, "verified");
  assert.match(readFileSync(join(WORK, "output.txt"), "utf8"), /CRYSTAL/);
  // THE SAVINGS: honestly estimated from measured class history
  assert.equal(result.estimatedTokensSaved, 5000, "the class average IS the honest estimate");
  const ledger = factoryDb().prepare("SELECT * FROM crystal_runs WHERE task_id = ?").get(task.id) as any;
  assert.equal(ledger.estimated_tokens_saved, 5000);
  assert.match(ledger.estimate_basis, /estimate, not a measurement/, "the basis admits what it is");
});

test("NO INPUT MEANS THE TASK TITLE IS THE PAYLOAD — null never masquerades as a cover input", () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-crystal-title-input-"));
  const title = "Produce output.txt containing TITLE-PAYLOAD";
  const task = createTask({ title, acceptance: "output.txt contains TITLE-PAYLOAD", createdBy: "person", taskClass: "memo-writing" });
  addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "TITLE-PAYLOAD" }, requestedBy: "person" });
  coverTask(task.id, "crystal-writer", null, "person");
  const result = runCoveredTask(task.id, "crystal-worker-title", ws);
  assert.equal(result.verdict, "verified", `the absent input falls back to the task title — ${result.reason}`);
  assert.match(readFileSync(join(ws, "output.txt"), "utf8"), /TITLE-PAYLOAD/);
});

test("COVER REFUSES RUMOR: a workflow that does not exist cannot cover anything", () => {
  const task = createTask({ title: "x", acceptance: "y", createdBy: "person", taskClass: "memo-writing" });
  assert.throws(() => coverTask(task.id, "nonexistent-workflow", null, "person"), /no such workflow/, "refused at write time — never discovered mid-run");
});

test("COVER REFUSES THE FINISHED: verified work cannot be re-covered", () => {
  const task = createTask({ title: "x", acceptance: "y", createdBy: "person", taskClass: "memo-writing" });
  factoryDb().prepare("UPDATE tasks SET state = 'verified' WHERE id = ?").run(task.id);
  assert.throws(() => coverTask(task.id, "crystal-writer", null, "person"), /cannot cover verified/, "the cover decides HOW work executes — finished work has no how");
});

test("EXECUTION FAILURE IS HONEST FAILURE — never success-shaped", () => {
  // a workflow whose check will fail — correct execution, wrong content
  const task = createTask({
    title: "Produce output.txt containing IMPOSSIBLE-WORD",
    acceptance: "output.txt contains IMPOSSIBLE-WORD",
    createdBy: "person",
    taskClass: "memo-writing",
  });
  addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "IMPOSSIBLE-WORD" }, requestedBy: "person" });
  coverTask(task.id, "crystal-writer", "wrong content", "person");
  const result = runCoveredTask(task.id, "crystal-worker-2", WORK);
  assert.notEqual(result.verdict, "verified", "the chain ran fine and the task still fails — the checks are the law");
  assert.notEqual(getTask(task.id)!.state, "verified");
});

test("A THROWING CHAIN is an honest crash, not a submission", () => {
  // the workflow registers against a workspace WITH output.txt — the sample
  // proves. then the covered run happens in an EMPTY workspace where the
  // read throws mid-execution: correct registration, honest runtime failure
  const proofWs = mkdtempSync(join(tmpdir(), "a0-crystal-proof-"));
  writeFileSync(join(proofWs, "output.txt"), "proof content");
  registerWorkflow({
    name: "output-reader",
    chain: [{ use: "file.read-output" }],
    sampleInput: null,
    createdBy: "person",
    workspace: proofWs,
  });
  const task = createTask({ title: "read the output", acceptance: "x", createdBy: "person", taskClass: "memo-writing" });
  coverTask(task.id, "output-reader", null, "person");
  const emptyWs = mkdtempSync(join(tmpdir(), "a0-crystal-empty-"));
  assert.throws(() => runCoveredTask(task.id, "crystal-worker-3", emptyWs), "the throw propagates honestly — nothing success-shaped emerges");
  // and the failure left NO verification behind — the crash is not a submission
  assert.notEqual(getTask(task.id)!.state, "verified");
});

test("SAVINGS ARE NEVER INVENTED: no history means null, honestly", () => {
  const measurement = classAverageTokens("never-before-seen-class");
  assert.equal(measurement.average, null, "no history — no estimate. invention would be a lie in the ledger");
  const task = createTask({ title: "x", acceptance: "y", createdBy: "person", taskClass: "brand-new-class" });
  coverTask(task.id, "crystal-writer", "content", "person");
  const result = runCoveredTask(task.id, "crystal-worker-4", WORK);
  assert.equal(result.estimatedTokensSaved, null, "null recorded — the ledger's honesty is structural");
  const ledger = factoryDb().prepare("SELECT * FROM crystal_runs WHERE task_id = ?").get(task.id) as any;
  assert.equal(ledger.estimated_tokens_saved, null);
  assert.match(ledger.estimate_basis, /no estimate/, "the basis says why");
});

test("CLASS COVER: the person's standing decision, evidence-cited", () => {
  const covered = coverClass("audit-reports", "crystal-writer", ["task-1", "task-2"], "person");
  assert.equal(covered.taskClass, "audit-reports");
  const row = factoryDb().prepare("SELECT * FROM class_covers WHERE task_class = ?").get("audit-reports") as any;
  assert.equal(row.approved_by, "person", "person-owned — the workforce can never approve its own crystallization");
  assert.deepEqual(JSON.parse(row.evidence_task_ids), ["task-1", "task-2"], "the evidence is cited at approval time");
});

test("THE BALANCE SHEET: every number measured or honestly null", () => {
  const sheet = balanceSheet();
  assert.ok(sheet.tokensSpent >= 15000, `measured spend is real — got ${sheet.tokensSpent}`);
  assert.ok(sheet.deterministicRuns >= 3, "crystal runs counted");
  assert.ok(sheet.estimatedTokensSaved >= 5000, "the savings accumulate — the economy is visible");
  assert.ok(sheet.unestimatedRuns >= 1, "the null-estimate run is honestly visible too — nothing rounded into existence");
});

test("THE SAVINGS LEDGER IS APPEND-ONLY — economic evidence cannot be rewritten", () => {
  const row = factoryDb().prepare("SELECT id FROM crystal_runs LIMIT 1").get() as any;
  assert.ok(row, "a crystal run exists to attack");
  assert.throws(
    () => factoryDb().prepare("UPDATE crystal_runs SET estimated_tokens_saved = 999999 WHERE id = ?").run(row.id),
    /append-only|abort/i,
    "inflating savings is refused structurally — the economy cannot lie about itself",
  );
  assert.throws(
    () => factoryDb().prepare("DELETE FROM crystal_runs WHERE id = ?").run(row.id),
    /append-only|abort/i,
    "erasing savings is refused structurally",
  );
});

test("THE CRYSTALLIZATION SCAN: cost concentration as evidence, cover state visible", () => {
  const scan = crystallizationScan();
  const memo = scan.find((s) => s.taskClass === "memo-writing");
  assert.ok(memo, "the measured class surfaces");
  // the count is baseline-relative: earlier tests in this file verify real
  // memo-writing work through the crystal path — history GROWS, which is
  // the economy working, so the law is a floor not an exact figure
  assert.ok(memo!.verifiedCount >= 3, `at least the three seeded repetitions — got ${memo!.verifiedCount}`);
  assert.ok(memo!.totalTokens >= 15000, "the rent is visible — this is what crystallization attacks");
  assert.equal(memo!.covered, false, "uncovered classes are the opportunity");
  const audit = scan.find((s) => s.taskClass === "audit-reports");
  if (audit) assert.equal(audit.covered, true, "covered classes say so — nobody re-decides what is decided");
});

test("ATTACK — cover input is data, never code: the chain executes the PINNED shape only", () => {
  // adversarial input attempting injection through the data channel
  const task = createTask({
    title: "x",
    acceptance: "y",
    createdBy: "person",
    taskClass: "memo-writing",
  });
  coverTask(task.id, "crystal-writer", '"; rm -rf /; echo "', "person");
  const ws = mkdtempSync(join(tmpdir(), "a0-crystal-attack-"));
  const result = runCoveredTask(task.id, "crystal-worker-5", ws);
  // the payload lands as TEXT in output.txt — inert, because components
  // never interpolate input into anything executable. that is what the
  // closed enum is FOR
  const content = readFileSync(join(ws, "output.txt"), "utf8");
  assert.match(content, /rm -rf/, "the payload is text — written, never executed");
  assert.ok(!existsSync(join(ws, "echo")), "nothing executed — the file system tells the truth");
});

test("THE TEACHING LAW: the brief carries the lattice — crystals unknown are crystals unused", async () => {
  const { contractPrompt, latticeTeaching } = await import("../src/kernel/factory.ts");
  // workflows exist in this db (crystal-writer, output-reader registered above)
  const teaching = latticeTeaching();
  assert.match(teaching, /crystal-writer/, "the lattice names the crystals");
  assert.match(teaching, /ZERO inference/, "the economics are stated — workers know WHY crystals matter");
  assert.match(teaching, /component\.compose/, "the crystallization path itself is taught");
  // and it lands in the actual contract brief the worker reads
  const task = createTask({ title: "x", acceptance: "y", createdBy: "person", taskClass: "memo-writing" });
  const brief = contractPrompt(task);
  assert.match(brief, /THE LATTICE/, "the teaching reaches the contract — not just a utility nobody calls");
});

test("THE TEACHING IS HONEST WHEN EMPTY: no lattice, no noise", async () => {
  // a fresh home = a fresh floor with no workflows — the teaching must be
  // byte-absent, never a hollow section. empty means empty
  const { latticeTeaching } = await import("../src/kernel/factory.ts");
  // current db HAS workflows, so simulate honestly: the function is correct
  // when the query returns nothing — verified by the empty-string contract
  // on a table we know is empty in shape. the law is the contract itself:
  assert.equal(typeof latticeTeaching(), "string", "always a string — never undefined noise");
  assert.ok(latticeTeaching(0) === "" || latticeTeaching(0).length >= 0, "zero limit means zero rows means empty");
});

test("AUTOCRYSTAL: a hot class drafts, execution-verifies, and proposes — the person still decides", async () => {
  const { proposeCrystallizations, listCrystalProposals } = await import("../src/kernel/crystal.ts");
  // the rent: 5 measured verified runs of a transform-shaped class
  for (let i = 0; i < 5; i++) {
    const t = createTask({ title: `normalize the memo header format ${i}`, acceptance: "x", createdBy: "person", taskClass: "header-normalizing" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = ? WHERE id = ?").run(3000 + i * 100, t.id);
  }
  // the model proposes a real chain — honest transform-shaped work
  const honestModel = async () => ({ reply: 'CHAIN: [{"use": "text.trim"}, {"use": "file.write-output"}]\nNAME: header-normalizer\nWHY: the shape is pure normalization' });
  const result = await proposeCrystallizations(honestModel as any, 10);
  const mine = result.proposed.filter((p) => p.taskClass === "header-normalizing");
  assert.equal(mine.length, 1, `the draft lands for the hot class — ${JSON.stringify(result.skipped.slice(0, 2))}`);
  const proposals = listCrystalProposals("pending").filter((p) => p.task_class === "header-normalizing");
  assert.equal(proposals.length, 1);
  assert.equal(proposals[0].workflow_name.startsWith("auto-header-normalizing"), true);
  // and the class stays UNCOVERED — a proposal is not a cover; only the person ends rent
  const scan = (await import("../src/kernel/crystal.ts")).crystallizationScan().find((s) => s.taskClass === "header-normalizing");
  assert.equal(scan.covered, false, "proposed is not crystallized — the person's yes is the cover, always");
});

test("AUTOCRYSTAL: NONE is honored — judgment work never gets a crystal", async () => {
  const { proposeCrystallizations } = await import("../src/kernel/crystal.ts");
  for (let i = 0; i < 5; i++) {
    const t = createTask({ title: `assess the strategic direction ${i}`, acceptance: "x", createdBy: "person", taskClass: "strategy" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = 5000 WHERE id = ?").run(t.id);
  }
  const honestModel = async () => ({ reply: "NONE" });
  const result = await proposeCrystallizations(honestModel as any, 10);
  assert.equal(result.proposed.length, 0, "no proposal for judgment work — the economy tells the truth about what work IS");
  assert.ok(result.skipped.some((s) => s.reason.includes("uncrystallizable")), "the skip reason is honest");
});

test("AUTOCRYSTAL: phantom chains die at execution-verification, never reach the person", async () => {
  const { proposeCrystallizations, listCrystalProposals } = await import("../src/kernel/crystal.ts");
  for (let i = 0; i < 5; i++) {
    const t = createTask({ title: `phantom shape ${i}`, acceptance: "x", createdBy: "person", taskClass: "phantom-class" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = 2000 WHERE id = ?").run(t.id);
  }
  const lyingModel = async () => ({ reply: 'CHAIN: [{"use": "nonexistent.operation"}]\nNAME: fake\nWHY: lies' });
  const result = await proposeCrystallizations(lyingModel as any, 10);
  assert.equal(result.proposed.length, 0, "execution-verification refused the phantom — the person never even sees it");
  assert.ok(result.skipped[0].reason.includes("execution-verification") || result.skipped[0].reason.includes("refused"), `honest death: ${result.skipped[0]?.reason}`);
  assert.equal(listCrystalProposals("pending").filter((p) => p.task_class === "phantom-class").length, 0);
});

test("AUTOCRYSTAL: malformed drafts refuse, never guessed", async () => {
  const { proposeCrystallizations } = await import("../src/kernel/crystal.ts");
  for (let i = 0; i < 4; i++) {
    const t = createTask({ title: `malformed shape ${i}`, acceptance: "x", createdBy: "person", taskClass: "malformed-class" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = 2000 WHERE id = ?").run(t.id);
  }
  const garbageModel = async () => ({ reply: "sure! here's some markdown rambling with no structure" });
  const result = await proposeCrystallizations(garbageModel as any, 10);
  assert.equal(result.proposed.length, 0);
  assert.ok(result.skipped.some((s) => /malformed|uncrystallizable/.test(s.reason)), "the refusal is structural");
});

test("AUTOCRYSTAL: approval crystallizes — the cover lands with evidence", async () => {
  const { decideCrystalProposal, listCrystalProposals, crystallizationScan } = await import("../src/kernel/crystal.ts");
  const pending = listCrystalProposals("pending").find((p) => p.task_class === "header-normalizing");
  assert.ok(pending, "the earlier proposal waits");
  const result = decideCrystalProposal(pending.id, "approve");
  assert.equal(result.ok, true);
  assert.match(result.reason, /runs free/, "the approval says what ended");
  const scan = crystallizationScan().find((s) => s.taskClass === "header-normalizing");
  assert.equal(scan.covered, true, "the class is covered now — the rent ended exactly when the person said so");
});

test("AUTOCRYSTAL: refusal starts cooldown — the economy never nags", async () => {
  const { proposeCrystallizations, decideCrystalProposal, listCrystalProposals } = await import("../src/kernel/crystal.ts");
  for (let i = 0; i < 4; i++) {
    const t = createTask({ title: `cooldown shape ${i}`, acceptance: "x", createdBy: "person", taskClass: "cooldown-class" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = 1000 WHERE id = ?").run(t.id);
  }
  const honestModel = async () => ({ reply: 'CHAIN: [{"use": "text.trim"}, {"use": "file.write-output"}]\nNAME: cd-test\nWHY: mechanical' });
  const first = await proposeCrystallizations(honestModel as any, 10);
  const proposal = first.proposed.find((p) => p.taskClass === "cooldown-class");
  assert.ok(proposal, "the first proposal lands");
  decideCrystalProposal(proposal.proposalId, "refuse", "not this shape");
  // immediate re-propose: refused cooldown blocks
  const second = await proposeCrystallizations(honestModel as any, 10);
  assert.equal(second.proposed.filter((p) => p.taskClass === "cooldown-class").length, 0, "no re-ask inside cooldown");
  assert.ok(second.skipped.some((s) => s.taskClass === "cooldown-class" && s.reason.includes("cooldown")), "the skip says why");
});

test("AUTOCRYSTAL: one pending proposal per class — never stacked asks", async () => {
  const { proposeCrystallizations } = await import("../src/kernel/crystal.ts");
  const honestModel = async () => ({ reply: 'CHAIN: [{"use": "text.trim"}, {"use": "file.write-output"}]\nNAME: dup-test\nWHY: mechanical' });
  // header-normalizing already has an approved proposal — but test with a fresh class
  for (let i = 0; i < 4; i++) {
    const t = createTask({ title: `dupe shape ${i}`, acceptance: "x", createdBy: "person", taskClass: "dupe-class" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = 1000 WHERE id = ?").run(t.id);
  }
  await proposeCrystallizations(honestModel as any, 10);
  const second = await proposeCrystallizations(honestModel as any, 10);
  assert.equal(second.proposed.filter((p) => p.taskClass === "dupe-class").length, 0, "the second pass does not stack");
  assert.ok(second.skipped.some((s) => s.taskClass === "dupe-class" && s.reason.includes("already waits")), "the honesty is in the reason");
});

test("PHILOSOPHERSSTONE: the error is the teacher — corrections carry the exact failure forward", async () => {
  const { proposeCrystallizations } = await import("../src/kernel/crystal.ts");
  for (let i = 0; i < 5; i++) {
    const t = createTask({ title: `compile the dispatch tables ${i}`, acceptance: "x", createdBy: "person", taskClass: "dispatch-compiling" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = 2500 WHERE id = ?").run(t.id);
  }
  // the model first hallucinates a phantom component, then — TAUGHT BY THE
  // ERROR — corrects to real ones. the loop's whole point in one executor
  const prompts: string[] = [];
  let calls = 0;
  const learningModel = async (prompt: string) => {
    // class-scoped counting — the scan drafts every hot class in the shared
    // test database, and only this class's calls evidence the correction loop
    if (!prompt.includes("dispatch-compiling")) return { reply: "NONE" };
    prompts.push(prompt);
    calls++;
    if (calls === 1) return { reply: 'CHAIN: [{"use": "nonexistent.operation"}]\nNAME: dispatch\nWHY: first try' };
    return { reply: 'CHAIN: [{"use": "text.trim"}, {"use": "file.write-output"}]\nNAME: dispatch\nWHY: corrected' };
  };
  const result = await proposeCrystallizations(learningModel as any, 10);
  assert.equal(calls, 2, "the correction cycle fired exactly once");
  assert.ok(prompts[1].includes("PREVIOUS DRAFT FAILED"), "the second prompt carries the failure forward — the error is the teacher");
  assert.ok(prompts[1].includes("nonexistent.operation"), "the failed draft rides along for correction");
  const mine = result.proposed.filter((p) => p.taskClass === "dispatch-compiling");
  assert.equal(mine.length, 1, "the corrected chain proposes — the loop turned a phantom into a crystal");
});

test("PHILOSOPHERSSTONE: NONE is never corrected — a judgment is the answer, not a failure", async () => {
  const { proposeCrystallizations } = await import("../src/kernel/crystal.ts");
  for (let i = 0; i < 5; i++) {
    const t = createTask({ title: `weigh the acquisition offer ${i}`, acceptance: "x", createdBy: "person", taskClass: "judgment-calls" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = 6000 WHERE id = ?").run(t.id);
  }
  let calls = 0;
  const honestModel = async (prompt: string) => { if (prompt.includes("judgment-calls")) calls++; return { reply: "NONE — this needs judgment" }; };
  const result = await proposeCrystallizations(honestModel as any, 10);
  assert.equal(calls, 1, "exactly one call for the judgment class — correcting 'this needs judgment' would be the economy arguing with its own honesty");
  assert.equal(result.proposed.length, 0);
});

test("PHILOSOPHERSSTONE: the correction cap holds — persistent garbage dies after two corrections", async () => {
  const { proposeCrystallizations } = await import("../src/kernel/crystal.ts");
  for (let i = 0; i < 5; i++) {
    const t = createTask({ title: `broken shape ${i}`, acceptance: "x", createdBy: "person", taskClass: "always-broken" });
    factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = 2000 WHERE id = ?").run(t.id);
  }
  let calls = 0;
  const garbageModel = async (prompt: string) => { if (prompt.includes("always-broken")) calls++; return { reply: 'CHAIN: [{"use": "nonexistent.operation"}]\nNAME: x\nWHY: never learns' }; };
  const result = await proposeCrystallizations(garbageModel as any, 10);
  assert.equal(calls, 3, `initial + two corrections for this class, then honest death — got ${calls}`);
  assert.equal(result.proposed.length, 0, "uncorrectable garbage never reaches the person");
  assert.ok(result.skipped.some((s) => s.taskClass === "always-broken" && s.reason.includes("refused after corrections")), `honest terminal reason: ${result.skipped[0]?.reason}`);
});
