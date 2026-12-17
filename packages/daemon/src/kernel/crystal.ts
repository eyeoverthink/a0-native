// crystal.ts — the crystallization economy. the user's doctrine, verbatim:
//
//   "The system must create tools based on the results of the systems, save
//    them, teach the agents the new skills — saves compute, recursive,
//    evolving on knowledge. Compute not abstracted is compute wasted. If you
//    pay for an LLM you pay for temp brains; if they turn it off you have a
//    dumb app. The answer is crystallization: what the models figure out
//    becomes property instead of rent."
//
// the cascade economy: inference is the EXPENSIVE path. when work is covered
// by a verified workflow — a chain of deterministic components — the floor
// executes it with ZERO inference, and the tokens the model would have cost
// become measurable savings. pay once → crystallize → own → never pay again.
//
// the laws:
//
// 1. A COVER NEVER LOWERS THE LAW — a covered task is claimed, evidenced,
//    check-verified and verdicted EXACTLY like model work. the chain's
//    say-so is not the verification; the floor's outcome checks decide.
//    crystallization changes WHO PAYS for the work, never WHO VERIFIES it
// 2. SAVINGS ARE ESTIMATES, HONESTLY LABELED — the saved-token figure is the
//    class's measured historical average. no history → no estimate, never
//    an invented number. the ledger says 'estimate' because that is what
//    it is
// 3. COVER ASSIGNMENT IS PERSON-OWNED — the person covers a task directly,
//    or approves a class-level cover the evidence argues for. the workforce
//    can propose; it can never commit. self-assigned cover would be the
//    workforce declaring its own work deterministic — self-dealing in its
//    purest form
// 4. EXECUTION FAILURE IS HONEST FAILURE — a chain that throws does not
//    produce a success-shaped anything. the failure enters the record, the
//    claim releases, backoff governs — identical to a crashed worker
// 5. THE CRYSTALLIZATION SCAN IS EVIDENCE, NOT DECISION — the scan shows
//    cost concentration: which classes burned the most measured tokens over
//    how many verified repetitions. whether the work is crystallizable is
//    the person's judgment; the system's job is making sure they SEE it

import { factoryDb } from "./factory.ts";
import { runWorkflowTask, getWorkflow } from "./components.ts";
import { createHash } from "node:crypto";

function db() {
  return factoryDb();
}

// ———————————————————————————— schema ————————————————————————————

let migrated = false;
export function ensureCrystalSchema(): void {
  if (migrated) return;
  const d = db();
  const cols = (d.prepare("PRAGMA table_info(tasks)").all() as any[]).map((c) => c.name);
  if (!cols.includes("workflow_cover")) d.exec("ALTER TABLE tasks ADD COLUMN workflow_cover TEXT");
  if (!cols.includes("cover_input")) d.exec("ALTER TABLE tasks ADD COLUMN cover_input TEXT");
  d.exec(`CREATE TABLE IF NOT EXISTS crystal_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id TEXT NOT NULL,
    workflow_id TEXT NOT NULL,
    worker TEXT NOT NULL,
    verdict TEXT NOT NULL,
    estimated_tokens_saved INTEGER,
    estimate_basis TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  d.exec(`CREATE TRIGGER IF NOT EXISTS crystal_runs_no_update BEFORE UPDATE ON crystal_runs BEGIN SELECT RAISE(ABORT, 'crystal_runs is append-only — economic evidence cannot be rewritten'); END`);
  d.exec(`CREATE TRIGGER IF NOT EXISTS crystal_runs_no_delete BEFORE DELETE ON crystal_runs BEGIN SELECT RAISE(ABORT, 'crystal_runs is append-only — economic evidence cannot be erased'); END`);
  // class-level covers: the person approves ONCE that a class of work is
  // crystallized — then every future task of that class is born covered.
  // the evidence is cited at approval time and never re-asked
  d.exec(`CREATE TABLE IF NOT EXISTS class_covers (
    task_class TEXT PRIMARY KEY,
    workflow_id TEXT NOT NULL,
    approved_by TEXT NOT NULL,
    evidence_task_ids TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  migrated = true;
}

// ———————————————————————————— cover assignment ————————————————————————————

// the person covers a task with a workflow. the workflow must EXIST — a cover
// pointing at rumor is refused at write time, not discovered mid-run
export function coverTask(taskId: string, workflowIdOrName: string, coverInput: unknown, actor: string): { taskId: string; workflow: string } {
  ensureCrystalSchema();
  const workflow = getWorkflow(workflowIdOrName);
  if (!workflow) throw Error(`no such workflow ${workflowIdOrName} — a cover must point at a verified composition, never a rumor`);
  const task = db().prepare("SELECT * FROM tasks WHERE id = ?").get(taskId) as any;
  if (!task) throw Error("no such task");
  if (["verified", "cancelled"].includes(task.state)) throw Error(`cannot cover ${task.state} work — the cover decides HOW work executes, and this work is already finished`);
  db().prepare("UPDATE tasks SET workflow_cover = ?, cover_input = ?, updated_at = datetime('now') WHERE id = ?").run(
    workflow.id,
    coverInput == null ? null : JSON.stringify(coverInput),
    taskId,
  );
  db().prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?,?,?,?, datetime('now'))").run(
    taskId,
    actor,
    "covered",
    JSON.stringify({ workflow: workflow.name, workflowId: workflow.id }),
  );
  return { taskId, workflow: workflow.name };
}

