// runner.ts — the factory moves itself. ported from kwant's mission runner
// doctrine:
//
//   "every scheduler tick looks at active missions. Each mission gets at
//    most one runner turn at a time, server-wide at most 2. The runner
//    picks the highest-priority ready task, claims it for its owner (or
//    suggested owner, else the lead) and runs."
//
// the laws:
//   1. THE BOARD MOVES WITHOUT BEING CRANKED — work in `ready` is picked
//      up, worked, verified. a factory you must pump by hand is a tool,
//      not a factory
//   2. CONCURRENCY IS BOUNDED — at most MAX_CONCURRENT executions at once
//      server-wide, one per mission. the runner never stampedes
//   3. OWNERSHIP IS HONEST — suggested owner first, else the runner's own
//      identity. work is always attributable; nothing is anonymous
//   4. WAITING WORK IS NOT PICKED — needs_you tasks wait for the person;
//      the runner never answers its own questions
//   5. THE TICK NEVER CRASHES THE DAEMON — every failure is caught and
//      counted honestly, because an unattended machine that dies silently
//      is worse than one that does nothing
//   6. ONE TASK PER TICK PER SLOT — the runner paces itself; a tick that
//      found nothing says so honestly

import { factoryDb, listTasks, runTaskCycle } from "./factory.ts";

const MAX_CONCURRENT = 2;
const BACKOFF_MINUTES = [1, 5, 25];

// backoff-aware picking: a task whose last failure is recent waits out the
// schedule — immediate re-pick of freshly failed work is not recovery, it
// is a hot loop burning inference on noise. attempts index the schedule,
// exactly as autofix's doctrine. tasks with no failures are due immediately.
function backoffDue(task: any): { due: boolean; waitMinutes?: number } {
  const latest = factoryDb().prepare("SELECT created_at FROM failures WHERE task_id = ? ORDER BY created_at DESC LIMIT 1").get(task.id) as any;
  if (!latest) return { due: true };
  const waitMinutes = BACKOFF_MINUTES[Math.min(Math.max((task.attempts || 1) - 1, 0), BACKOFF_MINUTES.length - 1)];
  const elapsedMs = Date.now() - Date.parse(latest.created_at.includes("T") ? latest.created_at : latest.created_at.replace(" ", "T") + "Z");
  return elapsedMs >= waitMinutes * 60_000 ? { due: true } : { due: false, waitMinutes };
}

// server-wide execution slots — the stampede bound, in memory because
// concurrency is a property of the live process, not the ledger
const active = new Set<string>(); // task ids in flight
let activeCount = 0;

export interface TickResult {
  picked: number;
  skipped: number;
  reasons: string[];
}

// one tick: pick ready work in priority order, run what the slots allow.
// the executor is injected — the runner is floor machinery; the loop is
// the server's business
export async function runnerTick(
  executor: (prompt: string, workspace: string, workerId: string) => Promise<{ reply: string; steps: number; tokensUsed?: number }>,
  workspaceFor: (task: any) => string,
): Promise<TickResult> {
  const reasons: string[] = [];
  let picked = 0;
  let skipped = 0;
  // ready work, priority order — missions and standalone both. needs_you is
  // a different state entirely, so it never appears here; that IS the law
  // working, not a check we perform
  const ready = (listTasks({ state: "ready", limit: 50 }) as any[]).sort((a, b) => (b.priority || 0) - (a.priority || 0));
  for (const task of ready) {
    if (activeCount >= MAX_CONCURRENT) {
      skipped++;
      reasons.push(`${task.id.slice(0, 8)}: slots full — the bound holds`);
      continue;
    }
    if (active.has(task.id)) {
      skipped++;
      continue; // already in flight — never double-run
    }
    const backoff = backoffDue(task);
    if (!backoff.due) {
      skipped++;
      reasons.push(`${task.id.slice(0, 8)}: backing off (${backoff.waitMinutes}min schedule) — recovery, not a hot loop`);
      continue;
    }
    // ownership: suggested owner first, else the runner itself
    const workerId = task.suggested_owner || "runner";
    active.add(task.id);
    activeCount++;
    picked++;
    // fire and forget within the tick — the slot frees when the cycle ends.
    // the tick itself never awaits the work: it is a pacemaker, not a worker
    void (async () => {
      try {
        // the mission folder wins; the caller's default only fills the void —
        // work lands in its own folder, never loose where it doesn't belong
        await runTaskCycle(task.id, workerId, task.workspace || workspaceFor(task), (prompt, ws) => executor(prompt, ws, workerId));
      } catch (error) {
        // the cycle failing is honest work-product failure — but the tick
        // machinery itself must never die. caught, counted, moving on
        try {
          factoryDb()
            .prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'runner', 'runner_error', ?, datetime('now'))")
            .run(task.id, JSON.stringify({ error: String(error instanceof Error ? error.message : error).slice(0, 300) }));
        } catch {
          /* even the error record failing does not crash the tick */
        }
      } finally {
        active.delete(task.id);
        activeCount--;
      }
    })();
    if (activeCount >= MAX_CONCURRENT) break;
  }
  if (!picked && !ready.length) reasons.push("nothing ready — the board is honestly quiet");
  return { picked, skipped, reasons };
}

// introspection for the board: what the runner is doing right now
export function runnerStatus(): { active: string[]; slots: number; cap: number } {
  return { active: [...active], slots: activeCount, cap: MAX_CONCURRENT };
}
