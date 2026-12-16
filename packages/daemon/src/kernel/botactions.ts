// bot actions — bots changing the system, kwant's doctrine:
// applied immediately, logged with before and after, undoable by the person.
//
// the laws this port keeps:
//
//   1. THE REGISTER IS THE TRUTH — every change a bot makes to the system is
//      logged with bot, turn, before and after. there is no management change
//      outside the register. what is not registered did not happen through
//      the workforce — it happened through the person.
//   2. APPLIED MEANS APPLIED, UNDONE MEANS UNDONE — the status is the truth
//      of the record: an undone change never reads 'applied'. history never
//      reads "Done" for an undone change — kwant's exact epistemic hygiene.
//   3. UNDO IS A STACK, NOT RANDOM ACCESS — undoing a change while a NEWER
//      applied change to the same target exists refuses: undo the newer
//      change first. time runs one way.
//   4. UNDO IMPOSSIBILITY IS HONEST — when a change can never be undone,
//      undo_reason says why, in plain language, at the moment of the change.
//   5. THE TURN CAP — ten changes per turn; read-only tools never count.
//      a bot reorganizing the system is a bounded event, not a coup.
//   6. SECRETS ARE NEVER BOT-ACTIONABLE — arguments carrying keys, tokens,
//      secrets or passwords refuse with directions to where the person does
//      it. the vault doctrine, aligned: capability never smuggles authority.
//   7. DELETED THINGS UNDO BY RECREATION — a recreated target gets a new id;
//      the action is honestly retargeted. undo restores the THING, not the
//      fiction that time reversed.
//
// v1 scope honesty: routine actions (a0-native's cron jobs are kwant's
// routines). bot/settings/channel actions are the documented extension —
// a0-native's single-operator shape makes routines the honest core.

import { randomUUID } from "node:crypto";
import { factoryDb } from "./factory.ts";
import { loadJobs, saveJobs, deleteJob, restoreJob, type CronJob } from "./cron.ts";

export type ActionStatus = "applied" | "undone" | "pending" | "confirmed" | "declined";

export interface BotAction {
  id: string;
  bot: string;
  turn_key: string;
  action: string;
  target_kind: string;
  target_id: string;
  before_json: string;
  after_json: string;
  status: ActionStatus;
  undo_reason: string | null;
  summary: string;
  created_at: string;
  resolved_at: string | null;
}

export function ensureBotActionSchema(): void {
  factoryDb().exec(`CREATE TABLE IF NOT EXISTS bot_actions (
    id TEXT PRIMARY KEY,
    bot TEXT NOT NULL,
    turn_key TEXT NOT NULL,
    action TEXT NOT NULL,
    target_kind TEXT NOT NULL,
    target_id TEXT NOT NULL,
    before_json TEXT NOT NULL DEFAULT '{}',
    after_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL,
    undo_reason TEXT,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL,
    resolved_at TEXT
  )`);
}

// ———————————————————————————— the turn cap ————————————————————————————

const TURN_CAP = 10;

export function turnChangeCount(turnKey: string): number {
  ensureBotActionSchema();
  const row = factoryDb().prepare(
    "SELECT COUNT(*) n FROM bot_actions WHERE turn_key = ? AND created_at > datetime('now', '-10 minutes')",
  ).get(turnKey) as any;
  return row.n;
}

// ———————————————————————————— the secrets refusal ————————————————————————————

const SECRETISH = /key|token|secret|password|webhook/i;

function scanSecrets(args: unknown, path = ""): string | null {
  if (typeof args !== "object" || args === null) return null;
  for (const [k, v] of Object.entries(args as Record<string, unknown>)) {
    if (SECRETISH.test(k)) return k;
    if (typeof v === "object" && v !== null) {
      const found = scanSecrets(v, `${path}${k}.`);
      if (found) return found;
    }
  }
  return null;
}

// ———————————————————————————— the register ————————————————————————————

function record(
  bot: string, turnKey: string, action: string, targetKind: string, targetId: string,
  before: unknown, after: unknown, summary: string, undoReason: string | null = null,
): BotAction {
  ensureBotActionSchema();
  const id = randomUUID();
  factoryDb().prepare(
    `INSERT INTO bot_actions (id, bot, turn_key, action, target_kind, target_id, before_json, after_json, status, undo_reason, summary, created_at)
     VALUES (?,?,?,?,?,?,?,?, 'applied', ?, ?, datetime('now'))`,
  ).run(id, bot, turnKey, action, targetKind, targetId, JSON.stringify(before ?? {}), JSON.stringify(after ?? {}), undoReason, summary.slice(0, 300));
  return getAction(id)!;
}

