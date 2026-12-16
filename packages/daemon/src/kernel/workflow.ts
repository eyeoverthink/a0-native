// workflow.ts — permanent changes are proposed, never made. ported from
// kwant's workflow_changes doctrine:
//
//   "Bots propose with the workflow_propose tool; kwant reads `before`
//    itself. Approving applies the change once, only while the target still
//    holds `before`; otherwise it goes `stale` and nothing is written."
//
// the laws:
//   1. the system reads BEFORE itself — the proposer never asserts what the
//      world looks like. a proposal binds to measured reality, not to what
//      the bot claims reality is
//   2. optimistic concurrency as law: approval applies ONLY while the target
//      still holds before. the world moving underneath invalidates honestly
//      as 'stale' — never silently clobbered, never applied anyway
//   3. applied once — re-approving is refused; decisions don't rewrite
//   4. only the person decides — the workforce never edits its own contract
//   5. a redacted spec can never round-trip: after-values containing
//      '[redacted]' are refused — masked text is display, never substance
//   6. rejection is permanent for the proposal — the bot may re-propose
//      against fresh reality, but the rejected record never revives

import { randomUUID } from "node:crypto";
import { factoryDb, getTask } from "./factory.ts";

export type WorkflowTarget = "check_spec" | "task_acceptance" | "max_attempts";

// reading BEFORE: the system's own measurement of the target's current state
export function readBefore(target: WorkflowTarget, taskId: string, targetId?: string): { ok: boolean; before?: string; reason?: string } {
  const db = factoryDb();
  if (target === "check_spec") {
    const check = db.prepare("SELECT spec FROM outcome_checks WHERE id = ? AND task_id = ?").get(targetId, taskId) as any;
    if (!check) return { ok: false, reason: "no such check on this task — cannot propose against what doesn't exist" };
    return { ok: true, before: check.spec };
  }
  const task = getTask(taskId);
  if (!task) return { ok: false, reason: "no such task" };
  if (target === "task_acceptance") return { ok: true, before: task.acceptance || "" };
  if (target === "max_attempts") return { ok: true, before: String(task.max_attempts) };
  return { ok: false, reason: `unknown target '${target}'` };
}

export function proposeWorkflowChange(input: {
  taskId: string;
  target: WorkflowTarget;
  targetId?: string;
  after: string;
  reason: string;
  proposedBy: string;
}): { id?: string; ok: boolean; reason: string } {
  if (!input.after || !String(input.after).trim()) return { ok: false, reason: "an empty after-value proposes nothing" };
  if (String(input.after).includes("[redacted]")) {
    return { ok: false, reason: "the after-value holds '[redacted]' — masked text is display, never substance. propose with the real value or not at all" };
  }
  const measured = readBefore(input.target, input.taskId, input.targetId);
  if (!measured.ok) return { ok: false, reason: measured.reason! };
  if (measured.before === input.after) return { ok: false, reason: "before and after are identical — the change changes nothing" };
  const db = factoryDb();
  const id = randomUUID();
  db.prepare(
    "INSERT INTO workflow_changes (id, task_id, target, target_id, before_value, after_value, reason, proposed_by, status, created_at) VALUES (?,?,?,?,?,?,?,?, 'proposed', datetime('now'))",
  ).run(id, input.taskId, input.target, input.targetId || null, measured.before, String(input.after).slice(0, 4000), String(input.reason || "").slice(0, 500), input.proposedBy);
  db.prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, ?, 'workflow_change_proposed', ?, datetime('now'))").run(
    input.taskId,
    input.proposedBy,
    JSON.stringify({ change: id, target: input.target }),
  );
  return { id, ok: true, reason: `proposed against measured reality — the person decides; staleness invalidates honestly` };
}

function applyChange(change: any): void {
  const db = factoryDb();
  if (change.target === "check_spec") {
    db.prepare("UPDATE outcome_checks SET spec = ? WHERE id = ?").run(change.after_value, change.target_id);
  } else if (change.target === "task_acceptance") {
    db.prepare("UPDATE tasks SET acceptance = ? WHERE id = ?").run(change.after_value, change.task_id);
  } else if (change.target === "max_attempts") {
    db.prepare("UPDATE tasks SET max_attempts = ? WHERE id = ?").run(Number(change.after_value) || 3, change.task_id);
  }
}

export function approveWorkflowChange(changeId: string, actor: string): { ok: boolean; reason: string; applied?: boolean } {
  if (actor !== "person") return { ok: false, reason: "only the person decides workflow changes — the workforce never edits its own contract" };
  const db = factoryDb();
  const change = db.prepare("SELECT * FROM workflow_changes WHERE id = ?").get(changeId) as any;
  if (!change) return { ok: false, reason: "no such change" };
  if (change.status === "applied") return { ok: false, reason: "already applied — changes apply once, never twice" };
  if (change.status !== "proposed") return { ok: false, reason: `already ${change.status} — decisions don't rewrite` };
  // optimistic concurrency as law: measure the target NOW. if the world moved
  // since the proposal, the change is stale — nothing is written
  const current = readBefore(change.target, change.task_id, change.target_id);
  if (!current.ok || current.before !== change.before_value) {
    db.prepare("UPDATE workflow_changes SET status = 'stale', decided_at = datetime('now') WHERE id = ?").run(changeId);
    db.prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'kwant', 'workflow_change_decided', ?, datetime('now'))").run(
      change.task_id,
      JSON.stringify({ change: changeId, outcome: "stale", note: "the world moved since the proposal — nothing written" }),
    );
    return { ok: false, applied: false, reason: "STALE: the target no longer holds the before-state this change was proposed against — nothing written. re-propose against fresh reality" };
  }
  // the world still matches — flip the status atomically FIRST (the
  // conditional update is the once-only guard), then write the change
  const tx = db.prepare("UPDATE workflow_changes SET status = 'applied', decided_by = 'person', decided_at = datetime('now'), applied_at = datetime('now') WHERE id = ? AND status = 'proposed'");
  const result = tx.run(changeId) as any;
  if (!result.changes) {
    return { ok: false, applied: false, reason: "the status moved underneath — nothing written, honestly refused" };
  }
  applyChange(change);
  db.prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'person', 'workflow_change_applied', ?, datetime('now'))").run(
    change.task_id,
    JSON.stringify({ change: changeId, target: change.target }),
  );
  return { ok: true, applied: true, reason: "approved and applied — the before-state held, the change is real" };
}

export function rejectWorkflowChange(changeId: string, actor: string): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "only the person decides" };
  const db = factoryDb();
  const change = db.prepare("SELECT * FROM workflow_changes WHERE id = ?").get(changeId) as any;
  if (!change) return { ok: false, reason: "no such change" };
  if (change.status !== "proposed") return { ok: false, reason: `already ${change.status}` };
  db.prepare("UPDATE workflow_changes SET status = 'rejected', decided_by = 'person', decided_at = datetime('now') WHERE id = ?").run(changeId);
  return { ok: true, reason: "rejected — permanent for this proposal; fresh reality may be re-proposed against" };
}

export function listWorkflowChanges(filter: { status?: string; taskId?: string } = {}): any[] {
  const db = factoryDb();
  const where: string[] = [];
  const args: any[] = [];
  if (filter.status) {
    where.push("status = ?");
    args.push(filter.status);
  }
  if (filter.taskId) {
    where.push("task_id = ?");
    args.push(filter.taskId);
  }
  return db.prepare(`SELECT * FROM workflow_changes ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at ASC`).all(...args) as any[];
}
