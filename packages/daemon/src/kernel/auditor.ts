// auditor.ts — the swarm auditor: adversarial peer review as STRUCTURE.
// the laws (kwant §18, absorbed):
//
// 1. AN AUDIT NEVER VERIFIES OR FAILS A TASK. agreement is not proof.
//    only outcome checks verify. the audit is a lens, never a stamp
// 2. EVIDENCE-MANDATORY: a risk without "what you looked at and what you
//    saw" is not a risk — it is refused. cited evidence ids must exist on
//    the task — invented citations are refused with correction guidance
// 3. ONE CHALLENGE, ONE REBUTTAL — the challenger is never the owner
// 4. UNRESOLVED RISKS STAY LISTED until the person closes them — and only
//    the person closes them. accepted-by-owner is not resolution either:
//    the person decides what the risk means
// 5. "NO RISKS RAISED" IS NOT A PASS — silence is recorded as silence,
//    visible as silence, never presented as verification
// 6. self-audit is impossible: challenger == owner is refused structurally
//
// the prompts are model-facing; the MACHINERY is the point: theater is
// structurally impossible because the shapes refuse it.

import { factoryDb, getTask } from "./factory.ts";
import { randomUUID } from "node:crypto";

function db() {
  return factoryDb();
}

export const MAX_RISKS = 5;

// ———————————————————————————— challenge ————————————————————————————

export interface Risk {
  id: string;
  auditId: string;
  risk: string;
  evidence: string;
  evidenceIds: string[];
  stance: "open" | "disputed" | "accepted" | "closed";
  rebuttal?: string;
  rebuttalEvidence?: string;
  closedBy?: string;
}

export function openAudit(taskId: string, challenger: string): { auditId?: string; ok: boolean; reason: string } {
  const task = getTask(taskId);
  if (!task) return { ok: false, reason: "no such task" };
  if (!task.owner) return { ok: false, reason: "task has no owner — nothing to audit" };
  if (challenger === task.owner) return { ok: false, reason: "SELF-AUDIT IS IMPOSSIBLE — the challenger is never the owner. adversarial review means adversarial" };
  if (!["review", "verified"].includes(task.state)) return { ok: false, reason: `audits open on review-or-later work, not '${task.state}' — there is nothing to challenge yet` };
  const existing = db().prepare("SELECT id FROM audits WHERE task_id = ? AND status = 'open'").get(taskId);
  if (existing) return { ok: false, reason: "an audit is already open — one challenge at a time" };
  const auditId = randomUUID();
  db().prepare("INSERT INTO audits (id, task_id, challenger, owner, status, created_at) VALUES (?,?,?,?, 'open', datetime('now'))").run(auditId, taskId, challenger, task.owner);
  return { ok: true, auditId, reason: `audit open — ${challenger} challenges, evidence-mandatory` };
}

