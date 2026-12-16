// bot action laws — bots changing the system under kwant's doctrine:
// applied immediately, registered with before/after, undone by the person
// in stack order, capped per turn, secrets never actionable.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-botactions-home-"));

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  routineCreate, routinePause, routineResume, routineUpdate, routineDelete,
  undoAction, listActions, turnChangeCount, ensureBotActionSchema,
} from "../src/kernel/botactions.ts";
import { loadJobs, saveJobs } from "../src/kernel/cron.ts";

beforeEach(() => {
  ensureBotActionSchema();
  saveJobs([]); // a clean registry per test — actions target real routines
});

test("a bot-created routine applies immediately and registers with before/after", () => {
  const r = routineCreate("worker-a", "turn-1", { name: "morning check", instructions: "check the backups", interval_minutes: 60 });
  assert.equal(r.ok, true);
  const jobs = loadJobs();
  assert.equal(jobs.length, 1, "applied means applied — the routine exists NOW");
  const actions = listActions();
  assert.equal(actions.length, 1);
  assert.equal(actions[0].action, "routine_create");
  assert.equal(actions[0].bot, "worker-a");
  assert.equal(actions[0].status, "applied");
  assert.equal(JSON.parse(actions[0].after_json).task, "check the backups", "the after state is the truth of what was made");
});

test("THE TURN CAP: ten changes, then honest refusal — reads never count", () => {
  for (let i = 0; i < 10; i++) {
    const r = routineCreate("worker-a", "turn-capped", { name: `r${i}`, instructions: `job ${i}`, interval_minutes: 60 });
    assert.equal(r.ok, true, `change ${i + 1} applies`);
  }
  assert.equal(turnChangeCount("turn-capped"), 10);
  const eleventh = routineCreate("worker-a", "turn-capped", { name: "too much", instructions: "x", interval_minutes: 60 });
  assert.equal(eleventh.ok, false);
  assert.match(eleventh.error!, /ten changes per turn/, "the refusal says the law in plain language");
  assert.equal(loadJobs().length, 10, "the eleventh never happened");
  // a different turn is a different budget
  const fresh = routineCreate("worker-a", "turn-fresh", { name: "new turn", instructions: "x", interval_minutes: 60 });
  assert.equal(fresh.ok, true, "the cap is per-turn — a bounded event, not a coup");
});

test("SECRETS ARE NEVER ACTIONABLE — key/token/secret/password arguments refuse with directions", () => {
  for (const sneaky of [
    { name: "x", instructions: "x", interval_minutes: 60, api_key: "sk-123" },
    { name: "x", instructions: "x", interval_minutes: 60, nested: { token: "tok" } },
    { name: "x", instructions: "x", interval_minutes: 60, webhook_url: "https://hooks.example.com/secret" },
    { name: "x", instructions: "x", interval_minutes: 60, password: "hunter2" },
  ]) {
    const r = routineCreate("worker-a", "turn-secrets", sneaky as any);
    assert.equal(r.ok, false, JSON.stringify(sneaky));
    assert.match(r.error!, /vault/, "the refusal says where the person does it");
  }
  assert.equal(loadJobs().length, 0, "nothing secret-carrying ever applies");
});

test("undo deletes what was created — and the record never reads 'applied' for an undone change", () => {
  const r = routineCreate("worker-a", "turn-undo", { name: "temporary", instructions: "x", interval_minutes: 30 });
  const id = r.action!.id;
  const targetId = r.action!.target_id;
  assert.equal(loadJobs().length, 1);
  const undo = undoAction(id, "person");
  assert.equal(undo.ok, true);
  const job = loadJobs().find((j) => j.id === targetId);
  assert.ok(job!.deletedAt, "the created routine is deleted — soft, the trash is honest");
  const after = listActions()[0];
  assert.equal(after.status, "undone", "undone means undone — history never reads 'applied' for an undone change");
  assert.ok(after.resolved_at, "the resolution is witnessed");
});

test("undo is PERSON-ONLY — a bot never erases its own tracks", () => {
  const r = routineCreate("worker-a", "turn-selfserve", { name: "x", instructions: "x", interval_minutes: 60 });
  const undo = undoAction(r.action!.id, "worker-a");
  assert.equal(undo.ok, false);
  assert.match(undo.error!, /person/, "the refusal names the law");
  assert.equal(listActions()[0].status, "applied", "still applied — the bot's attempt changed nothing");
});

