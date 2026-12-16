// ideas.ts — the idea jar. ported from kwant's doctrine:
//
//   "where the person drops an idea they don't want to act on yet... a bot
//    writes a take: verdict, why, effort, risks, a plan of at most 6 steps.
//    Do it turns the plan into a DRAFT mission — a draft runs nothing: the
//    person still approves it on the board, like any other plan."
//
//   and the bot-note boundary, the epistemically beautiful part:
//   "when it notices something outside its task, it leaves one sentence in
//    the jar and carries on, instead of fixing it unasked or stopping to ask"
//
// the laws:
//   1. THE JAR BELONGS TO THE PERSON — bots can only drop notes, never read,
//      never decide. noticing is not license
//   2. BOT NOTES ARE BOUNDED — 500 chars, one per turn, five per day, no
//      duplicates. observation is welcome; flooding is not
//   3. DO-IT CREATES A DRAFT, ALWAYS — an idea becoming a mission changes
//      nothing until the person approves the plan on the board. the jar
//      is a thinking surface, never a backdoor into execution
//   4. THE TAKE IS STRICT — verdict/effort/plan parsed exactly, malformed
//      takes refused honestly. a take you can't parse is a model mumbling
//   5. LATER IS HONEST — not-now shelves without deleting; the idea stops
//      asking without pretending it was never had

import { randomUUID } from "node:crypto";
import { factoryDb, createTask } from "./factory.ts";
import { createMission } from "./executive.ts";

const PERSON_MAX = 2000;
const BOT_MAX = 500;
const BOT_DAILY_CAP = 5;

export function dropIdea(text: string, actor: string): { ok: boolean; reason: string; id?: string } {
  const isPerson = actor === "person";
  const max = isPerson ? PERSON_MAX : BOT_MAX;
  if (!text?.trim()) return { ok: false, reason: "an empty idea is not an idea" };
  if (text.length > max) return { ok: false, reason: `${max} characters — ${isPerson ? "even the person's" : "a bot's"} ideas are bounded` };
  const db = factoryDb();
  if (!isPerson) {
    // the bounds: five per bot per UTC day, no duplicate text among open ideas
    const today = db.prepare("SELECT COUNT(*) as n FROM ideas WHERE from_bot = ? AND created_at >= datetime('now', 'start of day')").get(actor) as any;
    if (today.n >= BOT_DAILY_CAP) {
      return { ok: false, reason: "the jar already has your notes for today; mention it in your reply instead" };
    }
    const dupe = db.prepare("SELECT 1 FROM ideas WHERE text = ? AND state IN ('new','peeking','ready')").get(text.trim());
    if (dupe) return { ok: false, reason: "already in the jar — noticing twice is still noticing once" };
  }
  const id = randomUUID();
  db.prepare("INSERT INTO ideas (id, text, state, from_bot, created_at) VALUES (?,?, 'new', ?, datetime('now'))").run(id, text.trim().slice(0, max), isPerson ? null : actor);
  return { ok: true, reason: "in the jar — it asks nothing until you look", id };
}

export function listIdeas(actor: string): { ok: boolean; reason?: string; ideas?: any[] } {
  if (actor !== "person") return { ok: false, reason: "the jar belongs to the person — reads included. noticing is not license" };
  const ideas = factoryDb().prepare("SELECT * FROM ideas ORDER BY created_at ASC").all() as any[];
  return { ok: true, ideas };
}

// the take's strict shape — parsed exactly or refused honestly
export interface Take {
  verdict: "worth_it" | "maybe" | "not_now";
  why: string;
  effort: "S" | "M" | "L";
  risks: string[];
  plan: string[];
  questions: string[];
  owner: string;
}

export function parseTake(raw: string): { take?: Take; error?: string } {
  const grab = (key: string): string | null => {
    const m = raw.match(new RegExp(`^${key}:\\s*(.+)$`, "im"));
    return m ? m[1].trim() : null;
  };
  const grabList = (key: string): string[] => {
    const m = raw.match(new RegExp(`^${key}:\\s*\\n((?:\\s*-\\s+.+\\n?)+)`, "im"));
    if (!m) {
      const inline = grab(key);
      return inline ? inline.split(/[;|]/).map((s) => s.trim()).filter(Boolean) : [];
    }
    return m[1].split("\n").map((l) => l.replace(/^\s*-\s+/, "").trim()).filter(Boolean);
  };
  const verdictRaw = grab("VERDICT")?.toLowerCase();
  const verdict = verdictRaw === "worth_it" ? "worth_it" : verdictRaw === "maybe" ? "maybe" : verdictRaw === "not_now" ? "not_now" : null;
  if (!verdict) return { error: `VERDICT must be worth_it, maybe or not_now — got '${verdictRaw ?? "nothing"}'` };
  const effortRaw = grab("EFFORT")?.toUpperCase();
  const effort = effortRaw === "S" ? "S" : effortRaw === "M" ? "M" : effortRaw === "L" ? "L" : null;
  if (!effort) return { error: `EFFORT must be S, M or L — got '${effortRaw ?? "nothing"}'` };
  const why = grab("WHY");
  if (!why) return { error: "a take without WHY is a verdict without a mind" };
  const plan = grabList("PLAN").slice(0, 6); // at most 6 steps — kwant's bound
  if (!plan.length) return { error: "a take without a plan is commentary, not a take" };
  return {
    take: {
      verdict,
      why: why.slice(0, 500),
      effort,
      risks: grabList("RISKS").slice(0, 6),
      plan,
      questions: grabList("QUESTIONS").slice(0, 5),
      owner: (grab("OWNER") || "runner").replace(/[^\w.-]/g, "").slice(0, 40) || "runner",
    },
  };
}

