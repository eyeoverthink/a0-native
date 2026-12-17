// sleep.ts — the factory dreams. extracted from the user's phi-harmonic
// dREAM cycle (NREM consolidation, REM replay, pathway fusion, hippocampal
// intent replay), translated into the factory's own physics:
//
//   WAKING ── floor goes quiet ──▶ THE DREAM ──▶ proposals, never mutations
//
// the laws:
//
//   1. MEMORY DECAYS IN THE READ, NEVER IN THE LEDGER. the append-only law
//      is absolute — nothing is ever deleted, pruned, or rewritten. decay
//      is a property of the VIEW: recent truth weighs more than ancient
//      truth because it is a better predictor of present reality. the
//      user's doctrine exactly: importance decays; what falls below
//      salience simply stops speaking — it is never destroyed.
//   2. THE DREAM PROPOSES, NEVER DECIDES. every consolidation output is a
//      non-destructive proposal with its evidence attached. the person
//      decides in the numbered inbox, exactly as with crystal proposals —
//      one decision shape, never two.
//   3. THE CYCLE RUNS OFFLINE. dreaming while the floor is busy would
//      measure a moving target. quietness is measured honestly — no live
//      claims, nothing working — never assumed.
//   4. EVERY PHASE IS WIRED, NEVER DUPLICATED. sealing is chainseal's,
//      rent-scanning is crystal's, measurement is trust's. the dream is
//      the CONSOLIDATION OF what exists — the agency doctrine: wire the
//      existing components, add only what none of them does.
//   5. THE DREAM LEAVES A RECORD. what it measured, what it proposed, what
//      the floor looked like — auditable like everything else. a dream
//      without a record is a rumor.
//
// honest scope: hypervector pathway fusion (the 30-seed concept resonance)
// is NOT extracted — the hdc channel serves routing, and prototype fusion
// without a measured need is numerology wearing biology's clothes. what is
// here is the complete consolidation cycle with teeth.

import { randomUUID } from "node:crypto";
import { factoryDb, listTasks } from "./factory.ts";
import { listEntities } from "./entities.ts";

function db() {
  return factoryDb();
}

// ———————————————————————————— NREM: the decay itself ————————————————————————————

// the user's rate: 0.02 decay per dream cycle. the factory's cycles are
// continuous time, not sleep epochs — the honest translation is a per-day
// decay with the same shape. half-life ≈ 34 days: memory a month old weighs
// half, memory a season old weighs a quarter, memory a year old is a whisper.
// same-day memory weighs ≈ 1 — the present is undecayed truth, exactly
export function recencyWeight(ageDays: number): number {
  return Math.pow(0.98, Math.max(0, ageDays));
}

function ageInDays(isoish: string | null | undefined): number {
  if (!isoish) return 0;
  const then = new Date(String(isoish).replace(" ", "T") + (String(isoish).includes("Z") ? "" : "Z")).getTime();
  if (!Number.isFinite(then)) return 0;
  return Math.max(0, (Date.now() - then) / 86400000);
}

export interface DecayedMemory {
  worker: string;
  taskClass: string;
  verifiedWeighted: number;
  settledWeighted: number;
  verifiedRaw: number;
  settledRaw: number;
  // how much of the memory is old enough to have faded — the salience report.
  // 1 means the memory is entirely fresh, 0 means everything remembered is ancient
  freshness: number | null;
}

// performance memory with the decay applied: the same rows the scorecard
// reads, weighted by recency. raw counts ride alongside — decay is a view,
// and a view that hides the underlying truth is a lie of omission
export function decayedScorecard(worker: string, taskClass: string): DecayedMemory {
  const tasks = listTasks({ limit: 500 }).filter((t) => t.owner === worker && t.task_class === taskClass);
  const settled = tasks.filter((t) => t.state === "verified" || t.state === "failed");
  let verifiedWeighted = 0;
  let settledWeighted = 0;
  let weightSum = 0;
  for (const t of settled) {
    const w = recencyWeight(ageInDays(t.updated_at || t.created_at));
    settledWeighted += w;
    weightSum += w;
    if (t.state === "verified") verifiedWeighted += w;
  }
  const verifiedRaw = settled.filter((t) => t.state === "verified").length;
  return {
    worker,
    taskClass,
    verifiedWeighted: Math.round(verifiedWeighted * 100) / 100,
    settledWeighted: Math.round(settledWeighted * 100) / 100,
    verifiedRaw,
    settledRaw: settled.length,
    freshness: settled.length ? Math.round((weightSum / settled.length) * 100) / 100 : null,
  };
}

// ———————————————————————————— the proposals ————————————————————————————

