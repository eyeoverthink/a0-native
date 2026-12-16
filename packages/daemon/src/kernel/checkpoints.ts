// checkpoints.ts — per-task before-state and surgical undo.
// extracted from kwant's checkpoint doctrine:
//
//   "before_restore is mandatory — you never undo into a void. undo is
//    surgical: only what THE TASK changed is restored. effects outside the
//    task's own change set — including later work by anyone — are honestly
//    listed as 'not undone', never silently clobbered."
//
// the laws:
//   1. every task cycle snapshots BEFORE the work starts — the before-state
//      exists before the first mutation, by construction
//   2. the after-state snapshots when the work ends — the task's change set
//      is the diff between them, exact and enumerable
//   3. undo is surgery, not amputation: files the task created are removed,
//      files it modified are restored to before-content, files it deleted
//      are brought back — but ONLY when nothing else touched them since
//   4. changed-since is honest: a file whose current content differs from
//      the task's after-content is NOT undone — later work is never
//      clobbered, and the report says exactly what was left alone and why
//   5. undo itself obeys the resurrection doctrine: a safety snapshot of
//      the present precedes any restore
//   6. undo is the person's — the workforce never rewrites its own effects
//      out of the record

import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { factoryDb } from "./factory.ts";
import { snapshot } from "./timetravel.ts";

// timetravel's shadow-git machinery, reused honestly. the shadow repo is the
// witness; the checkpoint binds snapshots to the task that caused them
import { createHash } from "node:crypto";
import { join } from "node:path";
import { homedir } from "node:os";
import { existsSync, mkdirSync, writeFileSync, readFileSync, unlinkSync, rmSync } from "node:fs";

function agentHome(): string {
  return process.env.A0_AGENT_HOME || join(homedir(), ".agent");
}

function shadowDir(projectRoot: string): string {
  const key = createHash("sha256").update(projectRoot).digest("hex").slice(0, 16);
  return join(agentHome(), "snapshots", key);
}

function git(shadow: string, projectRoot: string, args: string[]): string {
  return execFileSync("git", ["--git-dir", shadow, "--work-tree", projectRoot, ...args], {
    encoding: "utf8",
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
  }).trim();
}

// ———————————————————————————— capture ————————————————————————————

// the before-state: called at cycle start, before any mutation. returns the
// checkpoint id so the after-state binds to the same record
export function checkpointBefore(taskId: string, workspace: string): { checkpointId: string; commit: string } {
  const snap = snapshot(workspace, `task ${taskId.slice(0, 8)} before`);
  const id = randomUUID();
  factoryDb()
    .prepare("INSERT INTO checkpoints (id, task_id, workspace, before_commit, created_at) VALUES (?,?,?,?, datetime('now'))")
    .run(id, taskId, workspace, snap.commit);
  return { checkpointId: id, commit: snap.commit };
}

// the after-state: the work ended, the change set is now enumerable
export function checkpointAfter(checkpointId: string): { commit: string } {
  const row = factoryDb().prepare("SELECT * FROM checkpoints WHERE id = ?").get(checkpointId) as any;
  if (!row) throw new Error(`no such checkpoint: ${checkpointId}`);
  const snap = snapshot(row.workspace, `task ${row.task_id.slice(0, 8)} after`);
  factoryDb().prepare("UPDATE checkpoints SET after_commit = ? WHERE id = ?").run(snap.commit, checkpointId);
  return { commit: snap.commit };
}

// ———————————————————————————— the change set ————————————————————————————

export interface ChangedFile {
  path: string;
  status: "added" | "modified" | "deleted";
}

// exactly what the task changed: the diff between its before and after states
export function taskChangeSet(checkpointId: string): ChangedFile[] {
  const row = factoryDb().prepare("SELECT * FROM checkpoints WHERE id = ?").get(checkpointId) as any;
  if (!row || !row.after_commit) return [];
  const shadow = shadowDir(row.workspace);
  if (!existsSync(join(shadow, "HEAD"))) return [];
  const out = git(shadow, row.workspace, ["diff", "--name-status", row.before_commit, row.after_commit]);
  if (!out) return [];
  return out.split("\n").filter(Boolean).map((line) => {
    const [code, path] = line.split("\t");
    const status = code.startsWith("A") ? "added" : code.startsWith("D") ? "deleted" : "modified";
    return { path, status } as ChangedFile;
  });
}

// ———————————————————————————— surgical undo ————————————————————————————

export interface UndoReport {
  undone: string[];
  notUndone: { path: string; reason: string }[];
  safetyCommit: string;
  alreadyUndone?: boolean;
}

