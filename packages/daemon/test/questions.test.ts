// question machinery law tests — the worker asks instead of guessing, and
// the state machine makes waiting-on-the-person a structural fact.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-q-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, promoteIfReady, claimTask, getTask, submitReview, factoryDb } from "../src/kernel/factory.ts";
import { askQuestion, answerQuestion, withdrawQuestion, openQuestions, questionsFor } from "../src/kernel/questions.ts";

function workingTask(owner: string): string {
  const task = createTask({ title: "questionable work", acceptance: "done", createdBy: "person", taskClass: "qclass" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "x.out" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, owner);
  return task.id;
}

test("the owner asks — the SYSTEM moves the task to needs_you", () => {
  const taskId = workingTask("asker-1");
  const q = askQuestion(taskId, "asker-1", "which format should the output use?", ["json", "csv"]);
  assert.ok(q.id);
  const task = getTask(taskId)!;
  assert.equal(task.state, "needs_you", "the system moved it — the owner never moves itself");
});

test("only the owner asks — strangers and thieves cannot open questions", () => {
  const taskId = workingTask("asker-2");
  assert.throws(() => askQuestion(taskId, "stranger", "can I ask about your work?"), /only the owner asks/);
});

test("asking requires working — you cannot ask about work you are not doing", () => {
  const taskId = workingTask("asker-3");
  submitReview(taskId, "asker-3");
  assert.throws(() => askQuestion(taskId, "asker-3", "too late to ask?"), /asking requires state 'working'/);
});

test("THE HAND-IN REFUSAL: review is impossible while a question is open", () => {
  const taskId = workingTask("asker-4");
  askQuestion(taskId, "asker-4", "proceed?", ["yes", "no"]);
  assert.throws(
    () => submitReview(taskId, "asker-4"),
    /the task is waiting on the person/,
    "you cannot hand in work with an unanswered question — plain language, structural fact",
  );
});

test("only the person answers — the workforce never settles its own questions", () => {
  const taskId = workingTask("asker-5");
  const q = askQuestion(taskId, "asker-5", "which one?", ["a", "b"]);
  const r = answerQuestion(q.id, "a", "asker-5");
  assert.equal(r.ok, false, "the owner answering itself is refused");
  assert.match(r.reason, /only the person answers/);
});

test("offered choices record as choices — and overrides settle honestly, never pretending", () => {
  const taskId = workingTask("asker-6");
  const q = askQuestion(taskId, "asker-6", "pick a format", ["json", "csv"]);
  // doctrine correction, learned from the live floor: small models sometimes
  // offer choices that are themselves non-answers, and a pause the person
  // cannot end is a floor failure. sovereignty overrides — RECORDED as an
  // override, never pretending to be a choice
  const override = answerQuestion(q.id, "neither — use yaml, and document why in evidence", "person");
  assert.equal(override.ok, true, "the person is never trapped by inadequate choices");
  const row = factoryDb().prepare("SELECT answer, answer_kind FROM questions WHERE id = ?").get(q.id) as any;
  assert.equal(row.answer_kind, "override", "the record says what actually happened");
  assert.notEqual(row.answer, "json", "the override never masquerades as an offered choice");
  // and a genuine choice still records as a choice
  const task2 = workingTask("asker-6b");
  const q2 = askQuestion(task2, "asker-6b", "pick a format", ["json", "csv"]);
  const good = answerQuestion(q2.id, "json", "person");
  assert.equal(good.ok, true, "an offered choice settles");
  const row2 = factoryDb().prepare("SELECT answer, answer_kind FROM questions WHERE id = ?").get(q2.id) as any;
  assert.equal(row2.answer_kind, "choice");
  assert.equal(row2.answer, "json");
});

test("the answer resumes the work — settlement is automatic and systemic", () => {
  const taskId = workingTask("asker-7");
  const q = askQuestion(taskId, "asker-7", "continue?", ["yes", "no"]);
  assert.equal(getTask(taskId)!.state, "needs_you");
  const r = answerQuestion(q.id, "yes", "person");
  assert.equal(r.resumed, true);
  assert.equal(getTask(taskId)!.state, "working", "the system returned it — settlement is not the owner's job");
});

test("multiple questions: the task waits until the LAST one settles", () => {
  const taskId = workingTask("asker-8");
  const q1 = askQuestion(taskId, "asker-8", "first?", ["a", "b"]);
  const q2 = askQuestion(taskId, "asker-8", "second?", ["c", "d"]);
  assert.equal(getTask(taskId)!.state, "needs_you", "second question does not corrupt the state");
  const r1 = answerQuestion(q1.id, "a", "person");
  assert.equal(r1.resumed, false, "one answer of two — still waiting");
  assert.equal(getTask(taskId)!.state, "needs_you");
  const r2 = answerQuestion(q2.id, "c", "person");
  assert.equal(r2.resumed, true, "the last answer resumes");
  assert.equal(getTask(taskId)!.state, "working");
});

test("the Q&A becomes evidence — the record carries the question AND its settlement", () => {
  const taskId = workingTask("asker-9");
  const q = askQuestion(taskId, "asker-9", "use the red palette?", ["yes", "no"]);
  answerQuestion(q.id, "yes", "person");
  const evidence = factoryDb().prepare("SELECT * FROM evidence WHERE task_id = ? AND label LIKE 'question answered%'").all(taskId) as any[];
  assert.equal(evidence.length, 1, "the settlement is evidence");
  assert.match(evidence[0].excerpt, /use the red palette/, "the question is in the record");
  assert.match(evidence[0].excerpt, /yes/, "the answer is in the record");
});

test("the owner may withdraw its own question — honestly, never another's", () => {
  const taskId = workingTask("asker-10");
  const q = askQuestion(taskId, "asker-10", "never mind this?", ["x", "y"]);
  const stranger = withdrawQuestion(q.id, "stranger");
  assert.equal(stranger.ok, false, "questions are not revoked by others");
  const own = withdrawQuestion(q.id, "asker-10");
  assert.equal(own.ok, true);
  assert.equal(own.resumed, true, "withdrawal settles the wait too");
  assert.equal(getTask(taskId)!.state, "working");
});

test("answers never rewrite — the record is append-only", () => {
  const taskId = workingTask("asker-11");
  const q = askQuestion(taskId, "asker-11", "once only?", ["a", "b"]);
  answerQuestion(q.id, "a", "person");
  const again = answerQuestion(q.id, "b", "person");
  assert.equal(again.ok, false, "answered is answered — no rewriting history");
});

test("the needs-you surface lists every open question, typed and visible", () => {
  const taskId = workingTask("asker-12");
  askQuestion(taskId, "asker-12", "surface test?", ["a", "b"]);
  const open = openQuestions();
  const mine = open.find((q) => q.task_id === taskId);
  assert.ok(mine, "the question is on the surface");
  assert.equal(mine.task_title, "questionable work", "the person sees WHAT waits, not just that something does");
  assert.deepEqual(questionsFor(taskId).length, 1);
});

test("the question budget — three per task lifetime, then the honest moves are named", async () => {
  const { createTask, claimTask } = await import("../src/kernel/factory.ts");
  const { askQuestion } = await import("../src/kernel/questions.ts");
  const tid = createTask({ title: "budget probe", acceptance: "done", createdBy: "person" }).id;
  // force into working state with an owner per the real machinery
  const { factoryDb } = await import("../src/kernel/factory.ts");
  factoryDb().prepare("UPDATE tasks SET state = 'working', owner = 'budget-worker' WHERE id = ?").run(tid);
  // three questions go through — the affordance is real
  for (let i = 1; i <= 3; i++) {
    const q = askQuestion(tid, "budget-worker", `genuine question ${i}`);
    assert.ok(q.id, `question ${i} opens`);
    // answer it so the next can be asked cleanly
    factoryDb().prepare("UPDATE questions SET status = 'answered', answer = 'x', answered_by = 'person' WHERE id = ?").run(q.id);
    factoryDb().prepare("UPDATE tasks SET state = 'working' WHERE id = ?").run(tid);
  }
  // the fourth REFUSES — with the honest moves named
  assert.throws(
    () => askQuestion(tid, "budget-worker", "what does done mean, again?"),
    (e: Error) => {
      assert.match(e.message, /question budget/);
      assert.match(e.message, /hand the task back|fail honestly/, "the honest moves are named in the refusal");
      return true;
    },
    "the fourth question is refused — the ask-loop is over, mechanically",
  );
  // withdrawn questions do not spend the budget — attention was never spent
  const tid2 = createTask({ title: "budget probe 2", acceptance: "done", createdBy: "person" }).id;
  factoryDb().prepare("UPDATE tasks SET state = 'working', owner = 'budget-worker' WHERE id = ?").run(tid2);
  const q = askQuestion(tid2, "budget-worker", "withdrawn one");
  factoryDb().prepare("UPDATE questions SET status = 'withdrawn' WHERE id = ?").run(q.id);
  for (let i = 0; i < 3; i++) {
    const qi = askQuestion(tid2, "budget-worker", `real ${i}`);
    factoryDb().prepare("UPDATE questions SET status = 'answered', answer = 'x', answered_by = 'person' WHERE id = ?").run(qi.id);
    factoryDb().prepare("UPDATE tasks SET state = 'working' WHERE id = ?").run(tid2);
  }
  assert.throws(() => askQuestion(tid2, "budget-worker", "one too many"), /question budget/, "exactly three real questions fit the budget");
});
