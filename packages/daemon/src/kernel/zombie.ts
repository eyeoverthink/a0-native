// zombie.ts — the loose-ends hunter. ported from kwant's zombie-hunter
// doctrine:
//
//   "Find anything important I started but never finished... Each case has
//    the evidence (a verbatim quote) and a drafted next action. kwant never
//    sends anything: the person copies the draft or opens it."
//
// the laws:
//   1. READ-ONLY ALWAYS — the hunter reads the floor, it never touches it.
//      a loose-end scanner that changed what it scanned would be a
//      conflict of interest with access
//   2. EVIDENCE IS VERBATIM — every case carries the exact words it was
//      found in. no quote, no case: interpretation without evidence is
//      gossip, not hunting
//   3. NEVER ACTS — cases surface; the person decides. the hunter drafts
//      the next action but executing it is never its business
//   4. DEDUP IS IDENTITY — one case per open loop, keyed on source+item.
//      scanning twice never doubles the queue
//   5. SNOOZE IS HONEST TIME — a snoozed case returns on its date, not
//      before, not never. muting is the person's permanent silence
//   6. honest scope: v1 hunts the factory's own floor — failed tasks,
//      unanswered questions, stalled missions, orphaned working tasks.
//      external sources (imap, github) are future depth, honestly absent

import { randomUUID } from "node:crypto";
import { factoryDb } from "./factory.ts";
import { onCaseStateChange } from "./letters.ts";

const QUESTION_STALE_HOURS = 24; // kwant uses days for mail; the floor moves faster — a day-old unanswered question on the floor is already a loose end
const WORKING_STALE_HOURS = 12; // claimed but silent — either zombie work or very slow work, worth the person's eye either way

export interface ZombieCase {
  id: string;
  source: string;
  kind: string;
  title: string;
  evidence: string;
  draft: string;
  state: string;
}

function upsertCase(source: string, convKey: string, kind: string, title: string, evidence: string, draft: string): boolean {
  const db = factoryDb();
  const existing = db.prepare("SELECT id, state FROM zombie_cases WHERE source = ? AND conv_key = ?").get(source, convKey) as any;
  if (existing) return false; // dedup is identity — never double-counted, snooze/mute states respected
  db.prepare(
    "INSERT INTO zombie_cases (id, source, conv_key, kind, title, evidence, draft, state, created_at) VALUES (?,?,?,?,?,?,?, 'open', datetime('now'))",
  ).run(randomUUID(), source, convKey, kind, title.slice(0, 300), evidence.slice(0, 2000), draft.slice(0, 1000));
  return true;
}