test("THE STACK LAW: undoing past a newer change refuses — undo the newer first", () => {
  const r = routineCreate("worker-a", "turn-stack", { name: "original", instructions: "v1", interval_minutes: 60 });
  const targetId = r.action!.target_id;
  const createAction = r.action!.id;
  // a newer change to the SAME routine
  const u = routineUpdate("worker-a", "turn-stack", targetId, { instructions: "v2 — edited" });
  assert.equal(u.ok, true);
  // undoing the CREATE while the UPDATE is applied must refuse
  const undoCreate = undoAction(createAction, "person");
  assert.equal(undoCreate.ok, false);
  assert.match(undoCreate.error!, /undo the newer change first/, "undo is a stack, not random access");
  // undoing the newer first works — then the older undoes cleanly
  const undoUpdate = undoAction(u.action!.id, "person");
  assert.equal(undoUpdate.ok, true, "the top of the stack pops first");
  const job = loadJobs().find((j) => j.id === targetId);
  assert.equal(job!.task, "v1", "the update's undo restored the before-state");
  const undoCreate2 = undoAction(createAction, "person");
  assert.equal(undoCreate2.ok, true, "the stack unwound in order — time runs one way");
});

test("update undo restores ONLY what the edit changed — the person's intervening edits stay", () => {
  const r = routineCreate("worker-a", "turn-surgical", { name: "x", instructions: "original instructions", interval_minutes: 60 });
  const targetId = r.action!.target_id;
  const u = routineUpdate("worker-a", "turn-surgical", targetId, { instructions: "bot rewrite" });
  assert.equal(u.ok, true);
  // the person edits the interval in the meantime — their edit is theirs
  const jobs = loadJobs();
  jobs.find((j) => j.id === targetId)!.intervalMinutes = 120;
  saveJobs(jobs);
  undoAction(u.action!.id, "person");
  const job = loadJobs().find((j) => j.id === targetId)!;
  assert.equal(job.task, "original instructions", "the bot's edit reverted");
  assert.equal(job.intervalMinutes, 120, "the person's intervening change SURVIVED — undo restores only what the edit changed");
});

test("pause/resume round-trips honestly through undo", () => {
  const r = routineCreate("worker-a", "turn-pr", { name: "x", instructions: "x", interval_minutes: 60 });
  const targetId = r.action!.target_id;
  const p = routinePause("worker-a", "turn-pr", targetId);
  assert.equal(p.ok, true);
  assert.equal(loadJobs().find((j) => j.id === targetId)!.enabled, false, "paused means paused");
  const undoPause = undoAction(p.action!.id, "person");
  assert.equal(undoPause.ok, true);
  assert.equal(loadJobs().find((j) => j.id === targetId)!.enabled, true, "undoing a pause resumes — the before-state is the truth");
});

test("delete undoes by recreation — the trash window governs, honestly", () => {
  const r = routineCreate("worker-a", "turn-del", { name: "x", instructions: "x", interval_minutes: 60 });
  const targetId = r.action!.target_id;
  const d = routineDelete("worker-a", "turn-del", targetId);
  assert.equal(d.ok, true);
  assert.ok(loadJobs().find((j) => j.id === targetId)!.deletedAt, "deleted means deleted");
  const undo = undoAction(d.action!.id, "person");
  assert.equal(undo.ok, true);
  const job = loadJobs().find((j) => j.id === targetId)!;
  assert.equal(job.deletedAt, undefined, "recreation restores the THING — not the fiction that time reversed");
});

test("double-undo refuses — only applied changes undo", () => {
  const r = routineCreate("worker-a", "turn-double", { name: "x", instructions: "x", interval_minutes: 60 });
  undoAction(r.action!.id, "person");
  const second = undoAction(r.action!.id, "person");
  assert.equal(second.ok, false);
  assert.match(second.error!, /undone/, "the record is honest about its own state");
});

test("outcome fields are never bot-editable — a bot never redefines what 'done' means for its own work", () => {
  const r = routineCreate("worker-a", "turn-outcome", {
    name: "verified work", instructions: "do the thing", interval_minutes: 60,
    acceptance: "the file exists", task_class: "verification",
  });
  assert.equal(r.ok, true);
  const job = loadJobs()[0];
  assert.equal(job.acceptance, "the file exists", "bots MAY design verified routines — with checks, honestly");
  // but update cannot touch them — the update path has no parameter for it at all
  const u = routineUpdate("worker-a", "turn-outcome", job.id, { instructions: "new instructions" } as any);
  assert.equal(u.ok, true);
  const after = loadJobs()[0];
  assert.equal(after.acceptance, "the file exists", "the outcome fields survived the edit untouched");
  assert.equal(after.task, "new instructions");
});

test("the five-minute floor — hyperactive schedules clamp honestly", () => {
  const r = routineCreate("worker-a", "turn-fast", { name: "x", instructions: "x", interval_minutes: 1 });
  assert.equal(r.ok, true);
  assert.equal(loadJobs()[0].intervalMinutes, 5, "kwant's floor: nothing fires more than once per 5 minutes");
});

test("unknown routines refuse in plain language", () => {
  assert.equal(routinePause("worker-a", "turn-x", "no-such-routine").ok, false);
  assert.equal(routineDelete("worker-a", "turn-x", "no-such-routine").ok, false);
  assert.equal(routineUpdate("worker-a", "turn-x", "no-such-routine", { instructions: "x" }).ok, false);
});