export function takePrompt(idea: string): string {
  return [
    `An idea sits in the person's jar. Write a TAKE on it — honest judgment, not encouragement.`,
    ``,
    `THE IDEA: ${idea}`,
    ``,
    `Answer in EXACTLY this shape:`,
    `VERDICT: worth_it | maybe | not_now`,
    `WHY: one honest sentence`,
    `EFFORT: S | M | L`,
    `PLAN:`,
    `- step one`,
    `- step two (at most 6 steps total)`,
    `RISKS:`,
    `- what could go wrong`,
    `QUESTIONS:`,
    `- what you cannot know without asking`,
    `OWNER: the worker identity who should do it`,
    ``,
    `Be honest in verdict — not every idea deserves building, and saying so is the job.`,
  ].join("\n");
}

// recording the take: strict parse, malformed honestly refused
export function recordTake(ideaId: string, raw: string): { ok: boolean; reason: string; take?: Take } {
  const db = factoryDb();
  const idea = db.prepare("SELECT * FROM ideas WHERE id = ?").get(ideaId) as any;
  if (!idea) return { ok: false, reason: "no such idea" };
  const parsed = parseTake(raw);
  if (!parsed.take) return { ok: false, reason: `malformed take refused honestly: ${parsed.error}` };
  db.prepare("UPDATE ideas SET state = 'ready', take = ? WHERE id = ?").run(JSON.stringify(parsed.take), ideaId);
  return { ok: true, reason: `${parsed.take.verdict} — the take is in; the person chooses what happens next`, take: parsed.take };
}

// the person's decisions. DO-IT CREATES A DRAFT — nothing runs until the
// board approves, exactly like any other plan. the jar is never a backdoor
export function decideIdea(ideaId: string, decision: "do_it" | "not_now" | "edit", actor: string, newText?: string): { ok: boolean; reason: string; missionId?: string } {
  if (actor !== "person") return { ok: false, reason: "only the person chooses what happens next — ideas never execute themselves" };
  const db = factoryDb();
  const idea = db.prepare("SELECT * FROM ideas WHERE id = ?").get(ideaId) as any;
  if (!idea) return { ok: false, reason: "no such idea" };
  if (decision === "not_now") {
    db.prepare("UPDATE ideas SET state = 'later', decided_at = datetime('now') WHERE id = ?").run(ideaId);
    return { ok: true, reason: "on the Later shelf — it stops asking without pretending it was never had" };
  }
  if (decision === "edit") {
    if (!newText?.trim()) return { ok: false, reason: "edit means new text" };
    db.prepare("UPDATE ideas SET text = ?, state = 'new', take = NULL, decided_at = NULL WHERE id = ?").run(newText.trim().slice(0, PERSON_MAX), ideaId);
    return { ok: true, reason: "edited and back in the jar for a fresh look" };
  }
  // do_it: the take's plan becomes a DRAFT mission — the person still
  // approves on the board, like any other plan. nothing runs
  if (!idea.take) return { ok: false, reason: "no take yet — look first, decide after" };
  const take = JSON.parse(idea.take) as Take;
  const missionId = createMission({ title: idea.text.slice(0, 120), goal: `From the idea jar: ${idea.text}\n\nTake: ${take.why}`, createdBy: "person" });
  let prevId: string | null = null;
  for (const step of take.plan) {
    const task = createTask({
      title: step,
      acceptance: step,
      createdBy: "person",
      missionId,
      suggestedOwner: take.owner,
      dependsOn: prevId ? [prevId] : [],
      taskClass: "idea",
    });
    prevId = task.id;
  }
  db.prepare("UPDATE ideas SET state = 'done', decided_at = datetime('now') WHERE id = ?").run(ideaId);
  return { ok: true, reason: `DRAFT mission created — ${take.plan.length} tasks, chained in order. nothing runs until you approve it on the board, like any other plan`, missionId };
}