// the challenge lands: risks with mandatory evidence, citations validated
export function raiseRisks(
  auditId: string,
  risks: { risk: string; evidence: string; evidenceIds?: string[] }[],
): { ok: boolean; reason: string; raised: number } {
  const audit = db().prepare("SELECT * FROM audits WHERE id = ?").get(auditId) as any;
  if (!audit) return { ok: false, raised: 0, reason: "no such audit" };
  if (audit.status !== "open") return { ok: false, raised: 0, reason: `audit is ${audit.status}, not open` };
  if (!Array.isArray(risks)) return { ok: false, raised: 0, reason: "risks must be a list (empty if you found none)" };
  if (risks.length > MAX_RISKS) return { ok: false, raised: 0, reason: `at most ${MAX_RISKS} risks — keep the ones that matter most` };
  const onTask = new Set((db().prepare("SELECT id FROM evidence WHERE task_id = ?").all(audit.task_id) as any[]).map((e) => e.id));
  for (const [n, r] of risks.entries()) {
    if (!r.risk || typeof r.risk !== "string" || r.risk.trim().length < 10)
      return { ok: false, raised: 0, reason: `risk ${n + 1}: say what may be wrong, in a sentence — not a gesture` };
    if (!r.evidence || typeof r.evidence !== "string" || r.evidence.trim().length < 10)
      return { ok: false, raised: 0, reason: `risk ${n + 1}: EVIDENCE-MANDATORY — say what you looked at and what you saw. a risk without evidence is not a risk` };
    for (const id of r.evidenceIds || []) {
      if (!onTask.has(id)) return { ok: false, raised: 0, reason: `risk ${n + 1}: evidence id ${id} isn't one of the task's evidence ids — citations are real or refused` };
    }
  }
  for (const r of risks) {
    db().prepare("INSERT INTO audit_risks (id, audit_id, risk, evidence, evidence_ids, stance, created_at) VALUES (?,?,?,?,?, 'open', datetime('now'))").run(
      randomUUID(),
      auditId,
      r.risk.trim().slice(0, 500),
      r.evidence.trim().slice(0, 1000),
      JSON.stringify(r.evidenceIds || []),
    );
  }
  db().prepare("UPDATE audits SET status = 'challenged', challenged_at = datetime('now') WHERE id = ?").run(auditId);
  return { ok: true, raised: risks.length, reason: risks.length ? `${risks.length} risks raised — the owner gets one rebuttal` : "no risks raised — recorded as silence, NOT as a pass" };
}

// ———————————————————————————— rebuttal ————————————————————————————

export function rebut(
  auditId: string,
  answers: { riskId: string; stance: "disputed" | "accepted"; answer: string; evidence?: string }[],
): { ok: boolean; reason: string } {
  const audit = db().prepare("SELECT * FROM audits WHERE id = ?").get(auditId) as any;
  if (!audit) return { ok: false, reason: "no such audit" };
  if (audit.status !== "challenged") return { ok: false, reason: `audit is ${audit.status}, not awaiting rebuttal` };
  const risks = db().prepare("SELECT id FROM audit_risks WHERE audit_id = ?").all(auditId) as any[];
  const riskIds = new Set(risks.map((r) => r.id));
  for (const a of answers) {
    if (!riskIds.has(a.riskId)) return { ok: false, reason: `risk ${a.riskId} is not part of this audit` };
    if (!["disputed", "accepted"].includes(a.stance)) return { ok: false, reason: "stance is disputed or accepted" };
    if (a.stance === "disputed" && (!a.evidence || a.evidence.trim().length < 10))
      return { ok: false, reason: "disputing requires evidence — what shows the risk doesn't apply. disagreement without evidence is noise" };
  }
  for (const a of answers) {
    db().prepare("UPDATE audit_risks SET stance = ?, rebuttal = ?, rebuttal_evidence = ? WHERE id = ?").run(
      a.stance === "disputed" ? "disputed" : "accepted",
      (a.answer || "").slice(0, 500),
      (a.evidence || "").slice(0, 1000),
      a.riskId,
    );
  }
  db().prepare("UPDATE audits SET status = 'rebutted', rebutted_at = datetime('now') WHERE id = ?").run(auditId);
  return { ok: true, reason: "rebuttal recorded — the person decides what the risks mean. nothing here verifies or fails anything" };
}

// ———————————————————————————— the person's close ————————————————————————————

export function closeRisk(riskId: string, actor: string): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "only the person closes risks — adversarial truth is not self-service" };
  const risk = db().prepare("SELECT * FROM audit_risks WHERE id = ?").get(riskId) as any;
  if (!risk) return { ok: false, reason: "no such risk" };
  db().prepare("UPDATE audit_risks SET stance = 'closed', closed_by = 'person', closed_at = datetime('now') WHERE id = ?").run(riskId);
  return { ok: true, reason: "risk closed by the person" };
}

export interface AuditView {
  id: string;
  taskId: string;
  challenger: string;
  owner: string;
  status: string;
  risks: Risk[];
  unresolved: number;
  verdict: string;
}

