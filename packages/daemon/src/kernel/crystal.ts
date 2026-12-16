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
