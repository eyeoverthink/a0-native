// goals.ts — keep-this-true: persistent world-state objectives the system
// re-verifies and — within person-set bounds — remediates. the laws
// (kwant §22, absorbed):
//
// 1. MODES ARE THE PERSON'S — watch / suggest / fix. the engine NEVER raises
//    a goal's autonomy. a fix-mode goal acts; a watch-mode goal only ever
//    reports. autonomy flows downhill or not at all
// 2. ONE INCIDENT, ONE DECISION — a broken goal opens one remediation
//    mission, never a stream of alerts
// 3. FLAP-QUIETING — at most 3 broken-notices per goal per rolling 24h.
//    a flapping goal goes quiet rather than training the person to ignore it
// 4. CONFLICT DETECTION — if fixing one goal breaks a sibling, the sibling
//    goes needs_you with NO automatic fix: two goals cannot undo each other
// 5. BOUNDS — max attempts per incident, cooldowns, max fixes per day.
//    past any bound: needs_you with the honest reason
// 6. RECOVERED HONESTLY — self-recovery withdraws a held fix as not_needed;
//    the person is told only what they were told before
// 7. the re-check is the goal's own check executing for real — never a vibe

import { factoryDb } from "./factory.ts";
import { randomUUID } from "node:crypto";

function db() {
  return factoryDb();
}

export type GoalMode = "watch" | "suggest" | "fix";
export type GoalState = "met" | "not_met" | "needs_you" | "unknown";

const NOTICE_CAP_PER_DAY = 3;
const HARD_NOTICE_CAP = 12;
const MAX_FIXES_PER_DAY = 3;
const MAX_ATTEMPTS_PER_INCIDENT = 2;
const COOLDOWN_MINUTES = 10;

export function createGoal(input: { title: string; checkKind: string; checkSpec: object; workspace: string; mode?: GoalMode; intervalMinutes?: number; createdBy?: string }): { id: string } {
  const mode = input.mode || "suggest"; // the honest default: propose, never act unasked
  if (!["watch", "suggest", "fix"].includes(mode)) throw Error("mode is watch, suggest or fix");
  const id = randomUUID();
  db().prepare(
    "INSERT INTO goals (id, title, check_kind, check_spec, workspace, mode, state, interval_minutes, created_by, created_at) VALUES (?,?,?,?,?,?, 'unknown', ?,?, datetime('now'))",
  ).run(id, input.title, input.checkKind, JSON.stringify(input.checkSpec), input.workspace, mode, input.intervalMinutes ?? 60, input.createdBy ?? "person");
  return { id };
}

export function setMode(goalId: string, mode: GoalMode, actor: string): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "only the person sets autonomy — the engine never raises a goal's mode, and neither does the workforce" };
  if (!["watch", "suggest", "fix"].includes(mode)) return { ok: false, reason: "mode is watch, suggest or fix" };
  db().prepare("UPDATE goals SET mode = ? WHERE id = ?").run(mode, goalId);
  return { ok: true, reason: `mode is now ${mode} — set by the person, as it must be` };
}

function countNotices24h(goalId: string, kinds: string[]): number {
  const placeholders = kinds.map(() => "?").join(",");
  const row = db().prepare(`SELECT COUNT(*) c FROM goal_events WHERE goal_id = ? AND kind IN (${placeholders}) AND created_at > datetime('now', '-1 day')`).get(goalId, ...kinds) as any;
  return row.c;
}

function logEvent(goalId: string, kind: string, detail: object): void {
  db().prepare("INSERT INTO goal_events (id, goal_id, kind, detail, created_at) VALUES (?,?,?,?, datetime('now'))").run(randomUUID(), goalId, kind, JSON.stringify(detail));
}

// ———————————————————————————— evaluation ————————————————————————————

export interface GoalTickResult {
  goalId: string;
  state: GoalState;
  transition?: string;
  notice?: string;
  remediation?: string;
}

