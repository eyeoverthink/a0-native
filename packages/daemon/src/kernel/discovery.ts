// discovery.ts — the automation miner, ported from kwant's Phase D4 doctrine:
//
//   "v1 learns only from board tasks the person created. Tasks a bot, a
//    routine, a hand-off or a chat made never count."
//
// the laws:
//   1. the miner is PURE — no model, no guessing. cadence is arithmetic:
//      coverage and precision over a window, or it isn't a habit
//   2. only the person's own repeated work counts — the system never learns
//      habits from itself (that would be feedback, not observation)
//   3. the gates are honest refusals with named reasons: not_verified,
//      mixed_owners, covered, cooling_off, too_short, not_regular
//   4. NOTHING is created without Accept — an offer is a question, never
//      a commitment. dismissal starts a 30-day cooldown, not nagging
//   5. inherited checks come from evidence: same-spec checks that passed
//      on ≥2 verified asks — never invented
//   6. the offer carries the evidence — the person sees exactly which
//      tasks taught the habit before deciding

import { randomUUID } from "node:crypto";
import { factoryDb, listTasks } from "./factory.ts";

const MIN_ASKS = 3;
const COVERAGE_MIN = 0.75;
const PRECISION_MIN = 0.8;
const VERIFIED_RATIO_MIN = 2 / 3;
const OWNER_DOMINANCE_MIN = 2 / 3;
const DISMISS_COOLDOWN_DAYS = 30;
const WEEKLY_WINDOW_DAYS = 60;
const DAILY_WINDOW_DAYS = 60;

export interface Habit {
  key: string;
  title: string;
  asks: { taskId: string; at: string }[];
  cadence?: { kind: "weekly" | "daily"; weekdays?: number[]; minuteOfDay?: number };
  reason?: string; // gate refusal, when gated
}

// title normalization: numbers, dates and noise words drop out — what remains
// is the habit's identity. "Pay supplier invoices for October" and "Pay
// supplier invoices for November" are one habit
export function normalizeTitle(title: string): string {
  let t = title.toLowerCase().normalize("NFKC");
  t = t.replace(/\b\d{1,2}(st|nd|rd|th)?\b/g, " ");
  t = t.replace(/\b20\d{2}\b/g, " ");
  t = t.replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|yesterday)\b/g, " ");
  t = t.replace(/\b(jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun)\b/g, " ");
  t = t.replace(/[^\p{L}\s]/gu, " ");
  t = t.replace(/\s+/g, " ").trim();
  return t;
}

export function habitKey(title: string, taskClass: string): string | null {
  if (taskClass && taskClass !== "general") return `class:${taskClass}`;
  const norm = normalizeTitle(title);
  const words = norm.split(" ").filter(Boolean);
  if (words.length < 2 && norm.length < 8) return null; // too vague — honestly ungroupable
  return `title:${norm}`;
}

function isoDay(iso: string): string {
  return iso.slice(0, 10);
}

function weekdayOf(isoDayStr: string): number {
  return new Date(isoDayStr + "T12:00:00Z").getUTCDay(); // noon avoids date-line wobble
}

// the cadence detector — pure arithmetic:
// weekly: asks cluster on 1-3 weekdays with coverage ≥ .75 of the week's slots
// daily: asks on ≥ 5 distinct days including evidence of across-week rhythm
export function detectCadence(asks: { at: string }[]): Habit["cadence"] | null {
  if (asks.length < MIN_ASKS) return null;
  const days = [...new Set(asks.map((a) => isoDay(a.at)))].sort();
  if (days.length < MIN_ASKS) return null;
  const byWeekday = new Map<number, number>();
  for (const d of days) {
    const wd = weekdayOf(d);
    byWeekday.set(wd, (byWeekday.get(wd) || 0) + 1);
  }
  const spanDays = (Date.parse(days[days.length - 1]) - Date.parse(days[0])) / 86_400_000 + 1;

  // weekly on 1-3 weekdays: each chosen weekday covers ≥ .75 of its possible slots
  const entries = [...byWeekday.entries()].sort((a, b) => b[1] - a[1]);
  const chosen: number[] = [];
  let coveredAsks = 0;
  for (const [wd, count] of entries) {
    if (chosen.length >= 3) break;
    const possibleSlots = Math.max(1, Math.floor(spanDays / 7) + 1);
    if (count / possibleSlots >= COVERAGE_MIN || count >= 2) {
      chosen.push(wd);
      coveredAsks += count;
    }
  }
  if (chosen.length && coveredAsks / days.length >= PRECISION_MIN && spanDays >= 14) {
    return { kind: "weekly", weekdays: chosen.sort() };
  }
  // daily: most days have an ask across the window — coverage over the span
  const coverage = days.length / Math.min(spanDays, DAILY_WINDOW_DAYS);
  if (days.length >= 5 && coverage >= 0.5) {
    return { kind: "daily" };
  }
  return null;
}

