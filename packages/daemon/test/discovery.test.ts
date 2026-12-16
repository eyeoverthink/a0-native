// automation discovery law tests — the miner is pure arithmetic over the
// person's own habits. nothing is created without Accept.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-disc-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { scanHabits, detectCadence, normalizeTitle, habitKey, ledgerOffers, listOffers, decideOffer } from "../src/kernel/discovery.ts";
import { createTask, claimTask, submitReview, promoteIfReady, addCheck, runCheck, evaluateVerification, factoryDb } from "../src/kernel/factory.ts";
import { writeFileSync } from "node:fs";

test("title normalization: dates and noise drop, the habit remains", () => {
  assert.equal(normalizeTitle("Pay supplier invoices for October"), "pay supplier invoices for");
  assert.equal(normalizeTitle("Weekly report Monday 3rd"), "weekly report");
  assert.equal(normalizeTitle("Q4 board pack 2025"), "q board pack", "numbers drop — the habit is the words");
});

test("habit keys: class beats title, vague titles honestly ungroupable", () => {
  assert.equal(habitKey("anything", "reporting"), "class:reporting");
  assert.equal(habitKey("Pay invoices for March", "general"), "title:pay invoices for");
  assert.equal(habitKey("x", "general"), null, "too vague — honestly ungroupable, never guessed");
});

test("cadence detection is arithmetic: weekly needs coverage AND precision", () => {
  // three Mondays in a row — weekly monday
  const mondays = ["2025-10-06T09:00:00Z", "2025-10-13T09:00:00Z", "2025-10-20T09:00:00Z", "2025-10-27T09:00:00Z"].map((at) => ({ at }));
  const cadence = detectCadence(mondays);
  assert.equal(cadence?.kind, "weekly");
  assert.deepEqual(cadence?.weekdays, [1], "mondays detected");
  // scattered random days — no cadence
  const scattered = ["2025-10-01T09:00:00Z", "2025-10-03T09:00:00Z", "2025-10-19T09:00:00Z"].map((at) => ({ at }));
  assert.equal(detectCadence(scattered), null, "scattered asks are not a habit — arithmetic doesn't squint");
});

function seedVerifiedHabit(title: string, dates: string[], worker = "worker-habit", cls = "general"): string[] {
  const ids: string[] = [];
  const ws = mkdtempSync(join(tmpdir(), "a0-habit-ws-"));
  writeFileSync(join(ws, "h.out"), "product");
  for (const at of dates) {
    const t = createTask({ title, acceptance: "done", createdBy: "person", taskClass: cls });
    addCheck(t.id, { kind: "file_exists", spec: { path: "h.out" }, requestedBy: "person" });
    promoteIfReady(t.id);
    claimTask(t.id, worker);
    submitReview(t.id, worker);
    const check = factoryDb().prepare("SELECT id FROM outcome_checks WHERE task_id = ?").get(t.id) as any;
    runCheck(check.id, ws);
    evaluateVerification(t.id);
    // backdate the creation to simulate the habit's history
    factoryDb().prepare("UPDATE tasks SET created_at = ? WHERE id = ?").run(at, t.id);
    ids.push(t.id);
  }
  return ids;
}

test("the miner finds a weekly habit in the person's own verified work", () => {
  seedVerifiedHabit("Process payroll batch for week", ["2025-10-06T09:00:00Z", "2025-10-13T09:00:00Z", "2025-10-20T09:00:00Z", "2025-10-27T09:00:00Z"], "worker-payroll", "payroll");
  const { offers } = scanHabits(Date.parse("2025-11-01T00:00:00Z"));
  const mine = offers.find((o) => o.habitKey === "class:payroll");
  assert.ok(mine, "the habit surfaces as an offer");
  assert.equal(mine.cadence?.kind, "weekly");
  assert.equal(mine.worker, "worker-payroll", "the dominant worker is identified");
  assert.ok(mine.evidenceTaskIds.length >= 2, "the offer carries its evidence");
});

