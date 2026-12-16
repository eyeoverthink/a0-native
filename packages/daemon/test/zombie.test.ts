// zombie hunter law tests — loose ends surface with verbatim evidence,
// never act, dedup by identity, snooze in honest time.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-zombie-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { scanFloor, listCases, decideCase } from "../src/kernel/zombie.ts";
import { createTask, addCheck, promoteIfReady, claimTask, factoryDb } from "../src/kernel/factory.ts";
import { askQuestion } from "../src/kernel/questions.ts";

test("unanswered questions surface as loose ends — with the worker's verbatim words", () => {
  const task = createTask({ title: "questioned work", acceptance: "x", createdBy: "person", taskClass: "zomb" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "x" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, "asking-zombie-worker");
  const q = askQuestion(task.id, "asking-zombie-worker", "EXACTLY which format — verbatim marker question");
  assert.ok(q.id);
  // age the question past the stale threshold honestly
  factoryDb().prepare("UPDATE questions SET created_at = datetime('now', '-25 hours') WHERE id = ?").run(q.id);
  const scan = scanFloor();
  assert.ok(scan.kinds.unanswered_question >= 1, "the loose end surfaces");
  const cases = listCases();
  const mine = cases.find((c) => c.title.includes("questioned work"));
  assert.ok(mine, "the case is in the queue");
  assert.ok(mine.evidence.includes("verbatim marker question"), "the evidence is VERBATIM — the worker's exact words, not a summary");
});

test("failed tasks surface — a failure nobody retires is a debt nobody owns", () => {
  const task = createTask({ title: "doomed zombie task", acceptance: "x", createdBy: "person", taskClass: "zomb" });
  factoryDb().prepare("UPDATE tasks SET state = 'failed' WHERE id = ?").run(task.id);
  scanFloor();
  const mine = listCases().find((c) => c.title.includes("doomed zombie task"));
  assert.ok(mine, "terminal failure is a loose end until the person consciously retires it");
  assert.equal(mine.kind, "failed_task");
});

test("DEDUP IS IDENTITY: scanning twice never doubles the queue", () => {
  const before = listCases().length;
  scanFloor();
  scanFloor();
  scanFloor();
  assert.equal(listCases().length, before, "three more scans, zero duplicates — identity, not accumulation");
});

test("NEVER ACTS: the scan changes nothing on the floor it reads", () => {
  const statesBefore = factoryDb().prepare("SELECT id, state FROM tasks").all() as any[];
  scanFloor();
  const statesAfter = factoryDb().prepare("SELECT id, state FROM tasks").all() as any[];
  assert.deepEqual(statesAfter, statesBefore, "READ-ONLY ALWAYS — a hunter that changed what it scanned would be a conflict of interest with access");
});

test("snooze is honest time: hidden now, back on its date", () => {
  const cases = listCases();
  assert.ok(cases.length > 0, "cases exist to snooze");
  const target = cases[0];
  const result = decideCase(target.id, "snoozed", "person", 3);
  assert.equal(result.ok, true);
  assert.equal(listCases().filter((c) => c.id === target.id).length, 0, "snoozed means out of the queue now");
  // time travel honestly: the date arrives
  factoryDb().prepare("UPDATE zombie_cases SET snooze_until = datetime('now', '-1 hour') WHERE id = ?").run(target.id);
  const back = listCases();
  assert.ok(back.some((c) => c.id === target.id), "the case returns on its date — not before, not never");
});

test("only the person settles loose ends — the system never sweeps its own debts", () => {
  const cases = listCases();
  const target = cases[0];
  const bot = decideCase(target.id, "done", "helpful-bot");
  assert.equal(bot.ok, false);
  assert.match(bot.reason, /person/);
  const still = listCases().find((c) => c.id === target.id);
  assert.ok(still, "the bot's attempt changed nothing — the debt survives");
});

test("done closes the loop — settled means settled", () => {
  const cases = listCases();
  const target = cases[cases.length - 1];
  const result = decideCase(target.id, "done", "person");
  assert.equal(result.ok, true);
  assert.equal(listCases().filter((c) => c.id === target.id).length, 0, "settled cases leave the open queue");
  const settled = listCases("done").find((c) => c.id === target.id);
  assert.ok(settled, "but the record persists — closure is ledgered, not erased");
});