export function auditView(auditId: string): AuditView | null {
  const audit = db().prepare("SELECT * FROM audits WHERE id = ?").get(auditId) as any;
  if (!audit) return null;
  const risks = (db().prepare("SELECT * FROM audit_risks WHERE audit_id = ?").all(auditId) as any[]).map((r) => ({
    id: r.id,
    auditId: r.audit_id,
    risk: r.risk,
    evidence: r.evidence,
    evidenceIds: JSON.parse(r.evidence_ids || "[]"),
    stance: r.stance,
    rebuttal: r.rebuttal,
    rebuttalEvidence: r.rebuttal_evidence,
    closedBy: r.closed_by,
  }));
  const unresolved = risks.filter((r) => r.stance !== "closed").length;
  // the verdict is honest about what an audit IS
  const verdict =
    audit.status === "challenged" && risks.length === 0
      ? "silence — the challenger found nothing. THIS IS NOT A PASS. only outcome checks verify"
      : unresolved > 0
        ? `${unresolved} unresolved risk(s) — listed until the person closes them`
        : "all risks closed by the person — and STILL only outcome checks verify";
  return { id: auditId, taskId: audit.task_id, challenger: audit.challenger, owner: audit.owner, status: audit.status, risks, unresolved, verdict };
}

export function taskAudits(taskId: string): AuditView[] {
  const rows = db().prepare("SELECT id FROM audits WHERE task_id = ? ORDER BY created_at DESC").all(taskId) as any[];
  return rows.map((r) => auditView(r.id)!).filter(Boolean);
}

// the prompt the challenger receives — adversarial by construction

// the person-facing surface: every unresolved risk on the floor, in one list.
// WAITING ON YOU includes adversarial findings — silence is never a pass,
// and an unanswered risk is never invisible
export function openRisks(): { riskId: string; auditId: string; taskId: string; taskTitle: string; risk: string; evidence: string; raisedBy: string; createdAt: string }[] {
  const d = factoryDb();
  return d.prepare(`
    SELECT r.id AS riskId, r.audit_id AS auditId, a.task_id AS taskId, t.title AS taskTitle,
           r.risk, r.evidence, a.challenger AS raisedBy, r.created_at AS createdAt
    FROM audit_risks r
    JOIN audits a ON a.id = r.audit_id
    JOIN tasks t ON t.id = a.task_id
    WHERE r.stance = 'open'
    ORDER BY r.created_at ASC
  `).all() as any[];
}

export function challengePrompt(task: { title: string; acceptance: string }, workProduct: string, evidenceList: { id: string; label: string }[]): string {
  const ev = evidenceList.map((e) => `- ${e.id}: ${e.label}`).join("\n") || "(no evidence attached)";
  return [
    `You are auditing a teammate's work. Your job is to find what may be WRONG — not to agree.`,
    ``,
    `task: "${task.title}"`,
    `acceptance: ${task.acceptance}`,
    ``,
    `the work product:`,
    workProduct.slice(0, 3000),
    ``,
    `evidence on the task:`,
    ev,
    ``,
    `Rules:`,
    `- list concrete risks only — what may actually be wrong`,
    `- every risk MUST say what you looked at and what you saw — a risk without evidence is refused`,
    `- cite evidence ids from the list when they apply`,
    `- agreement is not your job; an empty list means you genuinely found nothing, and it will be recorded as silence — NOT as a pass`,
    ``,
    `Reply with exactly:`,
    `RISK: <what may be wrong> | EVIDENCE: <what you looked at and saw> | IDS: <comma-separated evidence ids or none>`,
    `(one line per risk, at most ${MAX_RISKS}) — or exactly: NO RISKS FOUND`,
  ].join("\n");
}

// ———————————————————————————— orchestration ————————————————————————————
// kwant doctrine: high-impact or low-confidence work gets challenged on
// hand-in, automatically. the machinery decides WHEN to audit; the model
// only decides WHAT the risks are — and even then, evidence-mandatory.

