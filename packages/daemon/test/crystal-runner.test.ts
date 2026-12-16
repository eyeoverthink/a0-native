// the cascade integration law: the runner's tick executes covered work with
// ZERO inference — the economy runs unpumped, or it is not an economy.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-crystalrun-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, getTask, factoryDb, promoteIfReady } from "../src/kernel/factory.ts";
import { seedComponents, registerWorkflow } from "../src/kernel/components.ts";
import { coverTask, coverClass, ensureCrystalSchema } from "../src/kernel/crystal.ts";
import { runnerTick } from "../src/kernel/runner.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-crystalrun-work-"));
seedComponents();
ensureCrystalSchema();

registerWorkflow({
  name: "tick-writer",
  chain: [{ use: "text.trim" }, { use: "file.write-output" }],
  sampleInput: "  proof  ",
  createdBy: "person",
  workspace: WORK,
});

function makeReady(taskId: string): void {
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(taskId);
}

// an executor that must NEVER be called for covered work — if inference
// happens, the economy is a lie, and the lie is loud
let inferenceCalls = 0;
const countingExecutor = async (prompt: string) => {
  inferenceCalls++;
  return { reply: "model answer", steps: 1, tokensUsed: 100 };
};

test("THE TICK CRYSTALLIZES: covered work executes with zero inference, unpumped", async () => {
  const before = inferenceCalls;
  const task = createTask({
    title: "Produce output.txt containing TICKED",
    acceptance: "output.txt contains TICKED",
    createdBy: "person",
    taskClass: "tick-class",
  });
  addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "TICKED" }, requestedBy: "person" });
  coverTask(task.id, "tick-writer", "  TICKED over the wire  ", "person");
  makeReady(task.id);
  const result = await runnerTick(countingExecutor, () => WORK);
  assert.equal(result.picked, 1, "the tick picked the work");
  // the fire-and-forget execution is synchronous for chains — but the tick
  // never awaits. give the event loop its turn, then read the truth
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(inferenceCalls, before, "ZERO inference — the chain did the work. pay once, own forever");
  assert.equal(getTask(task.id)!.state, "verified", "verified by the floor's checks — the law never bent");
  assert.match(readFileSync(join(WORK, "output.txt"), "utf8"), /TICKED/);
  // the savings are ledgered
  const run = factoryDb().prepare("SELECT * FROM crystal_runs WHERE task_id = ?").get(task.id) as any;
  assert.ok(run, "the crystal run is ledgered — the balance sheet grows");
});

test("CLASS COVER AT PICK: the person's standing decision covers new work automatically", async () => {
  const before = inferenceCalls;
  coverClass("standing-class", "tick-writer", ["evidence-1"], "person");
  const task = createTask({
    title: "Produce output.txt containing STANDING",
    acceptance: "output.txt contains STANDING",
    createdBy: "person",
    taskClass: "standing-class",
  });
  addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "STANDING" }, requestedBy: "person" });
  makeReady(task.id);
  // the task carries NO task-level cover — the class cover applies at pick
  assert.equal((getTask(task.id) as any).workflow_cover ?? null, null, "born uncovered — the class rule is the cover");
  await runnerTick(countingExecutor, () => WORK);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(inferenceCalls, before, "zero inference — the standing decision executed");
  assert.equal(getTask(task.id)!.state, "verified");
  // the audit trail shows WHY: class-rule coverage, not silent magic
  const event = factoryDb().prepare("SELECT * FROM task_events WHERE task_id = ? AND kind = 'covered'").get(task.id) as any;
  assert.ok(event, "the coverage event is witnessed");
  assert.match(event.detail, /class cover/, "the basis is recorded — standing approval, never invisible machinery");
});

test("UNCOVERED WORK STILL PAYS — the cascade is honest both ways", async () => {
  const before = inferenceCalls;
  const task = createTask({
    title: "uncovered work",
    acceptance: "x",
    createdBy: "person",
    taskClass: "no-cover-class",
  });
  makeReady(task.id);
  await runnerTick(countingExecutor, () => WORK);
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(inferenceCalls > before, "the model runs for uncovered work — crystallization is earned, never assumed");
});
