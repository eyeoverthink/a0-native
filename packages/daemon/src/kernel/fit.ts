// fit.ts — assignment by fit. kwant's channel-routing doctrine mapped onto
// the factory: work should go to the entity it fits best, the pick must say
// WHY, and the person's corrections are the teacher. the measurement
// substrate finally gets its consumer — scorecards were truth without a
// voice; fit is the voice.
//
// the laws (kwant-extracted, factory-shaped):
//
// 1. EVERY ASSIGNMENT CARRIES ITS BASIS — fit score and the reasons. an
//    assignment that cannot explain itself is favoritism
// 2. COVERS COUNT DOUBLE, AVOIDS VETO — kwant's exact semantics: a covered
//    entry weighs twice; an avoided entry keeps the entity out no matter
//    how strong the rest. the entity's declared nature outranks the evidence
// 3. EXCLUSIVITY DECIDES — a word matching only ONE entity's name or covers
//    with no runner-up is a strong signal (kwant's fit-0.6 rule). weak words
//    (report, error, file…) never carry a pick alone
// 4. MEASURED PERFORMANCE SPEAKS — the Wilson lower bound in the task's
//    class adds to fit. but measurement never exceeds its honesty: no
//    history, no contribution — never an invented prior
// 5. THE PERSON'S CORRECTION IS THE TEACHER — "this should have gone to X"
//    is saved; later work sharing the words routes by the correction.
//    corrections never rerun anything — they teach forward, never rewrite
// 6. CLOSE CALLS ARE HONEST — below threshold, the task falls to the
//    default pool with the near-miss recorded. nothing is forced onto a
//    worker it does not fit

import { factoryDb, releaseClaim } from "./factory.ts";
import { listEntities, ensureEntitySchema, cleanEntries, type Entity } from "./entities.ts";
export { cleanEntries } from "./entities.ts";
import { scorecard } from "./trust.ts";
import { wilson } from "./market.ts";

function db() {
  return factoryDb();
}

let migrated = false;
export function ensureFitSchema(): void {
  if (migrated) return;
  ensureEntitySchema();
  const d = db();
  const cols = (d.prepare("PRAGMA table_info(entities)").all() as any[]).map((c) => c.name);
  if (!cols.includes("covers")) d.exec("ALTER TABLE entities ADD COLUMN covers TEXT NOT NULL DEFAULT '[]'");
  if (!cols.includes("avoids")) d.exec("ALTER TABLE entities ADD COLUMN avoids TEXT NOT NULL DEFAULT '[]'");
  d.exec(`CREATE TABLE IF NOT EXISTS fit_corrections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_text TEXT NOT NULL,
    entity_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  d.exec(`CREATE TRIGGER IF NOT EXISTS fit_corrections_no_update BEFORE UPDATE ON fit_corrections BEGIN SELECT RAISE(ABORT, 'fit_corrections is append-only — teaching evidence cannot be rewritten'); END`);
  d.exec(`CREATE TRIGGER IF NOT EXISTS fit_corrections_no_delete BEFORE DELETE ON fit_corrections BEGIN SELECT RAISE(ABORT, 'fit_corrections is append-only — teaching evidence cannot be erased'); END`);
  migrated = true;
}

// weak words never carry a pick alone — kwant's doctrine: a role hint like
// 'report' or 'error' is too cheap to route on. the stoplist is small,
// documented, and honest about being a judgment call baked into data
const WEAK_WORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "for", "on", "at", "is", "it",
  "task", "work", "job", "thing", "report", "error", "file", "make", "create",
  "write", "do", "get", "put", "new", "please", "need", "want", "output",
]);

export function words(text: string): string[] {
  const seen = new Set<string>();
  for (const w of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (w.length >= 3) seen.add(w);
  }
  return [...seen];
}

function strongWords(text: string): string[] {
  return words(text).filter((w) => !WEAK_WORDS.has(w));
}

export interface FitScore {
  entity: string;
  fit: number;
  reasons: string[];
  vetoed: boolean;
}

// the score itself — deterministic, explainable, bounded 0..1.
// every contribution leaves its reason in the open
export function scoreEntity(taskText: string, taskClass: string, entity: Entity & { covers?: string[]; avoids?: string[] }): FitScore {
  const reasons: string[] = [];
  const taskWords = strongWords(taskText);
  const covers = (entity as any).covers || [];
  const avoids = (entity as any).avoids || [];
  // avoids veto first — the declared nature outranks everything
  for (const avoid of avoids) {
    const avoidWords = words(avoid);
    if (avoidWords.some((w) => taskWords.includes(w))) {
      return { entity: entity.name, fit: 0, reasons: [`avoids '${avoid}' — declared nature vetoes`], vetoed: true };
    }
  }
  let fit = 0;
  // covers: each matching cover contributes, covered entries count double
  for (const cover of covers) {
    const coverWords = words(cover);
    const hits = coverWords.filter((w) => taskWords.includes(w));
    if (hits.length) {
      fit += 0.2 * 2; // kwant: a covered entry counts double — 0.2 base, doubled
      reasons.push(`covers '${cover}' (double weight)`);
    }
  }
  // name exclusivity: a strong task word inside the entity's own name
  const nameWords = words(entity.name);
  const nameHits = taskWords.filter((w) => nameWords.includes(w));
  if (nameHits.length) {
    fit += 0.2;
    reasons.push(`task word '${nameHits[0]}' in the entity's name`);
  }
  // measured performance: the Wilson lower bound in this class, scaled —
  // truth with error bars, never raw counts. no history: nothing added,
  // and the absence is honest in the reasons only by its silence
  const sc = scorecard(entity.name, taskClass);
  const settled = sc.verified + sc.failed;
  if (settled >= 2) {
    const interval = wilson(sc.verified, settled);
    if (interval) {
      const contribution = Math.round(interval[0] * 100) / 100 * 0.4;
      fit += contribution;
      reasons.push(`measured ${sc.verified}/${settled} verified in '${taskClass}' (Wilson-lo ${interval[0].toFixed(2)})`);
    }
  }
  return { entity: entity.name, fit: Math.min(1, Math.round(fit * 100) / 100), reasons, vetoed: false };
}