export function ensureSleepSchema(): void {
  const d = db();
  d.exec(`CREATE TABLE IF NOT EXISTS dream_proposals (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    subject TEXT NOT NULL,
    evidence TEXT NOT NULL,
    proposal TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','refused')),
    decision_reason TEXT,
    dream_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    decided_at TEXT
  )`);
  d.exec(`CREATE TABLE IF NOT EXISTS dreams (
    id TEXT PRIMARY KEY,
    quiet_floor INTEGER NOT NULL,
    tasks_settled INTEGER NOT NULL,
    chain_sealed INTEGER NOT NULL,
    rent_classes INTEGER NOT NULL,
    proposals_made INTEGER NOT NULL,
    report TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
}

// ———————————————————————————— REM + intent: the consolidation ————————————————————————————

// the floor is quiet when nothing is actively worked and no claim is live.
// measured from the floor's own rows — quietness is never a guess
export function floorIsQuiet(): { quiet: boolean; working: number; liveClaims: number } {
  const d = db();
  const working = (d.prepare("SELECT COUNT(*) AS n FROM tasks WHERE state IN ('working','review')").get() as any).n;
  const liveClaims = (d.prepare("SELECT COUNT(*) AS n FROM agent_claims WHERE released_at IS NULL AND expires_at > datetime('now')").get() as any).n;
  return { quiet: working === 0 && liveClaims === 0, working, liveClaims };
}

interface OrgProposal {
  kind: "extend-covers" | "add-avoids" | "retire-correction" | "dormancy-review";
  subject: string;
  evidence: string;
  proposal: string;
}

// organizational observation, evidence-first. every proposal names exactly
// what the floor's records showed — a proposal without evidence is an opinion,
// and the dream has no opinions
function observeOrganization(): OrgProposal[] {
  const proposals: OrgProposal[] = [];
  const entities = listEntities().filter((e: any) => !e.retired_at && !e.retiredAt);
  const classes = (db().prepare("SELECT DISTINCT task_class AS c FROM tasks WHERE task_class IS NOT NULL AND task_class != 'general'").all() as any[]).map((r) => r.c);
  for (const entity of entities) {
    const covers: string[] = (entity as any).covers || [];
    const avoids: string[] = (entity as any).avoids || [];
    for (const cls of classes) {
      const mem = decayedScorecard(entity.name, cls);
      if (mem.settledWeighted < 2) continue; // too little memory to speak — silence is honest
      const rate = mem.verifiedWeighted / mem.settledWeighted;
      const classWords = cls.split(/[\s_-]+/).filter(Boolean);
      const covered = covers.some((c) => classWords.some((w) => c.toLowerCase().includes(w.toLowerCase())) || c.toLowerCase() === cls.toLowerCase());
      const avoided = avoids.some((a) => classWords.some((w) => a.toLowerCase().includes(w.toLowerCase())));
      // sustained failure in covered ground — the declared nature disagrees
      // with the measured one, and the measured one has error bars
      if (covered && !avoided && rate < 0.35) {
        proposals.push({
          kind: "add-avoids",
          subject: entity.name,
          evidence: `${mem.verifiedWeighted.toFixed(1)}/${mem.settledWeighted.toFixed(1)} verified-weighted in '${cls}' (raw ${mem.verifiedRaw}/${mem.settledRaw}) — sustained failure in ground the entity declares it covers`,
          proposal: `add '${cls}' to ${entity.name}'s avoids — the measured nature disagrees with the declared one, and honest incapacity beats repeated failure`,
        });
      }
      // sustained success in uncovered ground — the entity is more than its
      // declaration. the dream notices growth, not just decay
      if (!covered && !avoided && rate >= 0.75) {
        proposals.push({
          kind: "extend-covers",
          subject: entity.name,
          evidence: `${mem.verifiedWeighted.toFixed(1)}/${mem.settledWeighted.toFixed(1)} verified-weighted in '${cls}' (raw ${mem.verifiedRaw}/${mem.settledRaw}) — sustained success in ground the entity does not declare`,
          proposal: `add '${cls}' to ${entity.name}'s covers — the measured nature has outgrown the declared one`,
        });
      }
    }
    // dormancy: an entity that hasn't worked in a long time is either
    // reserve capacity or dead weight — the dream asks the question,
    // never answers it
    const lastWorked = db().prepare("SELECT MAX(updated_at) AS t FROM tasks WHERE owner = ?").get(entity.name) as any;
    const idleDays = lastWorked?.t ? ageInDays(lastWorked.t) : null;
    if (idleDays !== null && idleDays > 30) {
      proposals.push({
        kind: "dormancy-review",
        subject: entity.name,
        evidence: `no work owned in ${Math.round(idleDays)} days — reserve capacity or dead weight is the person's call, never the dream's`,
        proposal: `review ${entity.name}'s place in the company — retire, re-roster, or hold as reserve`,
      });
    }
  }
  // corrections reality-check: the person's teachings are honored absolutely,
  // but a correction that keeps leading to failed work is reality disagreeing.
  // the dream reports the disagreement — the correction stays the person's
  // to retire, always. the schema is fit's own — ensured, never assumed:
  // a floor that never corrected anything has no table yet, and absence
  // is honest silence, not a crash
  let corrections: any[] = [];
  try {
    const { ensureFitSchema } = require_fit();
    ensureFitSchema();
    corrections = db().prepare("SELECT c.* FROM fit_corrections c LEFT JOIN fit_correction_retirements r ON r.correction_id = c.id WHERE r.correction_id IS NULL ORDER BY c.created_at DESC LIMIT 50").all() as any[];
  } catch {
    corrections = [];
  }
  for (const c of corrections) {
    const mem = decayedScorecard(c.entity_name, "*");
    if (mem.settledWeighted >= 3 && mem.verifiedWeighted / mem.settledWeighted < 0.3) {
      proposals.push({
        kind: "retire-correction",
        subject: c.entity_name,
        evidence: `corrected toward ${c.entity_name} but its recent memory is ${mem.verifiedWeighted.toFixed(1)}/${mem.settledWeighted.toFixed(1)} verified-weighted — reality disagrees with the teaching`,
        proposal: `review the correction of '${String(c.task_text || "").slice(0, 60)}' toward ${c.entity_name} — the measurement suggests it no longer serves`,
      });
    }
  }
  return proposals;
}

