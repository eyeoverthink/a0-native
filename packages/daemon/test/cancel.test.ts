// cancellation sovereignty laws — earned live 2026-12-17: the first production
// arc produced a cursed task (operator-malformed contract) and the person had
// NO path to retire it — 'cancelled' existed in the state enum with no way to
// reach it. a floor the person cannot stop is a floor that owns the person.
// the laws: the person cancels, the workforce never does, the record tells the
// truth, and operator-caused endings never read as worker incapacity.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-cancel-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, cancelTask, getTask, claimTask, factoryDb } from "../src/kernel/factory.ts";
import { scorecard } from "../src/kernel/trust.ts";

test("the person cancels — from ready, with the reason witnessed", () => {
  const t = createTask({ title: "cancel me " + Date.now(), acceptance: "x", taskClass: "general", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(t.id);
  const cancelled = cancelTask(t.id, "person", "operator error — malformed contract");
  assert.equal(cancelled.state, "cancelled");
  const ev = factoryDb().prepare("SELECT actor, kind, detail FROM task_events WHERE task_id = ? AND kind = 'cancel'").get(t.id) as any;
  assert.ok(ev, "the cancellation is witnessed in the ledger");
  assert.equal(ev.actor, "person");
  assert.match(ev.detail, /malformed contract/, "the reason rides the record — never a silent disappearance");
  assert.ok(getTask(t.id)!.finished_at, "finished_at is set — terminal, accounted");
});

test("THE WORKFORCE NEVER CANCELS — not owners, not anyone but the person", () => {
  const t = createTask({ title: "worker-cancel attack " + Date.now(), acceptance: "x", taskClass: "general", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(t.id);
  assert.throws(() => cancelTask(t.id, "worker-a0", "i give up"), /not worker-a0's to make/, "a worker cancelling its own work is refusal-shaped");
  assert.throws(() => cancelTask(t.id, "evil-bot", "cancelling everything"), /not evil-bot's to make/);
  assert.throws(() => cancelTask(t.id, "kwant", "system cancel"), /not kwant's to make/, "even the system never cancels — endings are the person's");
  assert.notEqual(getTask(t.id)!.state, "cancelled", "the attacks changed nothing");
});

test("cancelled work releases the claim — no zombie ownership", () => {
  const t = createTask({ title: "claimed cancel " + Date.now(), acceptance: "x", taskClass: "general", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(t.id);
  claimTask(t.id, "worker-x");
  cancelTask(t.id, "person", "retired");
  const live = factoryDb().prepare("SELECT id FROM agent_claims WHERE task_id = ? AND released_at IS NULL").all(t.id);
  assert.equal(live.length, 0, "no live claim survives cancellation — the worker's hands are free");
});

test("operator-caused endings NEVER read as worker incapacity — cancelled is outside measurement", () => {
  const cls = "cancelclass" + Date.now();
  const t = createTask({ title: "measurement shield " + Date.now(), acceptance: "x", taskClass: cls, createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(t.id);
  claimTask(t.id, "worker-measured");
  cancelTask(t.id, "person", "operator error");
  const sc = scorecard("worker-measured", cls);
  assert.equal(sc.verified, 0, "nothing verified — correct");
  assert.equal((sc as any).failed ?? 0, 0, "nothing failed — the cancellation is not the worker's failure");
});

test("cancelled is terminal — the state table refuses resurrection by anyone but the person's explicit retry", () => {
  const t = createTask({ title: "terminal cancel " + Date.now(), acceptance: "x", taskClass: "general", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(t.id);
  cancelTask(t.id, "person", "done with this");
  assert.throws(() => cancelTask(t.id, "person", "again"), /impossible from state 'cancelled'/, "even the person cannot re-cancel — terminal means terminal");
  const sc = factoryDb().prepare("SELECT state FROM tasks WHERE id = ?").get(t.id) as any;
  assert.equal(sc.state, "cancelled");
});

test("a question dies with its task — cancellation withdraws what cancellation makes moot", async () => {
  const t = createTask({ title: "doomed with open question " + Date.now(), acceptance: "x", taskClass: "general", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(t.id);
  claimTask(t.id, "worker-x");
  const { askQuestion } = await import("../src/kernel/questions.ts");
  askQuestion(t.id, "worker-x", "which way?", undefined);
  const before = factoryDb().prepare("SELECT status FROM questions WHERE task_id = ?").get(t.id) as any;
  assert.equal(before.status, "open", "the question opens before the death");
  cancelTask(t.id, "person", "superseded");
  const row = factoryDb().prepare("SELECT status, answered_at FROM questions WHERE task_id = ?").get(t.id) as any;
  assert.equal(row.status, "withdrawn", "the question is moot — withdrawal is the honest close, never a fake answer");
  assert.ok(row.answered_at, "the close is timestamped");
  // a question on a LIVING task is untouched — the cascade is scoped to the death
  const alive = createTask({ title: "living with question " + Date.now(), acceptance: "x", taskClass: "general", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(alive.id);
  claimTask(alive.id, "worker-y");
  askQuestion(alive.id, "worker-y", "still need to know?", undefined);
  const aliveQ = factoryDb().prepare("SELECT status FROM questions WHERE task_id = ?").get(alive.id) as any;
  assert.equal(aliveQ.status, "open", "a living task's question stays open");
});
