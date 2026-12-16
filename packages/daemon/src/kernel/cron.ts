// cron.ts — scheduled autonomous execution. the operator writes jobs into
// ~/.agent/cron.json — a file, not a database — and the daemon fires them
// through the same agent loop, the same permission gate, the same laws as
// interactive work. autonomy does not exempt the law.
//
// evidence doctrine: every run writes its full result to
// ~/.agent/cron-runs/<job>/<timestamp>.json. what the daemon did while
// nobody watched is files on disk, inspectable forever.
//
// schedule honesty: v1 is interval-based (every N minutes, optional start
// delay). full cron syntax is a parser rabbit hole admitted honestly —
// intervals cover the real use cases; the shape leaves room to grow.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

function agentHome(): string {
  return process.env.A0_AGENT_HOME || join(homedir(), ".agent");
}

export interface CronJob {
  id: string;
  task: string;
  intervalMinutes: number;
  profile?: string;
  tier?: "ask" | "project_auto" | "full_agency";
  projectRoot?: string;
  enabled: boolean;
  lastRunAt?: string;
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
  if (!job.lastRunAt) return true; // never ran — due immediately
  return nowMs - Date.parse(job.lastRunAt) >= job.intervalMinutes * 60_000;
}

export function dueJobs(nowMs = Date.now()): CronJob[] {
  return loadJobs().filter((j) => isDue(j, nowMs));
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
