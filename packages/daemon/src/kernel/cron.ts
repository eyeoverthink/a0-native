// cron.ts — scheduled autonomous execution. the operator writes jobs into
// ~/.agent/cron.json — a file, not a database — and the daemon fires them
// through the same agent loop, the same permission gate, the same laws as
// interactive work. autonomy does not exempt the law.
//
// evidence doctrine: every run writes its full result to
// ~/.agent/cron-runs/<job>/<timestamp>.json. what the daemon did while
// nobody watched is files on disk, inspectable forever.
//
// schedule honesty: v1 was interval-based; the composition arc wired the
// extracted 5-field cron algebra (kernel/cronengine.ts — the dom/dow
// or-semantics law, sunday-7 normalization, iana timezones) into the
// scheduler itself. the kernel does not reimplement time arithmetic —
// it consumes the system's own machinery. that is what a system of
// components means: the parts are not beside the system, they ARE it.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { kernelMatchesCron, kernelParseCron } from "./cronengine.ts";
import { join } from "node:path";
import { homedir } from "node:os";

function agentHome(): string {
  return process.env.A0_AGENT_HOME || join(homedir(), ".agent");
}

export interface CronJob {
  id: string;
  task: string;
  intervalMinutes: number;
  // the composition: full 5-field cron expressions, evaluated through the
  // extracted algebra (kernel/cronengine.ts) — the scheduler consuming the
  // system's own machinery instead of a parallel implementation. when present,
  // cronExpr governs WHEN and intervalMinutes is ignored
  cronExpr?: string;
  cronTimezone?: string;
  profile?: string;
  tier?: "ask" | "project_auto" | "full_agency";
  projectRoot?: string;
  enabled: boolean;
  lastRunAt?: string;
  // — the person's outcome fields (kwant doctrine: class and checks are the
  // person's; bots may change instructions but never these). when present,
  // every run is factory work: a board task with pre-approved checks,
  // verification, trust earning — never a shadow process off the floor
  taskClass?: string;
  acceptance?: string;
  checks?: { kind: string; spec: object; required?: boolean }[];
  // soft delete: undoable within 30 days. an undone delete brings back the
  // class, the acceptance and the checks — they ride with the job
  deletedAt?: string;
  deleteReason?: string;
  // the system-op composition: when present AND in the closed vocabulary,
  // the job dispatches kernel maintenance arithmetic directly — no inference,
  // no floor task, the evidence file the witness. maintenance OF the floor
  // is not work ON it; asking a model to 'please scan drift' is inference
  // deciding what arithmetic owns, which is the doctrine exactly inverted
  systemOp?: string;
}

// THE CLOSED VOCABULARY — maintenance ops the scheduler may dispatch directly.
// closed means closed: an op not in this list is not a system job, full stop.
// the list grows by deliberate composition with law tests, never by accident
// and never by operator typo — a mistyped op simply is not one (fail closed).
export const SYSTEM_OPS = [
  "dream.cycle",      // memory consolidation — sleep.ts dreamCycle
  "drift.scan",       // truth shelf-life re-audit — drift.ts scanDrift
  "goals.monitor",    // keep-this-true evaluation — goals.ts evaluateGoal per active goal
  "crystal.balance",  // the rent roll — what inference cost, what crystallized
  "crystal.propose",  // crystallization drafting — the utility model proposes, the person decides
  "executive.plan",   // division planning cycles — inference internal to the cycle, under law
] as const;

export type SystemOp = (typeof SYSTEM_OPS)[number];

export function isSystemJob(job: CronJob): boolean {
  return typeof job.systemOp === "string" && (SYSTEM_OPS as readonly string[]).includes(job.systemOp);
}

export function loadJobs(): CronJob[] {
  const path = join(agentHome(), "cron.json");
  if (!existsSync(path)) return [];
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((j) => j && typeof j.id === "string" && typeof j.task === "string" && typeof j.intervalMinutes === "number");
  } catch {
    return []; // a corrupt jobs file means no jobs — fail closed, never crash the daemon on operator edits
  }
}