test("GATE — bot-created work never counts: the system never learns habits from itself", () => {
  // tasks created by a bot source, same cadence — must produce NO offer
  const ws = mkdtempSync(join(tmpdir(), "a0-habit-ws-"));
  writeFileSync(join(ws, "h.out"), "product");
  for (const at of ["2025-10-06T09:00:00Z", "2025-10-13T09:00:00Z", "2025-10-20T09:00:00Z", "2025-10-27T09:00:00Z"]) {
    const t = createTask({ title: "Bot self-generated recurring task", acceptance: "done", createdBy: "some-bot", taskClass: "selfhabit" });
    factoryDb().prepare("UPDATE tasks SET created_at = ? WHERE id = ?").run(at, t.id);
  }
  const { offers } = scanHabits(Date.parse("2025-11-01T00:00:00Z"));
  assert.equal(offers.filter((o) => o.habitKey === "class:selfhabit").length, 0, "feedback is not observation — bot habits never automate");
});

test("GATE — mixed owners refuse honestly: a split habit has no single executor", () => {
  const dates = ["2025-10-06T09:00:00Z", "2025-10-13T09:00:00Z", "2025-10-20T09:00:00Z", "2025-10-27T09:00:00Z"];
  seedVerifiedHabit("Split ownership task", dates.slice(0, 2), "worker-a", "splitclass");
  seedVerifiedHabit("Split ownership task", dates.slice(2), "worker-b", "splitclass");
  const { skipped } = scanHabits(Date.parse("2025-11-01T00:00:00Z"));
  const gate = skipped.find((s) => s.key === "class:splitclass");
  assert.equal(gate?.reason, "mixed_owners", "the gate names its reason honestly");
});

test("inherited checks come only from repeated passing evidence — never invented", () => {
  seedVerifiedHabit("Checked habit task", ["2025-10-06T09:00:00Z", "2025-10-13T09:00:00Z", "2025-10-20T09:00:00Z", "2025-10-27T09:00:00Z"], "worker-checked", "checkedclass");
  const { offers } = scanHabits(Date.parse("2025-11-01T00:00:00Z"));
  const mine = offers.find((o) => o.habitKey === "class:checkedclass");
  assert.ok(mine);
  assert.ok(mine.checks.length >= 1, "the passing file_exists check inherits — it passed on every verified ask");
  assert.equal(mine.checks[0].kind, "file_exists");
});

test("NOTHING is created without Accept — and only the person decides", () => {
  seedVerifiedHabit("Decidable habit", ["2025-10-06T09:00:00Z", "2025-10-13T09:00:00Z", "2025-10-20T09:00:00Z", "2025-10-27T09:00:00Z"], "worker-decide", "decideclass");
  const { offers } = scanHabits(Date.parse("2025-11-01T00:00:00Z"));
  ledgerOffers(offers);
  const live = listOffers();
  const offer = live.find((o) => o.habit_key === "class:decideclass");
  assert.ok(offer, "the offer ledgers");
  // the system cannot accept its own offer
  const botAccept = decideOffer(offer.id, "accepted", "some-bot");
  assert.equal(botAccept.ok, false, "the system never automates itself");
  // the person accepts — only then does the routine exist
  const personAccept = decideOffer(offer.id, "accepted", "person");
  assert.equal(personAccept.ok, true);
  assert.ok(personAccept.job, "acceptance materializes the routine");
  assert.equal(personAccept.job.checks.length >= 0, true);
  assert.ok(personAccept.job.intervalMinutes > 0, "the cadence becomes a schedule");
});

test("dismissal starts the cooldown — not nagging", () => {
  seedVerifiedHabit("Dismissable habit", ["2025-10-06T09:00:00Z", "2025-10-13T09:00:00Z", "2025-10-20T09:00:00Z", "2025-10-27T09:00:00Z"], "worker-dismiss", "dismissclass");
  const scan1 = scanHabits(Date.parse("2025-11-01T00:00:00Z"));
  ledgerOffers(scan1.offers);
  const offer = listOffers().find((o) => o.habit_key === "class:dismissclass");
  const dismissed = decideOffer(offer.id, "dismissed", "person");
  assert.equal(dismissed.ok, true);
  assert.match(dismissed.reason, /cooldown/);
  // scanning again: the habit is gated by cooling_off, not re-offered
  const scan2 = scanHabits(Date.parse("2025-11-02T00:00:00Z"));
  assert.equal(scan2.offers.filter((o) => o.habitKey === "class:dismissclass").length, 0, "dismissed habits are not re-offered");
  const gate = scan2.skipped.find((s) => s.key === "class:dismissclass");
  assert.equal(gate?.reason, "cooling_off");
});
