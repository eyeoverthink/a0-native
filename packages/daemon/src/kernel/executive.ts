// executive.ts — the C-level. executives plan missions, allocate work across
// the workforce by measured performance, and report compressed VERIFIED truth
// upward to the operator-CEO. the laws:
//
// 1. the executive's output is a DRAFT mission — nothing runs until the
//    person approves once. executives plan; only the person commits.
// 2. executives read the measurement substrate — workers can't. hierarchy of
//    visibility: workers see their work, executives see division truth,
//    the person sees everything.
// 3. executive reports cite floor truth — verified counts, drift flags,
//    scorecards. a report that invention could write is not a report.
// 4. malformed plans refuse honestly — the plan parser is strict, bounded,
//    and a plan that doesn't parse is no plan at all, never a guess.
// 5. assignments follow measured trust: work goes to whoever earned it in
//    that class — or the executive says honestly that nobody did.

import { factoryDb, createTask, getTask, listTasks, type Task, type LoopExecutor, EXECUTABLE_CHECK_KINDS } from "./factory.ts";
import { scorecard, currentLevel } from "./trust.ts";
import { openFlags } from "./drift.ts";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

// the schema lives in factory.ts — one floor, one schema, initialized once.
function db() {
  return factoryDb();
}

export function createDivision(name: string, goal: string, executive: string): string {
  const id = randomUUID();
  db().prepare("INSERT INTO divisions (id, name, goal, executive) VALUES (?,?,?,?)").run(id, name.slice(0, 200), goal.slice(0, 2000), executive);
  return id;
}

// ———————————————————————————— missions ————————————————————————————

export function createMission(input: { title: string; goal: string; createdBy: string }): string {
  const id = randomUUID();
  db().prepare("INSERT INTO missions (id, title, goal, status, created_by) VALUES (?,?,?, 'draft', ?)").run(id, input.title.slice(0, 300), input.goal.slice(0, 4000), input.createdBy);
  return id;
}

export function getMission(id: string): any {
  return db().prepare("SELECT * FROM missions WHERE id = ?").get(id) ?? null;
}

// ONLY THE PERSON ACTIVATES. a draft mission's tasks stay inert until then.
export function activateMission(id: string, actor: string): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "only the person commits a mission — executives plan, they never commit" };
  const mission = getMission(id);
  if (!mission) return { ok: false, reason: "no such mission" };
  if (mission.status !== "draft") return { ok: false, reason: `mission is ${mission.status}, not draft` };
  db().prepare("UPDATE missions SET status = 'active', approved_at = datetime('now'), approved_by = 'person' WHERE id = ?").run(id);
  // the mission folder: activation materializes the workspace — first-class
  // isolation, exactly as kwant's doctrine. the mission's work lands in its
  // own folder, never loose in the daemon root
  const missionFolder = join(process.cwd(), ".agent-missions", id);
  try {
    mkdirSync(missionFolder, { recursive: true });
  } catch {
    /* the folder existing already is not a failure — the mission is still honest */
  }
  // the person's commit covers the mission's planned checks — approval by
  // activation, exactly as kwant's mission-approval doctrine
  const missionTasks = db().prepare("SELECT id FROM tasks WHERE mission_id = ?").all(id) as { id: string }[];
  for (const t of missionTasks) {
    db().prepare("UPDATE outcome_checks SET approved = 1, approved_by = 'mission', status = 'pending' WHERE task_id = ? AND approved = 0").run(t.id);
    db().prepare("UPDATE tasks SET workspace = ? WHERE id = ? AND workspace IS NULL").run(missionFolder, t.id);
  }
  // work may FLOW: activation promotes the mission's unblocked tasks to ready.
  // a committed mission whose tasks sit in backlog is paper commitment —
  // the person's yes must move the floor, or the yes means nothing
  let promoted = 0;
  for (const t of missionTasks) {
    try {
      const after = _promoteIfReady(t.id);
      if (after.state === "ready") promoted++;
    } catch {
      /* unmet dependencies hold it in backlog honestly — the floor knows why */
    }
  }
  return { ok: true, reason: `mission active — ${promoted}/${missionTasks.length} tasks ready to work, planned checks approved by your commit` };
}


