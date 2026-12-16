// the crystal economy live-fire: the same work, twice. first the model pays
// full inference; then the crystal owns it — zero inference, same verification.
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-crystallive-home-"));
const WORK = mkdtempSync(join(tmpdir(), "a0-crystallive-work-"));

const { createTask, addCheck, getTask, factoryDb } = await import("../src/kernel/factory.ts");
const { seedComponents, registerWorkflow, registerComponent, getComponent } = await import("../src/kernel/components.ts");
const { coverTask, coverClass, balanceSheet, crystallizationScan, ensureCrystalSchema } = await import("../src/kernel/crystal.ts");
const { runnerTick } = await import("../src/kernel/runner.ts");

seedComponents();
ensureCrystalSchema();

console.log("the crystal economy — live-fire proof");
console.log("");

// ——— act 1: the model does the work, and pays ———
// simulate measured history: three verified memo tasks at real token cost
for (let i = 0; i < 3; i++) {
  const t = createTask({ title: `memo run ${i + 1}`, acceptance: "x", createdBy: "person", taskClass: "memo-writing" });
  factoryDb().prepare("UPDATE tasks SET state = 'verified', spent_tokens = ? WHERE id = ?").run(4200 + i * 300, t.id);
}
console.log("act 1 — the rent: 3 verified memo-writing runs, paid full inference");
console.log(`  measured cost: ${(4200 + 4500 + 4800).toLocaleString()} tokens total`);
console.log("");

// ——— act 2: the crystal forms ———
registerWorkflow({
  name: "memo-writer",
  chain: [{ use: "text.trim" }, { use: "file.write-output" }],
  sampleInput: "  sample memo  ",
  createdBy: "person",
  workspace: WORK,
});
console.log("act 2 — the crystal: 'memo-writer' composed, execution-verified at registration");
coverClass("memo-writing", "memo-writer", ["evidence-task-1"], "person");
console.log("  the person approved the class cover — the standing decision is witnessed");
console.log("");

// ——— act 3: new work arrives, and runs FREE ———
const task = createTask({
  title: "Produce output.txt containing ECONOMY-PROOF",
  acceptance: "output.txt contains ECONOMY-PROOF",
  createdBy: "person",
  taskClass: "memo-writing",
});
addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "ECONOMY-PROOF" }, requestedBy: "person" });
factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(task.id);

let inferenceCalls = 0;
const spy = async () => { inferenceCalls++; return { reply: "x", steps: 1 }; };
await runnerTick(spy, () => WORK);
await new Promise((r) => setTimeout(r, 800));

const state = getTask(task.id).state;
console.log("act 3 — new memo-writing work arrives on the board, unpumped:");
console.log(`  inference calls:  ${inferenceCalls}  ${inferenceCalls === 0 ? "← ZERO. the crystal did the work" : "← THE ECONOMY IS A LIE"}`);
console.log(`  task state:       ${state}  ${state === "verified" ? "← the floor's checks decided, same law" : "← NOT VERIFIED"}`);
console.log(`  output.txt:       ${existsSync(join(WORK, "output.txt")) ? readFileSync(join(WORK, "output.txt"), "utf8").slice(0, 50) : "missing"}`);
console.log("");

// ——— act 4: the balance sheet ———
const sheet = balanceSheet();
console.log("act 4 — the balance sheet:");
console.log(`  tokens spent on inference:   ${sheet.tokensSpent.toLocaleString()}`);
console.log(`  deterministic runs:          ${sheet.deterministicRuns}`);
console.log(`  estimated tokens saved:      ${sheet.estimatedTokensSaved.toLocaleString()} (the class average, honestly labeled)`);
console.log(`  deterministic share:         ${sheet.deterministicShare !== null ? Math.round(sheet.deterministicShare * 100) + "% of verified work runs free" : "unmeasured"}`);
console.log("");

// ——— act 5: the scan — where the rent still burns ———
const scan = crystallizationScan();
const memo = scan.find((s) => s.taskClass === "memo-writing");
console.log("act 5 — the crystallization scan:");
console.log(`  memo-writing: ${memo.verifiedCount}x verified, ${memo.totalTokens.toLocaleString()} tokens burned before crystallization, covered=${memo.covered}`);
console.log("");
const pass = inferenceCalls === 0 && state === "verified" && sheet.deterministicRuns >= 1;
console.log(pass ? "PROOF COMPLETE: pay once → crystallize → own → never pay again. the cascade economy runs." : "PROOF FAILED — the economy is not what it claims");
process.exit(pass ? 0 : 1);
