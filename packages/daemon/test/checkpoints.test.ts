// checkpoint law tests — surgery, not amputation. the undo restores exactly
// what the task changed, honestly reports what it couldn't, and never
// clobbers later work.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-ckpt-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { checkpointBefore, checkpointAfter, taskChangeSet, undoTask } from "../src/kernel/checkpoints.ts";
import { createTask, factoryDb } from "../src/kernel/factory.ts";

function makeWorkspace(): string {
  const ws = mkdtempSync(join(tmpdir(), "a0-ckpt-work-"));
  writeFileSync(join(ws, "existing.txt"), "original content");
  mkdirSync(join(ws, "sub"), { recursive: true });
  writeFileSync(join(ws, "sub", "nested.txt"), "nested original");
  return ws;
}

function taskInDb(): string {
  const t = createTask({ title: "checkpoint test", acceptance: "done", createdBy: "person", taskClass: "ckpt" });
  return t.id;
}

test("the before-state exists before the first mutation — by construction", () => {
  const ws = makeWorkspace();
  const taskId = taskInDb();
  const before = checkpointBefore(taskId, ws);
  writeFileSync(join(ws, "new-work.txt"), "the task's output");
  checkpointAfter(before.checkpointId);
  const set = taskChangeSet(before.checkpointId);
  assert.deepEqual(set, [{ path: "new-work.txt", status: "added" }], "the change set is exact and enumerable");
});

test("SURGERY: added files are removed, modified files restored, nothing else touched", () => {
  const ws = makeWorkspace();
  const taskId = taskInDb();
  const before = checkpointBefore(taskId, ws);
  // the task creates one file and modifies another
  writeFileSync(join(ws, "created-by-task.txt"), "task output");
  writeFileSync(join(ws, "existing.txt"), "modified by task");
  checkpointAfter(before.checkpointId);
  // unrelated work happens AFTER the task window — the change set is temporal:
  // everything inside the window is attributed to the task (causality can't be
  // proven, honestly), everything outside it is never in scope
  writeFileSync(join(ws, "unrelated.txt"), "not the task's business");

  const report = undoTask(taskId, "person");
  assert.deepEqual(report.undone.sort(), ["created-by-task.txt", "existing.txt"].sort());
  assert.equal(existsSync(join(ws, "created-by-task.txt")), false, "the task's creation is gone");
  assert.equal(readFileSync(join(ws, "existing.txt"), "utf8"), "original content", "the modification is reversed to before-content");
  assert.equal(readFileSync(join(ws, "unrelated.txt"), "utf8"), "not the task's business", "outside the window is never in scope");
});

test("THE CHANGED-SINCE LAW: later work is never clobbered — honestly listed as not undone", () => {
  const ws = makeWorkspace();
  const taskId = taskInDb();
  const before = checkpointBefore(taskId, ws);
  writeFileSync(join(ws, "existing.txt"), "task version");
  checkpointAfter(before.checkpointId);
  // LATER work — after the task finished — changes the same file
  writeFileSync(join(ws, "existing.txt"), "someone else's later work");

  const report = undoTask(taskId, "person");
  assert.equal(report.undone.length, 0, "nothing undone — the file moved on");
  assert.equal(report.notUndone.length, 1);
  assert.match(report.notUndone[0].reason, /changed since the task touched it/);
  assert.equal(readFileSync(join(ws, "existing.txt"), "utf8"), "someone else's later work", "later work survives the undo — never clobbered");
});

test("deleted files are brought back — unless later work occupies the path", () => {
  const ws = makeWorkspace();
  const taskId = taskInDb();
  const before = checkpointBefore(taskId, ws);
  unlinkSync(join(ws, "sub", "nested.txt"));
  checkpointAfter(before.checkpointId);

  const report = undoTask(taskId, "person");
  assert.deepEqual(report.undone, [join("sub", "nested.txt").replace(/\\/g, "/")].map((p) => p) as any, "the deletion is reversed");
  assert.equal(readFileSync(join(ws, "sub", "nested.txt"), "utf8"), "nested original", "the content returns exactly");
});

test("the resurrection doctrine: undo snapshots the present before restoring", () => {
  const ws = makeWorkspace();
  const taskId = taskInDb();
  const before = checkpointBefore(taskId, ws);
  writeFileSync(join(ws, "created-by-task.txt"), "x");
  checkpointAfter(before.checkpointId);
  const report = undoTask(taskId, "person");
  assert.ok(report.safetyCommit, "the safety net exists — undo never destroys the present");
});

test("undo is the person's — the workforce never rewrites its own effects", () => {
  const ws = makeWorkspace();
  const taskId = taskInDb();
  const before = checkpointBefore(taskId, ws);
  writeFileSync(join(ws, "x.txt"), "x");
  checkpointAfter(before.checkpointId);
  assert.throws(() => undoTask(taskId, "worker-bot"), /undo is the person's/);
});

test("undo is once — repeat undo is honestly a no-op, not a re-clobber", () => {
  const ws = makeWorkspace();
  const taskId = taskInDb();
  const before = checkpointBefore(taskId, ws);
  writeFileSync(join(ws, "y.txt"), "y");
  checkpointAfter(before.checkpointId);
  undoTask(taskId, "person");
  // new legitimate work at the same path after the undo
  writeFileSync(join(ws, "y.txt"), "new legitimate work");
  const second = undoTask(taskId, "person");
  assert.equal(second.alreadyUndone, true, "the record admits the undo already happened");
  assert.equal(readFileSync(join(ws, "y.txt"), "utf8"), "new legitimate work", "the second undo touches nothing");
});

test("undo without a before-state is refused, never guessed", () => {
  const taskId = taskInDb();
  assert.throws(() => undoTask(taskId, "person"), /no checkpoint/, "undo never travels into a void");
});

test("the undo is ledgered in the task's permanent record", () => {
  const ws = makeWorkspace();
  const taskId = taskInDb();
  const before = checkpointBefore(taskId, ws);
  writeFileSync(join(ws, "z.txt"), "z");
  checkpointAfter(before.checkpointId);
  undoTask(taskId, "person");
  const events = factoryDb().prepare("SELECT * FROM task_events WHERE task_id = ? AND kind = 'undo'").all(taskId);
  assert.equal(events.length, 1, "the undo is in the append-only record");
});
