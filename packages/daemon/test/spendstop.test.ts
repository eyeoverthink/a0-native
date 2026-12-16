// spendstop law tests — the daily spending stop, kwant's doctrine exactly.
// attack-first: silent bypasses, punitive semantics, invented limits.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-spend-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ensureSpendSchema, recordSpend, todayUsage, spendGate, continueToday, setStopLimit, getStopLimit, markTaskSkipped } from "../src/kernel/spendstop.ts";
import { createTask, addCheck, getTask, factoryDb } from "../src/kernel/factory.ts";
import { seedComponents, registerWorkflow } from "../src/kernel/components.ts";
import { coverTask, ensureCrystalSchema } from "../src/kernel/crystal.ts";

ensureSpendSchema();

test("OPT-IN IS LAW: no limit set means nothing is enforced, whatever the spend", () => {
  assert.equal(getStopLimit(), 0, "default is off — enforcement is chosen, never assumed");
  recordSpend(999999);
  const gate = spendGate();
  assert.equal(gate.allowed, true, "no limit is never enforced — kwant verbatim");
});

test("measurement counts even while the stop is off — measurement is free, enforcement chosen", () => {
  const usage = todayUsage();
  assert.ok(usage.tokens >= 999999, "the totals kept counting — a restart keeps them, and so does the off state");
});

test("zero and negative spend count nothing — crystal work adds no line item", () => {
  const before = todayUsage().tokens;
  recordSpend(0);
  recordSpend(-50);
  assert.equal(todayUsage().tokens, before, "free work is free — the economy's incentive is structural");
});

test("THE GATE HOLDS: at the limit, new turns refuse with the plain-words state", () => {
  setStopLimit(1000);
  const gate = spendGate();
  assert.equal(gate.allowed, false, "over the limit, the gate closes");
  assert.match(gate.reason, /spending stop/, "the refusal says what it is in plain words");
  assert.match(gate.reason, /continue today/, "and it says what the person can do — agency, not just refusal");
});

test("the stop notice is witnessed ONCE per day — visible without being noise", () => {
  spendGate();
  spendGate();
  spendGate();
  const notices = factoryDb().prepare("SELECT COUNT(*) AS n FROM spend_events WHERE kind = 'stop_notice' AND day = ?").get(new Date().toISOString().slice(0, 10)) as any;
  assert.equal(notices.n, 1, "one notice per day, never spam per turn");
});

test("SPEND EVENTS ARE APPEND-ONLY — cost-stop evidence cannot be rewritten", () => {
  const row = factoryDb().prepare("SELECT id FROM spend_events LIMIT 1").get() as any;
  assert.ok(row, "a spend event exists to attack");
  assert.throws(
    () => factoryDb().prepare("UPDATE spend_events SET kind = 'nothing-happened' WHERE id = ?").run(row.id),
    /append-only|abort/i,
    "rewriting cost-stop evidence is refused structurally",
  );
  assert.throws(
    () => factoryDb().prepare("DELETE FROM spend_events WHERE id = ?").run(row.id),
    /append-only|abort/i,
    "erasing cost-stop evidence is refused structurally",
  );
});

test("CONTINUE TODAY: the person lifts the stop — for today only", () => {
  const result = continueToday();
  assert.equal(result.continued, true);
  const gate = spendGate();
  assert.equal(gate.allowed, true, "the gate reopens on the person's word");
  // tomorrow the stop stands again — proven structurally: continued lives
  // on the DAY row, so a new day starts uncontinued by construction
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const usage = todayUsage(tomorrow);
  assert.equal(usage.continued, false, "continue is never a silent permanent bypass — tomorrow stands on its own");
});

test("raising the limit past today's use lifts the stop on its own", () => {
  // re-stop: drop the limit under usage, then raise it past — no continue needed
  setStopLimit(10);
  assert.equal(spendGate().allowed, false, "the limit dropped under usage — stopped again, continue forgotten is honest");
  setStopLimit(999999999);
  assert.equal(spendGate().allowed, true, "raising past use lifts it — kwant's exact rule, the person's word is instant");
  setStopLimit(0); // restore default for later tests
});

test("limit bounds are kwant's: 0 or 1–10_000_000_000, integers only", () => {
  assert.throws(() => setStopLimit(-5), /bounds/, "negative limits refuse");
  assert.throws(() => setStopLimit(1.5), /bounds/, "fractional limits refuse");
  assert.throws(() => setStopLimit(10_000_000_001), /bounds/, "absurd limits refuse");
  setStopLimit(0);
});