export function saveJobs(jobs: CronJob[]): void {
  writeFileSync(join(agentHome(), "cron.json"), JSON.stringify(jobs, null, 2), "utf8");
}

export function isDue(job: CronJob, nowMs: number): boolean {
  if (!job.enabled) return false;
  if (job.cronExpr) {
    // cron semantics: fire when the CURRENT minute matches the expression —
    // and never twice within the same minute. lastRunAt inside the matching
    // minute means this minute's firing already happened
    let matches = false;
    try {
      matches = kernelMatchesCron(job.cronExpr, new Date(nowMs), job.cronTimezone || undefined);
    } catch {
      return false; // an expression that does not parse never fires — fail closed
    }
    if (!matches) return false;
    if (job.lastRunAt) {
      const lastMs = Date.parse(job.lastRunAt);
      if (Math.floor(lastMs / 60_000) === Math.floor(nowMs / 60_000)) return false;
    }
    return true;
  }
  if (!job.lastRunAt) return true; // never ran — due immediately
  return nowMs - Date.parse(job.lastRunAt) >= job.intervalMinutes * 60_000;
}

// validation is write-time, never fire-time: an invalid expression refuses
// when the job is written, with the algebra's own error as the reason
export function validateCronExpr(expr: string): { ok: boolean; error?: string } {
  try {
    kernelParseCron(expr);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e as Error).message).slice(0, 200) };
  }
}

export function dueJobs(nowMs = Date.now()): CronJob[] {
  return loadJobs().filter((j) => isDue(j, nowMs) && !j.deletedAt);
}

// soft delete — nothing is destroyed, everything is undoable. the job stops
// firing but its shape (class, acceptance, checks included) survives 30 days
export function deleteJob(jobId: string, reason = ""): { ok: boolean; error?: string } {
  const jobs = loadJobs();
  const job = jobs.find((j) => j.id === jobId);
  if (!job) return { ok: false, error: "no such job" };
  if (job.deletedAt) return { ok: false, error: "already deleted — the trash is honest about what's in it" };
  job.deletedAt = new Date().toISOString();
  job.deleteReason = reason.slice(0, 200);
  saveJobs(jobs);
  return { ok: true };
}

const UNDO_WINDOW_DAYS = 30;

export function restoreJob(jobId: string): { ok: boolean; error?: string } {
  const jobs = loadJobs();
  const job = jobs.find((j) => j.id === jobId);
  if (!job) return { ok: false, error: "no such job" };
  if (!job.deletedAt) return { ok: false, error: "not deleted — nothing to undo" };
  const ageDays = (Date.now() - Date.parse(job.deletedAt)) / 86_400_000;
  if (ageDays > UNDO_WINDOW_DAYS) {
    return { ok: false, error: `deleted ${Math.floor(ageDays)} days ago — past the ${UNDO_WINDOW_DAYS}-day undo window, honestly gone` };
  }
  delete job.deletedAt;
  delete job.deleteReason;
  saveJobs(jobs);
  return { ok: true };
}

// hard purge: only the truly expired — called by the daemon occasionally.
// the ONLY permanent deletion anywhere in cron, and only after the window
export function purgeExpiredDeletes(): string[] {
  const jobs = loadJobs();
  const keep = jobs.filter((j) => !j.deletedAt || (Date.now() - Date.parse(j.deletedAt)) / 86_400_000 <= UNDO_WINDOW_DAYS);
  const purged = jobs.filter((j) => !keep.includes(j)).map((j) => j.id);
  if (purged.length) saveJobs(keep);
  return purged;
}

function runsDir(jobId: string): string {
  const safe = jobId.replace(/[^\w-]/g, "_").slice(0, 48);
  const dir = join(agentHome(), "cron-runs", safe);
  mkdirSync(dir, { recursive: true });
  return dir;
}

