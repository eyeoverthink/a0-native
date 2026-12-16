// routine law tests — scheduled work is factory work: verified, measured,
// undoable. never a shadow process off the floor.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-routine-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runJobAsFactoryWork, jobIsFactoryWork, deleteJob, restoreJob, saveJobs, loadJobs, routineWorkerId, type CronJob } from "../src/kernel/cron.ts";
import { getTask, factoryDb } from "../src/kernel/factory.ts";

function jobWith(overrides: Partial<CronJob>): CronJob {
  return { id: `job-${Math.random().toString(36).slice(2, 8)}`, task: "write the report", intervalMinutes: 60, enabled: true, ...overrides };
}

test("a routine with outcomes runs ON the floor — verified by execution, not trust", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-routine-ws-"));
  const job = jobWith({
    acceptance: "report.txt exists containing the word weekly",
    checks: [{ kind: "file_contains", spec: { path: "report.txt", text: "weekly" } }],
    taskClass: "reporting",
  });
  assert.equal(jobIsFactoryWork(job), true);
  const executor = async (_prompt: string, w: string) => {
    writeFileSync(join(w, "report.txt"), "the weekly report");
    return { reply: "report written", steps: 2, tokensUsed: 400 };
  };
  const result = await runJobAsFactoryWork(job, ws, executor as any);
  assert.equal(result.verdict, "verified", "scheduled work verifies exactly like interactive work");
  const task = getTask(result.taskId)!;
  assert.equal(task.source_kind, "routine", "the board knows where this work came from");
  assert.equal(task.task_class, "reporting", "the class rides with the run — trust accrues per class");
  assert.equal(task.owner, routineWorkerId(job), "the routine is a worker identity — measured like any worker");
});

test("the person's checks are born pre-approved — configuration IS the approval", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-routine-ws-"));
  const job = jobWith({ checks: [{ kind: "file_exists", spec: { path: "x.txt" } }] });
  const executor = async (_p: string, w: string) => {
    writeFileSync(join(w, "x.txt"), "x");
    return { reply: "done", steps: 1, tokensUsed: 50 };
  };
  const result = await runJobAsFactoryWork(job, ws, executor as any);
  const checks = factoryDb().prepare("SELECT * FROM outcome_checks WHERE task_id = ?").all(result.taskId) as any[];
  assert.ok(checks.length >= 1);
  assert.equal(checks[0].approved, 1, "the person approved these when they configured the routine");
  assert.equal(checks[0].requested_by, "person", "the actor is honest — never the routine itself");
});

test("a routine's failure is honest failure — no special treatment for the unattended", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-routine-ws-"));
  const job = jobWith({ acceptance: "missing.txt exists", checks: [{ kind: "file_exists", spec: { path: "missing.txt" } }] });
  const executor = async () => ({ reply: "I did nothing useful", steps: 1, tokensUsed: 50 });
  const result = await runJobAsFactoryWork(job, ws, executor as any);
  assert.notEqual(result.verdict, "verified", "failed routine work fails — nobody watching changes nothing");
  assert.equal(existsSync(join(ws, "missing.txt")), false);
});

test("measured cost: routine tokens charge against the task honestly", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-routine-ws-"));
  const job = jobWith({ checks: [{ kind: "file_exists", spec: { path: "y.txt" } }] });
  const executor = async (_p: string, w: string) => {
    writeFileSync(join(w, "y.txt"), "y");
    return { reply: "done", steps: 1, tokensUsed: 1234 };
  };
  const result = await runJobAsFactoryWork(job, ws, executor as any);
  const task = getTask(result.taskId)!;
  assert.ok(task.spent_tokens >= 1234, `the cost is measured — spent ${task.spent_tokens}, never invisible because unattended`);
});

test("jobs without outcomes run as before — honest backward compatibility", () => {
  const plain = jobWith({});
  assert.equal(jobIsFactoryWork(plain), false, "no acceptance, no checks, no class — not factory work");
});

test("soft delete: the job stops firing but its shape survives — undoable", () => {
  const job = jobWith({ taskClass: "kept-class", acceptance: "kept acceptance", checks: [{ kind: "file_exists", spec: { path: "k.txt" } }] });
  saveJobs([job]);
  const del = deleteJob(job.id, "testing the trash");
  assert.equal(del.ok, true);
  const jobs = loadJobs();
  assert.ok(jobs[0].deletedAt, "deleted, not destroyed");
  assert.equal(jobs[0].taskClass, "kept-class", "the class rides with the job into the trash");
  assert.equal(jobs[0].acceptance, "kept acceptance");
  assert.equal(jobs[0].checks!.length, 1, "the checks survive too");
});

test("UNDO: an undone delete brings back the class, acceptance and checks", () => {
  const job = jobWith({ taskClass: "restored-class", acceptance: "restored", checks: [{ kind: "file_exists", spec: { path: "r.txt" } }] });
  saveJobs([job]);
  deleteJob(job.id);
  const res = restoreJob(job.id);
  assert.equal(res.ok, true);
  const restored = loadJobs()[0];
  assert.equal(restored.deletedAt, undefined, "firing again");
  assert.equal(restored.taskClass, "restored-class", "the class came back");
  assert.equal(restored.acceptance, "restored");
  assert.equal(restored.checks![0].kind, "file_exists", "the checks came back");
});

test("the undo window is honest — 30 days, then truly gone", () => {
  const job = jobWith({});
  saveJobs([job]);
  deleteJob(job.id);
  // age the delete past the window
  const jobs = loadJobs();
  jobs[0].deletedAt = new Date(Date.now() - 31 * 86_400_000).toISOString();
  saveJobs(jobs);
  const res = restoreJob(job.id);
  assert.equal(res.ok, false);
  assert.match(res.error!, /undo window/, "the window is honestly bounded — undo forever is not undo");
});

test("deleted jobs never fire — the trash is not a schedule", async () => {
  const job = jobWith({ enabled: true });
  saveJobs([job]);
  deleteJob(job.id);
  const { dueJobs } = await import("../src/kernel/cron.ts");
  assert.equal(dueJobs().filter((j) => j.id === job.id).length, 0, "deleted means silent");
});
