// trust.ts — trust is a measurement, not a configuration. the flight-school
// substrate: workers earn capability per task-class from observed performance,
// and the laws are kwant's:
//
// 1. scorecards are COMPUTED FRESH on every read from rows the system wrote
//    itself — never stored as editable truth, and a bot can't edit inputs
// 2. only the person grants or revokes. a worker may propose; it never decides
// 3. the level is a CEILING, never a lift — it can add a card, never remove one.
//    irreversible effects stay human-owned at every level (no tier overrides)
// 4. revocation is instant — trust is read fresh at each run, so a revoke is
//    effective on the very next claim
// 5. granting re-verifies eligibility AT GRANT TIME — re-derived, race-honest
// 6. first-try rate, false-success rate (verified-then-drifted), and failure
//    recency are measured from the floor's own records — evidence or nothing
//
// the mapping to a0-native machinery: trust levels become the worker's
// permission tier for that class of work — observe=ask (every change cards),
// sandbox=project_auto (in-scope writes run), act=full_agency (writes run).

import { factoryDb, listTasks } from "./factory.ts";
import type { Tier } from "./permissions.ts";
import { randomUUID } from "node:crypto";

// the schema lives in factory.ts — one floor, one schema, initialized once.
function db() {
  return factoryDb();
}


export type TrustLevel = "observe" | "sandbox" | "act";

export function levelToTier(level: TrustLevel): Tier {
  return level === "act" ? "full_agency" : level === "sandbox" ? "project_auto" : "ask";
}

// ———————————————————————————— the scorecard ————————————————————————————
// computed fresh, every time, from the floor's own rows. never stored.

export interface Scorecard {
  worker: string;
  taskClass: string;
  verified: number;
  firstTry: number; // verified with zero send-backs
  firstTryRate: number | null; // null when n=0 — never a fake number
  falseSuccess: number; // verified then evidence-drifted, flag unresolved
  failed: number;
  currentlyWorking: number;
}

export function scorecard(worker: string, taskClass: string): Scorecard {
  const d = factoryDb();
  const tasks = listTasks({ limit: 500 }).filter((t) => t.owner === worker && t.task_class === taskClass);
  const verified = tasks.filter((t) => t.state === "verified");
  // first-try with claim-counting: attempts increments when work is claimed,
  // so a clean first try is exactly 1 — never retried, never stalled.
  // (the pre-claim-counting semantic was attempts === 0; the measurement is
  // the same truth, honestly re-based)
  const firstTry = verified.filter((t) => t.attempts <= 1).length;
  const failed = tasks.filter((t) => t.state === "failed").length;
  const working = tasks.filter((t) => t.state === "working").length;
  // false success: verified work with an open may_be_invalid flag — the system
  // discovered its own verification error. the harshest signal there is.
  const falseSuccess = verified.filter((t) => {
    return d.prepare("SELECT id FROM task_flags WHERE task_id = ? AND kind = 'may_be_invalid' AND resolved_at IS NULL").get(t.id);
  }).length;
  return {
    worker,
    taskClass,
    verified: verified.length,
    firstTry,
    firstTryRate: verified.length ? firstTry / verified.length : null,
    falseSuccess,
    failed,
    currentlyWorking: working,
  };
}

// eligibility — kwant's thresholds adapted. re-derived at every question.
export function eligibility(worker: string, taskClass: string): { sandbox: boolean; act: boolean; reasons: string[] } {
  const sc = scorecard(worker, taskClass);
  const recentFailed = listTasks({ state: "failed", limit: 50 }).filter((t) => t.owner === worker && t.task_class === taskClass).length;
  const reasons: string[] = [];
  const sandboxOk = sc.verified >= 3 && recentFailed === 0;
  if (!sandboxOk) reasons.push(`sandbox needs ≥3 verified with no failures (has ${sc.verified} verified, ${recentFailed} failed)`);
  const actOk =
    sc.verified >= 5 && (sc.firstTryRate ?? 0) >= 0.7 && sc.falseSuccess === 0;
  if (!actOk) {
    reasons.push(
      `act needs ≥5 verified, ≥70% first-try, zero false-success (has ${sc.verified} verified, ${
        sc.firstTryRate === null ? "no-rate" : Math.round(sc.firstTryRate * 100) + "% first-try"
      }, ${sc.falseSuccess} false-success)`,
    );
  }
  return { sandbox: sandboxOk, act: actOk, reasons };
}

