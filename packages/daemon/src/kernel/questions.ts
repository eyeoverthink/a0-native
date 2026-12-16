// questions.ts — ask_user: the worker asks instead of guessing.
// extracted from kwant's question-card doctrine:
//
//   "A bot can ask you a question with choices as a card in the chat and
//    wait for your answer, instead of guessing."
//
// the laws:
//   1. only the owner asks, only while working — you can't ask about work
//      you don't hold, and asking is part of the work, not an escape from it
//   2. the SYSTEM moves the task to needs_you — the owner never moves itself
//   3. only the person answers; choices are strict — a made-up answer is refused
//   4. review is impossible while a question is open — "the task is waiting
//      on the person". you cannot hand in work with an unanswered question
//   5. the answer resumes the work — when the last open item closes, the
//      system returns the task to working. settlement is automatic
//   6. the Q&A becomes evidence — the question, the answer, who answered,
//      and when are part of the task's permanent record
//   7. the owner may withdraw its own question — honestly annotated, and the
//      task resumes if nothing else waits

import { randomUUID } from "node:crypto";
import { factoryDb, getTask, attachEvidence, openNeedsYou, closeNeedsYou, TransitionRefused } from "./factory.ts";

export interface Question {
  id: string;
  task_id: string;
  asked_by: string;
  question: string;
  choices: string | null;
  answer: string | null;
  answered_by: string | null;
  status: "open" | "answered" | "withdrawn";
  created_at: string;
  answered_at: string | null;
}

export function askQuestion(taskId: string, actor: string, question: string, choices?: string[]): { id: string; reason: string } {
  const task = getTask(taskId);
  if (!task) throw new TransitionRefused(`no such task: ${taskId}`);
  if (task.owner !== actor) throw new TransitionRefused(`only the owner asks — ${actor} does not hold this task`);
  // kwant doctrine: needs_you items are plural — a task can wait on several
  // questions at once, and the owner may stack them while already waiting.
  // asking is still part of the work: review/verified/failed never ask
  if (task.state !== "working" && task.state !== "needs_you") {
    throw new TransitionRefused(`asking requires state 'working', not '${task.state}' — asking is part of the work`);
  }
  const text = String(question).trim().slice(0, 2000);
  if (!text) throw new TransitionRefused("a question needs text — silence asks nothing");
  const cleanChoices = choices?.map((c) => String(c).trim().slice(0, 200)).filter(Boolean);
  if (cleanChoices && cleanChoices.length < 2) throw new TransitionRefused("choices need at least two options — one option is not a choice");
  const db = factoryDb();
  // THE QUESTION BUDGET — earned live: small models discovered that asking
  // always succeeds, and 'what does done mean?' became the whole turn, again
  // and again, on contracts that already said exactly what done means. the
  // person's attention is the scarcest resource on the floor — every question
  // spends it. THREE per task lifetime is generous for genuine ambiguity;
  // beyond it, one of two things is true and both have honest moves: the
  // contract is defective (hand the work back, or fail honestly and let the
  // retry diagnostics carry it) — or the worker is out of its depth (same
  // moves). what never happens again is the ask-loop.
  const spent = db.prepare("SELECT COUNT(*) AS n FROM questions WHERE task_id = ? AND status != 'withdrawn'").get(taskId) as any;
  if (spent.n >= 3) {
    throw new TransitionRefused(
      `the question budget for this task is spent — ${spent.n} questions already asked and answered at the person's expense. re-read the contract and the answers you already hold: the information is almost always there. if the contract truly cannot be satisfied, hand the task back honestly or fail honestly — but the asking affordance is not a substitute for working`,
    );
  }
  const id = randomUUID();
  db.prepare("INSERT INTO questions (id, task_id, asked_by, question, choices, status, created_at) VALUES (?,?,?,?,?, 'open', datetime('now'))").run(
    id,
    taskId,
    actor,
    text,
    cleanChoices?.length ? JSON.stringify(cleanChoices) : null,
  );
  // the SYSTEM moves the task — never the owner
  openNeedsYou(taskId, "question", { question: id, text: text.slice(0, 200) });
  return { id, reason: "question open — the task waits on the person" };
}

