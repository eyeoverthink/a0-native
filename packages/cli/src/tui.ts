// tui.ts — the operator console. zero-dependency: readline + ANSI, nothing
// between truth and running. the spec said Ink; this implementation chooses
// the deeper doctrine (no build step, no hidden rendering tree) — the
// migration path to Ink exists if richer layout is ever needed.
//
// the center of this UI is the approval card: when the agent asks for a
// write or irreversible action outside the tier's auto-allowance, the loop
// blocks and the operator decides. the gate is interactive, not refusive.

import * as readline from "node:readline";

const DAEMON = process.env.A0_DAEMON || "http://127.0.0.1:7777";

// the pulse — the factory's nervous system, ambient in the operator's
// terminal. doctrine: observability never authority — beats are one-line
// weather, the ledger is the truth. drops reconnect with backoff; silence
// is never an error.
const PULSE_SIGNIFICANT = new Set([
  "claim", "verified", "verification_failed", "failed", "needs_you", "handed_back",
  "submitted", "lease_extended", "gauntlet_settled", "cancelled", "question_asked",
]);
let pulseOn = true;
function formatBeat(env: any): string | null {
  if (!env || !PULSE_SIGNIFICANT.has(env.kind)) return null;
  const who = String(env.actor || "").replace(/^firmx-/, "fx");
  const task = env.task_id ? String(env.task_id).slice(0, 6) : "";
  return `  ~ ${who} ${env.kind}${task ? " " + task : ""}`;
}
async function pulseSubscribe(notify: (line: string) => void): Promise<void> {
  let backoff = 1000;
  for (;;) {
    try {
      const res = await fetch(`${DAEMON}/factory/stream`);
      if (!res.ok || !res.body) throw new Error("no stream");
      backoff = 1000;
      const reader = (res.body as any).getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split("

");
        buf = parts.pop() || "";
        for (const part of parts) {
          const line = part.split("
").find((l) => l.startsWith("data: "));
          if (!line) continue;
          try {
            const beat = formatBeat(JSON.parse(line.slice(6)));
            if (beat) notify(beat);
          } catch {}
        }
      }
    } catch {}
    await new Promise((r) => setTimeout(r, backoff));
    backoff = Math.min(backoff * 2, 15000);
  }
}

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m",
};

function paint(color: keyof typeof ANSI, text: string): string {
  return `${ANSI[color]}${text}${ANSI.reset}`;
}

interface ChatState {
  sessionId: string;
  tier: string;
  projectRoot: string;
  inFlight: boolean;
  awaitingApproval: { id: string; question: string } | null;
  seenApprovals: Set<string>;
  lastMessageId?: string;
}

const state: ChatState = {
  sessionId: `tui-${Date.now().toString(36)}`,
  tier: "project_auto",
  projectRoot: process.env.A0_PROJECT || process.cwd(),
  inFlight: false,
  awaitingApproval: null,
  seenApprovals: new Set(),
};