// ———————————————————————————— grants ————————————————————————————

export function currentLevel(worker: string, taskClass: string): TrustLevel {
  const d = db();
  const row = d
    .prepare("SELECT level FROM trust_grants WHERE worker = ? AND task_class = ? AND revoked_at IS NULL")
    .get(worker, taskClass) as { level: TrustLevel } | undefined;
  return row?.level ?? "observe"; // unknown is observe — fail closed, always
}

// the person grants. eligibility is re-verified AT THIS MOMENT — the system
// does not trust a proposal's stale evidence. returns honest refusals.
export function grant(worker: string, taskClass: string, level: TrustLevel, grantedBy = "person"): { ok: boolean; reason: string } {
  const d = db();
  if (grantedBy !== "person") {
    return { ok: false, reason: "only the person grants trust — the workforce never promotes itself" };
  }
  const elig = eligibility(worker, taskClass);
  if (level === "sandbox" && !elig.sandbox) {
    return { ok: false, reason: `not eligible for sandbox: ${elig.reasons[0]}` };
  }
  if (level === "act" && !elig.act) {
    return { ok: false, reason: `not eligible for act: ${elig.reasons.find((r) => r.includes("act"))}` };
  }
  const existing = d.prepare("SELECT id FROM trust_grants WHERE worker = ? AND task_class = ? AND revoked_at IS NULL").get(worker, taskClass);
  if (existing) {
    d.prepare("UPDATE trust_grants SET revoked_at = datetime('now'), revoke_reason = 'superseded by new grant' WHERE id = ?").run((existing as any).id);
  }
  d.prepare("INSERT INTO trust_grants (id, worker, task_class, level, granted_by) VALUES (?,?,?,?, 'person')").run(randomUUID(), worker, taskClass, level);
  return { ok: true, reason: `${worker} granted ${level} on ${taskClass}` };
}

// revocation is instant and unconditional — the person never needs a reason.
export function revoke(worker: string, taskClass: string, reason = ""): boolean {
  const d = db();
  const row = d.prepare("SELECT id FROM trust_grants WHERE worker = ? AND task_class = ? AND revoked_at IS NULL").get(worker, taskClass) as any;
  if (!row) return false;
  d.prepare("UPDATE trust_grants SET revoked_at = datetime('now'), revoke_reason = ? WHERE id = ?").run(String(reason).slice(0, 300) || "revoked by the person", row.id);
  return true;
}

// a worker may ASK. proposals are pending until the person decides — and
// granting through a proposal still re-verifies eligibility.
export function proposeTrust(worker: string, taskClass: string, level: TrustLevel, reason: string): { id: string; status: string } {
  const d = db();
  const id = randomUUID();
  d.prepare("INSERT INTO trust_proposals (id, worker, task_class, level, reason) VALUES (?,?,?,?,?)").run(id, worker, taskClass, level, String(reason).slice(0, 500));
  return { id, status: "pending" };
}

export function decideProposal(proposalId: string, decision: "grant" | "decline"): { ok: boolean; reason: string } {
  const d = db();
  const proposal = d.prepare("SELECT * FROM trust_proposals WHERE id = ?").get(proposalId) as any;
  if (!proposal || proposal.status !== "pending") return { ok: false, reason: "no pending proposal" };
  if (decision === "decline") {
    d.prepare("UPDATE trust_proposals SET status = 'declined', decided_at = datetime('now') WHERE id = ?").run(proposalId);
    return { ok: true, reason: "declined — recorded honestly" };
  }
  const result = grant(proposal.worker, proposal.task_class, proposal.level, "person");
  if (!result.ok) return result; // the proposal stays pending — eligibility failed NOW
  d.prepare("UPDATE trust_proposals SET status = 'granted', decided_at = datetime('now') WHERE id = ?").run(proposalId);
  return { ok: true, reason: result.reason };
}

export function pendingProposals(): unknown[] {
  return db().prepare("SELECT * FROM trust_proposals WHERE status = 'pending' ORDER BY created_at").all();
}

// the worker's effective tier for a class of work — read fresh, always.
// the person's explicit per-run instruction overrides this entirely (the
// person is root); this is what the run uses when the person says nothing.
export function effectiveTier(worker: string, taskClass: string): Tier {
  return levelToTier(currentLevel(worker, taskClass));
}