// ———————————————————————————— the cycle ————————————————————————————

export interface DreamReport {
  id: string;
  quiet: boolean;
  phases: { phase: string; outcome: string }[];
  proposals: number;
  createdAt: string;
}

// the dream itself. every phase wires existing machinery — sealing is
// chainseal's, rent is crystal's, measurement is trust's. what the dream
// adds is the CYCLE: consolidation as one motion, offline, recorded
export function dreamCycle(opts: { force?: boolean } = {}): DreamReport {
  ensureSleepSchema();
  const d = db();
  const quiet = floorIsQuiet();
  const phases: { phase: string; outcome: string }[] = [];
  if (!quiet.quiet && !opts.force) {
    // waking life is not dream time — honestly, never force-fit
    return {
      id: "",
      quiet: false,
      phases: [{ phase: "waking", outcome: `the floor is busy — ${quiet.working} tasks in motion, ${quiet.liveClaims} live claims. the dream waits for quiet or the person's 'force'` }],
      proposals: 0,
      createdAt: new Date().toISOString(),
    };
  }
  if (!quiet.quiet) phases.push({ phase: "waking", outcome: "FORCED over a busy floor — the measurements are of a moving target, honestly noted" });

  // phase 1 — permanence: the chain seals what waking life produced.
  // memory you cannot trust is worse than forgetting
  let sealed = 0;
  try {
    const r = require_chainseal().sealEvents();
    sealed = r.sealed || 0;
    phases.push({ phase: "nrem-permanence", outcome: `sealed ${sealed} events — the day's memory is permanent` });
  } catch (e: any) {
    phases.push({ phase: "nrem-permanence", outcome: `chain sealing unavailable: ${String(e?.message || e).slice(0, 80)} — the dream continues, absence noted` });
  }

  // phase 2 — the rent scan: repetition the economy could own. proposals
  // flow through the crystal decision path exactly as they do waking —
  // the dream does not re-decide what the person already owns
  let rentClasses = 0;
  try {
    const scan = require_crystal_scan();
    rentClasses = scan.length;
    phases.push({ phase: "rem-rent", outcome: `${rentClasses} classes of rent visible — crystallization proposals ride their own path` });
  } catch (e: any) {
    phases.push({ phase: "rem-rent", outcome: `rent scan unavailable: ${String(e?.message || e).slice(0, 80)}` });
  }

  // phase 3 — the organizational mirror: the dream reads the floor's memory
  // (decayed, honest) and proposes. never mutates
  const observed = observeOrganization();
  const dreamId = randomUUID();
  let made = 0;
  for (const p of observed) {
    // no duplicates of pending proposals — the dream does not nag. the same
    // observation proposed twice is the same observation, once
    const dupe = d.prepare("SELECT 1 FROM dream_proposals WHERE kind = ? AND subject = ? AND status = 'pending'").get(p.kind, p.subject);
    if (dupe) continue;
    d.prepare("INSERT INTO dream_proposals (id, kind, subject, evidence, proposal, dream_id, created_at) VALUES (?,?,?,?,?,?,datetime('now'))").run(
      randomUUID(),
      p.kind,
      p.subject,
      p.evidence,
      p.proposal,
      dreamId,
    );
    made++;
  }
  phases.push({ phase: "hippocampal-intent", outcome: `${made} organizational proposals — non-destructive, evidence attached, the person decides` });

  // the record — a dream without one is a rumor
  const settledTasks = (d.prepare("SELECT COUNT(*) AS n FROM tasks WHERE state IN ('verified','failed')").get() as any).n;
  const report = {
    quietFloor: quiet.quiet,
    phases: phases.map((p) => p.phase),
    memoryNote: "memory decayed in the read — ledger untouched, as the law requires",
  };
  d.prepare("INSERT INTO dreams (id, quiet_floor, tasks_settled, chain_sealed, rent_classes, proposals_made, report, created_at) VALUES (?,?,?,?,?,?,?,datetime('now'))").run(
    dreamId,
    quiet.quiet ? 1 : 0,
    settledTasks,
    sealed,
    rentClasses,
    made,
    JSON.stringify(report),
  );
  return { id: dreamId, quiet: quiet.quiet, phases, proposals: made, createdAt: new Date().toISOString() };
}