// class-level cover: the person approves that a whole CLASS of work is
// crystallized. evidence-cited — the tasks whose measured cost argues for it
export function coverClass(taskClass: string, workflowIdOrName: string, evidenceTaskIds: string[], actor: string): { taskClass: string; workflow: string } {
  ensureCrystalSchema();
  const workflow = getWorkflow(workflowIdOrName);
  if (!workflow) throw Error(`no such workflow ${workflowIdOrName}`);
  if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(taskClass)) throw Error("invalid task class");
  db().prepare("INSERT OR REPLACE INTO class_covers (task_class, workflow_id, approved_by, evidence_task_ids, created_at) VALUES (?,?,?,?, datetime('now'))").run(
    taskClass,
    workflow.id,
    actor,
    JSON.stringify(evidenceTaskIds.slice(0, 20)),
  );
  return { taskClass, workflow: workflow.name };
}

export function classCover(taskClass: string): { workflow_id: string } | null {
  ensureCrystalSchema();
  return (db().prepare("SELECT workflow_id FROM class_covers WHERE task_class = ?").get(taskClass) as any) || null;
}

// ———————————————————————————— the canonical bindings ————————————————————————————
// the factory ships knowing what it makes. a seeded product line no work can
// reach deterministically is inert inventory — the class cover is the final
// connection of the composition. this is not self-granted trust: every seeded
// workflow was execution-verified at seed time, evidence stronger than most
// crystallized covers ever earn, and the provenance says exactly what it is.
// novel classes remain uncovered — the crystal economy governs everything the
// factory did not ship with.
const CANONICAL_COVERS: { taskClass: string; workflow: string }[] = [
  { taskClass: "pixel-explainer", workflow: "pixel.explainer-line" },
  { taskClass: "dub-captioning", workflow: "dub.caption-line" },
  { taskClass: "reaction-captioning", workflow: "reaction.caption-line" },
  { taskClass: "film-production", workflow: "film.production-line" },
  { taskClass: "cartridge-production", workflow: "cartridge.production-line" },
  { taskClass: "cartoon-production", workflow: "cartoon.production-line" },
  { taskClass: "converging-cinema", workflow: "cinema.converging-line" },
  { taskClass: "trailer-production", workflow: "trailer.production-line" },
  { taskClass: "music-video", workflow: "musicvideo.production-line" },
];

export function seedCanonicalCovers(): { seeded: number } {
  ensureCrystalSchema();
  let count = 0;
  for (const cover of CANONICAL_COVERS) {
    if (classCover(cover.taskClass)) continue; // a cover that exists — canonical or earned — is never overwritten
    try {
      coverClass(cover.taskClass, cover.workflow, [], "system-seed");
      count++;
    } catch {
      // the workflow is absent in this home — honest absence composes nothing
    }
  }
  return { seeded: count };
}

// the cover that would execute this task if picked now: task-level first,
// then the person's standing class decision. this is a read-only routing
// truth — it never assigns, witnesses, or mutates anything
export function coverForTask(task: { workflow_cover?: string | null; task_class?: string | null }): string | null {
  return task.workflow_cover || classCover(task.task_class || "general")?.workflow_id || null;
}