// record a run: the evidence file is the point — everything else is metadata
export function recordRun(job: CronJob, result: unknown): { evidencePath: string } {
  const dir = runsDir(job.id);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = join(dir, `${stamp}.json`);
  writeFileSync(path, JSON.stringify({ job: job.id, task: job.task, at: new Date().toISOString(), result }, null, 2), "utf8");

  // lastRunAt persists into the jobs file itself — the file is the state
  const jobs = loadJobs();
  const idx = jobs.findIndex((j) => j.id === job.id);
  if (idx >= 0) {
    jobs[idx].lastRunAt = new Date().toISOString();
    saveJobs(jobs);
  }
  return { evidencePath: path };
}

export function listRuns(jobId: string, limit = 20): string[] {
  const dir = runsDir(jobId);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().slice(-limit).reverse();
}

// the scheduler tick: fire every due job through the executor the daemon
// injects. the cron module owns WHEN, the daemon owns HOW — the loop with
// its gate is the only execution path that exists.
export async function tick(
  execute: (job: CronJob) => Promise<unknown>,
  nowMs = Date.now(),
): Promise<{ fired: string[]; errors: { job: string; error: string }[] }> {
  const fired: string[] = [];
  const errors: { job: string; error: string }[] = [];
  for (const job of dueJobs(nowMs)) {
    try {
      const result = await execute(job);
      recordRun(job, result);
      fired.push(job.id);
    } catch (e) {
      const error = String((e as Error).message || e).slice(0, 200);
      recordRun(job, { error, honest: false });
      errors.push({ job: job.id, error });
    }
  }
  return { fired, errors };
}

// ———————————————————————————— routines as factory work ————————————————————————————
// kwant doctrine: a routine with outcomes runs ON the floor. the board task
// gets the class, the acceptance, and a copy of each check pre-approved by
// the person (the person approved them when they configured the routine).
// the run verifies or fails honestly — scheduled work is never a shadow
// process off the floor, never trusted because nobody watched.
//
// the worker identity is routine-<job>: it earns trust per class exactly
// like any worker. autonomy does not exempt measurement.

export interface FactoryRunResult {
  taskId: string;
  verdict: string;
  reason: string;
  factoryWork: true;
}

export function jobIsFactoryWork(job: CronJob): boolean {
  return !!(job.acceptance || (job.checks && job.checks.length) || job.taskClass);
}

// ONE identity per job — the floor owner, the loop's agentId, the trust
// earner. a question the routine asks is owned by the same identity that
// works the task, or ownership enforcement rightly refuses it
export function routineWorkerId(job: CronJob): string {
  return `routine-${job.id.replace(/[^\w-]/g, "_").slice(0, 32)}`;
}

export async function runJobAsFactoryWork(
  job: CronJob,
  workspace: string,
  execute: (prompt: string, ws: string) => Promise<{ reply: string; steps: number; tokensUsed?: number }>,
): Promise<FactoryRunResult> {
  const { createTask, addCheck, promoteIfReady, runTaskCycle } = await import("./factory.ts");
  const workerId = routineWorkerId(job);
  const task = createTask({
    title: job.task.slice(0, 300),
    acceptance: (job.acceptance || job.task).slice(0, 4000),
    createdBy: "person", // the person configured the routine — the actor is honest
    taskClass: job.taskClass || "general",
    sourceKind: "routine",
    sourceId: job.id,
  } as any);
  for (const check of job.checks || []) {
    addCheck(task.id, { kind: check.kind, spec: check.spec, required: check.required !== false, requestedBy: "person" });
  }
  promoteIfReady(task.id);
  const cycle = await runTaskCycle(task.id, workerId, workspace, execute as any);
  return { taskId: task.id, verdict: cycle.verdict, reason: cycle.reason, factoryWork: true };
}