export function getAction(id: string): BotAction | null {
  ensureBotActionSchema();
  return (factoryDb().prepare("SELECT * FROM bot_actions WHERE id = ?").get(id) as BotAction) ?? null;
}

export function listActions(limit = 200): BotAction[] {
  ensureBotActionSchema();
  return factoryDb().prepare("SELECT * FROM bot_actions ORDER BY created_at DESC, rowid DESC LIMIT ?").all(limit) as BotAction[];
}

// ———————————————————————————— the actions ————————————————————————————

export interface ActionResult {
  ok: boolean;
  error?: string;
  action?: BotAction;
}

function capCheck(turnKey: string): string | null {
  const n = turnChangeCount(turnKey);
  return n >= TURN_CAP
    ? `ten changes per turn — this turn already made ${n}. the system reorganizes in bounded events; ask the person for the rest`
    : null;
}

export function routineCreate(
  bot: string, turnKey: string,
  args: { name: string; instructions: string; interval_minutes: number; acceptance?: string; task_class?: string },
): ActionResult {
  const cap = capCheck(turnKey);
  if (cap) return { ok: false, error: cap };
  const leaked = scanSecrets(args);
  if (leaked) return { ok: false, error: `'${leaked}' looks like a secret — secrets are never bot-actionable. the person stores them in the vault` };
  if (!args.name?.trim()) return { ok: false, error: "a routine needs a name" };
  if (!args.instructions?.trim()) return { ok: false, error: "a routine needs instructions — what does it do when it runs?" };
  const minutes = Math.max(Math.round(args.interval_minutes || 0), 5); // kwant: nothing fires more than once per 5 minutes
  if (!(minutes >= 5)) return { ok: false, error: "the interval must be at least 5 minutes" };
  const job: CronJob = {
    id: `routine-${randomUUID().slice(0, 8)}`,
    task: args.instructions.slice(0, 2000),
    intervalMinutes: minutes,
    enabled: true,
    // outcome fields make it factory work — a routine the bot designs with
    // acceptance checks is verified work on the floor, never a shadow process
    ...(args.acceptance ? { acceptance: args.acceptance.slice(0, 1000) } : {}),
    ...(args.task_class ? { taskClass: args.task_class.slice(0, 100) } : {}),
  };
  const jobs = loadJobs();
  jobs.push(job);
  saveJobs(jobs);
  const action = record(
    bot, turnKey, "routine_create", "routine", job.id, null, job,
    `created routine '${args.name.slice(0, 60)}', every ${minutes} minutes${args.acceptance ? ", verified on the floor" : ""}`,
  );
  return { ok: true, action };
}

export function routinePause(bot: string, turnKey: string, routineId: string): ActionResult {
  const cap = capCheck(turnKey);
  if (cap) return { ok: false, error: cap };
  const jobs = loadJobs();
  const job = jobs.find((j) => j.id === routineId || j.id.endsWith(routineId));
  if (!job) return { ok: false, error: "no such routine" };
  const before = { enabled: job.enabled };
  job.enabled = false;
  saveJobs(jobs);
  const action = record(bot, turnKey, "routine_pause", "routine", job.id, before, { enabled: false }, `paused routine '${job.task.slice(0, 50)}'`);
  return { ok: true, action };
}

export function routineResume(bot: string, turnKey: string, routineId: string): ActionResult {
  const cap = capCheck(turnKey);
  if (cap) return { ok: false, error: cap };
  const jobs = loadJobs();
  const job = jobs.find((j) => j.id === routineId || j.id.endsWith(routineId));
  if (!job) return { ok: false, error: "no such routine" };
  const before = { enabled: job.enabled };
  job.enabled = true;
  saveJobs(jobs);
  const action = record(bot, turnKey, "routine_resume", "routine", job.id, before, { enabled: true }, `resumed routine '${job.task.slice(0, 50)}'`);
  return { ok: true, action };
}