// the savings estimate: the class's measured historical average tokens,
// excluding crystal runs themselves (they cost zero — counting them would
// dilute the very baseline the savings are measured against). no history →
// null, and null is recorded as NO ESTIMATE — never an invented number
export function classAverageTokens(taskClass: string): { average: number | null; sampleSize: number } {
  const rows = db()
    .prepare("SELECT spent_tokens FROM tasks WHERE task_class = ? AND state = 'verified' AND spent_tokens > 0 ORDER BY created_at DESC LIMIT 50")
    .all(taskClass) as any[];
  if (rows.length < 2) return { average: null, sampleSize: rows.length };
  const total = rows.reduce((sum, r) => sum + r.spent_tokens, 0);
  return { average: Math.round(total / rows.length), sampleSize: rows.length };
}

// ———————————————————————————— deterministic execution ————————————————————————————

// the covered execution: zero inference. the floor's full law applies —
// claim, evidence, checks, verdict. this function is the economy's engine:
// what runs here never pays a model again
export function runCoveredTask(taskId: string, workerId: string, workspace: string, effectiveWorkflowId?: string): {
  taskId: string;
  verdict: string;
  reason: string;
  workflow: string;
  estimatedTokensSaved: number | null;
} {
  ensureCrystalSchema();
  const task = db().prepare("SELECT * FROM tasks WHERE id = ?").get(taskId) as any;
  if (!task) throw Error("no such task");
  // the cover comes from the task row directly, or from the caller resolving
  // a class-level standing approval — the person's decision either way,
  // the difference is only WHERE it was recorded
  const coverId = task.workflow_cover || effectiveWorkflowId;
  if (!coverId) throw Error("task carries no cover — deterministic execution without a cover is a category error");
  const workflow = getWorkflow(coverId);
  if (!workflow) throw Error(`cover workflow no longer exists — refusing honestly rather than executing nothing`);
  // the input: explicit cover_input when the person shaped one, else the
  // task's own specification — the title IS the payload for crystallized
  // work. "write the weekly memo" feeds the memo-writer the request itself;
  // what crystallizes is the transform, not the content
  const input = task.cover_input ? JSON.parse(task.cover_input) : task.title;
  // runWorkflowTask does the floor arc: claim, execute, system-witnessed
  // evidence, submit review, run the checks, evaluate
  const result = runWorkflowTask(taskId, coverId, input, workspace, workerId);
  // the savings ledger — honestly labeled, honestly null when unmeasurable
  const basis = classAverageTokens(task.task_class);
  db().prepare("INSERT INTO crystal_runs (task_id, workflow_id, worker, verdict, estimated_tokens_saved, estimate_basis, created_at) VALUES (?,?,?,?,?,?, datetime('now'))").run(
    taskId,
    workflow.id,
    workerId,
    result.verdict,
    basis.average,
    basis.average === null ? `no estimate — only ${basis.sampleSize} measured historical run(s)` : `class average over ${basis.sampleSize} measured verified runs — an estimate, not a measurement`,
  );
  return { taskId, verdict: result.verdict, reason: result.reason, workflow: workflow.name, estimatedTokensSaved: basis.average };
}

// ———————————————————————————— the balance sheet ————————————————————————————

// the economy made visible: what inference cost, what crystallization saved.
// every number is measured or honestly null — the sheet never invents
export function balanceSheet(): {
  tokensSpent: number;
  deterministicRuns: number;
  estimatedTokensSaved: number;
  unestimatedRuns: number;
  verifiedTasks: number;
  deterministicShare: number | null;
} {
  ensureCrystalSchema();
  const spent = (db().prepare("SELECT COALESCE(SUM(spent_tokens),0) AS total FROM tasks").get() as any).total as number;
  const runs = db().prepare("SELECT estimated_tokens_saved FROM crystal_runs").all() as any[];
  const saved = runs.reduce((sum, r) => sum + (r.estimated_tokens_saved || 0), 0);
  const unestimated = runs.filter((r) => r.estimated_tokens_saved === null).length;
  const verified = (db().prepare("SELECT COUNT(*) AS n FROM tasks WHERE state = 'verified'").get() as any).n as number;
  const verifiedCrystal = (db().prepare("SELECT COUNT(*) AS n FROM crystal_runs WHERE verdict = 'verified'").get() as any).n as number;
  return {
    tokensSpent: spent,
    deterministicRuns: runs.length,
    estimatedTokensSaved: saved,
    unestimatedRuns: unestimated,
    verifiedTasks: verified,
    deterministicShare: verified > 0 ? Math.round((verifiedCrystal / verified) * 1000) / 1000 : null,
  };
}

// ———————————————————————————— the crystallization scan ————————————————————————————