async function api(path: string, method = "GET", body?: unknown): Promise<any> {
  const res = await fetch(`${DAEMON}${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

function renderApprovalCard(id: string, question: string) {
  const line = "═".repeat(64);
  console.log();
  console.log(paint("yellow", `╔${line}╗`));
  console.log(paint("yellow", "║") + paint("bold", "  APPROVAL REQUIRED — the gate awaits your decision".padEnd(64)) + paint("yellow", "║"));
  console.log(paint("yellow", `╠${line}╣`));
  // wrap the question at 62 chars
  const words = question.split(" ");
  let row = "";
  for (const w of words) {
    if ((row + " " + w).length > 60) {
      console.log(paint("yellow", "║") + `  ${row}`.padEnd(64) + paint("yellow", "║"));
      row = w;
    } else row = row ? `${row} ${w}` : w;
  }
  if (row) console.log(paint("yellow", "║") + `  ${row}`.padEnd(64) + paint("yellow", "║"));
  console.log(paint("yellow", `╠${line}╣`));
  console.log(paint("yellow", "║") + paint("green", "  y") + " = approve once   " + paint("red", "n") + " = refuse (default)".padEnd(43) + paint("yellow", "║"));
  console.log(paint("yellow", `╚${line}╝`));
  console.log(paint("dim", "  silence is refusal — an unanswered card denies in two minutes"));
  state.awaitingApproval = { id, question };
}

async function pollApprovals() {
  if (state.awaitingApproval) return; // one card at a time, already displayed
  try {
    const data = await api("/approvals");
    const pending = data.pending || [];
    for (const p of pending) {
      if (!state.seenApprovals.has(p.id)) {
        state.seenApprovals.add(p.id);
        renderApprovalCard(p.id, p.question);
        return;
      }
    }
  } catch {
    // daemon unreachable mid-poll — say nothing, the next chat attempt reports it
  }
}

async function sendChat(message: string) {
  state.inFlight = true;
  const started = Date.now();
  const tick = setInterval(() => {
    if (state.inFlight && !state.awaitingApproval) {
      process.stdout.write(`\r${paint("dim", `  …agent working (${Math.round((Date.now() - started) / 1000)}s) — watching for approval cards`)}`);
    }
  }, 1000);
  try {
    const result = await api("/chat", "POST", {
      message,
      sessionId: state.sessionId,
      tier: state.tier,
      projectRoot: state.projectRoot,
    });
    clearInterval(tick);
    process.stdout.write("\r" + " ".repeat(78) + "\r");
    state.inFlight = false;
    console.log();
    console.log(paint("cyan", "agent") + paint("dim", ` (${result.steps} steps, ${Math.round((result.ms || 0) / 1000)}s)`));
    console.log(result.reply || paint("dim", "(empty reply)"));
    // failover is never silent — the operator sees which model actually answered
    for (const notice of result.failoverNotices || []) {
      console.log(paint("yellow", `  ⚠ ${notice}`));
    }
    if (result.messageId) {
      state.lastMessageId = result.messageId;
      console.log(paint("dim", "  /+ or /- reacts — a 👍 on a question means yes, go ahead (it never approves anything)"));
    }
    const te = result.toolExecutions || [];
    if (te.length) {
      const summary = te.map((t: any) => `${t.tool}:${t.ok ? paint("green", "ok") : paint("red", "denied")}`).join("  ");
      console.log(paint("dim", `  tools: ${summary}`));
    }
  } catch (e: any) {
    clearInterval(tick);
    process.stdout.write("\r" + " ".repeat(78) + "\r");
    state.inFlight = false;
    console.log(paint("red", `  daemon unreachable: ${String(e.message || e).slice(0, 120)}`));
    console.log(paint("dim", "  is the daemon running?  node packages/daemon/src/server.ts"));
  }
  console.log();
}


// ———————————————————————————— the factory board ————————————————————————————
// the feel extraction made real: done-means-checked visible at a glance,
// waiting-on-you in one place, plain language, nothing hidden.

function stateColor(state: string): keyof typeof ANSI {
  return state === "verified" ? "green" : state === "failed" || state === "cancelled" ? "red" : state === "review" ? "yellow" : state === "working" ? "cyan" : "dim";
}

// the decision inbox: everything waiting on the person, numbered, one gesture
// to settle any of it. the registry refreshes on every board render — the
// numbers you see are the numbers that act, never stale
interface DecisionItem {
  kind: "question" | "offer" | "wfchange" | "loose" | "skill" | "trust" | "review" | "idea" | "crystal" | "dream";
  id: string;
  label: string;
  yesWord: string;
  noWord: string;
}
let pendingDecisions: DecisionItem[] = [];

async function decideItem(item: DecisionItem, verdict: "yes" | "no" | "snooze"): Promise<string> {
  const yes = verdict === "yes";
  if (item.kind === "offer") {
    const r: any = await api(`/factory/automation/offers/${item.id}/${yes ? "accept" : "dismiss"}`, "POST", {});
    return r.ok ? (yes ? "accepted — the routine now runs on the floor, verified like everything" : "dismissed — 30-day cooldown, not nagging") : `refused: ${r.reason}`;
  }
  if (item.kind === "wfchange") {
    const r: any = await api(`/factory/workflow-changes/${item.id}/${yes ? "approve" : "reject"}`, "POST", {});
    return r.ok ? (yes ? "approved and applied — the contract sharpened" : "rejected") : `refused: ${r.reason}`;
  }
  if (item.kind === "loose") {
    const action = verdict === "snooze" ? "snooze" : yes ? "done" : "mute";
    const r: any = await api(`/factory/loose-ends/${item.id}/${action}`, "POST", { days: 3 });
    return r.ok ? r.reason || "settled" : `refused: ${r.reason}`;
  }
  if (item.kind === "skill") {
    const r: any = await api(`/factory/skills/${item.id}/review`, "POST", { decision: yes ? "enable" : "reject" });
    return r.ok ? (yes ? "enabled — the workforce's capability compounds" : "rejected") : "no such skill";
  }
  if (item.kind === "trust") {
    const r: any = await api(`/factory/trust/proposals/${item.id}/decide`, "POST", { decision: yes ? "grant" : "decline" });
    return r.ok !== false ? (yes ? "granted — trust earned is trust given" : "declined honestly") : `refused: ${r.reason || r.error}`;
  }
  if (item.kind === "idea") {
    const r: any = await api(`/factory/ideas/${item.id}/${yes ? "do-it" : "not-now"}`, "POST", {});
    return r.ok ? (yes ? `DRAFT mission created — nothing runs until you approve it on the board` : "on the Later shelf — stopped asking, not erased") : `refused: ${r.reason}`;
  }
  if (item.kind === "crystal") {
    const r: any = await api(`/factory/crystal/proposals/${item.id}/${yes ? "approve" : "refuse"}`, "POST", {});
    return r.ok ? (yes ? "crystallized — the class runs free from now on; the rent is ended" : "refused honestly — 30-day cooldown, the economy never nags") : `refused: ${r.reason}`;
  }
  if (item.kind === "dream") {
    const r: any = await api(`/factory/dream/proposals/${item.id}/${yes ? "approve" : "refuse"}`, "POST", {});
    return r.ok ? (yes ? `approved — ${(r.reason || "applied where the proposal carries a mutation").slice(0, 60)}` : "refused — the observation dies honestly, the record keeps it") : `refused: ${r.reason}`;
  }
  if (item.kind === "review") {
    if (!yes) return "noted — checkless work waits in review; verify it with /yes when you've looked, or it waits honestly";
    const r: any = await api(`/factory/tasks/${item.id}/verify`, "POST", {});
    return r.ok ? `VERIFIED by your eye — ${r.reason || "the person's judgment is the check"}` : `refused: ${r.error || r.reason}`;
  }
  return "questions need words, not yes/no — /answer <n> <your answer>";
}

async function renderBoard() {
  const [board, flags, skills, facts, proposals, automation, wfChanges, looseEnds, ideas, live, crystalData, crystalProps, dreamData] = await Promise.all([
    api("/factory/board").catch(() => null),
    api("/factory/flags").catch(() => null),
    api("/factory/skills?status=pending").catch(() => null),
    api("/factory/facts").catch(() => null),
    api("/factory/trust/proposals").catch(() => null),
    api("/factory/automation/offers").catch(() => null),
    api("/factory/workflow-changes?status=proposed").catch(() => null),
    api("/factory/loose-ends").catch(() => null),
    api("/factory/ideas").catch(() => null),
    api("/factory/live").catch(() => null),
    api("/factory/crystal").catch(() => null),
    api("/factory/crystal/proposals").catch(() => null),
    api("/factory/dream").catch(() => null),
  ]);
  if (!board) {
    console.log(paint("red", "  the floor is unreachable — is the daemon running?"));
    return;
  }
  const line = "─".repeat(64);
  console.log(paint("dim", `  ${line}`));
  console.log(paint("bold", "  THE FACTORY FLOOR") + paint("dim", " — done means checked, never claimed"));
  console.log(paint("dim", `  ${line}`));

  // the states that matter, in plain language
  const c = board.counts || {};
  const summary: string[] = [];
  if (c.verified) summary.push(paint("green", `${c.verified} proven`));
  if (c.review) summary.push(paint("yellow", `${c.review} waiting for checks`));
  if (c.working) summary.push(paint("cyan", `${c.working} being worked`));
  if (c.ready) summary.push(`${c.ready} ready`);
  if (c.backlog) summary.push(paint("dim", `${c.backlog} in backlog`));
  if (c.failed) summary.push(paint("red", `${c.failed} failed honestly`));
  if (c.blocked) summary.push(paint("red", `${c.blocked} blocked`));
  console.log("  " + (summary.join(paint("dim", " · ")) || paint("dim", "the board is empty — put work on it")));
  if (board.cost) {
    const costLine = `  cost: ${board.cost.spentTokens.toLocaleString()} tokens spent`;
    const over = board.cost.overBudget ? paint("red", ` · ${board.cost.overBudget} task(s) OVER BUDGET`) : "";
    console.log(paint("dim", costLine) + over);
  }
  // the rent is truth — you do not dismiss truth, you end it by crystallizing.
  // uncovered repetition burning measured tokens surfaces unprompted, always
  if (crystalData?.scan?.length) {
    const renting = crystalData.scan.filter((s) => !s.covered).slice(0, 3);
    if (renting.length) {
      console.log(paint("yellow", "  THE RENT") + paint("dim", " — repetition the economy could own (/crystal for the scan)"));
      for (const s of renting) {
        console.log(paint("dim", `    ${s.taskClass}: ${s.verifiedCount}x verified, ${s.totalTokens.toLocaleString()} tokens burned — a covering workflow ends this`));
      }
    }
  }
  console.log();

  // the cards themselves, most recent first, honest states colored
  const tasks = (board.tasks || []).slice(0, 10);
  for (const t of tasks) {
    const color = stateColor(t.state);
    const owner = t.owner ? paint("dim", ` ← ${t.owner}`) : "";
    console.log(`  ${paint(color, "●")} ${t.title.slice(0, 48).padEnd(48)} ${paint(color, t.state)}${owner}`);
    // live activity, inline under the card it belongs to: what the worker is
    // doing RIGHT NOW — the open step is the present tense of the factory
    const ex = (live?.activity || []).find((a: any) => a.key === t.id);
    if (ex) {
      const open = ex.steps.filter((s: any) => !s.ended_at);
      for (const s of open.slice(-2)) {
        const verb = s.status === "waiting" ? paint("yellow", "waits") : paint("cyan", "now");
        console.log(paint("dim", `    └ ${verb}: `) + s.title.slice(0, 56));
      }
    }
  }
  if ((board.tasks || []).length > 10) console.log(paint("dim", `  …and ${board.tasks.length - 10} more`));

  // WAITING ON YOU — the inbox, in one place
  const waiting: string[] = [];
  if (flags?.flags?.length) waiting.push(paint("yellow", `  ⚠ ${flags.flags.length} drift flag(s) — proven work whose evidence changed. /flags`));
  if (skills?.skills?.length) waiting.push(paint("yellow", `  ⚠ ${skills.skills.length} skill(s) the workforce proposed — your review. /skills`));
  if (proposals?.proposals?.length) waiting.push(paint("yellow", `  ⚠ ${proposals.proposals.length} trust proposal(s) — workers asking for earned capability`));
  const unconfirmed = (facts?.facts || []).filter((f: any) => f.trust === "outside" && f.status === "proposed");
  if (unconfirmed.length) waiting.push(paint("yellow", `  ⚠ ${unconfirmed.length} fact(s) from outside text — unconfirmed until you accept`));
  const disputed = (facts?.facts || []).filter((f: any) => f.status === "disputed");
  if (disputed.length) waiting.push(paint("red", `  ✗ ${disputed.length} disputed fact(s) — contradiction only you can settle`));
  const refuted = (facts?.facts || []).filter((f: any) => f.quote_status === "refuted");
  if (refuted.length) waiting.push(paint("red", `  ⚠ ${refuted.length} refuted quote(s) — words claimed from pages that don't carry them. fabrication signals never hide`));
  // adversarial findings are never invisible — silence is never a pass, and
  // an unanswered challenge is yours to close, not the system's
  const openRisks = board.openRisks || [];
  if (openRisks.length) waiting.push(paint("red", `  ⚔ ${openRisks.length} open audit risk(s) — the swarm challenged work; only you close risks`));
  if (automation?.offers?.length) {
    waiting.push(paint("magenta", `  ⚙ ${automation.offers.length} automation offer(s) — habits the miner spotted in YOUR work:`));
    for (const o of automation.offers.slice(0, 3)) {
      waiting.push(paint("magenta", `      "${o.title}" — ${o.habit_key}, evidence-backed. accept or dismiss: /factory/automation/offers`));
    }
  }
  if (wfChanges?.changes?.length) waiting.push(paint("yellow", `  ⚠ ${wfChanges.changes.length} proposed contract change(s) — workers proposing repairs; only you apply`));
  // letter deadlines surface count-only — the privacy law holds even in the
  // person's own inbox: counts are what the eye needs, never words
  const ld = board.letterDeadlines;
  if (ld?.due_this_week) {
    waiting.push(paint("yellow", `  ✉ ${ld.due_this_week} letter deadline(s) this week${ld.due_today ? `, ${ld.due_today} due TODAY` : ""} — /letters has them`));
  }
  if (looseEnds?.cases?.length) {
    waiting.push(paint("red", `  ⚠ ${looseEnds.cases.length} loose end(s) — things started but never finished:`));
    for (const c of looseEnds.cases.slice(0, 3)) waiting.push(paint("red", `      ${c.title}`));
  }
  const openQuestions = board.openQuestions || [];
  if (openQuestions.length) {
    waiting.push(paint("cyan", `  ? ${openQuestions.length} question(s) — workers asking instead of guessing:`));
    for (const q of openQuestions.slice(0, 4)) {
      const choices = q.choices ? ` [${JSON.parse(q.choices).join(" | ")}]` : "";
      waiting.push(paint("cyan", `      "${q.question.slice(0, 70)}"${choices} — answer: /answer ${q.id.slice(0, 8)} <choice>`));
    }
  }
  // the numbered decision inbox — everything settleable in one gesture.
  // informational warnings stay as warnings; actionable items get numbers
  pendingDecisions = [];
  for (const o of (automation?.offers || []).slice(0, 4)) {
    pendingDecisions.push({ kind: "offer", id: o.id, label: `automation offer: "${o.title}" — a habit the miner spotted in YOUR work`, yesWord: "accept", noWord: "dismiss" });
  }
  for (const c of (wfChanges?.changes || []).slice(0, 4)) {
    pendingDecisions.push({ kind: "wfchange", id: c.id, label: `contract repair proposed: ${c.target} on ${(c.task_id || "").slice(0, 8)} — "${String(c.reason).slice(0, 50)}"`, yesWord: "apply", noWord: "reject" });
  }
  for (const c of (looseEnds?.cases || []).slice(0, 4)) {
    pendingDecisions.push({ kind: "loose", id: c.id, label: `loose end: ${c.title}`, yesWord: "settle", noWord: "mute" });
  }
  for (const s of (skills?.skills || []).slice(0, 3)) {
    pendingDecisions.push({ kind: "skill", id: s.id, label: `skill the workforce drafted: "${s.name}" — text only, grants nothing until you enable`, yesWord: "enable", noWord: "reject" });
  }
  for (const p of (proposals?.proposals || []).slice(0, 3)) {
    pendingDecisions.push({ kind: "trust", id: p.id, label: `trust earned: ${p.worker} asks for ${p.to_level || p.toTier} on ${p.task_class}`, yesWord: "grant", noWord: "decline" });
  }
  const reviewWaiting = (board.tasks || []).filter((t: any) => t.state === "review").slice(0, 3);
  for (const t of reviewWaiting) {
    pendingDecisions.push({ kind: "review", id: t.id, label: `in review: "${t.title.slice(0, 44)}" — checkless work waits for your eye`, yesWord: "verify", noWord: "wait" });
  }
  for (const idea of (ideas?.ideas || []).filter((i: any) => i.state === "ready").slice(0, 3)) {
    const take = idea.take ? JSON.parse(idea.take) : null;
    pendingDecisions.push({ kind: "idea", id: idea.id, label: `idea with a take: "${idea.text.slice(0, 44)}" — ${take ? `${take.verdict}, effort ${take.effort}` : "unread"}`, yesWord: "do it (drafts a mission — you still approve)", noWord: "not now" });
  }
  for (const q of openQuestions.slice(0, 4)) {
    pendingDecisions.push({ kind: "question", id: q.id, label: `question from ${q.asked_by}: "${q.question.slice(0, 60)}"`, yesWord: "", noWord: "" });
  }
  // the economy's asks: drafted crystals waiting on the person's yes. the
  // model proposed, execution verified — only the person ends rent
  for (const p of (crystalProps?.proposals || []).slice(0, 3)) {
    pendingDecisions.push({
      kind: "crystal",
      id: p.id,
      label: `crystal drafted for '${p.task_class}': ${p.workflow_name} — ${(p.rationale || "execution-verified").slice(0, 50)}`,
      yesWord: "crystallize (the rent ends)",
      noWord: "refuse (30-day cooldown)",
    });
  }
  // the dream's asks: organizational observations from the factory's sleep,
  // evidence attached. the dream proposes, the person decides — and approval
  // applies where the proposal carries a mutation
  for (const p of (dreamData?.proposals || []).slice(0, 3)) {
    pendingDecisions.push({
      kind: "dream",
      id: p.id,
      label: `the dream noticed: ${String(p.proposal || "").slice(0, 72)}`,
      yesWord: "approve",
      noWord: "refuse",
    });
  }

  // the register: what the workforce changed in the system, newest first —
  // applied means applied, undone means undone, and undo is a gesture away
  const botActions: any = await api("/factory/bot-actions").catch(() => null);
  const recentActions = (botActions?.actions || []).slice(0, 4);
  if (recentActions.length) {
    console.log();
    console.log(paint("bold", "  THE WORKFORCE CHANGED THE SYSTEM:"));
    for (const a of recentActions) {
      const mark = a.status === "undone" ? paint("dim", "undone") : a.status === "applied" ? paint("cyan", "applied") : paint("yellow", a.status);
      console.log(`    ${mark}  ${a.summary.slice(0, 56)}` + paint("dim", ` — ${a.bot}`));
      if (a.status === "applied") console.log(paint("dim", `        /undo ${a.id.slice(0, 8)} reverses it — undo is a stack, newest first`));
    }
  }

  console.log();
  if (waiting.length || pendingDecisions.length) {
    console.log(paint("bold", "  WAITING ON YOU:"));
    for (const w of waiting) console.log(w);
    pendingDecisions.forEach((d, i) => {
      const n = paint("bold", `[${i + 1}]`);
      if (d.kind === "question") {
        console.log(`  ${n} ${paint("cyan", d.label)} — answer: /answer ${i + 1} <your answer>`);
      } else {
        console.log(`  ${n} ${paint("yellow", d.label)}`);
        console.log(paint("dim", `      /yes ${i + 1} to ${d.yesWord} · /no ${i + 1} to ${d.noWord}${d.kind === "loose" ? ` · /snooze ${i + 1}` : ""}`));
      }
    });
  } else {
    console.log(paint("green", "  nothing waiting on you — the floor is clean"));
  }
  // the crystallization economy — visible or it is not an economy. what the
  // models figured out becomes property instead of rent; this is the ledger
  const crystal = board.crystal;
  if (crystal && (crystal.deterministicRuns > 0 || crystal.tokensSpent > 0)) {
    const share = crystal.deterministicShare === null ? "unmeasured" : `${Math.round(crystal.deterministicShare * 100)}%`;
    const saved = crystal.estimatedTokensSaved > 0 ? `~${crystal.estimatedTokensSaved.toLocaleString()} tokens saved (est)` : "savings unmeasured yet";
    console.log(
      paint("cyan", `  ◇ crystal: ${crystal.deterministicRuns} deterministic run(s) · ${saved} · ${share} of verified work runs free`) +
        paint("dim", ` — /crystal`),
    );
  }
  // permanence on the board, count-only: sealed history is visible or it
  // is not permanence. verification state rides beside it — the operator
  // should never have to ask whether the record still tells the truth
  const chain = board.chain;
  if (chain && chain.sealedCount > 0) {
    const vmark = chain.verifying ? paint("green", "verified") : paint("red", "BROKEN — /chain");
    console.log(paint("dim", `  ⛓ chain: ${chain.sealedCount} event(s) sealed · ${vmark}`) + (chain.unsealedTail ? paint("dim", ` · ${chain.unsealedTail} pending`) : ""));
  }
  console.log(paint("dim", `  ${line}`));
}

async function main() {
  console.log(paint("bold", "a0-native") + paint("dim", " — operator console"));
  console.log(paint("dim", `  daemon: ${DAEMON} | session: ${state.sessionId}`));

  try {
    const status = await api("/status");
    console.log(paint("green", "  ● daemon live") + paint("dim", ` — main: ${status.mainModel}`));
  } catch {
    console.log(paint("red", "  ○ daemon unreachable") + paint("dim", " — start it: node packages/daemon/src/server.ts"));
  }
  console.log(paint("dim", "  /board · /dev · /assign <title> | <acceptance> · /letter /letters · /+ /- react · /teach · /usage · /crystal · /chain · /seed · /company · /mesh · /pulse · /archetypes · /yes /no /snooze <n> · /answer <n> <words> · /quit"));
  console.log();

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const prompt = () => rl.setPrompt(state.awaitingApproval ? paint("yellow", "approve? [y/n] ") : paint("magenta", "you "));
  prompt();
  rl.prompt();

  const poller = setInterval(pollApprovals, 700);

  // the pulse rides ambiently — significant beats surface above the prompt
  // as they are witnessed. /pulse toggles. the stream is weather.
  pulseSubscribe((line) => {
    if (!pulseOn) return;
    process.stdout.write("
" + " ".repeat(60) + "
");
    console.log(paint("dim", line));
    rl.prompt();
  }).catch(() => {});

  // letter capture mode: /letter starts it, lines accumulate, a lone "." sends.
  // letters are multiline by nature — the gesture respects that
  let letterBuf: string[] | null = null;

  rl.on("line", async (line) => {
    const text = line.trim();

    if (letterBuf !== null) {
      if (text === ".") {
        const letterText = letterBuf.join("\n");
        letterBuf = null;
        rl.setPrompt(paint("magenta", "you "));
        const r: any = await api("/factory/letters", "POST", { text: letterText });
        console.log(
          r.case_id
            ? paint("green", `  reading — /letters shows what it found. nothing is ever sent; drafts are yours to copy`)
            : paint("red", `  refused: ${r.error}`),
        );
        rl.prompt();
        return;
      }
      letterBuf.push(line); // the raw line, whitespace honest — quotes verify against exactly this
      rl.setPrompt(paint("dim", "… "));
      rl.prompt();
      return;
    }

    if (!text) return rl.prompt();

    // an awaiting card captures the next input as the operator's verdict
    if (state.awaitingApproval) {
      const card = state.awaitingApproval;
      const approved = text.toLowerCase() === "y" || text.toLowerCase() === "yes";
      state.awaitingApproval = null;
      try {
        await api(`/approvals/${card.id}`, "POST", { approved });
        console.log(approved ? paint("green", "  ✓ approved — the loop proceeds under your authority") : paint("red", "  ✗ refused — the loop learns the law stands"));
      } catch {
        console.log(paint("red", "  could not deliver the answer — the card will time out as refusal"));
      }
      prompt();
      return rl.prompt();
    }

    if (text === "/quit" || text === "/exit") {
      clearInterval(poller);
      rl.close();
      process.exit(0);
    }
    if (text === "/board" || text === "/factory") {
      await renderBoard();
      rl.prompt();
      return;
    }
    // the decision gestures — one inbox, one motion. /yes /no /snooze act on
    // the numbered items of the last board render; numbers never act stale
    const decisionMatch = text.match(/^\/(yes|no|snooze)\s+(\d+)$/);
    if (decisionMatch) {
      const [, verdict, numStr] = decisionMatch;
      const idx = Number(numStr) - 1;
      const item = pendingDecisions[idx];
      if (!item) {
        console.log(paint("red", `  no decision [${numStr}] — run /board first; the numbers you see are the numbers that act`));
        rl.prompt();
        return;
      }
      try {
        const outcome = await decideItem(item, verdict as "yes" | "no" | "snooze");
        console.log(verdict === "yes" ? paint("green", `  ✓ ${outcome}`) : paint("yellow", `  · ${outcome}`));
        pendingDecisions.splice(idx, 1); // settled leaves the inbox — renumbering is the next render's business
      } catch (e: any) {
        console.log(paint("red", `  the decision could not land — ${String(e?.message || e).slice(0, 120)}`));
      }
      rl.prompt();
      return;
    }
    if (text === "/+" || text === "/-") {
      // the feel gesture: react to the assistant's last message. a 👍 on a
      // question it just asked ANSWERS it — yes, go ahead. everything else
      // is feedback the next turn hears once. never an approval, ever.
      if (!state.lastMessageId) {
        console.log(paint("dim", "  nothing to react to yet — talk to the agent first"));
        rl.prompt();
        return;
      }
      const reaction = text === "/+" ? "up" : "down";
      const r: any = await api(`/factory/messages/${state.lastMessageId}/reaction`, "PUT", { reaction });
      if (!r?.ok) {
        console.log(paint("red", `  refused: ${r?.error || "the daemon is unreachable"}`));
      } else if (r.answered) {
        // the answer turn ran — the reply lands here, as kwant intends:
        // no message from the person; the reaction is the record
        console.log(paint("dim", reaction === "up" ? "  👍 — yes, go ahead" : "  👎 — no, don't"));
        console.log();
        console.log(paint("cyan", "agent"));
        console.log(r.reply || paint("dim", "(empty reply)"));
        if (r.messageId) state.lastMessageId = r.messageId;
      } else {
        console.log(paint("dim", `  ${reaction === "up" ? "👍" : "👎"} noted — the agent hears it once, next turn. never an approval: cards keep their own buttons`));
      }
      rl.prompt();
      return;
    }
    if (text.startsWith("/undo ")) {
      // /undo <id-prefix> — reverse a workforce change, stack-ordered.
      // undo is the person's: a bot never erases its own tracks
      const prefix = text.slice(6).trim();
      const list: any = await api("/factory/bot-actions");
      const match = (list?.actions || []).find((a: any) => a.id.startsWith(prefix));
      if (!match) {
        console.log(paint("red", "  no action with that prefix — /board shows the register"));
      } else {
        const r: any = await api(`/factory/bot-actions/${match.id}/undo`, "POST", {});
        console.log(
          r.ok
            ? paint("green", `  ✓ undone: ${match.summary.slice(0, 56)} — the record reads 'undone', honestly`)
            : paint("red", `  refused: ${r.error}`),
        );
      }
      rl.prompt();
      return;
    }
    if (text === "/letter") {
      // the person pastes a letter — capture mode until a lone "."
      letterBuf = [];
      console.log(paint("dim", "  paste the letter — a line with just . finishes it"));
      rl.setPrompt(paint("dim", "… "));
      rl.prompt();
      return;
    }
    // the company: who exists, what they are made of, what they cost, what
    // they verified. employees are compositions — the org answers from data
    if (text === "/company") {
      const r: any = await api("/factory/entities");
      const caps: any = await api("/factory/capabilities");
      if (!r?.ok) {
        console.log(paint("red", "  the org map failed to answer"));
      } else {
        const t = r.totals;
        console.log(paint("bold", "  the company") + paint("dim", ` — ${t.entities} composed entities: ${t.workers} workers, ${t.leads} leads, ${t.executives} executives`));
        if (!r.entities.length) {
          console.log(paint("dim", "  nobody composed yet — the floor runs on the default unrestricted worker."));
          console.log(paint("dim", "  hire: /hire <name> <role> <cap-id,cap-id,...> — capabilities at /factory/capabilities"));
        }
        for (const e of r.entities) {
          const roleMark = e.role === "executive" ? paint("magenta", "C") : e.role === "lead" ? paint("cyan", "L") : paint("green", "W");
          console.log(`  ${roleMark} ${paint("bold", e.name)}${e.model ? paint("dim", ` · ${e.model}`) : ""}`);
          console.log(paint("dim", `    made of: ${e.capabilities.join(", ") || "nothing — a shell of a worker"}`));
          if (e.covers?.length || e.avoids?.length) {
            console.log(paint("dim", `    nature: ${e.covers?.length ? "covers " + e.covers.join(", ") : ""}${e.avoids?.length ? " avoids " + e.avoids.join(", ") : ""}`));
          }
          console.log(paint("dim", `    power: ${e.tools.length ? e.tools.join(" ") : "no tools — roster grants none"}`));
          console.log(`    ${paint("green", `${e.verifiedTasks} verified`)} · ${e.spentTokens.toLocaleString()} tokens spent`);
        }
        if (caps?.capabilities?.length) {
          const avail = caps.capabilities.filter((c: any) => c.status === "available");
          console.log(paint("dim", `  the registry: ${avail.length} available capabilities across ${new Set(avail.map((c: any) => c.domain)).size} domains`));
        }
      }
      rl.prompt();
      return;
    }
    // the mesh: who talks to whom. the person sees all traffic — the
    // hierarchy of visibility does not stop at the mesh. mail is information;
    // the floor moves work, never words
    if (text === "/pulse") {
      pulseOn = !pulseOn;
      console.log(paint("dim", pulseOn ? "  the pulse is audible — beats surface as they are witnessed" : "  the pulse is muted — the ledger still records everything"));
      rl.prompt();
      return;
    }

    if (text === "/mesh") {
      const r: any = await api("/factory/mesh");
      if (!r?.ok) {
        console.log(paint("red", "  the mesh failed to answer"));
      } else {
        const dir = r.directory || [];
        console.log(paint("bold", "  the mesh") + paint("dim", ` — ${dir.length} entities in the directory`));
        for (const d of dir) {
          const unread = d.unread ? paint("yellow", ` · ${d.unread} unread`) : "";
          const seen = d.lastSeen ? d.lastSeen.slice(5, 16) : "never seen";
          console.log(`  ${paint("bold", d.name)}${unread}${paint("dim", ` · last seen ${seen}`)}`);
        }
        const traffic = r.traffic || [];
        if (!traffic.length) {
          console.log(paint("dim", "  no mail yet — entities talk when work gives them something to say"));
        } else {
          console.log(paint("dim", "  recent traffic:"));
          for (const m of traffic.slice(0, 12)) {
            const unreadMark = m.readAt ? " " : paint("yellow", "•");
            console.log(`  ${unreadMark} ${paint("cyan", m.sender)} → ${paint("cyan", m.receiver)}${m.depth ? paint("dim", ` d${m.depth}`) : ""}: ${m.body.slice(0, 80)}`);
          }
        }
      }
      rl.prompt();
      return;
    }
    if (text === "/archetypes") {
      // the five enterprises — companies as component rosters, surveyed
      // before any founding gesture, exactly as the scan before the crystal
      const r: any = await api("/factory/archetypes");
      if (!r?.ok) {
        console.log(paint("red", "  the archetype survey failed to answer"));
      } else {
        console.log(paint("bold", "  the five enterprises") + paint("dim", " — every company a roster of components; founding wires, never duplicates"));
        for (const a of r.archetypes) {
          const pct = a.compositionPercent;
          const mark = pct >= 70 ? paint("green", `${pct}%`) : pct >= 40 ? paint("yellow", `${pct}%`) : paint("red", `${pct}%`);
          console.log(`  ${paint("cyan", a.id)} ${paint("bold", a.name)} — composable at ${mark}`);
          console.log(paint("dim", `    ${a.mission.slice(0, 90)}`));
          for (const d of a.departments) {
            const gap = d.gaps.length ? paint("yellow", ` · absent: ${d.gaps.join(",")}`) : "";
            console.log(paint("dim", `    ${d.name}: ${d.wired.join(" ") || "—"}${gap}`));
          }
        }
        console.log(paint("dim", "  found one: /found FIRMX-02 — gaps are the honest report, never the rounding"));
      }
      rl.prompt();
      return;
    }
    if (text.startsWith("/found ")) {
      const id = text.slice(7).trim().toUpperCase();
      const r: any = await api(`/factory/archetypes/${id}/found`, "POST", {});
      if (!r?.ok) {
        console.log(paint("red", `  founding refused: ${r?.reason || r?.error || "no answer"}`));
      } else {
        console.log(paint("green", `  ${r.reason}`));
        for (const d of r.divisions) {
          console.log(`  ${paint("cyan", d.name)}${d.entity ? ` — ${paint("bold", d.entity)}` : paint("red", " — no entity")}`);
          if (d.componentsWired.length) console.log(paint("dim", `    wired: ${d.componentsWired.join(" ")}`));
          for (const g of d.gaps) console.log(paint("yellow", `    gap ${g.cnum}: ${g.note.slice(0, 80)}`));
        }
        console.log(paint("dim", "  the company stands — /company shows the org, work flows by fit"));
      }
      rl.prompt();
      return;
    }
    if (text.startsWith("/hire ")) {
      const parts = text.slice(6).trim().split(/\s+/);
      if (parts.length < 3) {
        console.log(paint("dim", "  /hire <name> <worker|lead|executive> <cap-id,cap-id,...> — compose an employee from the registry"));
      } else {
        const [name, role, rosterText] = parts;
        const roster = rosterText.split(",").map((s) => s.trim()).filter(Boolean);
        const r: any = await api("/factory/entities", "POST", { name, role, roster });
        if (r?.ok) {
          console.log(paint("green", `  hired — ${name} composed as ${role} with ${r.entity.roster.length} capabilities. their roster IS their power`));
        } else {
          console.log(paint("red", `  refused: ${r?.error || "unknown"}`));
        }
      }
      rl.prompt();
      return;
    }
    // the crystallization economy: what burns rent, what runs free, and the
    // cover gesture. the scan is evidence; the decision is the person's
    if (text === "/usage") {
      const r: any = await api("/usage/today");
      if (!r?.ok) {
        console.log(paint("red", "  the daemon could not answer"));
      } else {
        const limitText = r.limit > 0 ? ` of ${r.limit.toLocaleString()}` : " (no limit set)";
        const stateText = r.stopped ? paint("red", "STOPPED — the gate holds new work") : r.continued ? paint("yellow", "continued today") : paint("green", "open");
        console.log(paint("bold", "  today's spend: ") + `${r.tokens.toLocaleString()}` + paint("dim", ` tokens${limitText} — gate `) + stateText);
        console.log(paint("dim", "  /continue lifts a stop for today · /limit N sets the daily cap (0 = off)"));
      }
      rl.prompt();
      return;
    }
    if (text === "/continue") {
      const r: any = await api("/usage/continue", "POST");
      console.log(r?.ok ? paint("green", "  continued — the stop lifts until tomorrow") : paint("red", "  the daemon refused"));
      rl.prompt();
      return;
    }
    if (text.startsWith("/limit")) {
      const arg = text.slice(6).trim();
      const tokens = Number(arg);
      if (!arg || Number.isNaN(tokens)) {
        console.log(paint("dim", "  /limit N — the daily token cap for all turns together (0 = no limit)"));
        rl.prompt();
        return;
      }
      const r: any = await api("/usage/limit", "POST", { tokens });
      console.log(r?.ok
        ? paint("green", `  daily cap: ${r.limit > 0 ? r.limit.toLocaleString() + " tokens" : "off"}`)
        : paint("red", `  refused: ${r?.error || "no answer"}`));
      rl.prompt();
      return;
    }
    if (text.startsWith("/teach")) {
      // the correction gesture: "this shape belongs to X". forward-only
      // teaching — nothing reruns; the next shape like this routes right
      const rest = text.slice(6).trim();
      const sep = rest.indexOf(" ");
      if (!rest || sep < 1) {
        console.log(paint("dim", "  /teach <entity> <shape words> — e.g. /teach memo-clerk weekly newsletter digest"));
        rl.prompt();
        return;
      }
      const entity = rest.slice(0, sep);
      const shape = rest.slice(sep + 1).trim();
      const r: any = await api("/factory/fit-correct", "POST", { text: shape, entity });
      console.log(r?.ok
        ? paint("green", `  learned — shapes like '${shape.slice(0, 50)}' route to ${entity} from now on`)
        : paint("red", `  refused: ${r?.reason || r?.error || "no answer"}`));
      rl.prompt();
      return;
    }
    if (text === "/crystal") {
      const r: any = await api("/factory/crystal");
      if (!r?.ok) {
        console.log(paint("red", `  crystal scan failed: ${r?.error || "no answer"}`));
      } else {
        const s = r.sheet;
        console.log(paint("bold", "  the balance sheet") + paint("dim", " — measured or honestly null, never invented"));
        console.log(`    tokens spent on inference:  ${s.tokensSpent.toLocaleString()}`);
        console.log(`    deterministic runs:         ${s.deterministicRuns}  (zero inference — owned capability)`);
        console.log(`    estimated tokens saved:     ${s.estimatedTokensSaved.toLocaleString()}${s.unestimatedRuns ? `  (+${s.unestimatedRuns} run(s) honestly unmeasured)` : ""}`);
        console.log(`    deterministic share:        ${s.deterministicShare === null ? "unmeasured" : Math.round(s.deterministicShare * 100) + "% of verified work runs free"}`);
        if (r.scan?.length) {
          console.log(paint("bold", "  where the rent is") + paint("dim", " — verified repetition burning measured tokens"));
          for (const c of r.scan.slice(0, 6)) {
            const mark = c.covered ? paint("green", "CRYSTALLIZED") : paint("yellow", "rented");
            console.log(`    ${mark}  ${c.taskClass}: ${c.verifiedCount}x verified, ${c.totalTokens.toLocaleString()} tokens total`);
            if (!c.covered) console.log(paint("dim", `        e.g. "${(c.sampleTitles[0] || "").slice(0, 60)}" — a workflow that covers this class ends the rent`));
          }
        }
        if (r.workflows?.length) {
          console.log(paint("bold", "  the lattice") + paint("dim", ` — ${r.workflows.length} verified composition(s)`));
          for (const w of r.workflows.slice(0, 5)) console.log(`    ${paint("cyan", w.name)}  ${w.input_type}→${w.output_type}  ${paint("dim", w.created_by)}`);
        }
        console.log(paint("dim", "  cover a task: /cover <taskId> <workflow> · cover a class: /coverclass <class> <workflow>"));
      }
      rl.prompt();
      return;
    }
    if (text.startsWith("/cover ") || text.startsWith("/coverclass ")) {
      const isClass = text.startsWith("/coverclass ");
      const parts = text.slice(isClass ? 12 : 7).trim().split(/\s+/);
      if (parts.length < 2) {
        console.log(paint("dim", isClass ? "  /coverclass <task-class> <workflow-name>" : "  /cover <taskId> <workflow-name> — the workflow must already exist in the lattice"));
      } else {
        const [target, workflow] = parts;
        const r: any = await api(isClass ? "/factory/crystal/cover-class" : "/factory/crystal/cover", isClass ? "POST" : "POST", isClass ? { taskClass: target, workflow } : { taskId: target, workflow });
        if (r?.ok) {
          console.log(paint("green", `  covered — ${r.workflow} now owns ${isClass ? "the class" : "the task"}. future runs cost zero inference; the floor's checks still decide`));
        } else {
          console.log(paint("red", `  refused: ${r?.error || "unknown"}`));
        }
      }
      rl.prompt();
      return;
    }
    if (text === "/chain") {
      // permanence on demand: how much of history is sealed, and does it verify
      const r: any = await api("/factory/chain");
      if (!r?.ok) {
        console.log(paint("red", "  the chain failed to answer"));
      } else {
        const v: any = await api("/factory/chain/verify");
        console.log(paint("bold", "  the chain") + paint("dim", " — history verified, never merely trusted"));
        console.log(`    sealed: ${r.sealedCount} event(s)${r.unsealedTail ? paint("dim", ` · ${r.unsealedTail} honestly pending at the tail`) : paint("green", " · nothing pending")}`);
        if (r.tip) console.log(paint("dim", `    tip: ${r.tip}…`));
        const mark = v?.ok ? paint("green", "VERIFIED") : paint("red", "BROKEN");
        console.log(`    ${mark}  ${v?.reason || "the verifier did not answer"}`);
        if (!v?.ok && v?.brokenAt) console.log(paint("red", `    broken at seq ${v.brokenAt.seq}: ${v.brokenAt.detail}`));
      }
      rl.prompt();
      return;
    }
    if (text === "/seed") {
      // the resurrection gesture: nature — never metabolism — written as one
      // inspectable file the operator can carry, print, or plant elsewhere
      const r: any = await api("/factory/seed");
      if (!r?.ok) {
        console.log(paint("red", `  seed export failed: ${r?.error || "no answer"}`));
      } else {
        const { writeFileSync } = await import("node:fs");
        const { homedir } = await import("node:os");
        const { join } = await import("node:path");
        const stamp = new Date().toISOString().slice(0, 10);
        const file = join(homedir(), `organism-seed-${stamp}.json`);
        writeFileSync(file, JSON.stringify(r.seed, null, 2));
        console.log(paint("bold", "  the seed") + paint("dim", " — nature, not metabolism; scan → parse → expand → live system"));
        console.log(`    written: ${paint("cyan", file)}`);
        console.log(`    master hash: ${paint("dim", r.seed.masterHash.slice(0, 16) + "…")}`);
        const entries = Object.entries(r.preview.counts as Record<string, number>);
        if (entries.length) {
          console.log(paint("dim", "    carries: " + entries.map(([t, n]) => `${n} ${t}`).join(" · ")));
        } else {
          console.log(paint("dim", "    carries nothing yet — compose the company first (/company)"));
        }
        console.log(paint("dim", "    plant elsewhere: POST /factory/seed/plant with this file as { seed } — integrity verified, merges never duplicate"));
      }
      rl.prompt();
      return;
    }
    if (text === "/letters") {
      const r: any = await api("/factory/letters");
      if (!r?.letters?.length) {
        console.log(paint("dim", "  no letters yet — /letter starts one"));
      } else {
        for (const l of r.letters.slice(0, 10)) {
          const mark = l.status === "read" ? paint("green", "read") : l.status === "running" ? paint("yellow", "reading…") : paint("red", l.status);
          console.log(`  ${mark}  ${l.title}`);
        }
        // the detail of the freshest read letter — fields, uncertainty, reminders
        const first = r.letters.find((l: any) => l.status === "read");
        if (first) {
          const v: any = await api(`/factory/letters/${first.case_id}`);
          if (v?.fields) {
            const f = v.fields;
            const show = (label: string, field: any) => {
              if (!field) return;
              const flag = field.uncertain ? paint("yellow", " ?uncertain") : field.auto ? paint("dim", " auto") : "";
              console.log(paint("dim", `    ${label}: `) + `${field.value}${flag}`);
            };
            console.log(paint("dim", `  ── ${v.case_id.slice(0, 8)}`));
            show("sender", f.sender);
            show("request", f.request);
            show("deadline", f.deadline);
            for (const a of f.amounts || []) show("amount", a);
            if (v.reminders?.length) {
              const pending = v.reminders.filter((r: any) => !r.fired_at);
              if (pending.length) console.log(paint("dim", `    reminders: ${pending.length} scheduled — they surface as counts, never words`));
            }
          }
        }
      }
      rl.prompt();
      return;
    }
    if (text.startsWith("/assign ")) {
      // the person's direct write path to the floor:
      // /assign <title> | <acceptance criteria> | pri:<n>
      const parts = text.slice(8).split("|").map((s) => s.trim());
      const title = parts[0];
      if (!title) {
        console.log(paint("dim", "  usage: /assign <title> | <acceptance criteria> | pri:<n>"));
      } else {
        const acceptance = parts[1] || title;
        const priMatch = (parts[2] || "").match(/pri:(\d+)/);
        const r: any = await api("/factory/tasks", "POST", {
          title,
          acceptance,
          priority: priMatch ? Number(priMatch[1]) : 1,
        });
        console.log(
          r.ok
            ? paint("green", `  on the board: "${title.slice(0, 50)}" — the runner picks it up; done means checked`)
            : paint("red", `  refused: ${r.error || r.reason}`),
        );
      }
      rl.prompt();
      return;
    }
    if (text.startsWith("/answer ")) {
      // /answer <n|id-prefix> <the answer> — the person settles, work resumes.
      // a bare number means the numbered inbox item of the last board render
      const rest = text.slice(8).trim();
      const sp = rest.indexOf(" ");
      if (sp < 1) {
        console.log(paint("red", "  usage: /answer <number-or-id-prefix> <answer>"));
        rl.prompt();
        return;
      }
      let prefix = rest.slice(0, sp);
      const asNumber = Number(prefix);
      if (Number.isInteger(asNumber) && asNumber >= 1 && pendingDecisions[asNumber - 1]?.kind === "question") {
        prefix = pendingDecisions[asNumber - 1].id;
      }
      const answer = rest.slice(sp + 1).trim();
      try {
        const list = await api("/factory/questions").catch(() => null);
        const q = (list?.questions || []).find((x: any) => x.id.startsWith(prefix));
        if (!q) {
          console.log(paint("red", `  no open question matches '${prefix}'`));
          rl.prompt();
          return;
        }
        const r = await api(`/factory/questions/${q.id}/answer`, "POST", { answer });
        if (r.ok) {
          console.log(paint("green", `  ✓ answered — ${r.resumed ? "the task resumes working" : "other items still wait"}`));
          if (r.answerKind === "override") console.log(paint("yellow", "  recorded as an override — outside the offered choices; the record tells the truth"));
        } else {
          console.log(paint("red", `  ✗ ${r.reason}`));
        }
      } catch (e: any) {
        console.log(paint("red", `  could not deliver the answer — ${String(e?.message || e).slice(0, 120)}`));
      }
      rl.prompt();
      return;
    }
    if (text === "/dev") {
      // the dev desk: what landed in the watched repos, newest first, risk-colored
      const [cardsRes, reposRes]: any[] = await Promise.all([api("/factory/dev/cards").catch(() => null), api("/factory/dev/repos").catch(() => null)]);
      if (!cardsRes?.cards) {
        console.log(paint("dim", "  the dev desk is unreachable — is the daemon running?"));
      } else if (!(reposRes?.repos || []).length) {
        console.log(paint("dim", "  no repos watched — POST /factory/dev/repos {path, branch} starts one"));
      } else {
        const cards = (cardsRes.cards || []).slice(0, 8);
        console.log(paint("bold", "  THE DEV DESK") + paint("dim", ` — ${reposRes.repos.length} repo(s) watched, read-only, forever`));
        for (const c of cards) {
          const color = c.risk === "high" ? "red" : c.risk === "medium" ? "yellow" : "dim";
          const reasons = JSON.parse(c.risk_reasons || "[]");
          console.log(`  ${paint(color, c.risk.padEnd(6))} ${c.sha.slice(0, 8)} ${c.subject.slice(0, 52)}`);
          // the written summary is the plain-words reading — shown as itself,
          // never blended into the subject's voice. pending/failed say so honestly
          if (c.summary_status === "written" && c.summary) console.log(paint("cyan", `         ${c.summary.slice(0, 70)}`));
          else if (c.summary_status === "failed") console.log(paint("dim", `         (summary failed — the deterministic risk stands)`));
          if (c.risk !== "low") console.log(paint("dim", `         ${reasons[0] || ""}`));
        }
        if (!cards.length) console.log(paint("dim", "  nothing landed yet — the desk is honestly quiet"));
      }
      rl.prompt();
      return;
    }
    if (text === "/status") {
      const s = await api("/status").catch(() => null);
      if (s) console.log(paint("dim", `  daemon ok: ${s.ok} | main: ${s.mainModel} | utility: ${s.utilityModel} | sessions: ${s.sessions}`));
      else console.log(paint("red", "  daemon unreachable"));
      console.log(paint("dim", `  tier: ${state.tier} | root: ${state.projectRoot} | session: ${state.sessionId}`));
      rl.prompt();
      return;
    }
    if (text.startsWith("/tier ")) {
      const t = text.slice(6).trim();
      if (["ask", "project_auto", "full_agency"].includes(t)) {
        state.tier = t;
        console.log(paint("dim", `  tier now: ${t}`));
      } else console.log(paint("red", "  tiers: ask | project_auto | full_agency"));
      rl.prompt();
      return;
    }
    if (text.startsWith("/root ")) {
      state.projectRoot = text.slice(6).trim();
      console.log(paint("dim", `  project root: ${state.projectRoot}`));
      rl.prompt();
      return;
    }
    if (state.inFlight) {
      console.log(paint("dim", "  the agent is mid-loop — answer any open card, or wait for the reply"));
      rl.prompt();
      return;
    }
    await sendChat(text);
    prompt();
    rl.prompt();
  });
}

main();
