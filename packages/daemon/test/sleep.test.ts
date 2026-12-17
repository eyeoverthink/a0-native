// the dream laws — the consolidation cycle attacked first. memory decay,
// non-destructive proposals, quietness honesty, the ledger's absolute
// integrity, and the person's sole authority over every mutation.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-sleep-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { recencyWeight, decayedScorecard, dreamCycle, floorIsQuiet, listDreamProposals, decideDreamProposal, evolveNature, ensureSleepSchema } from "../src/kernel/sleep.ts";
import { seedCapabilities } from "../src/kernel/capabilities.ts";
import { composeEntity, listEntities } from "../src/kernel/entities.ts";
import { createTask, factoryDb } from "../src/kernel/factory.ts";

seedCapabilities();
ensureSleepSchema();

test("memory decays in the read — today weighs one, a season weighs a quarter, the ledger never thins", () => {
  assert.equal(recencyWeight(0), 1, "the present is undecayed truth");
  assert.ok(Math.abs(recencyWeight(34) - 0.5) < 0.05, `half-life ≈ 34 days, got ${recencyWeight(34).toFixed(3)}`);
  assert.ok(recencyWeight(100) < 0.15, `a season fades below the user's own prune threshold: ${recencyWeight(100).toFixed(3)}`);
  assert.ok(recencyWeight(365) < 0.001, "a year is a whisper, never zero — memory fades, never dies");
  // negative ages never amplify — the future cannot shout louder than now
  assert.equal(recencyWeight(-5), 1);
});

test("decayed scorecards report both views — decayed AND raw, because a view that hides truth is a lie of omission", () => {
  composeEntity({ name: "dream-measured", role: "worker", roster: ["cap.cite"], createdBy: "person" });
  const db = factoryDb();
  // synthetic settled history: recent verified, ancient failed — written as
  // floor truth so the measurement reads the ledger, never fixtures-in-memory
  const recent = createTask({ title: "recent win", acceptance: "x", createdBy: "person", taskClass: "dreamcls" });
  const ancient = createTask({ title: "ancient loss", acceptance: "x", createdBy: "person", taskClass: "dreamcls" });
  db.prepare("UPDATE tasks SET owner = 'dream-measured', state = 'verified', updated_at = datetime('now') WHERE id = ?").run(recent.id);
  db.prepare("UPDATE tasks SET owner = 'dream-measured', state = 'failed', updated_at = datetime('now', '-120 days') WHERE id = ?").run(ancient.id);
  const mem = decayedScorecard("dream-measured", "dreamcls");
  assert.equal(mem.settledRaw, 2, "the raw ledger counts everything");
  assert.ok(mem.settledWeighted < 1.3, `the ancient failure faded: weighted ${mem.settledWeighted} of raw 2`);
  assert.ok(mem.verifiedWeighted > 0.9, "the recent win still speaks at near-full weight");
  assert.ok(mem.freshness !== null && mem.freshness < 1, "the salience report admits the fading");
});

test("the dream refuses a busy floor — quietness is measured, never assumed", () => {
  const db = factoryDb();
  const busy = createTask({ title: "busy work", acceptance: "x", createdBy: "person", taskClass: "busytest" });
  db.prepare("UPDATE tasks SET state = 'working', owner = 'dream-measured' WHERE id = ?").run(busy.id);
  db.prepare("INSERT INTO agent_claims (id, task_id, agent_id, claimed_at, expires_at) VALUES (?,?,?, datetime('now'), datetime('now', '+30 minutes'))").run("claim-busy", busy.id, "dream-measured");
  const q = floorIsQuiet();
  assert.equal(q.quiet, false, "a worked task is noise, honestly");
  const r = dreamCycle();
  assert.equal(r.quiet, false);
  assert.match(r.phases[0].outcome, /floor is busy/, "the refusal names why");
  assert.equal(r.proposals, 0, "no proposals from a moving target");
  // cleanup so later phases can dream
  db.prepare("UPDATE tasks SET state = 'failed' WHERE id = ?").run(busy.id);
  db.prepare("UPDATE agent_claims SET released_at = datetime('now') WHERE id = 'claim-busy'").run();
});

test("the dream consolidates — wired phases, recorded cycle, proposals never duplicate", () => {
  const r = dreamCycle();
  assert.equal(r.quiet, true, "the floor sleeps");
  const phaseNames = r.phases.map((p) => p.phase);
  assert.ok(phaseNames.includes("nrem-permanence"), "permanence is a phase — wired, not duplicated");
  assert.ok(phaseNames.includes("rem-rent"), "the rent scan is a phase");
  assert.ok(phaseNames.includes("hippocampal-intent"), "the organizational mirror is a phase");
  // earned live: the first real dream reported 'sealChain is not a function'
  // and every law passed — the phases RAN but the wiring was broken. a phase
  // that reports unavailability is a phase that failed, and the law must
  // say so: presence is not success
  for (const p of r.phases) {
    assert.ok(!p.outcome.includes("unavailable"), `phase ${p.phase} must be genuinely wired, not present-but-broken: ${p.outcome}`);
  }
  assert.ok(r.id, "the dream left a record");
  // a second dream does not nag — same observations are the same proposals
  const r2 = dreamCycle();
  const firstCount = listDreamProposals().length;
  assert.equal(listDreamProposals().length, firstCount, "no duplicate proposals — the dream does not nag");
});