// cost concentration as evidence: which classes burn the most measured
// tokens across how many verified repetitions. the scan never decides what
// is crystallizable — it makes sure the person SEES where the rent is.
// already-covered classes say so; uncovered ones are the opportunity
export function crystallizationScan(limit = 10): {
  taskClass: string;
  verifiedCount: number;
  totalTokens: number;
  averageTokens: number | null;
  covered: boolean;
  coverWorkflow?: string;
  sampleTitles: string[];
}[] {
  ensureCrystalSchema();
  const rows = db()
    .prepare(
      `SELECT task_class, COUNT(*) AS n, SUM(spent_tokens) AS total
       FROM tasks WHERE state = 'verified'
       GROUP BY task_class ORDER BY total DESC LIMIT ?`,
    )
    .all(limit) as any[];
  return rows.map((r) => {
    const cover = classCover(r.task_class);
    const titles = (db().prepare("SELECT title FROM tasks WHERE task_class = ? AND state = 'verified' ORDER BY created_at DESC LIMIT 3").all(r.task_class) as any[]).map(
      (t) => t.title,
    );
    return {
      taskClass: r.task_class,
      verifiedCount: r.n,
      totalTokens: r.total || 0,
      averageTokens: r.n > 0 ? Math.round((r.total || 0) / r.n) : null,
      covered: !!cover,
      coverWorkflow: cover?.workflow_id,
      sampleTitles: titles,
    };
  });
}

// the output hash helper for evidence surfaces
export function crystalHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value ?? null)).digest("hex").slice(0, 16);
}

// ———————————————————————————— auto-crystallization ————————————————————————————
// the economy closing its own loop: the scan finds the rent, the factory
// DRAFTS the crystal, execution-verification TESTS it, and the person DECIDES.
// three witnesses, never one: the model proposes, the floor verifies, the
// person commits. a crystal the person never approved is rent by another name.
//
// the laws:
//
// 1. PROPOSALS ARE DRAFTS — nothing covers anything until the person's yes.
//    the decision surfaces in the inbox like every other standing decision
// 2. EXECUTION-VERIFIED OR DEAD — a draft chain that cannot execute honestly
//    against a real sample is refused with the reason, never proposed anyway
// 3. COOLDOWN ON REFUSAL — a class the person declined waits 30 days before
//    the factory asks again. the economy never nags
// 4. NONE IS AN HONEST ANSWER — most work is not a deterministic transform.
//    a model that crystallizes everything is lying about the nature of work;
//    the prompt demands NONE when the shape is not a transform, and a chain
//    proposed for unshapeable work is a bug, not a feature
// 5. THE SAMPLE IS REAL — verification runs against an actual verified task's
//    own input shape, never a synthetic ideal

const COOLDOWN_DAYS = 30;

export function ensureAutoCrystalSchema(): void {
  ensureCrystalSchema();
  db().exec(`CREATE TABLE IF NOT EXISTS crystal_proposals (
    id TEXT PRIMARY KEY,
    task_class TEXT NOT NULL,
    workflow_name TEXT NOT NULL,
    chain TEXT NOT NULL,
    rationale TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    sample_input TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    decided_at TEXT,
    decision_reason TEXT
  )`);
}

export function listCrystalProposals(status = "pending"): any[] {
  ensureAutoCrystalSchema();
  return db().prepare("SELECT * FROM crystal_proposals WHERE status = ? ORDER BY created_at DESC LIMIT 50").all(status) as any[];
}

function proposalPrompt(taskClass: string, samples: { title: string; acceptance: string }[], inventory: string, correction?: { draft: string; error: string }): string {
  const shapes = samples.map((s, i) => `${i + 1}. task: ${s.title}\n   acceptance: ${s.acceptance}`.slice(0, 300)).join("\n");
  // the correction cycle — the PhilosophersStone pattern, extracted from the
  // user's own Babel doctrine: the draft beats itself against the execution
  // error until it compiles or the cycle budget dies. the error is the
  // teacher; nothing else changes about the ask
  const correctionBlock = correction
    ? `
YOUR PREVIOUS DRAFT FAILED execution-verification. the exact failure:
${correction.error}

the failed draft:
${correction.draft}

Correct the chain — use only components that exist in the inventory, with shapes that actually execute. Answer in the same format, or NONE if the class is judgment work after all.
`
    : "";
  return `You are assessing whether a repeated class of work is a DETERMINISTIC TRANSFORM — something a fixed chain of components can do with zero inference.

The class: ${taskClass}
Verified examples:
${shapes}

Available components (name — input→output):
${inventory}
${correctionBlock}
A chain receives the task's specification text as its input and must produce the artifact deterministically. Most work is NOT crystallizable — it needs judgment. Answer NONE if this class needs any judgment, creativity, or case-by-case reading.

If — and only if — the class is a pure transform, answer EXACTLY in this format:
CHAIN: [{"use": "component.name"}, {"use": "component.name"}]
NAME: short-workflow-name
WHY: one sentence — what makes this shape mechanical

Anything else is refused. No commentary, no markdown fences.`;
}