function contentAtCommit(shadow: string, workspace: string, commit: string, path: string): Buffer | null {
  try {
    return execFileSync("git", ["--git-dir", shadow, "--work-tree", workspace, "show", `${commit}:${path}`], {
      timeout: 30_000,
      maxBuffer: 32 * 1024 * 1024,
    }) as Buffer;
  } catch {
    return null; // absent at that commit — honest null
  }
}

function currentMatchesCommit(shadow: string, workspace: string, commit: string, path: string): boolean {
  const committed = contentAtCommit(shadow, workspace, commit, path);
  const full = join(workspace, path);
  if (committed === null) return !existsSync(full);
  if (!existsSync(full)) return false;
  try {
    return readFileSync(full).equals(committed);
  } catch {
    return false;
  }
}

// the surgery. for each file the task changed:
//   added   → if still exactly the task's content: remove it. else: not undone
//   modified→ if still exactly the task's content: restore before-content. else: not undone
//   deleted → restore the before-content (unless the path is occupied by other work)
// anything else — files touched by later work, files the task never touched —
// is honestly outside the surgery
export function undoTask(taskId: string, actor: string): UndoReport {
  if (actor !== "person") throw new Error("undo is the person's — the workforce never rewrites its own effects out of the record");
  const db = factoryDb();
  const row = db.prepare("SELECT * FROM checkpoints WHERE task_id = ? ORDER BY created_at DESC LIMIT 1").get(taskId) as any;
  if (!row) throw new Error(`no checkpoint for task ${taskId} — there is no before-state to undo into`);
  if (!row.after_commit) throw new Error("the task's after-state was never captured — undo would be guesswork, refused");
  if (row.undone_at) {
    return { undone: [], notUndone: [], safetyCommit: "", alreadyUndone: true };
  }
  const shadow = shadowDir(row.workspace);
  // the resurrection doctrine: the present is witnessed before the past is restored
  const safety = snapshot(row.workspace, `pre-undo safety net (task ${taskId.slice(0, 8)})`);
  const changeSet = taskChangeSet(row.id);
  const undone: string[] = [];
  const notUndone: { path: string; reason: string }[] = [];
  for (const file of changeSet) {
    const full = join(row.workspace, file.path);
    if (file.status === "added") {
      if (!existsSync(full)) {
        undone.push(file.path); // already gone — the undo is a no-op, honestly counted
        continue;
      }
      if (!currentMatchesCommit(shadow, row.workspace, row.after_commit, file.path)) {
        notUndone.push({ path: file.path, reason: "changed since the task touched it — later work is never clobbered" });
        continue;
      }
      rmSync(full, { force: true });
      undone.push(file.path);
    } else if (file.status === "modified") {
      if (!currentMatchesCommit(shadow, row.workspace, row.after_commit, file.path)) {
        notUndone.push({ path: file.path, reason: "changed since the task touched it — later work is never clobbered" });
        continue;
      }
      const before = contentAtCommit(shadow, row.workspace, row.before_commit, file.path);
      if (before === null) {
        notUndone.push({ path: file.path, reason: "no before-content found — the record is incomplete, honesty over action" });
        continue;
      }
      writeFileSync(full, before);
      undone.push(file.path);
    } else {
      // deleted by the task: bring it back — unless other work occupies the path now
      if (existsSync(full)) {
        notUndone.push({ path: file.path, reason: "the path is occupied by later work — the restoration would clobber it" });
        continue;
      }
      const before = contentAtCommit(shadow, row.workspace, row.before_commit, file.path);
      if (before === null) {
        notUndone.push({ path: file.path, reason: "no before-content found — cannot restore what was never witnessed" });
        continue;
      }
      mkdirSync(join(full, ".."), { recursive: true });
      writeFileSync(full, before);
      undone.push(file.path);
    }
  }
  const detail = { undone, notUndone, safetyCommit: safety.commit, undoneBy: actor };
  db.prepare("UPDATE checkpoints SET undone_at = datetime('now'), undo_detail = ? WHERE id = ?").run(JSON.stringify(detail).slice(0, 4000), row.id);
  db.prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'person', 'undo', ?, datetime('now'))").run(
    taskId,
    JSON.stringify({ undoneCount: undone.length, notUndoneCount: notUndone.length, safety: safety.commit }),
  );
  return { undone, notUndone, safetyCommit: safety.commit };
}

export function checkpointsFor(taskId: string): any[] {
  return factoryDb().prepare("SELECT * FROM checkpoints WHERE task_id = ? ORDER BY created_at ASC").all(taskId) as any[];
}
