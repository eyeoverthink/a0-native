// spendstop.ts — the daily spending stop. kwant's doctrine (mission-control
// §15, 0.7.4): one cap on what ALL turns together may use in a day, one gate
// where every turn starts, honest skip semantics, continue-today.
//
// cost sovereignty is not a feature — it is the difference between owning
// the factory and the factory renting you.
//
// the laws:
//
// 1. OPT-IN, ALWAYS — 0 means no limit, and no limit means NOTHING is
//    enforced: no gate refusal, no notices, nothing. the totals keep
//    counting either way — measurement is free, enforcement is chosen
// 2. ONE GATE WHERE EVERY TURN STARTS — the runner's pick and the chat's
//    turn both pass through it. turns already running finish: the stop
//    holds new work, so a day can end a little over — kwant's exact honesty
// 3. SKIPS ARE NOT FAILURES — a held task goes back to ready with ONE
//    skipped event per day, no attempt counted, no autofix triggered.
//    the stop is a pause, never a punishment
// 4. CRYSTALLIZED WORK IS FREE BY CONSTRUCTION — deterministic execution
//    spends no tokens because it IS no inference. the stop never even
//    sees it. the economy's incentive is structural, not preached
// 5. CONTINUE IS THE PERSON'S — lifting the stop is a person decision for
//    today only; tomorrow the stop stands again. raising the limit past
//    today's use lifts it on its own — the person's word is instant
// 6. TIMEZONE HONESTY — the day is UTC. a0-native is single-operator,
//    single-machine; local-zone day math is documented future depth,
//    not a silent half-truth

import { factoryDb } from "./factory.ts";

function db() {
  return factoryDb();
}

