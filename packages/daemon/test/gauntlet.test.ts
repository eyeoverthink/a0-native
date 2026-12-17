// gauntlet laws — the measurement instrument answers to attack.
// the doctrine under test: determinism, ground-truth-before-question,
// exact scoring, verdict arithmetic, replay-by-seed.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-gauntlet-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { generateChallenge, planGauntlet, computeVerdict, recordGauntlet } from "../src/kernel/gauntlet.ts";
import { factoryDb, createTask, addCheck, promoteIfReady } from "../src/kernel/factory.ts";
import { randomUUID } from "node:crypto";

test("DETERMINISM: same seed+difficulty+index yields the identical challenge, forever", () => {
  const a = generateChallenge("instruction-following", 7, 3, 0);
  const b = generateChallenge("instruction-following", 7, 3, 0);
  assert.deepEqual(a, b, "measurement that cannot be replayed cannot be examined");
  const c = generateChallenge("instruction-following", 8, 3, 0);
  assert.notEqual(a.challengeId, c.challengeId, "different seeds measure different instances");
});

test("GROUND TRUTH BEFORE THE QUESTION: every challenge carries its answer key pre-calculated", () => {
  for (const family of ["instruction-following", "arithmetic"]) {
    const ch = generateChallenge(family, 42, 2, 1);
    assert.ok(ch.groundTruth, `${family} ground truth exists at generation time — before any worker sees the prompt`);
    assert.ok(ch.checks.length >= 2, "the checks ARE the ground truth — exact, executable, never judgment");
    assert.ok(!ch.prompt.includes(ch.groundTruth.split("\n")[0]) === false, "the contract necessarily carries the exact content — the measurement is execution, not knowledge");
  }
});

test("ARITHMETIC truth is exact integer arithmetic — verifiable independent of the generator", () => {
  const ch = generateChallenge("arithmetic", 7, 3, 0);
  const expr = /Compute exactly: (\d+) ([+\-*]) (\d+)/.exec(ch.prompt);
  assert.ok(expr, "the expression is in the contract");
  const [_, a, op, b] = expr;
  const expected = op === "+" ? +a + +b : op === "-" ? +a - +b : +a * +b;
  assert.equal(ch.groundTruth, String(expected), "the answer key matches independent recomputation — no generator bug can hide");
});

test("unknown families refuse — the instrument measures only what it can score exactly", () => {
  assert.throws(() => generateChallenge("creativity", 1, 1, 0), /unknown gauntlet family/, "no vibes-based measurement");
});

test("the verdict is ARITHMETIC: pass rate over settled trials, never judgment", () => {
  const db = factoryDb();
  const missionId = randomUUID();
  db.prepare("INSERT INTO missions (id, title, goal, status, created_by) VALUES (?, ?, ?, 'active', 'person')").run(missionId, "test gauntlet", "test");
  const t1 = createTask({ missionId, title: "gt1 " + Date.now(), acceptance: "x", createdBy: "person" });
  const t2 = createTask({ missionId, title: "gt2 " + Date.now() + "b", acceptance: "x", createdBy: "person" });
  const id = recordGauntlet(db, { missionId, family: "instruction-following", difficulty: 3, trials: 2, seed: 7, createdBy: "person" });

  let report = computeVerdict(db, id);
  assert.equal(report.settled, false, "unsettled trials are measurements not yet taken — never premature verdicts");
  assert.equal(report.verdict, "measuring");

  // settle one as verified, one as failed — the honest way: direct state moves in test
  db.prepare("UPDATE tasks SET state = 'verified' WHERE id = ?").run(t1.id);
  report = computeVerdict(db, id);
  assert.equal(report.verdict, "measuring", "half-settled is still measuring");
  db.prepare("UPDATE tasks SET state = 'failed' WHERE id = ?").run(t2.id);
  report = computeVerdict(db, id);
  assert.equal(report.settled, true);
  assert.equal(report.passRate, 0.5, "the arithmetic is exact");
  assert.equal(report.verdict, "incapable", "0.5 is below the marginal line — the verdict follows the number, nothing else");
});

test("a settled verdict is witnessed in the ledger — measurement is factory truth", () => {
  const db = factoryDb();
  const row = db.prepare("SELECT verdict, settled_at FROM gauntlets WHERE verdict IS NOT NULL LIMIT 1").get() as any;
  assert.ok(row, "the verdict persisted");
  assert.ok(row.settled_at, "settlement is timestamped — the audit trail exists");
  const ev = db.prepare("SELECT kind FROM task_events WHERE kind = 'gauntlet_settled' LIMIT 1").get() as any;
  assert.ok(ev, "the settlement is witnessed in the append-only ledger");
});

test("REPLAY: the same seed regenerates the same trial batch — verdicts are examinable", () => {
  const a = planGauntlet({ family: "instruction-following", difficulty: 3, trials: 4, seed: 7 });
  const b = planGauntlet({ family: "instruction-following", difficulty: 3, trials: 4, seed: 7 });
  assert.deepEqual(a.challenges.map((c) => c.challengeId), b.challenges.map((c) => c.challengeId));
  assert.equal(a.challenges.length, 4, "the batch size is the plan's");
});