// the scan — pure reads, verbatim evidence, honest kinds
export function scanFloor(): { found: number; kinds: Record<string, number> } {
  const db = factoryDb();
  let found = 0;
  const kinds: Record<string, number> = {};
  const count = (kind: string, added: boolean) => {
    if (added) {
      found++;
      kinds[kind] = (kinds[kind] || 0) + 1;
    }
  };

  // unanswered questions to the person — aging past a day means the floor
  // is waiting on a debt the person may not know about
  const questions = db
    .prepare(
      `SELECT q.id, q.question, q.created_at, t.title, t.id as task_id FROM questions q
       JOIN tasks t ON t.id = q.task_id
       WHERE q.status IN ('open','pending') AND q.created_at <= datetime('now', '-${QUESTION_STALE_HOURS} hours')`,
    )
    .all() as any[];
  for (const q of questions) {
    count(
      "unanswered_question",
      upsertCase(
        "floor",
        `question:${q.id}`,
        "unanswered_question",
        `Unanswered question on "${q.title}"`,
        q.question, // verbatim — the worker's exact words
        `Answer the question — the worker is waiting. Open the board's WAITING ON YOU section, or: /answer ${q.task_id.slice(0, 8)}`,
      ),
    );
  }

  // failed tasks — terminal failures are loose ends unless the person
  // consciously retires them
  const failed = db.prepare("SELECT id, title, acceptance FROM tasks WHERE state = 'failed'").all() as any[];
  for (const t of failed) {
    const latest = db.prepare("SELECT summary FROM failures WHERE task_id = ? ORDER BY created_at DESC LIMIT 1").get(t.id) as any;
    count(
      "failed_task",
      upsertCase(
        "floor",
        `task:${t.id}`,
        "failed_task",
        `Failed: "${t.title}"`,
        latest?.summary || t.acceptance || t.title, // the failure's own words when they exist
        `Retry it, re-scope it, or cancel it consciously — a failure nobody retires is a debt nobody owns`,
      ),
    );
  }

  // claimed-but-silent working tasks — zombie work or very slow work, and
  // the difference matters less than the visibility
  const working = db
    .prepare(
      `SELECT t.id, t.title, t.owner, c.claimed_at as claimed_at FROM tasks t
       JOIN agent_claims c ON c.task_id = t.id AND c.released_at IS NULL
       WHERE t.state = 'working' AND c.claimed_at <= datetime('now', '-${WORKING_STALE_HOURS} hours')`,
    )
    .all() as any[];
  for (const t of working) {
    count(
      "stalled_work",
      upsertCase(
        "floor",
        `stalled:${t.id}`,
        "stalled_work",
        `Silent since ${t.claimed_at}: "${t.title}"`,
        `claimed by ${t.owner} at ${t.claimed_at} — no movement since`,
        `Look at it: either the work is genuinely slow, or the worker is a zombie the lease hasn't caught yet`,
      ),
    );
  }

  // active missions with zero verified tasks — committed but never started
  const missions = db
    .prepare(
      `SELECT m.id, m.title, m.approved_at FROM missions m
       WHERE m.status = 'active'
       AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.mission_id = m.id AND t.state = 'verified')
       AND m.approved_at <= datetime('now', '-2 days')`,
    )
    .all() as any[];
  for (const m of missions) {
    count(
      "stalled_mission",
      upsertCase(
        "floor",
        `mission:${m.id}`,
        "stalled_mission",
        `Mission committed but nothing verified: "${m.title}"`,
        `approved ${m.approved_at} — no task has verified since`,
        `The mission is committed but unmoving — check whether its tasks are blocked, or whether it was ever truly ready`,
      ),
    );
  }

  return { found, kinds };
}

export function listCases(state = "open"): ZombieCase[] {
  const db = factoryDb();
  // snoozed cases return when their time comes — honest time, not never
  db.prepare("UPDATE zombie_cases SET state = 'open', snooze_until = NULL WHERE state = 'snoozed' AND snooze_until <= datetime('now')").run();
  return db.prepare("SELECT * FROM zombie_cases WHERE state = ? ORDER BY created_at ASC").all(state) as ZombieCase[];
}

export function decideCase(id: string, decision: "done" | "snoozed" | "muted", actor: string, snoozeDays?: number): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "loose ends are the person's to settle — the system never sweeps its own debts under the rug" };
  const db = factoryDb();
  const row = db.prepare("SELECT state FROM zombie_cases WHERE id = ?").get(id) as any;
  if (!row) return { ok: false, reason: "no such case" };
  if (decision === "snoozed") {
    const days = Math.min(Math.max(snoozeDays || 3, 1), 90);
    db.prepare("UPDATE zombie_cases SET state = 'snoozed', snooze_until = datetime('now', ?) WHERE id = ?").run(`+${days} days`, id);
    return { ok: true, reason: `snoozed ${days} days — it returns on its date, honest time, not never` };
  }
  db.prepare("UPDATE zombie_cases SET state = ? WHERE id = ?").run(decision, id);
  // letters: a settled or muted letter's reminders go silent with it —
  // done means done, the deadline stops mattering when the case does
  try {
    onCaseStateChange(id, decision);
  } catch { /* non-letter cases carry no reminders — the hook is a no-op for them */ }
  return { ok: true, reason: decision === "done" ? "settled — the loop closes" : "muted — your silence, permanent until you say otherwise" };
}

