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
// the cycle is runtime-safe exactly as the mesh's: sleep.ts consults fit's
// schema inside function bodies, fit consults sleep's decayed memory inside
// scoreEntity — nothing touches the other at module scope
import { decayedScorecard } from "./sleep.ts";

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
  // retirement is a VIEW, never a deletion: the teaching stays in the ledger
  // forever (the triggers guarantee it), but a retired correction stops
  // governing. memory decays in the read — the dream's first law applied
  // to the person's own teachings, with the person the only retiring hand
  d.exec(`CREATE TABLE IF NOT EXISTS fit_correction_retirements (
    correction_id INTEGER PRIMARY KEY,
    retired_by TEXT NOT NULL,
    reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  migrated = true;
}

// the person retires a teaching — the record of it never dies, its grip
// on assignment does. reversal is re-correction, not unretirement
export function retireCorrection(correctionId: number, actor: string, reason = ""): { ok: boolean; reason: string } {
  ensureFitSchema();
  if (actor !== "person") return { ok: false, reason: "only the person retires teachings — a teaching that could retire itself would be noise wearing the person's voice" };
  const d = db();
  const exists = d.prepare("SELECT id FROM fit_corrections WHERE id = ?").get(correctionId) as any;
  if (!exists) return { ok: false, reason: `no correction ${correctionId}` };
  if (d.prepare("SELECT 1 FROM fit_correction_retirements WHERE correction_id = ?").get(correctionId)) return { ok: false, reason: "already retired — retirement, like decision, is once" };
  d.prepare("INSERT INTO fit_correction_retirements (correction_id, retired_by, reason, created_at) VALUES (?,?,?, datetime('now'))").run(correctionId, actor, reason);
  return { ok: true, reason: `correction ${correctionId} retired — the teaching remains in the ledger, its governance ends` };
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
  // the class is part of the task's declared shape — the person's own word
  // for what this work IS. earned live: a task classed 'scan' whose text
  // never repeated the word matched nothing, and work shaped exactly like
  // a specialist's covers fell to the pool. the class word is not noise —
  // 'general' is no class at all, and contributes nothing, as before
  const cls = taskClass && taskClass !== "general" ? ` ${taskClass}` : "";
  const taskWords = strongWords(taskText + cls);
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
  // truth with error bars, never raw counts. DECAYED truth: predictive memory
  // fades with age because recency is the honest predictor — a season-old
  // failure is history, not prophecy; a season-old success is the same.
  // identity never decays (what the entity has verifiably done is what it IS,
  // trained into the morphological channel undecayed); prediction does.
  // same-day work weighs ≈1 — the present is undecayed truth, exactly
  const mem = decayedScorecard(entity.name, taskClass);
  if (mem.settledWeighted >= 2) {
    const interval = wilson(mem.verifiedWeighted, mem.settledWeighted);
    if (interval) {
      const contribution = Math.round(interval[0] * 100) / 100 * 0.4;
      fit += contribution;
      const freshnessNote = mem.freshness !== null && mem.freshness < 0.8 ? `, memory ${Math.round(mem.freshness * 100)}% fresh` : "";
      reasons.push(`measured ${mem.verifiedWeighted}/${mem.settledWeighted} decay-weighted verified in '${taskClass}' (Wilson-lo ${interval[0].toFixed(2)}${freshnessNote})`);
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
  // retired teachings do not govern — they remain in the ledger (the triggers
  // guarantee it) but their grip on assignment ended when the person spoke.
  // memory decay in the read, never in the ledger: the dream's first law
  const corrections = db().prepare("SELECT c.* FROM fit_corrections c LEFT JOIN fit_correction_retirements r ON r.correction_id = c.id WHERE r.correction_id IS NULL ORDER BY c.created_at DESC LIMIT 200").all() as any[];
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
  // the exact words have not committed — the hypervector channel speaks for
  // morphology. the margin is the confidence, never the raw score; vetoes
  // and exclusions still bind, because the channel complements, never overrules
  const verdict = hdcClassify(taskText);
  if (verdict.confident && verdict.cls && !excluded.has(verdict.cls)) {
    const target = entities.find((e) => e.name === verdict.cls);
    if (target) {
      const targetScore = scoreEntity(taskText, taskClass, target);
      if (!targetScore.vetoed) {
        // the morphological contribution, calibrated on measured separation:
        // noise shapes sit at margin ~0.01, genuine morphological matches at
        // 0.09–0.2 — a ten-fold band. margin * 7 puts real shapes across the
        // routing threshold on shape evidence alone (0.09 → 0.63) while noise
        // can never matter (0.01 → 0.07). the cap keeps the channel honest:
        // even a perfect resemblance tops out where exact evidence can still
        // outrank it
        const boost = Math.min(0.65, verdict.margin * 7);
        const combined = targetScore.fit + boost;
        if (combined >= 0.6) {
          return {
            entity: target.name,
            fit: combined,
            basis: "fit+hdc",
            reasons: [...targetScore.reasons, `hypervector margin ${verdict.margin.toFixed(3)} over '${verdict.runnerUp || "none"}' — the shape is theirs even where the spelling is not`],
            candidates,
          };
        }
      }
    }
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

// ———————————————————————————— the HDC channel ————————————————————————————
// the user's own hdc-gate (@eyeoverthink/hdc-gate — machine-local file: dep,
// the wire-don't-duplicate doctrine in its purest form: this repo does not
// rebuild hypervector machinery, it wires the machinery that exists).
//
// what the hypervectors add: NOISE-IMMUNE shape matching. exact-word covers
// miss morphology — "memorandum" is not the word "memo", "refactored" is not
// "refactor" — but the n-gram hypervector of a memorandum shape sits close
// to the memo prototype, because shapes are shapes, not spellings.
//
// the laws of the channel:
//
// 1. THE MARGIN IS THE CONFIDENCE — never the raw score. a shape equidistant
//    from everything is honestly unclassifiable, whatever it is near.
// 2. HDC COMPLEMENTS, NEVER REPLACES — exact words are exact evidence and
//    speak first; the hypervector speaks for morphology. neither silences
//    the other.
// 3. LESSONS RESHAPE NATURE — the person's corrections join the prototype's
//    training examples: correction literally bends the entity's shape-vector
//    toward what the person meant. teaching is geometry, not just memory.
// 4. VETOES STAY EXACT — avoids are deliberate declarations, matched as
//    words. a veto must never fire on a vague resemblance.

import { trainPrototypes, classify } from "@eyeoverthink/hdc-gate";

// prototypes cache — retrained when the entity set or the correction count
// moves. training is microseconds (bundling hypervectors); correctness
// matters more than cleverness, so the key is simple and total
let protoCache: { key: string; protos: any } | null = null;

function entityPrototypes(): any {
  ensureFitSchema(); // the corrections table must exist before it is read — ordering is law, here as everywhere
  const entities = listEntities() as any[];
  // GOVERNING corrections, not all corrections: a retired teaching must fade
  // from EVERY memory that carries it — the exact channel AND the morphological
  // one. earned attacking the dream laws: the retirement filtered the exact
  // read but the hypervector still dreamed the old teaching, and assignment
  // leaked through morphology. memory that cannot decay in all its reads
  // never forgets — the user's dREAM doctrine, biting in production shape
  const corrCount = (db().prepare("SELECT COUNT(*) AS n FROM fit_corrections c LEFT JOIN fit_correction_retirements r ON r.correction_id = c.id WHERE r.correction_id IS NULL").get() as any).n;
  // the key must carry everything that trains: covers, GOVERNING corrections,
  // AND the count of verified work — a prototype that ignores fresh proof is
  // a nature that cannot grow, and growing nature is the whole point. the
  // governing count moves on retirement exactly as it must: the cache
  // invalidates, the morphology forgets
  const verifiedCount = (db().prepare("SELECT COUNT(*) AS n FROM tasks WHERE state = 'verified'").get() as any).n;
  const key = entities.map((e) => `${e.name}:${(e.covers || []).join(",")}`).join("|") + `#${corrCount}#${verifiedCount}`;
  if (protoCache?.key === key) return protoCache.protos;
  const examples: Record<string, string[]> = {};
  const corrections = db().prepare("SELECT c.entity_name, c.task_text FROM fit_corrections c LEFT JOIN fit_correction_retirements r ON r.correction_id = c.id WHERE r.correction_id IS NULL ORDER BY c.created_at DESC LIMIT 300").all() as any[];
  for (const entity of entities) {
    const coverExamples = (entity.covers || []).map((c: string) => `${c} ${c}s ${c}ing`); // morphology seeded deliberately — plural and gerund shapes of the declared nature
    const lessons = corrections.filter((c) => c.entity_name === entity.name).map((c) => c.task_text);
    // the entity's nature is what it has VERIFIABLY done, not just what was
    // declared: verified task titles train the prototype too. the vector of
    // a worker is its proven work — measurement become geometry
    const proven = db().prepare("SELECT title FROM tasks WHERE owner = ? AND state = 'verified' ORDER BY created_at DESC LIMIT 30").all(entity.name).map((r: any) => r.title);
    const all = [...coverExamples, ...lessons, ...proven];
    if (all.length) examples[entity.name] = all;
  }
  const protos = Object.keys(examples).length ? trainPrototypes(examples) : null;
  protoCache = { key, protos };
  return protos;
}

export interface HdcVerdict {
  cls: string | null;
  margin: number;
  runnerUp: string | null;
  confident: boolean;
}

// the honest thresholds, calibrated on the gate's own behavior: unrelated
// shapes sit at margin ~0.009; genuine morphological matches at 0.05–0.2.
// 0.04 is the confidence line — below it the channel stays silent because
// silence is honest when the shape is nobody's
export const HDC_CONFIDENCE_MARGIN = 0.04;

export function hdcClassify(taskText: string): HdcVerdict {
  const protos = entityPrototypes();
  if (!protos) return { cls: null, margin: 0, runnerUp: null, confident: false };
  const r = classify(protos, taskText);
  return { cls: r.cls, margin: r.margin, runnerUp: r.runnerUp, confident: r.margin >= HDC_CONFIDENCE_MARGIN };
}
