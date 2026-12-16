// management.ts — the management layer. leads hand work down, review comes
// back up, and interrupted work CARRIES ON instead of vanishing. the laws,
// kwant-absorbed:
//
// 1. a hand-off is a typed delegation — never a vibe. lead, worker, task,
//    context, thread continuity, all explicit
// 2. lead review is STRUCTURALLY REQUIRED: the worker's result returns to
//    the lead, whose verdict must cite floor evidence — review by assertion
//    is not review
// 3. interrupted work carries on: the worker gets "carry on from where you
//    stopped" with the cause annotated, in the same thread of context.
//    two interruptions fail honestly — no zombie loops
// 4. one-way notices close as "closed", never as "verified" — closure
//    without verification is named honestly
// 5. the lead cannot verify either: management review is evidence for the
//    floor's checks, never a replacement — the independence law still holds

import { factoryDb, createTask, getTask, promoteIfReady, claimTask, submitReview, attachEvidence, runCheck, evaluateVerification, addCheck, releaseClaim, type Task, type LoopExecutor } from "./factory.ts";
import { randomUUID } from "node:crypto";

export interface Delegation {
  id: string;
  task_id: string;
  lead: string;
  worker: string;
  context: string;
  status: string;
  carry_count: number;
  continue_lead: number;
  created_at: string;
  finished_at: string | null;
}

const MAX_CARRY = 2; // interrupted twice fails honestly — no zombie loops

// hand work down: typed, explicit, tracked
export function delegate(input: {
  lead: string;
  worker: string;
  title: string;
  acceptance?: string;
  context?: string;
  taskClass?: string;
  checks?: { kind: string; spec: object }[];
  continueLead?: boolean;
}): { delegationId: string; taskId: string } {
  const db = factoryDb();
  const task = createTask({
    title: input.title,
    acceptance: input.acceptance ?? "",
    createdBy: input.lead,
    suggestedOwner: input.worker,
    taskClass: input.taskClass ?? "general",
    sourceKind: "delegation",
  });
  const delegationId = randomUUID();
  db.prepare(
    "INSERT INTO delegations (id, task_id, lead, worker, context, status, carry_count, continue_lead) VALUES (?,?,?,?,?, 'queued', 0, ?)",
  ).run(delegationId, task.id, input.lead, input.worker, String(input.context ?? "").slice(0, 4000), input.continueLead === false ? 0 : 1);
  db.prepare("UPDATE tasks SET source_id = ? WHERE id = ?").run(delegationId, task.id);
  db.prepare("INSERT INTO task_events (task_id, kind, actor, detail, created_at) VALUES (?, 'delegated', ?, ?, datetime('now'))").run(
    task.id,
    input.lead,
    JSON.stringify({ delegation: delegationId, worker: input.worker }),
  );
  return { delegationId, taskId: task.id };
}

export function getDelegation(id: string): Delegation | null {
  return (factoryDb().prepare("SELECT * FROM delegations WHERE id = ?").get(id) as Delegation) ?? null;
}

// the lead-review prompt: management sees the contract, the result, and the
// evidence — and must judge against the acceptance, citing what it inspected
export function leadReviewPrompt(task: Task, workReply: string, evidenceList: { label: string; excerpt: string }[]): string {
  const evidenceBlock = evidenceList.length
    ? evidenceList.map((e, i) => `[evidence ${i + 1}] ${e.label}:\n${(e.excerpt || "").slice(0, 600)}`).join("\n\n")
    : "(no evidence attached)";
  return [
    `You are the lead. You delegated this work; now review it against its contract.`,
    ``,
    `TASK: ${task.title}`,
    `ACCEPTANCE: ${task.acceptance || "(none stated)"}`,
    ``,
    `WORKER'S REPORT:`,
    workReply.slice(0, 1500),
    ``,
    `EVIDENCE ON THE FLOOR:`,
    evidenceBlock,
    ``,
    `Judge: does the evidence satisfy the acceptance? Reply starting with exactly "PASS" or "FAIL",`,
    `then cite which evidence your verdict rests on. A verdict without evidence citation is not review.`,
  ].join("\n");
}

export interface DelegationCycleResult {
  delegationId: string;
  taskId: string;
  outcome: "verified" | "review_failed" | "carried_on" | "failed" | "closed_notice" | "still_open";
  leadVerdict?: string;
  carries: number;
  reason: string;
}