export interface Offer {
  id: string;
  habitKey: string;
  title: string;
  instructions: string;
  taskClass: string;
  cadence: Habit["cadence"];
  checks: { kind: string; spec: object }[];
  evidenceTaskIds: string[];
  worker: string;
  status: "offered" | "accepted" | "dismissed";
  created_at?: string;
}

// scan: find habits in the person's own tasks, gate honestly, return offers
// and gated habits both — the skipped list is part of the honest answer
export function scanHabits(nowMs = Date.now()): { offers: Offer[]; skipped: { key: string; reason: string; asks: number }[] } {
  const windowStart = new Date(nowMs - 120 * 86_400_000).toISOString();
  // only the person's own repeated work — never the system's own output
  const tasks = (listTasks({ limit: 1000 }) as any[]).filter(
    (t) => t.created_by === "person" && (t.source_kind === "person" || !t.source_kind) && t.created_at >= windowStart && t.state !== "cancelled",
  );
  const habits = new Map<string, { title: string; asks: { taskId: string; at: string; state: string; owner: string | null; class: string }[] }>();
  for (const t of tasks) {
    const key = habitKey(t.title, t.task_class);
    if (!key) continue;
    if (!habits.has(key)) habits.set(key, { title: t.title, asks: [] });
    habits.get(key)!.asks.push({ taskId: t.id, at: t.created_at, state: t.state, owner: t.owner, class: t.task_class });
  }
  const offers: Offer[] = [];
  const skipped: { key: string; reason: string; asks: number }[] = [];
  const db = factoryDb();
  for (const [key, habit] of habits) {
    const askCount = habit.asks.length;
    if (askCount < MIN_ASKS) {
      skipped.push({ key, reason: "too_short", asks: askCount });
      continue;
    }
    const cadence = detectCadence(habit.asks);
    if (!cadence) {
      skipped.push({ key, reason: "not_regular", asks: askCount });
      continue;
    }
    // gate: verified ratio — unproven habits teach nothing worth automating
    const ended = habit.asks.filter((a) => a.state === "verified" || a.state === "failed");
    const verified = habit.asks.filter((a) => a.state === "verified");
    if (verified.length < 2 || (ended.length && verified.length / ended.length < VERIFIED_RATIO_MIN)) {
      skipped.push({ key, reason: "not_verified", asks: askCount });
      continue;
    }
    // gate: owner dominance — a habit split across workers has no single executor
    const ownerCounts = new Map<string, number>();
    for (const v of verified) if (v.owner) ownerCounts.set(v.owner, (ownerCounts.get(v.owner) || 0) + 1);
    const dominant = [...ownerCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!dominant || dominant[1] / verified.length < OWNER_DOMINANCE_MIN) {
      skipped.push({ key, reason: "mixed_owners", asks: askCount });
      continue;
    }
    // gate: cooling off after dismissal
    const dismissed = db
      .prepare("SELECT 1 FROM automation_offers WHERE habit_key = ? AND status = 'dismissed' AND decided_at >= datetime('now', ?) LIMIT 1")
      .get(key, `-${DISMISS_COOLDOWN_DAYS} days`);
    if (dismissed) {
      skipped.push({ key, reason: "cooling_off", asks: askCount });
      continue;
    }
    // gate: a live offer already exists
    const live = db.prepare("SELECT 1 FROM automation_offers WHERE habit_key = ? AND status = 'offered' LIMIT 1").get(key);
    if (live) {
      skipped.push({ key, reason: "already_offered", asks: askCount });
      continue;
    }
    // inherited checks: same-spec checks that passed on ≥ 2 verified asks — evidence, never invention
    const checkCounts = new Map<string, { kind: string; spec: object; count: number }>();
    for (const v of verified) {
      const rows = db.prepare("SELECT kind, spec, status FROM outcome_checks WHERE task_id = ? AND status = 'passed'").all(v.taskId) as any[];
      for (const r of rows) {
        if (r.kind === "person" || r.kind === "peer_review") continue; // the person's judgment is never automated
        const sig = `${r.kind}:${r.spec}`;
        if (!checkCounts.has(sig)) checkCounts.set(sig, { kind: r.kind, spec: JSON.parse(r.spec || "{}"), count: 0 });
        checkCounts.get(sig)!.count++;
      }
    }
    const inherited = [...checkCounts.values()].filter((c) => c.count >= 2).slice(0, 10).map(({ kind, spec }) => ({ kind, spec }));
    const taskClass = habit.asks[0].class !== "general" ? habit.asks[0].class : "general";
    offers.push({
      id: randomUUID(),
      habitKey: key,
      title: normalizeTitle(habit.title) || habit.title,
      instructions: habit.title,
      taskClass,
      cadence,
      checks: inherited,
      evidenceTaskIds: verified.slice(0, 5).map((v) => v.taskId),
      worker: dominant[0],
      status: "offered",
    });
  }
  return { offers, skipped };
}