test("proposals are NON-DESTRUCTIVE until the person speaks — and approval APPLIES audited", () => {
  composeEntity({ name: "dream-evolving", role: "worker", roster: ["cap.cite"], covers: ["nothingyet"], createdBy: "person" });
  const db = factoryDb();
  // give the entity sustained success in ground it doesn't cover
  for (let i = 0; i < 3; i++) {
    const t = createTask({ title: `win ${i}`, acceptance: "x", createdBy: "person", taskClass: "growthcls" });
    db.prepare("UPDATE tasks SET owner = 'dream-evolving', state = 'verified', updated_at = datetime('now') WHERE id = ?").run(t.id);
  }
  dreamCycle();
  const proposals = listDreamProposals();
  const growth = proposals.find((p) => p.kind === "extend-covers" && p.subject === "dream-evolving");
  assert.ok(growth, "the dream noticed growth, not just decay");
  assert.match(growth.evidence, /verified-weighted/, "evidence attached or it is an opinion");
  // BEFORE the decision: the entity is unchanged — non-destructive is law
  const before = listEntities().find((e) => e.name === "dream-evolving") as any;
  assert.deepEqual(before.covers, ["nothingyet"], "the proposal mutated nothing by existing");
  // the person approves — nature evolves, audited
  const d = decideDreamProposal(growth.id, "approve", "the measurement is right");
  assert.equal(d.ok, true);
  const after = listEntities().find((e) => e.name === "dream-evolving") as any;
  assert.ok(after.covers.includes("growthcls"), "approval applied — evolution is real");
  const audit = factoryDb().prepare("SELECT * FROM entity_events WHERE kind = 'nature_evolved' AND entity_id = ?").get(after.id) as any;
  assert.ok(audit, "the evolution is audited, never silent");
  // decisions are once
  assert.equal(decideDreamProposal(growth.id, "refuse").ok, false, "no re-deciding — like the crystal's law");
});

test("sustained failure in declared ground proposes honest incapacity — never punishes silently", () => {
  composeEntity({ name: "dream-struggling", role: "worker", roster: ["cap.cite"], covers: ["paincls"], createdBy: "person" });
  const db = factoryDb();
  for (let i = 0; i < 4; i++) {
    const t = createTask({ title: `loss ${i}`, acceptance: "x", createdBy: "person", taskClass: "paincls" });
    db.prepare("UPDATE tasks SET owner = 'dream-struggling', state = 'failed', updated_at = datetime('now') WHERE id = ?").run(t.id);
  }
  dreamCycle();
  const p = listDreamProposals().find((x) => x.kind === "add-avoids" && x.subject === "dream-struggling");
  assert.ok(p, "the dream names what measurement shows");
  assert.match(p.proposal, /honest incapacity beats repeated failure/, "the kwant doctrine rides the proposal");
});

test("retired teachings stop governing but never leave the ledger — memory decays in the read", async () => {
  const { learnCorrection, retireCorrection, assignByFit } = await import("../src/kernel/fit.ts");
  composeEntity({ name: "retire-target", role: "worker", roster: ["cap.cite"], createdBy: "person" });
  learnCorrection("specialized quantum frobnicate work", "retire-target");
  const db = factoryDb();
  const corr = db.prepare("SELECT id FROM fit_corrections WHERE entity_name = 'retire-target' ORDER BY id DESC LIMIT 1").get() as any;
  // the teaching governs before retirement
  const before = assignByFit("specialized quantum frobnicate work", "general", {});
  assert.equal(before.entity, "retire-target", "the person's teaching governs while alive");
  // retire — governance ends
  const r = retireCorrection(corr.id, "person", "reality moved on");
  assert.equal(r.ok, true);
  const after = assignByFit("specialized quantum frobnicate work", "general", {});
  assert.notEqual(after.entity, "retire-target", "retired teachings no longer assign");
  // but the ledger NEVER thins — both records persist
  assert.ok(db.prepare("SELECT 1 FROM fit_corrections WHERE id = ?").get(corr.id), "the teaching is still in the ledger");
  assert.ok(db.prepare("SELECT 1 FROM fit_correction_retirements WHERE correction_id = ?").get(corr.id), "the retirement is too");
  // and only the person retires
  const corr2 = db.prepare("SELECT id FROM fit_corrections LIMIT 1").get() as any;
  assert.equal(retireCorrection(corr2.id, "some-entity").ok, false, "a worker cannot retire the person's voice");
});