// the full management cycle: work down, review up, carry-on on interruption.
// workerExecute and leadExecute are separate loop passes — management is a
// different mind than labor, or review is theater.
export async function runDelegationCycle(
  delegationId: string,
  workspace: string,
  workerExecute: LoopExecutor,
  leadExecute: LoopExecutor,
): Promise<DelegationCycleResult> {
  const db = factoryDb();
  const delegation = getDelegation(delegationId);
  if (!delegation) throw new Error(`no such delegation: ${delegationId}`);
  const task = getTask(delegation.task_id)!;

  // one-way notices close without review — closure is named, never disguised
  if (!delegation.continue_lead) {
    db.prepare("UPDATE delegations SET status = 'completed', finished_at = datetime('now') WHERE id = ?").run(delegationId);
    db.prepare("UPDATE tasks SET state = 'cancelled', blocked_reason = 'closed notice — no review needed', updated_at = datetime('now') WHERE id = ?").run(task.id);
    db.prepare("INSERT INTO task_events (task_id, kind, actor, detail, created_at) VALUES (?, 'closed_notice', 'kwant', '{}', datetime('now'))").run(task.id);
    return { delegationId, taskId: task.id, outcome: "closed_notice", carries: 0, reason: "one-way notice — closed, never verified" };
  }

  // the worker runs, with carry-on semantics on interruption
  let carries = delegation.carry_count;
  let workReply = "";
  let workerFailed: string | null = null;
  promoteIfReady(task.id);
  try {
    claimTask(task.id, delegation.worker);
  } catch (e) {
    return { delegationId, taskId: task.id, outcome: "still_open", carries, reason: `claim refused: ${(e as Error).message}` };
  }
  db.prepare("UPDATE delegations SET status = 'running' WHERE id = ?").run(delegationId);

  try {
    const prompt =
      carries > 0
        ? `You are continuing work you started. CARRY ON from where you stopped — the previous attempt was interrupted (this is interruption ${carries}).\n\nTASK: ${task.title}\nACCEPTANCE: ${task.acceptance}\nCONTEXT FROM YOUR LEAD: ${delegation.context}\n\nFinish the work and report exactly what you did.`
        : `TASK FROM YOUR LEAD: ${task.title}\nACCEPTANCE: ${task.acceptance || "complete the task as described"}\nCONTEXT: ${delegation.context || "(none)"}\n\nDo the work. Report exactly what you did and where the outputs are — your report is evidence, and evidence is checked.`;
    const result = await workerExecute(prompt, workspace);
    workReply = result.reply;
  } catch (e) {
    workerFailed = String((e as Error).message || e).slice(0, 400);
  }

  if (workerFailed) {
    // interrupted — carry on or fail honestly
    carries += 1;
    db.prepare("UPDATE delegations SET carry_count = ? WHERE id = ?").run(carries, delegationId);
    const { releaseClaim } = await import("./factory.ts");
    releaseClaim(task.id, "interrupted");
    db.prepare("UPDATE tasks SET state = 'ready', updated_at = datetime('now') WHERE id = ?").run(task.id);
    if (carries >= MAX_CARRY) {
      db.prepare("UPDATE delegations SET status = 'interrupted', finished_at = datetime('now') WHERE id = ?").run(delegationId);
      db.prepare("UPDATE tasks SET state = 'failed', updated_at = datetime('now'), finished_at = datetime('now') WHERE id = ?").run(task.id);
      db.prepare("INSERT INTO task_events (task_id, kind, actor, detail, from_state, to_state, created_at) VALUES (?, 'fail', 'kwant', ?, 'ready', 'failed', datetime('now'))").run(
        task.id,
        JSON.stringify({ reason: `interrupted ${carries} times — fails honestly rather than zombie-looping`, error: workerFailed }),
      );
      return { delegationId, taskId: task.id, outcome: "failed", carries, reason: `interrupted ${carries} times: ${workerFailed}` };
    }
    db.prepare("INSERT INTO task_events (task_id, kind, actor, detail, created_at) VALUES (?, 'carry_on', 'kwant', ?, datetime('now'))").run(
      task.id,
      JSON.stringify({ interruption: carries, error: workerFailed }),
    );
    return { delegationId, taskId: task.id, outcome: "carried_on", carries, reason: `interruption ${carries} — carry-on armed for the next run` };
  }

  // work completed — hand in, witness, then the floor's checks run
  attachEvidence(task.id, { kind: "note", label: `delegation report by ${delegation.worker}`, text: workReply, capturedBy: delegation.worker });
  submitReview(task.id, delegation.worker, workReply.slice(0, 300));

  const pending = db.prepare("SELECT id FROM outcome_checks WHERE task_id = ? AND approved = 1 AND status IN ('pending','failed','error')").all(task.id) as { id: string }[];
  for (const c of pending) {
    try {
      runCheck(c.id, workspace);
    } catch {
      /* check machinery errors are check failures — already recorded */
    }
  }

  // LEAD REVIEW — structurally required, evidence-cited, a different mind
  const evidenceRows = db.prepare("SELECT label, excerpt FROM evidence WHERE task_id = ? ORDER BY created_at").all(task.id) as { label: string; excerpt: string }[];
  const leadResult = await leadExecute(leadReviewPrompt(task, workReply, evidenceRows), workspace);
  const leadReply = leadResult.reply.trim();
  const verdictMatch = leadReply.match(/^(PASS|FAIL)\b/i);
  const citesEvidence = /evidence\s*\d|\[evidence|deliverable|report|check/i.test(leadReply);

  // the verdict becomes a peer_review check — evidence-mandatory by construction:
  // a PASS without citation is recorded as a non-counting review (the law)
  const counts = verdictMatch && verdictMatch[1].toUpperCase() === "PASS" && citesEvidence;
  const checkKind = addCheck(task.id, {
    kind: "peer_review",
    spec: { lead: delegation.lead, verdict: verdictMatch ? verdictMatch[1].toUpperCase() : "UNCLEAR", cites_evidence: citesEvidence, excerpt: leadReply.slice(0, 1000) },
    requestedBy: delegation.lead,
  });
  // THE SELF-DEALING GUARD: when the lead IS the worker, the review is the
  // owner's own — it stays unapproved (person-only), and even person approval
  // cannot make it independent. management hats do not launder self-review.
  const selfDealing = delegation.lead === delegation.worker;
  if (selfDealing) {
    db.prepare("UPDATE outcome_checks SET approved = 0, status = 'needs_approval' WHERE id = ?").run(checkKind.id);
  } else {
    db.prepare("UPDATE outcome_checks SET approved = 1, approved_by = 'mission', status = ? WHERE id = ?").run(counts ? "passed" : "failed", checkKind.id);
  }
  db.prepare("UPDATE delegations SET status = 'completed', finished_at = datetime('now') WHERE id = ?").run(delegationId);

  if (!verdictMatch || verdictMatch[1].toUpperCase() !== "PASS") {
    return { delegationId, taskId: task.id, outcome: "review_failed", leadVerdict: leadReply.slice(0, 300), carries, reason: "the lead did not pass the work" };
  }
  if (!citesEvidence) {
    return { delegationId, taskId: task.id, outcome: "review_failed", leadVerdict: leadReply.slice(0, 300), carries, reason: "PASS without evidence citation is not review — recorded as non-counting" };
  }

  const verdict = evaluateVerification(task.id);
  return {
    delegationId,
    taskId: task.id,
    outcome: verdict.verdict === "verified" ? "verified" : "still_open",
    leadVerdict: leadReply.slice(0, 300),
    carries,
    reason: verdict.reason,
  };
}

// ———————————————————————— restart reconciliation ————————————————————————
// kwant doctrine: a restart is a KNOWABLE event — work in flight when the
// process died is interrupted NOW, not after the lease slowly times out.
// the laws:
//   1. working-at-startup is zombie BY DEFINITION — the process that held
//      the claim no longer exists. reconciling immediately is not
//      impatience; it is the truth said on time
//   2. interruptions COUNT — carry_count increments feed MAX_CARRY, so a
//      crash-looping task fails honestly instead of resurrecting forever
//   3. needs_you and review are NOT zombies — waiting on the person and
//      awaiting checks both survive restarts legitimately
//   4. the sweep ledgers everything — a restart that silently rearranged
//      the floor would be a lie by omission

export interface Reconciliation {
  workingTasks: number;
  delegationsInterrupted: number;
  details: string[];
}

export function reconcileOnStartup(): Reconciliation {
  const db = factoryDb();
  const details: string[] = [];
  // tasks in working: the process holding them is gone — this process just
  // started. release every live claim as interrupted-at-restart; the lease
  // machinery's semantics (attempts counted at claim) already hold
  const working = db.prepare("SELECT id, owner FROM tasks WHERE state = 'working'").all() as { id: string; owner: string }[];
  for (const t of working) {
    const live = db.prepare("SELECT 1 FROM agent_claims WHERE task_id = ? AND released_at IS NULL").get(t.id);
    if (!live) continue; // no live claim — already orphaned honestly, the settlement machinery owns it
    releaseClaim(t.id, "interrupted_at_restart");
    db.prepare("INSERT INTO task_events (task_id, kind, actor, detail, created_at) VALUES (?, 'restart_interrupted', 'kwant', ?, datetime('now'))").run(
      t.id,
      JSON.stringify({ owner: t.owner, note: "the process holding this work died — interrupted now, not after a slow timeout" }),
    );
    details.push(`${t.id.slice(0, 8)}: working → interrupted (owner ${t.owner})`);
  }
  // delegations in flight: interrupted honestly, carry_count feeding MAX_CARRY
  const inflight = db.prepare("SELECT id, task_id, carry_count FROM delegations WHERE status IN ('running','queued')").all() as { id: string; task_id: string; carry_count: number }[];
  for (const d of inflight) {
    db.prepare("UPDATE delegations SET status = 'interrupted', carry_count = carry_count + 1, finished_at = datetime('now') WHERE id = ?").run(d.id);
    details.push(`delegation ${d.id.slice(0, 8)}: interrupted at restart (carry ${d.carry_count + 1})`);
  }
  if (working.length || inflight.length) {
    details.unshift(`restart reconciliation: ${working.length} working task(s), ${inflight.length} delegation(s) — the truth said on time`);
  }
  return { workingTasks: working.length, delegationsInterrupted: inflight.length, details };
}
