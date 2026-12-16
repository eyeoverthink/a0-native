// replay.ts — the foundry's dry-run machinery, ported from kwant §19:
//
//   "replays the draft as a dry run on a few of those tasks, and shows both
//    to the person, who enables, edits or rejects it."
//
// the laws:
//   1. the replay happens in a private scratch folder — never the real
//      workspace. the folder starts as a copy of the task's checkpoint
//      before-state when one exists, empty when it doesn't
//   2. dry-run discipline: in-folder file work runs; everything the loop
//      can't do inside the folder asks, and in a hidden turn a card with
//      no answer is a refusal — recorded in the turn's tool executions as
//      what the bot would have done
//   3. the example task's OWN checks judge the replay: file_exists and
//      file_contains run for real on the scratch folder; command and http
//      checks are not_replayable — never passed, never failed, honestly
//      out of reach of a dry run
//   4. verdicts are honest: passed needs every replayable check passed;
//      not_checked when nothing replayable exists; error when the turn
//      itself didn't run. a replay is never read as more than it is
//   5. REPLAY IS EVIDENCE, NOT A GATE — it never changes the draft's
//      status. the person reads the report and decides
//   6. the scratch folder is deleted after — dry runs leave nothing behind

import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { existsSync, readFileSync } from "node:fs";
import { factoryDb, getTask } from "./factory.ts";

function agentHome(): string {
  return process.env.A0_AGENT_HOME || join(homedir(), ".agent");
}

function shadowDir(projectRoot: string): string {
  const key = createHash("sha256").update(projectRoot).digest("hex").slice(0, 16);
  return join(agentHome(), "snapshots", key);
}

// materialize a checkpoint's before-state into the scratch folder — the
// replay starts from the world the task started from, not a void
export function materializeCheckpoint(taskId: string, destDir: string): { materialized: boolean; files: number; reason?: string } {
  const row = factoryDb().prepare("SELECT * FROM checkpoints WHERE task_id = ? ORDER BY created_at ASC LIMIT 1").get(taskId) as any;
  if (!row) return { materialized: false, files: 0, reason: "no checkpoint — the replay starts empty, honestly noted" };
  const shadow = shadowDir(row.workspace);
  if (!existsSync(join(shadow, "HEAD"))) return { materialized: false, files: 0, reason: "shadow repo missing" };
  try {
    const listing = execFileSync("git", ["--git-dir", shadow, "ls-tree", "-r", "--name-only", row.before_commit], { encoding: "utf8", timeout: 30_000 }).trim();
    if (!listing) return { materialized: true, files: 0 };
    let count = 0;
    for (const path of listing.split("\n").filter(Boolean)) {
      try {
        const content = execFileSync("git", ["--git-dir", shadow, "show", `${row.before_commit}:${path}`], { timeout: 30_000, maxBuffer: 32 * 1024 * 1024 }) as Buffer;
        const dest = join(destDir, path);
        mkdirSync(join(dest, ".."), { recursive: true });
        writeFileSync(dest, content);
        count++;
      } catch {
        // a single file failing to materialize is visible in the count, not fatal
      }
    }
    return { materialized: true, files: count };
  } catch (e) {
    return { materialized: false, files: 0, reason: String((e as Error).message).slice(0, 120) };
  }
}

export interface ReplayExample {
  taskId: string;
  verdict: "passed" | "failed" | "not_checked" | "error";
  checks: { kind: string; status: string }[];
  tokens: number;
  note: string;
}

export interface ReplayReport {
  skillId: string;
  examples: ReplayExample[];
  summary: string;
  ranAt: string;
}

interface LoopResultLike {
  reply: string;
  steps: number;
  tokensUsed?: number;
}

// replayable checks run for real on the scratch folder — the same judgment
// the original task faced, no easier, no harder
function runReplayableCheck(kind: string, spec: any, scratch: string): { status: "passed" | "failed" | "not_replayable"; note?: string } {
  if (kind === "file_exists") {
    const path = String(spec.path || "");
    if (!path || path.includes("..")) return { status: "failed", note: "invalid path spec" };
    return { status: existsSync(join(scratch, path)) ? "passed" : "failed" };
  }
  if (kind === "file_contains") {
    const path = String(spec.path || "");
    const needle = String(spec.text ?? spec.needle ?? "");
    if (!path || path.includes("..")) return { status: "failed", note: "invalid path spec" };
    const full = join(scratch, path);
    if (!existsSync(full)) return { status: "failed" };
    try {
      return { status: readFileSync(full, "utf8").includes(needle) ? "passed" : "failed" };
    } catch {
      return { status: "failed" };
    }
  }
  // command and http checks are honestly out of reach of a dry run
  return { status: "not_replayable" };
}