// evaluate one goal: run its check FOR REAL, transition honestly, remediate
// within mode and bounds. this is the whole truth of goals.
export function evaluateGoal(goalId: string, runCheckFn: (kind: string, spec: object, workspace: string) => { passed: boolean; output: string }): GoalTickResult {
  const goal = db().prepare("SELECT * FROM goals WHERE id = ?").get(goalId) as any;
  if (!goal) throw Error("no such goal");
  if (goal.state === "needs_you") return { goalId, state: "needs_you" }; // frozen until the person acts — needs_you is terminal until then
  const spec = JSON.parse(goal.check_spec);
  let passed: boolean;
  let output: string;
  try {
    const r = runCheckFn(goal.check_kind, spec, goal.workspace);
    passed = r.passed;
    output = r.output;
  } catch (e) {
    passed = false;
    output = `check errored: ${String((e as Error).message).slice(0, 200)}`;
  }
  const wasState = goal.state as GoalState;
  const nowState: GoalState = passed ? "met" : "not_met";
  db().prepare("UPDATE goals SET state = ?, last_checked_at = datetime('now') WHERE id = ?").run(nowState, goalId);
  const result: GoalTickResult = { goalId, state: nowState };

  if (nowState === "not_met" && wasState !== "not_met") {
    // the break: one incident, bounded notices
    logEvent(goalId, "broken", { output: output.slice(0, 300) });
    result.transition = "broken";
    const recent = countNotices24h(goalId, ["broken", "cant_check"]);
    const total = countNotices24h(goalId, ["broken", "cant_check", "decision", "needs_you", "recovered", "notice_capped"]);
    if (recent >= NOTICE_CAP_PER_DAY || total >= HARD_NOTICE_CAP) {
      logEvent(goalId, "notice_capped", {});
      result.notice = "notice_capped — a flapping goal goes quiet rather than training the person to ignore it";
    } else {
      result.notice = `GOAL BROKEN: "${goal.title}" — its check fails. ${goal.mode === "watch" ? "watch mode: reporting only." : goal.mode === "suggest" ? "a fix is drafted, held for you." : "fix mode: remediation is ready."}`;
    }
    result.remediation = remediate(goal, output);
  } else if (nowState === "met" && wasState === "not_met") {
    logEvent(goalId, "recovered", {});
    result.transition = "recovered";
    // self-recovery withdraws a held fix — honestly not_needed
    const heldFix = db().prepare("SELECT id FROM tasks WHERE source_kind = 'goal_fix' AND source_id = ? AND state IN ('backlog','ready')").get(goalId) as any;
    if (heldFix) {
      db().prepare("UPDATE tasks SET state = 'cancelled', blocked_reason = 'not_needed — the goal recovered by itself' WHERE id = ?").run(heldFix.id);
      result.remediation = "held fix withdrawn — not_needed, the goal recovered by itself";
    }
    result.notice = `RECOVERED: "${goal.title}" — its checks pass again. nothing else to do.`;
  }
  return result;
}

// remediation within mode and bounds — the autonomy ladder enforced
function remediate(goal: any, output: string): string {
  if (goal.mode === "watch") return "watch mode — reporting only, never acting";
  // bounds: max fixes per day
  const fixesToday = countNotices24h(goal.id, ["fix_opened"]);
  if (fixesToday >= MAX_FIXES_PER_DAY) {
    db().prepare("UPDATE goals SET state = 'needs_you' WHERE id = ?").run(goal.id);
    logEvent(goal.id, "needs_you", { reason: "max_fixes" });
    return "needs_you: max_fixes — the day's recovery budget is spent. the person decides";
  }
  // attempts within the incident
  const incident = db().prepare("SELECT COUNT(*) c FROM goal_events WHERE goal_id = ? AND kind = 'fix_opened' AND created_at > datetime('now', ?)").get(goal.id, `-${COOLDOWN_MINUTES} minutes`) as any;
  if (incident.c >= MAX_ATTEMPTS_PER_INCIDENT) {
    db().prepare("UPDATE goals SET state = 'needs_you' WHERE id = ?").run(goal.id);
    logEvent(goal.id, "needs_you", { reason: "max_attempts" });
    return "needs_you: max_attempts — enough automatic tries. the person decides";
  }
  // the fix task: drafted and HELD in suggest mode, READY in fix mode.
  // it enters the floor through the same laws as everything else — the goal
  // system has no special powers over the floor
  const taskId = randomUUID();
  const state = goal.mode === "fix" ? "ready" : "backlog";
  db().prepare(
    "INSERT INTO tasks (id, title, acceptance, state, priority, task_class, max_attempts, budget_tokens, source_kind, source_id, created_by) VALUES (?,?,?,?, 1, 'remediation', 2, 0, 'goal_fix', ?, 'goal-system')",
  ).run(taskId, `Fix: ${goal.title}`, `restore the goal: ${goal.title}. failure was: ${output.slice(0, 200)}`, state, goal.id);
  logEvent(goal.id, "fix_opened", { task: taskId, mode: goal.mode, state });
  return goal.mode === "fix"
    ? `fix task ready on the floor — fix mode, person-set. it runs through the same laws as all work`
    : `fix task drafted in backlog — suggest mode: the person's approval moves it, never the system`;
}

// ———————————————————————————— conflict detection ————————————————————————————

// after a fix verifies, siblings re-check: a goal that flips met→not_met
// through another goal's fix is a CONFLICT — needs_you, no automatic fix.
// two goals cannot undo each other.
export function detectConflicts(goalId: string, evaluate: (id: string) => GoalTickResult): string[] {
  const goal = db().prepare("SELECT workspace FROM goals WHERE id = ?").get(goalId) as any;
  if (!goal) return [];
  const siblings = db().prepare("SELECT id, state FROM goals WHERE workspace = ? AND id != ? AND state = 'met'").all(goal.workspace, goalId) as any[];
  const conflicts: string[] = [];
  for (const sib of siblings) {
    const result = evaluate(sib.id);
    if (result.state === "not_met") {
      db().prepare("UPDATE goals SET state = 'needs_you' WHERE id = ?").run(sib.id);
      logEvent(sib.id, "conflict", { with_goal: goalId });
      conflicts.push(sib.id);
    }
  }
  return conflicts;
}

export function listGoals(): any[] {
  const rows = db().prepare("SELECT * FROM goals ORDER BY created_at DESC").all() as any[];
  return rows.map((r) => ({ ...r, check_spec: JSON.parse(r.check_spec) }));
}

export function goalTimeline(goalId: string): any[] {
  return db().prepare("SELECT kind, detail, created_at FROM goal_events WHERE goal_id = ? ORDER BY created_at DESC LIMIT 50").all(goalId) as any[];
}