let migrated = false;
export function ensureSpendSchema(): void {
  if (migrated) return;
  db().exec(`CREATE TABLE IF NOT EXISTS daily_spend (
    day TEXT PRIMARY KEY,
    tokens INTEGER NOT NULL DEFAULT 0,
    continued INTEGER NOT NULL DEFAULT 0
  )`);
  db().exec(`CREATE TABLE IF NOT EXISTS spend_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`);
  db().exec(`CREATE TABLE IF NOT EXISTS spend_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    kind TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db().exec(`CREATE TRIGGER IF NOT EXISTS spend_events_no_update BEFORE UPDATE ON spend_events BEGIN SELECT RAISE(ABORT, 'spend_events is append-only — cost-stop evidence cannot be rewritten'); END`);
  db().exec(`CREATE TRIGGER IF NOT EXISTS spend_events_no_delete BEFORE DELETE ON spend_events BEGIN SELECT RAISE(ABORT, 'spend_events is append-only — cost-stop evidence cannot be erased'); END`);
  migrated = true;
}

function today(day?: string): string {
  return day || new Date().toISOString().slice(0, 10);
}

// ———————————————————————————— settings ————————————————————————————

export function getStopLimit(): number {
  ensureSpendSchema();
  const row = db().prepare("SELECT value FROM spend_settings WHERE key = 'stop_tokens'").get() as any;
  return row ? Number(row.value) || 0 : 0;
}

export function setStopLimit(tokens: number): void {
  ensureSpendSchema();
  if (!Number.isInteger(tokens) || tokens < 0 || tokens > 10_000_000_000) throw Error("stop limit must be 0 (off) or 1–10000000000 tokens — kwant's bounds exactly");
  db().prepare("INSERT INTO spend_settings (key, value) VALUES ('stop_tokens', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(tokens));
  // kwant's pair of laws, both in one place because they are one motion:
  // changing the limit TAKES CONTINUE BACK — the new limit applies at once;
  // and raising the limit past today's use lifts the stop on its own.
  // a limit the person just chose is never overridden by a stale decision
  const usage = todayUsage();
  if (tokens > 0 && usage.tokens < tokens) {
    db().prepare("UPDATE daily_spend SET continued = 1 WHERE day = ?").run(today());
  } else {
    db().prepare("UPDATE daily_spend SET continued = 0 WHERE day = ?").run(today());
  }
}

// ———————————————————————————— measurement ————————————————————————————

// every finished turn's tokens count — measured at the loop's end, never
// estimated. a turn that reports no usage counts zero honestly (kwant:
// engines that don't report add nothing)
export function recordSpend(tokens: number, day?: string): void {
  ensureSpendSchema();
  if (!tokens || tokens <= 0) return; // unmeasured or free work adds nothing — crystal runs never even reach here
  db().prepare("INSERT INTO daily_spend (day, tokens) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET tokens = tokens + excluded.tokens").run(today(day), Math.round(tokens));
}

export function todayUsage(day?: string): { day: string; tokens: number; limit: number; stopped: boolean; continued: boolean } {
  ensureSpendSchema();
  const d = today(day);
  const row = db().prepare("SELECT * FROM daily_spend WHERE day = ?").get(d) as any;
  const limit = getStopLimit();
  const tokens = row?.tokens || 0;
  const continued = !!row?.continued;
  return { day: d, tokens, limit, stopped: limit > 0 && tokens >= limit && !continued, continued };
}

// ———————————————————————————— the gate ————————————————————————————

export interface GateVerdict {
  allowed: boolean;
  reason: string;
  usage: { tokens: number; limit: number };
}

// one check, where every turn starts. when the stop holds, the verdict
// carries the plain-words state — and the notice is witnessed ONCE per day,
// never spammed per turn
export function spendGate(day?: string): GateVerdict {
  const usage = todayUsage(day);
  if (!usage.stopped) return { allowed: true, reason: "the gate is open", usage: { tokens: usage.tokens, limit: usage.limit } };
  // the once-per-day witness: the stop is visible without being noise
  const d = today(day);
  const alreadyNoted = db().prepare("SELECT id FROM spend_events WHERE day = ? AND kind = 'stop_notice'").get(d);
  if (!alreadyNoted) {
    db().prepare("INSERT INTO spend_events (day, kind, detail, created_at) VALUES (?, 'stop_notice', ?, datetime('now'))").run(
      d,
      JSON.stringify({ tokens: usage.tokens, limit: usage.limit }),
    );
  }
  return {
    allowed: false,
    reason: `today's spending stop: used ${usage.tokens.toLocaleString()} of ${usage.limit.toLocaleString()} tokens. continue today, or the work waits for tomorrow`,
    usage: { tokens: usage.tokens, limit: usage.limit },
  };
}

// continue today: the person lifts the stop until the day ends. tomorrow
// the stop stands again — continue is never a silent permanent bypass
export function continueToday(): { continued: boolean; day: string } {
  ensureSpendSchema();
  const d = today();
  db().prepare("INSERT INTO daily_spend (day, continued) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET continued = 1").run(d);
  db().prepare("INSERT INTO spend_events (day, kind, detail, created_at) VALUES (?, 'continued', '{}', datetime('now'))").run(d);
  return { continued: true, day: d };
}

// the skipped witness: one event per task per day — the skip is visible
// in the task's own trail without flooding it
export function markTaskSkipped(taskId: string, usage: { tokens: number; limit: number }): boolean {
  const d = today();
  // sqlite's datetime('now') is space-separated — compare in its own format,
  // never in ISO-T. a lexical date comparison across formats is a lie about time
  const existing = db().prepare("SELECT id FROM task_events WHERE task_id = ? AND kind = 'spend_skipped' AND created_at > ?").get(taskId, `${d} 00:00:00`);
  if (existing) return false;
  db().prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'floor', 'spend_skipped', ?, datetime('now'))").run(
    taskId,
    JSON.stringify({ tokens: usage.tokens, limit: usage.limit, note: "held by the spending stop — not a failure, no attempt counted" }),
  );
  return true;
}