// ONLY THE PERSON CANCELS — a mission's death is as sovereign as its birth.
// cancellation cascades to work that never started: backlog and ready tasks
// die with the plan. work in motion (working/review/needs_you) is the floor's
// — leases and workers have live relationships the mission row does not own,
// and honesty is naming that boundary rather than pretending a UPDATE is mercy.
export function cancelMission(id: string, actor: string, reason = ""): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "only the person cancels a mission — executives plan, they never commit, and they never discard" };
  const mission = getMission(id);
  if (!mission) return { ok: false, reason: "no such mission" };
  if (mission.status !== "draft" && mission.status !== "active") return { ok: false, reason: `mission is ${mission.status} — the dead stay dead` };
  const why = String(reason).slice(0, 500) || "cancelled by the person";
  db().prepare("UPDATE missions SET status = 'cancelled', finished_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(id);
  let cascaded = 0;
  const open = db().prepare("SELECT id, state FROM tasks WHERE mission_id = ? AND state IN ('backlog','ready')").all(id) as { id: string; state: string }[];
  for (const t of open) {
    try {
      _cancelTask(t.id, "person", `mission cancelled: ${why}`);
      cascaded++;
    } catch {
      /* a task the state machine refuses stays honest in its own ledger — the mission still dies */
    }
  }
  const inMotion = (db().prepare("SELECT COUNT(*) c FROM tasks WHERE mission_id = ? AND state IN ('working','review','needs_you')").get(id) as any).c;
  const note = inMotion > 0 ? ` — ${inMotion} tasks in motion remain the floor's, honestly` : "";
  return { ok: true, reason: `mission cancelled (${why}) — ${cascaded} unstarted tasks died with it${note}` };
}

import { promoteIfReady as _promoteIfReady, cancelTask as _cancelTask } from "./factory.ts";

// ———————————————————————————— the executive plan ————————————————————————————

export interface PlannedTask {
  title: string;
  acceptance: string;
  assignee?: string;
  taskClass?: string;
  checks?: { kind: string; spec: object }[];
}

