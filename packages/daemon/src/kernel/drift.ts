// drift.ts — truth has a shelf life. the drift scan re-witnesses the
// evidence underlying verified work; when the world moved, the task is
// flagged may_be_invalid — but the laws are kwant's:
//
// 1. a flag NEVER changes task state. verified stays verified — the flag
//    says the truth may no longer hold, it does not rewrite the past.
// 2. bots have no tool to resolve a flag. only the person declares truth
//    restored. (decision D1 — the epistemic hierarchy is not negotiable)
// 3. flags never delete. resolve-once. the database enforces it.
// 4. re-raising is honest: a resolved flag can raise again if the world
//    moves again — but an open flag never duplicates.

import { factoryDb, getTask, listTasks } from "./factory.ts";
import { readFileSync, existsSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";

const DRIFT_SCHEMA = `
CREATE TABLE IF NOT EXISTS task_flags (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id),
  kind TEXT NOT NULL CHECK (kind IN ('may_be_invalid')),
  detail TEXT NOT NULL DEFAULT '{}',
  raised_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  resolved_by TEXT,
  resolution TEXT
);
CREATE INDEX IF NOT EXISTS task_flags_task ON task_flags(task_id);
CREATE TRIGGER IF NOT EXISTS task_flags_no_delete BEFORE DELETE ON task_flags
BEGIN SELECT RAISE(ABORT, 'task_flags never delete — truth is not erased, only answered'); END;
`;

let schemaReady = false;
function db() {
  const d = factoryDb();
  if (!schemaReady) {
    d.exec(DRIFT_SCHEMA);
    schemaReady = true;
  }
  return d;
}

export function _resetDriftSchemaForTests() {
  schemaReady = false;
}

export interface DriftFinding {
  taskId: string;
  title: string;
  evidenceId: string;
  label: string;
  path: string;
  drift: "changed" | "vanished";
  flagRaised: boolean;
}

// the scan: for every verified task, re-hash every file evidence row that
// carried a sha256. changed or vanished means the world the verdict judged
// is no longer the world that exists.
export function scanDrift(): DriftFinding[] {
  const d = db();
  const verified = listTasks({ state: "verified", limit: 500 });
  const findings: DriftFinding[] = [];
  for (const task of verified) {
    const files = d
      .prepare("SELECT id, label, path, sha256 FROM evidence WHERE task_id = ? AND kind = 'file' AND sha256 IS NOT NULL AND path IS NOT NULL")
      .all(task.id) as { id: string; label: string; path: string; sha256: string }[];
    for (const ev of files) {
      let drift: "changed" | "vanished" | null = null;
      if (!existsSync(ev.path)) {
        drift = "vanished";
      } else {
        try {
          const actual = createHash("sha256").update(readFileSync(ev.path)).digest("hex");
          if (actual !== ev.sha256) drift = "changed";
        } catch {
          drift = "vanished"; // unreadable is as good as gone for verification purposes
        }
      }
      if (!drift) continue;
      const open = d
        .prepare("SELECT id FROM task_flags WHERE task_id = ? AND kind = 'may_be_invalid' AND resolved_at IS NULL")
        .get(task.id);
      let flagRaised = false;
      if (!open) {
        d.prepare("INSERT INTO task_flags (id, task_id, kind, detail) VALUES (?,?, 'may_be_invalid', ?)").run(
          randomUUID(),
          task.id,
          JSON.stringify({ evidence: ev.id, label: ev.label, path: ev.path, drift }),
        );
        // the flag is witnessed in the task's ledger — append-only, as everything
        d.prepare("INSERT INTO task_events (task_id, mission_id, kind, actor, detail, created_at) VALUES (?,?, 'flag_raised', 'kwant', ?, datetime('now'))").run(
          task.id,
          task.mission_id,
          JSON.stringify({ kind: "may_be_invalid", drift, label: ev.label }),
        );
        flagRaised = true;
      }
      findings.push({ taskId: task.id, title: task.title, evidenceId: ev.id, label: ev.label, path: ev.path, drift, flagRaised });
    }
  }
  return findings;
}

export function openFlags(taskId?: string) {
  const d = db();
  return (taskId
    ? d.prepare("SELECT * FROM task_flags WHERE task_id = ? AND resolved_at IS NULL ORDER BY raised_at").all(taskId)
    : d.prepare("SELECT * FROM task_flags WHERE resolved_at IS NULL ORDER BY raised_at").all()) as unknown[];
}

// ONLY THE PERSON DECLARES TRUTH RESTORED. there is no agent-facing path to
// this function — the route layer exposes it on the person surface only, and
// no tool in the worker's inventory calls it. resolve-once: a resolved flag
// is final, though the world moving again may raise a fresh one.
export function resolveFlag(flagId: string, resolution: string): boolean {
  const d = db();
  const flag = d.prepare("SELECT * FROM task_flags WHERE id = ?").get(flagId) as any;
  if (!flag || flag.resolved_at) return false;
  d.prepare("UPDATE task_flags SET resolved_at = datetime('now'), resolved_by = 'person', resolution = ? WHERE id = ?").run(
    String(resolution).slice(0, 500),
    flagId,
  );
  d.prepare("INSERT INTO task_events (task_id, kind, actor, detail, created_at) VALUES (?, 'flag_resolved', 'person', ?, datetime('now'))").run(
    flag.task_id,
    JSON.stringify({ flag: flagId, resolution: String(resolution).slice(0, 200) }),
  );
  return true;
}

// redo: the past is not rewritten — the original stays verified-and-flagged,
// a fresh copy enters the backlog with its checks reset to pending. truth
// moves forward, never backward.
export function forkForRedo(taskId: string, actor: string): string | null {
  const d = db();
  const task = getTask(taskId);
  if (!task) return null;
  const newId = randomUUID();
  d.prepare(
    `INSERT INTO tasks (id, mission_id, title, acceptance, state, priority, suggested_owner, task_class, budget_tokens, max_attempts, source_kind, created_by, forked_from)
     VALUES (?,?,?,?, 'backlog', ?,?,?,?,?, 'redo', ?,?)`,
  ).run(newId, task.mission_id, task.title, task.acceptance, task.priority, task.suggested_owner, task.task_class, task.budget_tokens, task.max_attempts, actor, task.id);
  // copy dependencies — the structure of the work survives the fork
  const deps = d.prepare("SELECT depends_on_id FROM task_dependencies WHERE task_id = ?").all(taskId) as { depends_on_id: string }[];
  for (const dep of deps) {
    d.prepare("INSERT INTO task_dependencies (task_id, depends_on_id) VALUES (?,?)").run(newId, dep.depends_on_id);
  }
  // copy checks RESET TO PENDING — re-verification is required, always.
  // person-approved checks keep their approval (the person's word carries);
  // owner checks that were approved do NOT carry approval (re-review).
  const checks = d.prepare("SELECT * FROM outcome_checks WHERE task_id = ?").all(taskId) as any[];
  for (const c of checks) {
    const carryApproval = c.approved && c.approved_by === "person" ? 1 : 0;
    d.prepare(
      "INSERT INTO outcome_checks (id, task_id, kind, spec, required, approved, approved_by, status, requested_by) VALUES (?,?,?,?,?,?,?,?,?)",
    ).run(randomUUID(), newId, c.kind, c.spec, c.required, carryApproval, carryApproval ? "person" : null, carryApproval ? "pending" : "needs_approval", c.requested_by);
  }
  d.prepare("INSERT INTO task_events (task_id, mission_id, kind, actor, detail, created_at) VALUES (?,?, 'forked', ?, ?, datetime('now'))").run(
    newId,
    task.mission_id,
    actor,
    JSON.stringify({ forked_from: task.id, reason: "redo after drift" }),
  );
  return newId;
}