// the import discipline: cyclic partners arrive through function bodies,
// exactly as the mesh does — initialization order is never load-bearing
import * as _chainseal from "./chainseal.ts";
function require_chainseal(): typeof _chainseal {
  return _chainseal;
}
import * as _crystal from "./crystal.ts";
function require_crystal_scan(): any[] {
  return _crystal.crystallizationScan();
}
import * as _fit from "./fit.ts";
function require_fit(): typeof _fit {
  return _fit;
}

// ———————————————————————————— the person's decision surface ————————————————————————————

export function listDreamProposals(status = "pending"): any[] {
  ensureSleepSchema();
  return db().prepare("SELECT * FROM dream_proposals WHERE status = ? ORDER BY created_at ASC").all(status) as any[];
}

export function listDreams(limit = 10): any[] {
  ensureSleepSchema();
  return db().prepare("SELECT * FROM dreams ORDER BY created_at DESC LIMIT ?").all(limit) as any[];
}

// the person decides — and the decision APPLIES through audited paths or
// honestly refuses. a decision that changes nothing is theater
export function decideDreamProposal(id: string, decision: "approve" | "refuse", reason = ""): { ok: boolean; reason: string } {
  ensureSleepSchema();
  const d = db();
  const p = d.prepare("SELECT * FROM dream_proposals WHERE id = ?").get(id) as any;
  if (!p) return { ok: false, reason: "no such proposal" };
  if (p.status !== "pending") return { ok: false, reason: `already ${p.status} — decisions are once, like the crystal's` };
  if (decision === "refuse") {
    d.prepare("UPDATE dream_proposals SET status = 'refused', decision_reason = ?, decided_at = datetime('now') WHERE id = ?").run(reason, id);
    return { ok: true, reason: "refused — the proposal dies honestly, the record keeps it" };
  }
  // approval APPLIES — nature evolution is real but audited, never silent
  if (p.kind === "extend-covers" || p.kind === "add-avoids") {
    const cls = (p.proposal.match(/add '([^']+)'/) || [])[1];
    if (!cls) return { ok: false, reason: "the proposal text does not parse — the record is corrupt or hand-written" };
    const applied = evolveNature(p.subject, cls, p.kind === "extend-covers" ? "covers" : "avoids", `dream ${p.dream_id} — person approved`);
    if (!applied.ok) return { ok: false, reason: applied.reason };
  }
  // retire-correction and dormancy-review are REVIEW proposals — approval
  // means the person looked and agreed; the mutation itself (retiring the
  // entity, deleting the correction) remains the person's own gesture,
  // exactly as the proposal said: the dream asks, never answers
  d.prepare("UPDATE dream_proposals SET status = 'approved', decision_reason = ?, decided_at = datetime('now') WHERE id = ?").run(reason, id);
  return { ok: true, reason: decision === "approve" ? "approved and applied where the proposal carries a mutation — the record shows what changed" : "decided" };
}

// nature evolution: composition is the person's gesture, and so is this —
// but reached through the dream's proposal, audited in entity_events.
// immutability was never the doctrine; ACCOUNTABILITY is
export function evolveNature(entityName: string, entry: string, field: "covers" | "avoids", why: string): { ok: boolean; reason: string } {
  const entity = listEntities().find((e) => e.name === entityName);
  if (!entity) return { ok: false, reason: `no such entity: ${entityName}` };
  const current: string[] = (entity as any)[field] || [];
  if (current.includes(entry)) return { ok: true, reason: `already in ${field} — nothing to evolve` };
  const next = [...current, entry];
  db().prepare(`UPDATE entities SET ${field} = ? WHERE id = ?`).run(JSON.stringify(next), entity.id);
  db().prepare("INSERT INTO entity_events (entity_id, kind, detail, actor, created_at) VALUES (?,?,?,?,datetime('now'))").run(
    entity.id,
    "nature_evolved",
    JSON.stringify({ field, added: entry, was: current, now: next, why }),
    "person",
  );
  return { ok: true, reason: `${entityName}'s ${field} now carry '${entry}' — evolution audited, never silent` };
}