export interface Assignment {
  entity: string | null;
  fit: number;
  basis: string;
  reasons: string[];
  candidates: { entity: string; fit: number }[];
}

// the pick. kwant's thresholds: 0.6 routes; below it the pool decides with
// the near-miss honestly recorded
export function assignByFit(taskText: string, taskClass: string, opts: { exclude?: string[] } = {}): Assignment {
  ensureFitSchema();
  const excluded = new Set(opts.exclude || []);
  const all = listEntities() as any[];
  const entities = all.filter((e) => !excluded.has(e.name));
  if (!entities.length) return { entity: null, fit: 0, basis: "no-entities", reasons: [excluded.size ? "every composed entity handed this shape back — the person's pool takes it" : "no composed entities — the default pool takes everything"], candidates: [] };
  // learned corrections speak first — the person's own teaching outranks
  // inference from declared nature. share ≥2 words and 60% of the shorter
  const taskWords = words(taskText);
  const corrections = db().prepare("SELECT * FROM fit_corrections ORDER BY created_at DESC LIMIT 200").all() as any[];
  for (const correction of corrections) {
    const corrWords = words(correction.task_text);
    if (!corrWords.length) continue;
    const shared = corrWords.filter((w) => taskWords.includes(w));
    const shorter = Math.min(corrWords.length, taskWords.length) || 1;
    if (shared.length >= 2 && shared.length / shorter >= 0.6) {
      const entity = entities.find((e) => e.name === correction.entity_name);
      if (entity && !excluded.has(entity.name)) {
        return {
          entity: entity.name,
          fit: 0.6 + Math.min(0.4, (shared.length / shorter) * 0.4),
          basis: "learned",
          reasons: [`the person corrected this shape to ${entity.name} before — ${shared.length} shared words`],
          candidates: [],
        };
      }
    }
  }
  const scores = entities.map((e) => scoreEntity(taskText, taskClass, e)).filter((s) => !s.vetoed);
  scores.sort((a, b) => b.fit - a.fit);
  const best = scores[0];
  const candidates = scores.filter((s) => s.fit > 0).map((s) => ({ entity: s.entity, fit: s.fit }));
  if (best && best.fit >= 0.6) {
    return { entity: best.entity, fit: best.fit, basis: "fit", reasons: best.reasons, candidates };
  }
  return {
    entity: null,
    fit: best?.fit || 0,
    basis: "below-threshold",
    reasons: best ? [`best fit ${best.fit} < 0.6 — ${best.entity} was close but close is not fit`] : ["no entity scored at all"],
    candidates,
  };
}

