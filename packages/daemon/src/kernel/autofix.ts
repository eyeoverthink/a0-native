// autofix.ts — failure is data, not noise. deterministic classification,
// class-driven bounded retry, and the iron law: HUMAN-OWNED CLASSES ARE
// NEVER RETRIED. the laws (kwant §13, absorbed):
//
// 1. CLASSIFICATION IS DETERMINISTIC — no model decides what a failure is.
//    a model-classifier would be the system grading its own homework
// 2. HUMAN-OWNED CLASSES NEVER RETRY — auth, quota, budget, denied,
//    needs_input: these are the person's problems. retrying them is not
//    recovery, it is wearing at the law
// 3. RETRY IS BOUNDED — max_attempts on the task is the ceiling, and the
//    recovery budget is honest. unknown fails once, not forever
// 4. BACKOFF — transient waits 1, 5, 25 minutes. immediate retry of a
//    transient failure is not recovery, it is noise
// 5. PERMANENT CHANGES ARE PROPOSALS — autofix never rewrites acceptance,
//    specs, or attempts. it proposes; the person decides
// 6. REDACTION — failure excerpts are redacted before storage: output can
//    carry secrets, and memory of a failure must not become a leak

import { factoryDb, getTask } from "./factory.ts";
import { randomUUID } from "node:crypto";

function db() {
  return factoryDb();
}

export const BACKOFF_MINUTES = [1, 5, 25];

// ———————————————————————————— classification ————————————————————————————

function isQuota(t: string): boolean {
  return /429|usage limit|rate limit|quota|insufficient.?credits/.test(t);
}
function isAuth(t: string): boolean {
  return /401|403|unauthorized|forbidden|authentication|invalid api key|login required/.test(t);
}
function isTransient(t: string): boolean {
  return /timeout|timed out|econnreset|econnrefused|etimedout|socket hang up|502|503|504|temporarily unavailable|network/.test(t);
}

export type FailureClass =
  | "waited_too_long"
  | "check_failed"
  | "bad_spec"
  | "transient"
  | "stalled"
  | "budget"
  | "denied"
  | "needs_input"
  | "quota"
  | "auth"
  | "unknown";

export function classify(source: string, status: string, text: string): FailureClass {
  const t = text.toLowerCase();
  // the honest end of patience: not the work's failure, and NEVER retried —
  // only the person can wait longer or verify by hand
  if (source === "wait" && status === "waited_too_long") return "waited_too_long";
  if (source === "check" && status === "failed" && (t.includes("command not found") || t.includes("exit code 127") || t.includes("is not recognized"))) return "bad_spec";
  if (source === "check" && status === "failed") return "check_failed";
  if (source === "check") return isTransient(t) ? "transient" : "bad_spec";
  if (source === "lease") return "stalled";
  if (source === "budget") return "budget";
  if (source === "turn" && status === "stalled") return "stalled";
  if (source === "turn" && status === "denied") return "denied";
  if (source === "turn" && status === "needs_input") return "needs_input";
  // ordering matters: quota and auth before transient — a 429 wrapped in a
  // timeout is still a quota problem, and retrying quota is wearing at the law
  if (isQuota(t)) return "quota";
  if (isAuth(t)) return "auth";
  if (isTransient(t)) return "transient";
  return "unknown";
}

export type Strategy = "wait_and_retry" | "retry_same" | "retry_with_diagnostics" | "propose_change" | "none";

const HUMAN_OWNED: FailureClass[] = ["auth", "quota", "budget", "denied", "needs_input"];

export function strategyFor(cls: FailureClass): Strategy {
  switch (cls) {
    case "transient":
      return "wait_and_retry";
    case "stalled":
      return "retry_same";
    case "check_failed":
      return "retry_with_diagnostics";
    case "bad_spec":
      return "propose_change";
    case "unknown":
      return "retry_same"; // exactly once — the attempts ceiling enforces it
    default:
      return "none"; // human-owned: auth, quota, budget, denied, needs_input
  }
}

export function isHumanOwned(cls: FailureClass): boolean {
  return HUMAN_OWNED.includes(cls);
}

// ———————————————————————————— recording ————————————————————————————

// the redactor lives in redact.ts — deep, idempotent, readable-preserving.
// re-exported here so existing callers keep working
export { redact } from "./redact.ts";
import { redact } from "./redact.ts";

export interface Failure {
  id: string;
  taskId: string;
  class: FailureClass;
  source: string;
  summary: string;
  retryable: boolean;
  strategy: Strategy;
}

export function recordFailure(input: { taskId: string; source: string; status: string; output: string }): Failure {
  const cls = classify(input.source, input.status, input.output);
  const strategy = strategyFor(cls);
  const id = randomUUID();
  const redacted = redact(input.output).slice(0, 4000);
  db().prepare("INSERT INTO failures (id, task_id, class, source, summary, output_redacted, created_at) VALUES (?,?,?,?,?,?, datetime('now'))").run(
    id,
    input.taskId,
    cls,
    input.source,
    redacted.split("\n")[0].slice(0, 200),
    redacted,
  );
  return { id, taskId: input.taskId, class: cls, source: input.source, summary: redacted.split("\n")[0].slice(0, 200), retryable: strategy !== "none", strategy };
}

// ———————————————————————————— retry planning ————————————————————————————

export interface RetryDecision {
  retry: boolean;
  reason: string;
  waitMinutes?: number;
  strategy?: Strategy;
}

// should this task retry? bounded, backoff-aware, human-owned never.
export function planRetry(taskId: string): RetryDecision {
  const task = getTask(taskId);
  if (!task) return { retry: false, reason: "no such task" };
  const failures = db().prepare("SELECT * FROM failures WHERE task_id = ? ORDER BY created_at").all(taskId) as any[];
  if (!failures.length) return { retry: false, reason: "no failures recorded" };
  const latest = failures[failures.length - 1];
  const cls = latest.class as FailureClass;
  if (isHumanOwned(cls)) {
    return { retry: false, reason: `${cls} is human-owned — the person must act. retrying would be wearing at the law, not recovery` };
  }
  // the ceiling: attempts already made vs the task's max
  if (task.attempts >= task.max_attempts) {
    return { retry: false, reason: `attempts exhausted (${task.attempts}/${task.max_attempts}) — failing honestly is better than wearing at the task forever` };
  }
  const strategy = strategyFor(cls);
  if (strategy === "none") return { retry: false, reason: `class ${cls} carries no strategy` };
  // backoff: transient failures wait increasingly — attempt count indexes the schedule
  const waitMinutes = strategy === "wait_and_retry" ? BACKOFF_MINUTES[Math.min(task.attempts, BACKOFF_MINUTES.length - 1)] : 0;
  return {
    retry: true,
    strategy,
    waitMinutes,
    reason: `${cls} failure — ${strategy}${waitMinutes ? ` after ${waitMinutes} minute(s)` : ""}. attempt ${task.attempts + 1} of ${task.max_attempts}`,
  };
}

export function failureHistory(taskId: string): Failure[] {
  const rows = db().prepare("SELECT * FROM failures WHERE task_id = ? ORDER BY created_at").all(taskId) as any[];
  return rows.map((r) => ({ id: r.id, taskId: r.task_id, class: r.class, source: r.source, summary: r.summary, retryable: strategyFor(r.class) !== "none", strategy: strategyFor(r.class) }));
}
