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

import { randomUUID } from "node:crypto";
import { factoryDb, listTasks, runTaskCycle } from "./factory.ts";
import { runCoveredTask, coverForTask, ensureCrystalSchema } from "./crystal.ts";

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
  executor: (prompt: string, workspace: string, workerId: string, taskId: string) => Promise<{ reply: string; steps: number; tokensUsed?: number }>,
  workspaceFor: (task: any) => string,
): Promise<TickResult> {
  const reasons: string[] = [];
  let picked = 0;
  let skipped = 0;
  // the spending stop: one gate where every INFERENCE turn starts. when it
  // holds, uncovered work skips with ONE witnessed event per day, no failure,
  // no attempt counted, no autofix triggered. the stop is a pause, never a
  // punishment. crystallized work is different in kind, not degree: it spends
  // no inference because it IS no inference, so the stopped meter does not
  // own it. the economy's incentive is structural — owned work keeps moving
  const { spendGate, markTaskSkipped } = await import("./spendstop.ts");
  const gate = spendGate();
  const ready = (listTasks({ state: "ready", limit: 50 }) as any[]).sort((a, b) => (b.priority || 0) - (a.priority || 0));
  if (!gate.allowed) reasons.push(`${gate.reason} — inference is held; covered deterministic work still runs`);
  for (const task of ready) {
    const coverId = coverForTask(task);
    if (!gate.allowed && !coverId) {
      markTaskSkipped(task.id, gate.usage);
      skipped++;
      continue;
    }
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
    // ownership: suggested owner first; else fit decides — assignment by
    // measured fit with the basis in the open; else the runner itself.
    // fit never overrides a declared owner — the person's and the mission's
    // word outranks inference, always
    let workerId = task.suggested_owner || "";
    if (!workerId) {
      const { assignByFit, handbackExclusions } = await import("./fit.ts");
      // who handed this shape back stays out of the re-pick — the exclusion
      // is the hand-back's whole point: honest incapacity must not loop
      const exclusions = handbackExclusions(task.id);
      // busy hands take no new work — one claim at a time is the floor's law,
      // and assigning to a holder only writes error noise into the record.
      // earned live: the first FIRMX-02 mission logged 'already holds a live
      // claim' for ten minutes while the right hands were simply occupied
      const busy = factoryDb()
        .prepare("SELECT DISTINCT agent_id FROM agent_claims WHERE released_at IS NULL AND expires_at > datetime('now')")
        .all() as any[];
      const busyNames = busy.map((c) => c.agent_id);
      // THE SEPARATION OF MINDS, structural: a mind that authored this task's
      // checks can never work it — verification would have no independence,
      // and the work could never settle. earned live: the FIRMX-02 executive
      // planned a mission and fit assigned the work straight back to it;
      // every check passed and nothing could verify, correctly. the law at
      // verification time is necessary but late — the assignment layer is
      // where the separation belongs
      const checkAuthors = (factoryDb().prepare("SELECT DISTINCT requested_by FROM outcome_checks WHERE task_id = ?").all(task.id) as any[])
        .map((r) => r.requested_by)
        .filter((a) => a && a !== "person" && a !== "kwant");
      const allExcluded = [...new Set([...exclusions, ...busyNames, ...checkAuthors])];
      const text = `${task.title} ${task.acceptance || ""}`;
      const cls = task.task_class || "general";
      const assignment = assignByFit(text, cls, { exclude: allExcluded });
      if (assignment.entity) {
        workerId = assignment.entity;
        factoryDb().prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'runner', 'fit_assigned', ?, datetime('now'))").run(
          task.id,
          JSON.stringify({ entity: assignment.entity, fit: assignment.fit, basis: assignment.basis, reasons: assignment.reasons }),
        );
      } else {
        // precise patience: ask who would take it if hands were free. when
        // the RIGHT hands are merely busy, the work waits — lane-shaped work
        // in wrong hands is worse than lane-shaped work delayed. when NO
        // hands fit at all, the default pool is the honest fallback, exactly
        // as before — nothing lane-shaped exists to wait for
        const ideal = busyNames.length ? assignByFit(text, cls, { exclude: [...exclusions, ...checkAuthors] }) : { entity: null };
        if (ideal.entity && busyNames.includes(ideal.entity)) {
          skipped++;
          reasons.push(`${task.id.slice(0, 8)}: waiting for free hands — ${ideal.entity} fits but is occupied`);
          continue;
        }
        // the runner default pool authored no checks — it verifies nothing
        // about itself, so the separation law has no objection here
        workerId = "runner";
      }
    }
    active.add(task.id);
    activeCount++;
    picked++;
    // fire and forget within the tick — the slot frees when the cycle ends.
    // the tick itself never awaits the work: it is a pacemaker, not a worker
    void (async () => {
      try {
        // the cascade economy: a covered task executes DETERMINISTICALLY —
        // zero inference, the workflow chain does the work, the floor's
        // checks verify exactly as they verify model work. class-level
        // covers are the person's standing decision, applied at pick time;
        // task-level covers are direct. uncovered work pays the model —
        // and its measured cost becomes the crystallization evidence
        if (coverId) {
          ensureCrystalSchema();
          if (!task.workflow_cover) {
            factoryDb().prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'runner', 'covered', ?, datetime('now'))").run(
              task.id,
              JSON.stringify({ workflowId: coverId, basis: "class cover — the person's standing approval applied at pick" }),
            );
          }
          runCoveredTask(task.id, workerId, task.workspace || workspaceFor(task), coverId);
        } else {
          // the mission folder wins; the caller's default only fills the void —
          // work lands in its own folder, never loose where it doesn't belong
          await runTaskCycle(task.id, workerId, task.workspace || workspaceFor(task), (prompt, ws) => executor(prompt, ws, workerId, task.id));
        }
      } catch (error) {
        // the cycle failing is honest work-product failure — and the cleanup
        // is honest too: a dead executor holds NO claim. leaving the task in
        // 'working' would be a zombie-shaped lie — nobody is working it. the
        // failure enters the record (the backoff machinery then governs the
        // retry) and the task returns to the pool, or blocks on the last try
        try {
          const db = factoryDb();
          const message = String(error instanceof Error ? error.message : error).slice(0, 300);
          db.prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'runner', 'runner_error', ?, datetime('now'))")
            .run(task.id, JSON.stringify({ error: message }));
          db.prepare("INSERT INTO failures (id, task_id, class, source, summary, output_redacted, created_at) VALUES (?,?,?,?,?,?, datetime('now'))")
            .run(randomUUID(), task.id, "worker_error", "worker_crash", message.slice(0, 200), message);
          const t = db.prepare("SELECT * FROM tasks WHERE id = ?").get(task.id) as any;
          if (t && t.state === "working") {
            db.prepare("UPDATE agent_claims SET released_at = datetime('now'), release_reason = 'executor_crashed' WHERE task_id = ? AND released_at IS NULL").run(task.id);
            if ((t.attempts || 1) >= (t.max_attempts || 3)) {
              db.prepare("UPDATE tasks SET state = 'blocked', blocked_reason = 'the executor crashed on the last attempt', updated_at = datetime('now') WHERE id = ?").run(task.id);
            } else {
              db.prepare("UPDATE tasks SET state = 'ready', updated_at = datetime('now') WHERE id = ?").run(task.id);
            }
          }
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
  // continuations: work in 'working' state that NO executor in this process
  // is running. settlement after a question produces exactly this shape —
  // the person answered, the task returned to working, and somebody must
  // actually run it. single-daemon honesty: if it isn't in `active`, nobody
  // is working it, whatever the ledger's claims say
  const continuations = factoryDb()
    .prepare("SELECT * FROM tasks WHERE state = 'working' ORDER BY priority DESC LIMIT 20")
    .all() as any[];
  for (const task of continuations) {
    if (active.has(task.id) || !task.owner) continue;
    if (activeCount >= MAX_CONCURRENT) {
      reasons.push(`${task.id.slice(0, 8)}: continuation waits — slots full`);
      break;
    }
    active.add(task.id);
    activeCount++;
    picked++;
    reasons.push(`${task.id.slice(0, 8)}: continuation resumed — settlement answers reach working machinery, not zombie states`);
    void (async () => {
      try {
        await runTaskCycle(task.id, task.owner, task.workspace || workspaceFor(task), (prompt, ws) => executor(prompt, ws, task.owner, task.id));
      } catch (error) {
        try {
          const db = factoryDb();
          const message = String(error instanceof Error ? error.message : error).slice(0, 300);
          db.prepare("INSERT INTO task_events (task_id, actor, kind, detail, created_at) VALUES (?, 'runner', 'runner_error', ?, datetime('now'))")
            .run(task.id, JSON.stringify({ error: message, during: "continuation" }));
          db.prepare("INSERT INTO failures (id, task_id, class, source, summary, output_redacted, created_at) VALUES (?,?,?,?,?,?, datetime('now'))")
            .run(randomUUID(), task.id, "worker_error", "worker_crash", message.slice(0, 200), message);
          const t = db.prepare("SELECT * FROM tasks WHERE id = ?").get(task.id) as any;
          if (t && t.state === "working") {
            db.prepare("UPDATE agent_claims SET released_at = datetime('now'), release_reason = 'executor_crashed' WHERE task_id = ? AND released_at IS NULL").run(task.id);
            db.prepare("UPDATE tasks SET state = 'ready', updated_at = datetime('now') WHERE id = ?").run(task.id);
          }
        } catch {
          /* the tick survives everything */
        }
      } finally {
        active.delete(task.id);
        activeCount--;
      }
    })();
  }
  if (!picked && !ready.length) reasons.push("nothing ready — the board is honestly quiet");
  return { picked, skipped, reasons };
}

// introspection for the board: what the runner is doing right now
export function runnerStatus(): { active: string[]; slots: number; cap: number } {
  return { active: [...active], slots: activeCount, cap: MAX_CONCURRENT };
}