// the person corrects: "this should have gone to X". saved, never rerun —
// teaching forward exactly as kwant's doctrine. the entity must exist:
// a correction pointing nowhere teaches nothing
export function learnCorrection(taskText: string, entityName: string): { learned: boolean; reason?: string } {
  ensureFitSchema();
  const entity = listEntities().find((e) => e.name === entityName);
  if (!entity) return { learned: false, reason: `no entity named ${entityName} — a correction pointing nowhere teaches nothing` };
  if (!taskText.trim()) return { learned: false, reason: "empty text carries no shape to learn" };
  db().prepare("INSERT INTO fit_corrections (task_text, entity_name, created_at) VALUES (?,?, datetime('now'))").run(taskText.slice(0, 500), entityName);
  return { learned: true };
}

// ———————————————————————————— the hand-back ————————————————————————————
// kwant: "a routed bot can call hand_back {reason} ('not my area'). the
// message goes on once to the next member that fits, else the lead. a
// message takes at most one hop; a second hand_back is refused."
// factory-shaped: honest incapacity beats repeated failure. a worker who
// knows the work is not theirs says so ONCE, witnessed, with the reason —
// and never picks that shape up again. the second hand-back refuses:
// at that point the honest moves are asking the person or failing honestly.

export interface HandbackResult {
  ok: boolean;
  reason: string;
}

// who already handed this task back — the exclusion the re-pick must hold.
// the append-only trail is the only truth consulted
export function handbackExclusions(taskId: string): string[] {
  const rows = db()
    .prepare("SELECT detail FROM task_events WHERE task_id = ? AND kind = 'handed_back' ORDER BY id")
    .all(taskId) as any[];
  return rows.map((r) => JSON.parse(r.detail || "{}").hander).filter(Boolean);
}

export function handbackTask(taskId: string, hander: string, reason: string): HandbackResult {
  if (!reason?.trim()) return { ok: false, reason: "a hand-back without a reason is just abandonment — say WHY this is not yours" };
  const task = db().prepare("SELECT * FROM tasks WHERE id = ?").get(taskId) as any;
  if (!task) return { ok: false, reason: "no such task" };
  if (task.owner !== hander) return { ok: false, reason: `not yours to hand back — ${task.owner || "nobody"} holds it` };
  if (!["working", "ready"].includes(task.state)) return { ok: false, reason: `the task is ${task.state} — hand-back belongs to work in hand` };
  const hops = handbackExclusions(taskId).length;
  if (hops >= 1) {
    // kwant's law exactly: a message takes at most one hop. the second
    // hand-back is refused — the worker's honest moves are task.ask or
    // honest failure, never hot-potato
    return { ok: false, reason: "one hop is the law — this task already changed hands once. ask the person (task.ask), or fail honestly, but the potato stops here" };
  }
  db().prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, ?, 'handed_back', ?, datetime('now'))").run(
    taskId,
    hander,
    JSON.stringify({ hander, reason: reason.trim().slice(0, 500) }),
  );
  // back to ready, ownerless — the runner re-picks with the hander excluded.
  // the lease releases through the claims machinery, never by editing around
  // it: who hands back holds nothing, and the release is witnessed like every
  // other
  releaseClaim(taskId, "handed_back");
  db().prepare("UPDATE tasks SET state = 'ready', owner = NULL WHERE id = ?").run(taskId);
  return { ok: true, reason: `handed back honestly — '${reason.trim().slice(0, 80)}' is witnessed; the floor re-assigns with you excluded` };
}