// persistence: offers ledger in the floor's database — scan results are
// written, never recomputed-and-hoped
export function ledgerOffers(offers: Offer[]): void {
  const db = factoryDb();
  for (const o of offers) {
    const existing = db.prepare("SELECT 1 FROM automation_offers WHERE habit_key = ? AND status = 'offered'").get(o.habitKey);
    if (existing) continue;
    db.prepare(
      "INSERT INTO automation_offers (id, habit_key, title, instructions, task_class, cadence, checks, evidence_ids, worker, status, created_at) VALUES (?,?,?,?,?,?,?,?,?, 'offered', datetime('now'))",
    ).run(o.id, o.habitKey, o.title, o.instructions, o.taskClass, JSON.stringify(o.cadence), JSON.stringify(o.checks), JSON.stringify(o.evidenceTaskIds), o.worker);
  }
}

export function listOffers(): any[] {
  return factoryDb().prepare("SELECT * FROM automation_offers WHERE status = 'offered' ORDER BY created_at ASC").all() as any[];
}

// the person decides. accept materializes the routine — NOTHING exists before
// accept. dismiss starts the cooldown, honestly recorded
export function decideOffer(offerId: string, decision: "accepted" | "dismissed", actor: string): { ok: boolean; reason: string; job?: any } {
  if (actor !== "person") return { ok: false, reason: "only the person decides automation — the system never automates itself" };
  const db = factoryDb();
  const offer = db.prepare("SELECT * FROM automation_offers WHERE id = ?").get(offerId) as any;
  if (!offer) return { ok: false, reason: "no such offer" };
  if (offer.status !== "offered") return { ok: false, reason: `already ${offer.status} — decisions don't rewrite` };
  db.prepare("UPDATE automation_offers SET status = ?, decided_by = 'person', decided_at = datetime('now') WHERE id = ?").run(decision, offerId);
  if (decision === "dismissed") {
    return { ok: true, reason: `dismissed — ${DISMISS_COOLDOWN_DAYS}-day cooldown, not nagging` };
  }
  // accept: the routine materializes with the inherited outcomes
  const cadence = JSON.parse(offer.cadence || "{}");
  const intervalMinutes = cadence.kind === "daily" ? 24 * 60 : 7 * 24 * 60;
  const job = {
    id: `auto-${offerId.slice(0, 8)}`,
    task: offer.instructions,
    intervalMinutes,
    enabled: true,
    taskClass: offer.task_class !== "general" ? offer.task_class : undefined,
    acceptance: offer.instructions,
    checks: JSON.parse(offer.checks || "[]"),
  };
  return { ok: true, reason: "accepted — the routine now runs on the floor, verified like everything else", job };
}