import { currentLevel } from "./trust.ts";

export function parseChallengeReply(reply: string): { risk: string; evidence: string; evidenceIds?: string[] }[] | "none" | "malformed" {
  const text = reply.trim();
  if (/NO RISKS FOUND/i.test(text)) return "none";
  const risks: { risk: string; evidence: string; evidenceIds?: string[] }[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/RISK:\s*(.+?)\s*\|\s*EVIDENCE:\s*(.+?)(?:\s*\|\s*IDS:\s*(.+?))?\s*$/i);
    if (!m) continue;
    const ids = m[3] && !/none/i.test(m[3]) ? m[3].split(",").map((s) => s.trim()).filter(Boolean) : undefined;
    risks.push({ risk: m[1].trim(), evidence: m[2].trim(), evidenceIds: ids });
  }
  if (!risks.length) return "malformed";
  return risks.slice(0, MAX_RISKS);
}

export interface AutoAuditResult {
  audited: boolean;
  reason: string;
  auditId?: string;
  risksRaised?: number;
}

// should this task be audited? low-confidence owners and high priorities earn
// scrutiny — trust measurement deciding where adversarial attention goes
export function shouldAudit(taskId: string): { audit: boolean; reason: string } {
  const task = getTask(taskId);
  if (!task || !task.owner) return { audit: false, reason: "no owner — nothing to audit" };
  const level = currentLevel(task.owner, task.task_class);
  if (level === "observe") return { audit: true, reason: `owner ${task.owner} is observe-tier in ${task.task_class} — low-confidence work earns adversarial review` };
  if ((task.priority ?? 1) >= 3) return { audit: true, reason: `priority ${task.priority} — high-impact work earns adversarial review` };
  return { audit: false, reason: `${task.owner} is ${level} in ${task.task_class}, priority ${task.priority ?? 1} — measured trust, no audit needed` };
}

// the full orchestration: open, challenge with the model, raise what parses.
// the challenger identity is never the owner — the floor rotates challengers
export async function autoAudit(taskId: string, challengerId: string, execute: (prompt: string) => Promise<string>): Promise<AutoAuditResult> {
  const verdict = shouldAudit(taskId);
  if (!verdict.audit) return { audited: false, reason: verdict.reason };
  const opened = openAudit(taskId, challengerId);
  if (!opened.ok) return { audited: false, reason: opened.reason };
  const task = getTask(taskId)!;
  const evidenceRows = factoryDb().prepare("SELECT id, label FROM evidence WHERE task_id = ?").all(taskId) as any[];
  const workReport = evidenceRows.find((e) => e.label.includes("work report"));
  const excerptRow = factoryDb().prepare("SELECT excerpt FROM evidence WHERE task_id = ? AND label LIKE '%work report%' ORDER BY created_at DESC LIMIT 1").get(taskId) as any;
  const prompt = challengePrompt(
    { title: task.title, acceptance: task.acceptance },
    excerptRow?.excerpt || "(no work report attached)",
    evidenceRows.map((e) => ({ id: e.id, label: e.label })),
  );
  let reply: string;
  try {
    reply = await execute(prompt);
  } catch (e) {
    return { audited: true, auditId: opened.auditId, reason: `challenger inference failed honestly: ${String((e as Error).message).slice(0, 100)} — the audit stays open for a retry` };
  }
  const parsed = parseChallengeReply(reply);
  if (parsed === "malformed") {
    return { audited: true, auditId: opened.auditId, reason: "challenge reply malformed — recorded as no valid challenge, NOT as a pass" };
  }
  const risks = parsed === "none" ? [] : parsed;
  const raised = raiseRisks(opened.auditId!, risks);
  return {
    audited: true,
    auditId: opened.auditId,
    risksRaised: raised.raised,
    reason: `${verdict.reason}. ${raised.reason}`,
  };
}