test("SKIPS ARE NOT FAILURES: the held task carries one witnessed event, no attempt", () => {
  const task = createTask({ title: "held work", acceptance: "x", createdBy: "person" });
  const first = markTaskSkipped(task.id, { tokens: 5000, limit: 1000 });
  const second = markTaskSkipped(task.id, { tokens: 5000, limit: 1000 });
  assert.equal(first, true, "the first skip is witnessed");
  assert.equal(second, false, "never twice in a day — visibility without flooding");
  const events = factoryDb().prepare("SELECT * FROM task_events WHERE task_id = ? AND kind = 'spend_skipped'").all(task.id) as any[];
  assert.equal(events.length, 1);
  const detail = JSON.parse(events[0].detail);
  assert.match(detail.note, /not a failure/, "the witness says what a skip IS — a pause, never a punishment");
  const row = factoryDb().prepare("SELECT attempts, state FROM tasks WHERE id = ?").get(task.id) as any;
  assert.equal(row.attempts, 0, "no attempt counted — the skip never spent anything");
});

test("CRYSTAL WORK RUNS FREE THROUGH A STOPPED DAY — the economy's incentive is structural", async () => {
  seedComponents();
  ensureCrystalSchema();
  const WORK = mkdtempSync(join(tmpdir(), "a0-spend-crystal-work-"));
  registerWorkflow({
    name: "stopped-day-writer",
    chain: [{ use: "text.trim" }, { use: "file.write-output" }],
    sampleInput: "  proof  ",
    createdBy: "person",
    workspace: WORK,
  });
  const task = createTask({ title: "Produce output.txt containing FREE", acceptance: "output.txt contains FREE", createdBy: "person", taskClass: "stopped-crystal" });
  addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "FREE" }, requestedBy: "person" });
  coverTask(task.id, "stopped-day-writer", "  FREE  ", "person");
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(task.id);

  setStopLimit(1); // today's measured spend already exceeds this — inference is stopped
  let inferenceCalled = false;
  const spy = async () => {
    inferenceCalled = true;
    return { reply: "should never happen", steps: 1, tokensUsed: 5 };
  };
  const { runnerTick } = await import("../src/kernel/runner.ts");
  const report = await runnerTick(spy as any, () => WORK);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(report.picked, 1, "covered deterministic work is still work the factory owns — the stop prices inference, not ownership");
  assert.equal(inferenceCalled, false, "zero inference — the crystal never pays the stopped meter");
  assert.equal(getTask(task.id)!.state, "verified", "the floor verifies the free work exactly like paid work");
  setStopLimit(0);
});

test("recordSpend is restart-safe truth: totals live in the table, not memory", () => {
  // structural: read the raw row — the truth is the database, not a process variable
  const row = factoryDb().prepare("SELECT tokens FROM daily_spend WHERE day = ?").get(new Date().toISOString().slice(0, 10)) as any;
  assert.ok(row && row.tokens > 0, "the spend survives in sqlite — a restart loses nothing");
});

test("THE TICK INTEGRATION: a stopped day stands the runner down — no inference, honest skips", async () => {
  setStopLimit(1); // any spend today already exceeds this — the gate must hold
  const { runnerTick } = await import("../src/kernel/runner.ts");
  const task = createTask({ title: "never runs today", acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(task.id);
  let executorCalled = false;
  const spy = async () => {
    executorCalled = true;
    return { reply: "should never happen", steps: 1, tokensUsed: 5 };
  };
  const report = await runnerTick(spy as any, () => mkdtempSync(join(tmpdir(), "a0-spend-work-")));
  assert.equal(executorCalled, false, "no turn starts when the stop holds — the gate is where every turn starts");
  assert.match(report.reasons.join(" "), /spending stop/, "the tick says why it stood down");
  const event = factoryDb().prepare("SELECT id FROM task_events WHERE task_id = ? AND kind = 'spend_skipped'").get(task.id);
  assert.ok(event, "the skip is witnessed in the task's own trail");
  const row = factoryDb().prepare("SELECT state FROM tasks WHERE id = ?").get(task.id) as any;
  assert.equal(row.state, "ready", "the task stays ready — held, never punished; tomorrow it runs");
  setStopLimit(0);
});

test("THE TICK INTEGRATION: an open gate lets work flow — the stop is invisible when off", async () => {
  const { runnerTick } = await import("../src/kernel/runner.ts");
  const task = createTask({ title: "runs freely", acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(task.id);
  let executorCalled = false;
  const spy = async () => {
    executorCalled = true;
    return { reply: "done", steps: 1, tokensUsed: 5 };
  };
  await runnerTick(spy as any, () => mkdtempSync(join(tmpdir(), "a0-spend-work2-")));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(executorCalled, true, "no limit is never enforced — work flows as if the stop did not exist");
});