export function routineUpdate(
  bot: string, turnKey: string,
  routineId: string, args: { instructions?: string; interval_minutes?: number },
): ActionResult {
  const cap = capCheck(turnKey);
  if (cap) return { ok: false, error: cap };
  const leaked = scanSecrets(args);
  if (leaked) return { ok: false, error: `'${leaked}' looks like a secret — secrets are never bot-actionable. the person stores them in the vault` };
  const jobs = loadJobs();
  const job = jobs.find((j) => j.id === routineId || j.id.endsWith(routineId));
  if (!job) return { ok: false, error: "no such routine" };
  const before: Record<string, unknown> = {};
  // bots may change instructions and cadence — NEVER the outcome fields.
  // class and checks are the person's: a bot redefining what 'done' means
  // for its own work is the auditor grading its own homework
  if (args.instructions !== undefined) { before.task = job.task; job.task = args.instructions.slice(0, 2000); }
  if (args.interval_minutes !== undefined) {
    const minutes = Math.max(Math.round(args.interval_minutes), 5);
    before.intervalMinutes = job.intervalMinutes;
    job.intervalMinutes = minutes;
  }
  if (Object.keys(before).length === 0) return { ok: false, error: "nothing to change — instructions or interval_minutes" };
  saveJobs(jobs);
  const action = record(
    bot, turnKey, "routine_update", "routine", job.id, before,
    { task: job.task, intervalMinutes: job.intervalMinutes },
    `updated routine '${job.task.slice(0, 50)}'`,
  );
  return { ok: true, action };
}

export function routineDelete(bot: string, turnKey: string, routineId: string): ActionResult {
  const cap = capCheck(turnKey);
  if (cap) return { ok: false, error: cap };
  const jobs = loadJobs();
  const job = jobs.find((j) => j.id === routineId || j.id.endsWith(routineId));
  if (!job) return { ok: false, error: "no such routine" };
  const result = deleteJob(job.id, `deleted by ${bot} through bot actions`);
  if (!result.ok) return { ok: false, error: result.error };
  // undo recreates — the cron trash keeps the job for 30 days, so restore
  // is honest recreation, not reversal fiction
  const action = record(bot, turnKey, "routine_delete", "routine", job.id, job, null, `deleted routine '${job.task.slice(0, 50)}' — undo restores it`);
  return { ok: true, action };
}

// ———————————————————————————— undo — the stack law ————————————————————————————

export function undoAction(id: string, actor: string): { ok: boolean; error?: string; action?: BotAction } {
  if (actor !== "person") return { ok: false, error: "undo is the person's — a bot never erases its own tracks" };
  const action = getAction(id);
  if (!action) return { ok: false, error: "no such action" };
  if (action.status !== "applied") return { ok: false, error: `this action is ${action.status} — only applied changes undo` };
  if (action.undo_reason) return { ok: false, error: action.undo_reason };
  // THE STACK LAW: a newer applied change to the same target must undo first.
  // time runs one way — undo is not random access into history. rowid is
  // insertion order — ties in second-precision timestamps cannot confuse it
  const db = factoryDb();
  const selfRow = db.prepare("SELECT rowid FROM bot_actions WHERE id = ?").get(id) as any;
  const newer = db.prepare(
    "SELECT id, summary FROM bot_actions WHERE target_kind = ? AND target_id = ? AND status = 'applied' AND rowid > ? ORDER BY rowid DESC LIMIT 1",
  ).get(action.target_kind, action.target_id, selfRow.rowid) as any;
  if (newer) {
    return { ok: false, error: `undo the newer change first: '${newer.summary}' — undo is a stack, not random access` };
  }
  const before = JSON.parse(action.before_json || "null");
  const jobs = loadJobs();
  switch (action.action) {
    case "routine_create": {
      // undo deletes what was created — soft-delete, the trash stays honest
      const result = deleteJob(action.target_id, `undone by the person (action ${action.id.slice(0, 8)})`);
      if (!result.ok) return { ok: false, error: result.error };
      break;
    }
    case "routine_pause": {
      const job = jobs.find((j) => j.id === action.target_id);
      if (!job) return { ok: false, error: "the routine is gone — nothing to restore" };
      job.enabled = (before as any)?.enabled ?? true;
      saveJobs(jobs);
      break;
    }
    case "routine_resume": {
      const job = jobs.find((j) => j.id === action.target_id);
      if (!job) return { ok: false, error: "the routine is gone — nothing to restore" };
      job.enabled = (before as any)?.enabled ?? false;
      saveJobs(jobs);
      break;
    }
    case "routine_update": {
      const job = jobs.find((j) => j.id === action.target_id);
      if (!job) return { ok: false, error: "the routine is gone — nothing to restore" };
      // restore only what the edit changed — what the person changed since stays
      for (const [k, v] of Object.entries(before ?? {})) (job as any)[k] = v;
      saveJobs(jobs);
      break;
    }
    case "routine_delete": {
      // undo recreates — kwant's exact honesty: the trash window governs
      const result = restoreJob(action.target_id);
      if (!result.ok) return { ok: false, error: result.error };
      break;
    }
    default:
      return { ok: false, error: `undo for '${action.action}' is not wired — the action stays honestly applied` };
  }
  db.prepare("UPDATE bot_actions SET status = 'undone', resolved_at = datetime('now') WHERE id = ?").run(id);
  return { ok: true, action: getAction(id)! };
}