export function answerQuestion(questionId: string, answer: string, actor: string): { ok: boolean; reason: string; resumed?: boolean } {
  if (actor !== "person") return { ok: false, reason: "only the person answers — the workforce never settles its own questions" };
  const db = factoryDb();
  const q = db.prepare("SELECT * FROM questions WHERE id = ?").get(questionId) as Question | undefined;
  if (!q) return { ok: false, reason: `no such question: ${questionId}` };
  if (q.status !== "open") return { ok: false, reason: `question already ${q.status} — the record is append-only, answers don't rewrite` };
  const text = String(answer).trim().slice(0, 2000);
  if (!text) return { ok: false, reason: "an empty answer settles nothing" };
  if (q.choices) {
    const choices = JSON.parse(q.choices) as string[];
    const matched = choices.find((c) => c.toLowerCase() === text.toLowerCase());
    if (matched) {
      db.prepare("UPDATE questions SET answer = ?, answer_kind = 'choice', answered_by = 'person', status = 'answered', answered_at = datetime('now') WHERE id = ?").run(matched, questionId);
    } else {
      // the sovereignty override: choice-strictness protects the asker's
      // structure, but the person's sovereignty is the deeper law — a pause
      // the person cannot end is a floor failure, and small models sometimes
      // offer choices that are themselves non-answers. the override settles
      // the question AND is recorded as an override, never pretending to be
      // one of the choices: the record tells the truth about what happened,
      // and the worker reads exactly what the person actually said
      db.prepare("UPDATE questions SET answer = ?, answer_kind = 'override', answered_by = 'person', status = 'answered', answered_at = datetime('now') WHERE id = ?").run(text, questionId);
    }
  } else {
    db.prepare("UPDATE questions SET answer = ?, answer_kind = 'free', answered_by = 'person', status = 'answered', answered_at = datetime('now') WHERE id = ?").run(text, questionId);
  }
  // the Q&A is evidence — the question and its settlement join the record,
  // and the record says honestly whether the answer was an offered choice
  // or the person's sovereignty overriding inadequate options
  const finalQ = db.prepare("SELECT * FROM questions WHERE id = ?").get(questionId) as Question & { answer_kind?: string };
  const kindNote = finalQ.answer_kind === "override" ? " [OVERRIDE — answered outside the offered choices]" : "";
  attachEvidence(q.task_id, {
    kind: "note",
    label: `question answered: ${q.question.slice(0, 80)}`,
    text: `Q: ${q.question}\nA: ${finalQ.answer}${kindNote}\nasked by ${q.asked_by}, answered by the person`,
    capturedBy: "person",
  });
  // settlement: if nothing else waits, the system returns the task to working
  const resumed = closeNeedsYou(q.task_id, { question: questionId, settled: "answered" });
  const kind = finalQ.answer_kind || "free";
  const overrideNote = kind === "override" ? " — recorded as an OVERRIDE, outside the offered choices" : "";
  return { ok: true, reason: (resumed ? "answered — the task resumes working" : "answered — other items still wait on you") + overrideNote, resumed: !!resumed, answerKind: kind };
}

export function withdrawQuestion(questionId: string, actor: string): { ok: boolean; reason: string; resumed?: boolean } {
  const db = factoryDb();
  const q = db.prepare("SELECT * FROM questions WHERE id = ?").get(questionId) as Question | undefined;
  if (!q) return { ok: false, reason: `no such question: ${questionId}` };
  if (q.status !== "open") return { ok: false, reason: `question already ${q.status}` };
  if (q.asked_by !== actor) return { ok: false, reason: `only ${q.asked_by} withdraws its own question — questions are not revoked by others` };
  db.prepare("UPDATE questions SET status = 'withdrawn', answered_at = datetime('now') WHERE id = ?").run(questionId);
  const resumed = closeNeedsYou(q.task_id, { question: questionId, settled: "withdrawn" });
  return { ok: true, reason: resumed ? "withdrawn — the task resumes working" : "withdrawn — other items still wait", resumed: !!resumed };
}

// the needs-you surface: every open question across the floor, typed and listed
export function openQuestions(): (Question & { task_title: string })[] {
  return factoryDb()
    .prepare(
      `SELECT q.*, t.title AS task_title FROM questions q JOIN tasks t ON t.id = q.task_id
       WHERE q.status = 'open' ORDER BY q.created_at ASC`,
    )
    .all() as any[];
}

export function questionsFor(taskId: string): Question[] {
  return factoryDb().prepare("SELECT * FROM questions WHERE task_id = ? ORDER BY created_at ASC").all(taskId) as Question[];
}
