// live activity — what a worker is doing while it works. kwant's doctrine:
// thinking, each tool it runs, waits for approval or for the person —
// visible AS it happens, redacted, honestly ended.
//
// the laws this port keeps:
//
//   1. STEPS HAVE HONEST LIFECYCLES — running, waiting, ok, failed, declined,
//      stopped. a step never lies about how it ended: a tool the person said
//      no to ends 'declined' with "you said no; nothing ran" — never 'failed',
//      because nothing failing is different from nothing being allowed.
//   2. ENDED STEPS MEASURE THEMSELVES — duration_ms is set once, at the end.
//      an open step has no end time, because it has not ended.
//   3. CRASHES END OPEN STEPS AS 'stopped' — when a turn dies with steps still
//      open, they do not stay "running" forever. the system admits the stop.
//   4. TITLES ARE REDACTED BEFORE THEY ARE RECORDED — the redact machinery
//      runs on every title and detail at write time, so a secret in a command
//      line never reaches the activity surface at all. there is no "redact
//      at render" — what is stored is already safe.
//   5. ACTIVITY IS EPHEMERAL TRUTH — this registry is in-memory because
//      activity is what is happening NOW. a restarted daemon has no live
//      activity, and that is the truth: nothing is happening.
//
// what v1 honestly is not: kwant streams over SSE with page titles and
// human-step wiring. a0-native's operator surface POLLS — the endpoint
// answers "what is happening right now", and the board renders it.

import { redact } from "./redact.ts";

export type StepKind = "thinking" | "tool" | "approval" | "note";
export type StepStatus = "running" | "waiting" | "ok" | "failed" | "declined" | "stopped" | "done";

export interface ActivityStep {
  id: string;
  kind: StepKind;
  status: StepStatus;
  title: string;
  tool?: string;
  detail?: string;
  started_at: string;
  ended_at?: string;
  duration_ms?: number;
}

export interface ExecutionActivity {
  key: string; // the task or execution this activity belongs to
  worker: string;
  started_at: string;
  steps: ActivityStep[];
}

// the registry — keyed by execution. in-memory because activity is NOW.
const executions = new Map<string, ExecutionActivity>();
let stepCounter = 0;

const red = (s: string, max = 500) => redact(s).slice(0, max);

export function beginExecution(key: string, worker: string): void {
  executions.set(key, { key, worker, started_at: new Date().toISOString(), steps: [] });
}

export function stepStart(key: string, kind: StepKind, title: string, opts: { tool?: string; detail?: string; waiting?: boolean } = {}): string {
  const ex = executions.get(key);
  if (!ex) return "";
  const id = `s${++stepCounter}`;
  ex.steps.push({
    id,
    kind,
    status: opts.waiting ? "waiting" : "running",
    title: red(title, 200),
    tool: opts.tool,
    detail: opts.detail ? red(opts.detail) : undefined,
    started_at: new Date().toISOString(),
  });
  return id;
}

export function stepEnd(key: string, stepId: string, status: StepStatus, detail?: string): void {
  const ex = executions.get(key);
  if (!ex) return;
  const step = ex.steps.find((s) => s.id === stepId);
  if (!step || step.ended_at) return; // an ended step does not re-end — history is append-only
  step.status = status;
  step.ended_at = new Date().toISOString();
  step.duration_ms = new Date(step.ended_at).getTime() - new Date(step.started_at).getTime();
  if (detail !== undefined) step.detail = red(detail);
}

// the crash law: every open step admits the stop. nothing stays "running"
// when nothing is running.
export function endExecution(key: string): void {
  const ex = executions.get(key);
  if (!ex) return;
  for (const step of ex.steps) {
    if (!step.ended_at) {
      step.status = "stopped";
      step.ended_at = new Date().toISOString();
      step.duration_ms = new Date(step.ended_at).getTime() - new Date(step.started_at).getTime();
    }
  }
  // the finished execution lingers one minute — the operator polling at the
  // moment of completion still sees how it ended — then the truth of NOW
  // reclaims the memory
  setTimeout(() => executions.delete(key), 60_000).unref?.();
}

export function liveActivity(): ExecutionActivity[] {
  return [...executions.values()].map((ex) => ({
    ...ex,
    steps: ex.steps.map((s) => ({ ...s })),
  }));
}

// the test seam: a fresh registry per isolated home, honestly
export function resetActivity(): void {
  executions.clear();
}