// one example: scratch -> checkpoint materialize -> the draft-driven turn ->
// the task's own checks judge. the folder is deleted no matter what
export async function replayExample(
  skillBody: string,
  exampleTaskId: string,
  execute: (prompt: string, workspace: string) => Promise<LoopResultLike>,
  tokenCap = 60_000,
): Promise<ReplayExample> {
  const task = getTask(exampleTaskId);
  if (!task) return { taskId: exampleTaskId, verdict: "error", checks: [], tokens: 0, note: "example task no longer exists" };
  const scratch = mkdtempSync(join(tmpdir(), "a0-replay-"));
  try {
    const mat = materializeCheckpoint(exampleTaskId, scratch);
    const prompt = [
      `You are replaying a procedure as a DRY RUN in a private scratch folder.`,
      `The original task was: ${task.title}`,
      task.acceptance ? `Acceptance: ${task.acceptance}` : ``,
      ``,
      `THE PROCEDURE UNDER TEST:`,
      skillBody.slice(0, 6000),
      ``,
      `Follow the procedure as if doing the work. Everything stays inside this folder —`,
      `nothing outside it will run; anything you attempt outside it is refused and recorded.`,
    ].filter(Boolean).join("\n");
    let tokens = 0;
    try {
      const result = await execute(prompt, scratch);
      tokens = result.tokensUsed || 0;
      if (tokens > tokenCap) {
        return { taskId: exampleTaskId, verdict: "error", checks: [], tokens, note: `token cap exceeded honestly (${tokens} > ${tokenCap}) — the replay cost too much to trust` };
      }
    } catch (e) {
      return { taskId: exampleTaskId, verdict: "error", checks: [], tokens, note: `turn errored: ${String((e as Error).message).slice(0, 120)}` };
    }
    // the task's own approved checks judge the dry run
    const checks = factoryDb()
      .prepare("SELECT kind, spec FROM outcome_checks WHERE task_id = ? AND approved = 1")
      .all(exampleTaskId) as any[];
    const results: { kind: string; status: string }[] = [];
    let replayableCount = 0;
    let passedCount = 0;
    for (const c of checks) {
      let spec: any = {};
      try {
        spec = JSON.parse(c.spec);
      } catch {}
      const r = runReplayableCheck(c.kind, spec, scratch);
      results.push({ kind: c.kind, status: r.status });
      if (r.status !== "not_replayable") {
        replayableCount++;
        if (r.status === "passed") passedCount++;
      }
    }
    if (!checks.length) return { taskId: exampleTaskId, verdict: "not_checked", checks: [], tokens, note: "the example has no checks — nothing to replay against" };
    if (!replayableCount) return { taskId: exampleTaskId, verdict: "not_checked", checks: results, tokens, note: `no replayable checks (command/http are honestly out of reach)${mat.materialized ? "" : "; scratch started empty"} ` };
    const verdict = passedCount === replayableCount ? "passed" : "failed";
    return {
      taskId: exampleTaskId,
      verdict,
      checks: results,
      tokens,
      note: `${passedCount}/${replayableCount} replayable checks passed${mat.materialized ? `; scratch started from checkpoint (${mat.files} files)` : "; scratch started empty (no checkpoint)"}`,
    };
  } finally {
    // dry runs leave nothing behind
    rmSync(scratch, { recursive: true, force: true });
  }
}

// the full replay: up to `count` examples, report stored as evidence.
// EVIDENCE, NOT A GATE — the draft's status never changes here
export async function replaySkillDraft(
  skillId: string,
  execute: (prompt: string, workspace: string) => Promise<LoopResultLike>,
  count = 3,
): Promise<ReplayReport> {
  const db = factoryDb();
  const skill = db.prepare("SELECT * FROM skills WHERE id = ?").get(skillId) as any;
  if (!skill) throw new Error(`no such skill: ${skillId}`);
  if (skill.status !== "pending") throw new Error(`replay is for pending drafts — '${skill.status}' skills are already decided`);
  // the examples: the cluster's verified evidence tasks, recorded at draft time
  let exampleIds: string[] = [];
  if (skill.meta) {
    try {
      const meta = JSON.parse(skill.meta);
      if (Array.isArray(meta.evidenceIds)) exampleIds = meta.evidenceIds;
    } catch {}
  }
  if (!exampleIds.length && skill.evidence_task_id) exampleIds = [skill.evidence_task_id];
  if (!exampleIds.length) {
    return {
      skillId,
      examples: [],
      summary: "no evidence tasks to replay against — the draft cites nothing, so nothing can be tested",
      ranAt: new Date().toISOString(),
    };
  }
  const examples: ReplayExample[] = [];
  for (const taskId of exampleIds.slice(0, count)) {
    examples.push(await replayExample(skill.body, taskId, execute));
  }
  const passed = examples.filter((e) => e.verdict === "passed").length;
  const failed = examples.filter((e) => e.verdict === "failed").length;
  const notChecked = examples.filter((e) => e.verdict === "not_checked").length;
  const errored = examples.filter((e) => e.verdict === "error").length;
  const summary = `${passed} passed, ${failed} failed, ${notChecked} not-checkable, ${errored} errored of ${examples.length} — evidence, not a gate: the person decides`;
  const report: ReplayReport = { skillId, examples, summary, ranAt: new Date().toISOString() };
  db.prepare("INSERT INTO foundry_events (worker, task_class, kind, detail) VALUES (?,?, 'replayed', ?)").run(
    skill.proposed_by || "unknown",
    skill.name,
    JSON.stringify(report).slice(0, 8000),
  );
  return report;
}