// strict bounded parsing: the plan must be a JSON array of task objects with
// title+acceptance strings. anything else is no plan at all — never a guess.
export function parsePlan(raw: string): { tasks: PlannedTask[]; error?: string } {
  const trimmed = raw.trim();
  const jsonMatch = trimmed.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return { tasks: [], error: "no JSON array in the plan — malformed is refused, not guessed" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch (e) {
    return { tasks: [], error: `plan JSON does not parse: ${(e as Error).message.slice(0, 100)}` };
  }
  if (!Array.isArray(parsed)) return { tasks: [], error: "plan is not an array" };
  if (parsed.length === 0) return { tasks: [], error: "plan is empty — an executive that plans nothing says so" };
  if (parsed.length > 20) return { tasks: [], error: "plan exceeds 20 tasks — bounded decomposition" };
  const tasks: PlannedTask[] = [];
  for (const [i, item] of parsed.entries()) {
    if (!item || typeof item !== "object") return { tasks: [], error: `task ${i + 1} is not an object` };
    const t = item as Record<string, unknown>;
    if (typeof t.title !== "string" || !t.title.trim()) return { tasks: [], error: `task ${i + 1} has no title` };
    if (typeof t.acceptance !== "string" || !t.acceptance.trim()) return { tasks: [], error: `task ${i + 1} has no acceptance — work without a contract is not planned` };
    tasks.push({
      title: t.title.slice(0, 300),
      acceptance: t.acceptance.slice(0, 2000),
      assignee: typeof t.assignee === "string" ? t.assignee.slice(0, 100) : undefined,
      taskClass: typeof t.taskClass === "string" ? t.taskClass.slice(0, 60) : undefined,
      checks: Array.isArray(t.checks) ? (t.checks as any[]).slice(0, 5).filter((c) => c && typeof c.kind === "string") : undefined,
    });
  }
  return { tasks };
}

// the coherence law: a file-check the contract never mentions is a trap — the
// worker cannot know to produce a file the acceptance never names. the check
// and the contract are one instrument, written in two places; when they
// disagree the plan is incoherent, and incoherence is not a risk to accept —
// it is the certain failure of honest work verified against a secret.
export function coherenceFailures(tasks: PlannedTask[], workers?: string[]): string[] {
  const failures: string[] = [];
  for (const t of tasks) {
    // the workforce law: an assignee who exists nowhere is a phantom — the
    // task would fall to roulette at pick time. earned live: the production
    // executive invented film-line-executor and cinema-line-executor wholesale
    if (workers && typeof (t as any).assignee === "string" && (t as any).assignee && !workers.includes((t as any).assignee)) {
      failures.push(`"${t.title}" assigns to "${(t as any).assignee}" — no such worker. the real roster: ${workers.join(", ")} — or omit assignee and let measured fit decide`);
    }
    for (const c of t.checks ?? []) {
      // the vocabulary law: a kind the floor cannot execute is incoherence —
      // it belongs here, in the correction loop, never crashing materialization
      // against the db constraint. earned live: gpt-oss planned artifact_exists
      if (!EXECUTABLE_CHECK_KINDS.includes(c.kind as any)) {
        failures.push(`"${t.title}" uses check kind "${c.kind}" — the floor executes only: ${EXECUTABLE_CHECK_KINDS.join(", ")}`);
        continue;
      }
      if (!["file_exists", "file_contains", "file_sha256"].includes(c.kind)) continue;
      const p = (c.spec as any)?.path;
      if (typeof p !== "string" || !p) continue;
      const base = p.split("/").pop()!;
      if (!t.acceptance.includes(p) && !(base && t.acceptance.includes(base))) {
        failures.push(`"${t.title}" checks ${p} — but its acceptance never names that file, so no worker can know to write it`);
      }
    }
  }
  return failures;
}

export function divisionTruth(divisionName?: string): string {
  const tasks = listTasks({ limit: 200 });
  const flags = openFlags() as any[];
  const lines: string[] = [];
  const byState: Record<string, number> = {};
  for (const t of tasks) byState[t.state] = (byState[t.state] || 0) + 1;
  lines.push(`FLOOR TRUTH (measured, not reported):`);
  lines.push(`board: ${Object.entries(byState).map(([s, n]) => `${s}=${n}`).join(" ") || "empty"}`);
  lines.push(`open drift flags: ${flags.length}`);
  const workers = [...new Set(tasks.map((t) => t.owner).filter(Boolean))] as string[];
  for (const w of workers.slice(0, 10)) {
    const classes = [...new Set(tasks.filter((t) => t.owner === w).map((t) => t.task_class))];
    for (const c of classes.slice(0, 3)) {
      const sc = scorecard(w, c);
      lines.push(
        `worker ${w} on ${c}: ${sc.verified} verified (${sc.firstTryRate === null ? "no-rate" : Math.round(sc.firstTryRate * 100) + "% first-try"}), ${sc.falseSuccess} false-success, trust=${currentLevel(w, c)}`,
      );
    }
  }
  return lines.join("\n");
}

export function executivePrompt(division: { name: string; goal: string }, truth: string, workers: string[]): string {
  return [
    `You are the executive of the ${division.name} division.`,
    `DIVISION GOAL: ${division.goal}`,
    ``,
    truth,
    ``,
    `Available workers: ${workers.join(", ") || "(none yet)"}`,
    ``,
    `Plan the next mission as a JSON array of tasks. Each task MUST have:`,
    `- "title": what the work is`,
    `- "acceptance": what done means — it will be CHECKED by execution, never believed`,
    `- "assignee": which worker — ONLY a name from the available workers list above, verbatim. an invented worker is a phantom assignment and the plan is refused as incoherent. omit assignee entirely if nobody earned it — measured fit decides`,
    `- "taskClass": the class of work (affects trust measurement)`,
    `- "checks": array of executable checks, e.g. {"kind": "file_exists", "spec": {"path": "output.txt"}}`,
    `- CHECK KINDS ARE A CLOSED VOCABULARY: ${EXECUTABLE_CHECK_KINDS.join(", ")} — the floor executes exactly these and nothing else. an invented kind is not creativity, it is a plan that cannot materialize, and such plans are refused as incoherent`,
    ``,
    `THE CHECK DISCIPLINE — earned by failure:`,
    `- checks verify OUTPUTS your workers will produce, never inputs. a check for an input file's existence verifies nothing about the work`,
    `- you do not know what input artifacts exist. if the mission needs specific inputs, say so in the task's acceptance text — the person reads it before committing, and provides them or refuses`,
    `- WORKSPACE PHYSICS: all workers share ONE folder — the mission workspace is their working directory. files land where workers write them, at the root or in subfolders they choose. there is no per-worker directory structure — paths like "<worker>/workspace/file" are fiction. check paths are simple relative names: "report.txt", "analysis/imports.txt"`,
    `- the acceptance text is the worker's ONLY instruction. every file a check verifies must be named there, with its required contents — "write report.txt containing the scan results". a check the acceptance never mentions is a trap: the worker cannot produce a file it was never told to write, and such plans are refused as incoherent`,
    `- NO META-WORK: never plan setup, initialization, or preparation tasks — the workspace already exists and already holds what the person provided. every task must directly advance the division goal: analyze the artifacts, produce the deliverables. a mission about the mission is a refusal to do the mission`,
    `- THE SEPARATION OF MINDS: never assign work to yourself. you author the checks — if you also work the task, verification has no independence and the work can never settle: a mind cannot verify its own work. assign to your workers, or omit assignee and let measured fit decide`,
    `- workers write files and report through evidence. a mission whose checks cannot be satisfied by files workers write is a mission designed to fail — design verification you would pass`,
    ``,
    `Reply with ONLY the JSON array. Your plan is a DRAFT — the person decides whether it runs.`,
  ].join("\n");
}

export interface ExecutiveCycleResult {
  divisionId: string;
  missionId?: string;
  taskIds: string[];
  outcome: "draft_created" | "plan_refused" | "error";
  reason: string;
  rawPlan?: string;
}

// the executive cycle: read truth -> plan -> DRAFT only. the person commits.
export async function runExecutiveCycle(divisionId: string, execute: LoopExecutor, workers: string[] = ["worker-a0"]): Promise<ExecutiveCycleResult> {
  const d = db();
  const division = d.prepare("SELECT * FROM divisions WHERE id = ?").get(divisionId) as any;
  if (!division) return { divisionId, taskIds: [], outcome: "error", reason: "no such division" };
  const truth = divisionTruth(division.name);
  const prompt = executivePrompt(division, truth, workers);
  let raw: string;
  try {
    const result = await execute(prompt, process.cwd());
    raw = result.reply;
  } catch (e) {
    return { divisionId, taskIds: [], outcome: "error", reason: `executive inference failed honestly: ${(e as Error).message.slice(0, 200)}` };
  }
  let { tasks, error } = parsePlan(raw);
  if (error) {
    return { divisionId, taskIds: [], outcome: "plan_refused", reason: error, rawPlan: raw.slice(0, 500) };
  }
  // the transmuter's correction loop, applied to planning: incoherent plans
  // feed back ONCE with their incoherence named — bounded self-correction,
  // never hallucinated continuation. a plan still incoherent after being
  // told exactly why is refused, because shipping it dooms honest workers.
  let incoherent = coherenceFailures(tasks, workers);
  if (incoherent.length) {
    try {
      const feedback = await execute(
        prompt +
          `\n\nYOUR PREVIOUS PLAN WAS INCOHERENT — the contract and its checks disagreed:\n` +
          incoherent.map((f) => `- ${f}`).join("\n") +
          `\nRewrite the whole plan. every file a check verifies must be named, with its required contents, in that task's acceptance text; every assignee must come from the available workers list or be omitted. reply with ONLY the JSON array.`,
        process.cwd(),
      );
      const replanned = parsePlan(feedback.reply);
      if (!replanned.error) {
        const stillIncoherent = coherenceFailures(replanned.tasks, workers);
        if (!stillIncoherent.length) {
          tasks = replanned.tasks;
          incoherent = [];
        } else {
          return {
            divisionId,
            taskIds: [],
            outcome: "plan_refused",
            reason: `plan incoherent even after correction: ${stillIncoherent[0]}${stillIncoherent.length > 1 ? ` (+${stillIncoherent.length - 1} more)` : ""} — refusing rather than dooming workers to secret verification`,
            rawPlan: feedback.reply.slice(0, 500),
          };
        }
      }
    } catch {
      // the correction pass failing honestly leaves the original verdict
    }
    if (incoherent.length) {
      return {
        divisionId,
        taskIds: [],
        outcome: "plan_refused",
        reason: `plan incoherent: ${incoherent[0]}${incoherent.length > 1 ? ` (+${incoherent.length - 1} more)` : ""} — refusing rather than dooming workers to secret verification`,
        rawPlan: raw.slice(0, 500),
      };
    }
  }
  const missionId = createMission({ title: `${division.name}: planned mission`, goal: division.goal, createdBy: division.executive });
  const taskIds: string[] = [];
  for (const t of tasks) {
    const task = createTask({
      title: t.title,
      acceptance: t.acceptance,
      missionId,
      createdBy: division.executive,
      suggestedOwner: t.assignee,
      taskClass: t.taskClass ?? "general",
      sourceKind: "mission",
    });
    // executive-planned checks start unapproved — the executive is management,
    // and management-added checks wait for the person's commit like everyone
    // else's. mission activation (the person's decision) approves them all.
    const { addCheck } = await import("./factory.ts");
    for (const c of t.checks ?? []) {
      const added = addCheck(task.id, { kind: c.kind, spec: c.spec || {}, requestedBy: division.executive });
      d.prepare("UPDATE outcome_checks SET approved = 0, approved_by = NULL, status = 'needs_approval' WHERE id = ?").run(added.id);
    }
    taskIds.push(task.id);
  }
  return {
    divisionId,
    missionId,
    taskIds,
    outcome: "draft_created",
    reason: `draft mission with ${taskIds.length} tasks — awaiting the person's commit. nothing runs until then.`,
  };
}

// the compressed report upward: verified truth only, with the gaps named.
export function divisionReport(divisionId: string): string {
  const d = db();
  const division = d.prepare("SELECT * FROM divisions WHERE id = ?").get(divisionId) as any;
  if (!division) return "no such division";
  const missions = d.prepare("SELECT * FROM missions WHERE created_by = ? ORDER BY created_at DESC LIMIT 5").all(division.executive) as any[];
  const lines = [`DIVISION REPORT — ${division.name} (executive: ${division.executive})`, `goal: ${division.goal}`, ``];
  for (const m of missions) {
    const tasks = listTasks({ missionId: m.id, limit: 100 });
    const verified = tasks.filter((t) => t.state === "verified").length;
    const failed = tasks.filter((t) => t.state === "failed").length;
    const open = tasks.length - verified - failed - tasks.filter((t) => t.state === "cancelled").length;
    lines.push(`mission "${m.title}" [${m.status}]: ${verified}/${tasks.length} verified, ${failed} failed, ${open} open`);
  }
  const flags = openFlags() as any[];
  if (flags.length) lines.push(``, `⚠ ${flags.length} drift flag(s) open — verified truth may no longer hold`);
  lines.push(``, divisionTruth(division.name));
  return lines.join("\n");
}
