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

import { factoryDb, createTask, getTask, listTasks, type Task, type LoopExecutor } from "./factory.ts";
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


import { promoteIfReady as _promoteIfReady } from "./factory.ts";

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
    `- "assignee": which worker (assign by measured trust — or omit if nobody earned it)`,
    `- "taskClass": the class of work (affects trust measurement)`,
    `- "checks": array of executable checks, e.g. {"kind": "file_exists", "spec": {"path": "output.txt"}}`,
    ``,
    `THE CHECK DISCIPLINE — earned by failure:`,
    `- checks verify OUTPUTS your workers will produce, never inputs. a check for an input file's existence verifies nothing about the work`,
    `- you do not know what input artifacts exist. if the mission needs specific inputs, say so in the task's acceptance text — the person reads it before committing, and provides them or refuses`,
    `- WORKSPACE PHYSICS: all workers share ONE folder — the mission workspace is their working directory. files land where workers write them, at the root or in subfolders they choose. there is no per-worker directory structure — paths like "<worker>/workspace/file" are fiction. check paths are simple relative names: "report.txt", "analysis/imports.txt"`,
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
  const { tasks, error } = parsePlan(raw);
  if (error) {
    return { divisionId, taskIds: [], outcome: "plan_refused", reason: error, rawPlan: raw.slice(0, 500) };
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