export interface AutoCrystalResult {
  proposed: { taskClass: string; workflow: string; proposalId: string }[];
  skipped: { taskClass: string; reason: string }[];
}

// the drafting pass: scan for rent, draft chains, execution-verify, propose.
// the executor is inference — single-shot, toolless, exactly like the foundry
export async function proposeCrystallizations(execute: (prompt: string) => Promise<{ reply: string }>, limit = 3): Promise<AutoCrystalResult> {
  ensureAutoCrystalSchema();
  const { listComponents, registerWorkflow } = await import("./components.ts");
  const result: AutoCrystalResult = { proposed: [], skipped: [] };
  // scan deep, THEN slice: the window is where rent hides. a shallow scan
  // crowded by big classes would let new hot shapes wait forever — attention
  // goes to everything hot, resources only limit how much is drafted at once
  // 'general' and 'misc' are not classes — they are the ABSENCE of
  // classification, grab-bags of unlike shapes. a crystal for 'general'
  // would be a crystal for everything, which is a crystal for nothing:
  // transforms are specific or they are not transforms. excluded by doctrine
  const scan = crystallizationScan(50).filter((s) => !s.covered && s.verifiedCount >= 4 && !["general", "misc"].includes(s.taskClass));
  const inventory = listComponents()
    .map((c: any) => `${c.name} — ${c.input_type}→${c.output_type}`)
    .slice(0, 40)
    .join("\n");
  // attention is free; only drafting costs. the cheap state-gates run BEFORE
  // the budget binds, so terminal classes never crowd proposable ones out of
  // the window — the slice limits inference, never attention
  let drafted = 0;
  for (const candidate of scan) {
    const cls = candidate.taskClass;
    // cooldown: refused classes wait — the economy never nags
    const refused = db()
      .prepare("SELECT decided_at FROM crystal_proposals WHERE task_class = ? AND status = 'refused' ORDER BY decided_at DESC LIMIT 1")
      .get(cls) as any;
    if (refused && refused.decided_at > new Date(Date.now() - COOLDOWN_DAYS * 86400000).toISOString().replace("T", " ").slice(0, 19)) {
      result.skipped.push({ taskClass: cls, reason: `refused within ${COOLDOWN_DAYS} days — cooldown, not nagging` });
      continue;
    }
    // one pending proposal per class — never stacked asks
    const pending = db().prepare("SELECT id FROM crystal_proposals WHERE task_class = ? AND status = 'pending'").get(cls);
    if (pending) {
      result.skipped.push({ taskClass: cls, reason: "a proposal already waits on the person" });
      continue;
    }
    if (drafted >= limit) {
      result.skipped.push({ taskClass: cls, reason: `the drafting budget for this pass is spent (${limit}) — attention next pass, never dropped` });
      continue;
    }
    const samples = (db().prepare("SELECT title, acceptance FROM tasks WHERE task_class = ? AND state = 'verified' ORDER BY created_at DESC LIMIT 5").all(cls) as any[]);
    // the correction cycle — PhilosophersStone, the user's own Babel doctrine:
    // the draft beats itself against the execution error until it compiles
    // or the cycle budget dies. two corrections maximum, each consuming the
    // SAME inference pool as fresh drafts — the economy never burns more
    // finding rent than rent costs. NONE is never corrected: a judgment is
    // the answer, not a failure
    const MAX_CORRECTIONS = 2;
    let correction: { draft: string; error: string } | undefined;
    let proposedHere = false;
    let terminalReason = "";
    for (let cycle = 0; cycle <= MAX_CORRECTIONS && !proposedHere; cycle++) {
      if (drafted >= limit) {
        terminalReason = `the drafting budget died mid-correction — the economy's discipline holds even against itself`;
        break;
      }
      drafted++; // every inference call is the resource — initial or correction, spent either way
      let draft: string;
      try {
        const r = await execute(proposalPrompt(cls, samples, inventory, correction));
        draft = r.reply;
      } catch (e) {
        terminalReason = `drafting failed honestly: ${(e as Error).message.slice(0, 80)}`;
        break;
      }
      // NONE is an honest answer — most work is judgment, and saying so is the
      // economy telling the truth. a judgment is NEVER corrected — correcting
      // 'this needs judgment' would be the economy arguing with its own honesty
      if (!/CHAIN:/i.test(draft)) {
        terminalReason = "the model judged this shape uncrystallizable — judgment work, honestly";
        break;
      }
      const chainMatch = draft.match(/CHAIN:\s*(\[.*?\])/s);
      const nameMatch = draft.match(/NAME:\s*(.+)/);
      const whyMatch = draft.match(/WHY:\s*(.+)/);
      if (!chainMatch || !nameMatch) {
        correction = { draft: draft.slice(0, 400), error: "your output did not carry CHAIN:/NAME:/WHY: in the required format" };
        terminalReason = "draft malformed after corrections — refused, not guessed";
        continue;
      }
      let chain: any[];
      try {
        chain = JSON.parse(chainMatch[1]);
        if (!Array.isArray(chain) || !chain.length || chain.length > 8) throw Error("chain shape invalid");
      } catch {
        correction = { draft: draft.slice(0, 400), error: "the CHAIN json was malformed or empty — produce a valid json array of 1-8 steps" };
        terminalReason = "chain json malformed after corrections — refused, not repaired";
        continue;
      }
      // EXECUTION-VERIFIED or dead: the draft registers against a REAL sample —
      // the actual input shape of verified work. if it cannot execute honestly,
      // it was never a crystal
      const wfName = `auto-${cls}-${nameMatch[1].trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`;
      const sampleInput = samples[0]?.title || "sample";
      // the verification trial runs in an ISOLATED scratch space — never the
      // operator's real workspace. proof of execution is proof of execution;
      // it needs no one's actual files. covered tasks run in their own
      // workspaces at runtime — the trial is only the floor's honesty check
      const { mkdtempSync } = await import("node:fs");
      const { join } = await import("node:path");
      const { tmpdir } = await import("node:os");
      const scratch = mkdtempSync(join(tmpdir(), "a0-autocrystal-verify-"));
      try {
        registerWorkflow({
          name: wfName,
          chain: chain.map((c) => ({ use: String(c.use) })),
          sampleInput,
          createdBy: "autocrystal",
          workspace: scratch,
        });
      } catch (e) {
        // THE ERROR IS THE TEACHER — the exact refusal feeds the next draft
        correction = { draft: draft.slice(0, 400), error: (e as Error).message.slice(0, 200) };
        terminalReason = `execution-verification refused after corrections: ${(e as Error).message.slice(0, 100)}`;
        continue;
      }
      const id = `cp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      db().prepare("INSERT INTO crystal_proposals (id, task_class, workflow_name, chain, rationale, sample_input) VALUES (?,?,?,?,?,?)").run(
        id,
        cls,
        wfName,
        JSON.stringify(chain),
        (whyMatch?.[1] || "").trim().slice(0, 300),
        sampleInput.slice(0, 200),
      );
      result.proposed.push({ taskClass: cls, workflow: wfName, proposalId: id });
      proposedHere = true;
    }
    if (!proposedHere) result.skipped.push({ taskClass: cls, reason: terminalReason || "uncrystallizable — honestly" });
  }
  return result;
}

// the person decides. approve: the class cover lands with the proposal as
// evidence — the rent ends. refuse: cooldown begins, honestly recorded
export function decideCrystalProposal(id: string, decision: "approve" | "refuse", reason = ""): { ok: boolean; reason: string } {
  ensureAutoCrystalSchema();
  const proposal = db().prepare("SELECT * FROM crystal_proposals WHERE id = ?").get(id) as any;
  if (!proposal) return { ok: false, reason: "no such proposal" };
  if (proposal.status !== "pending") return { ok: false, reason: `already ${proposal.status}` };
  db().prepare("UPDATE crystal_proposals SET status = ?, decided_at = datetime('now'), decision_reason = ? WHERE id = ?").run(
    decision === "approve" ? "approved" : "refused",
    reason.slice(0, 300),
    id,
  );
  if (decision === "approve") {
    coverClass(proposal.task_class, proposal.workflow_name, [id], "person");
    return { ok: true, reason: `crystallized — '${proposal.task_class}' runs free from now on. the rent is ended, the chain is owned` };
  }
  return { ok: true, reason: `refused honestly — ${COOLDOWN_DAYS}-day cooldown, the economy never nags` };
}
