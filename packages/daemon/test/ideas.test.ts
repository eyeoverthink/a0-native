// idea jar law tests — the person's thinking surface. bots notice bounded,
// takes parse strict, do-it creates DRAFTS never execution.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-ideas-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { dropIdea, listIdeas, parseTake, recordTake, decideIdea } from "../src/kernel/ideas.ts";
import { getMission } from "../src/kernel/executive.ts";
import { listTasks } from "../src/kernel/factory.ts";

test("the person drops ideas freely within the bound", () => {
  const result = dropIdea("what if the factory could order its own replacement parts?", "person");
  assert.equal(result.ok, true);
  const tooLong = dropIdea("x".repeat(2001), "person");
  assert.equal(tooLong.ok, false, "even the person's ideas are bounded — 2000 honest characters");
});

test("THE JAR BELONGS TO THE PERSON — bots never read it", () => {
  const botRead = listIdeas("curious-bot");
  assert.equal(botRead.ok, false);
  assert.match(botRead.reason!, /not license/, "noticing is not license — reads included");
});

test("bot notes are bounded: 500 chars, duplicates refused", () => {
  const first = dropIdea("noticed the backup script has no rotation", "observant-bot");
  assert.equal(first.ok, true, "the first note lands");
  const dupe = dropIdea("noticed the backup script has no rotation", "observant-bot");
  assert.equal(dupe.ok, false, "noticing twice is still noticing once");
  const long = dropIdea("x".repeat(501), "observant-bot");
  assert.equal(long.ok, false, "500 honest characters for a bot's note");
});

test("bot daily cap: five per day, then honest refusal", () => {
  for (let i = 0; i < 5; i++) {
    const r = dropIdea(`distinct observation number ${i} about the system`, "capped-bot");
    assert.equal(r.ok, i < 5, `note ${i}`);
  }
  const sixth = dropIdea("a sixth observation nobody needs", "capped-bot");
  assert.equal(sixth.ok, false);
  assert.match(sixth.reason!, /mention it in your reply instead/, "the refusal teaches the honest alternative");
});

test("the take parses STRICT — malformed is refused honestly, never guessed", () => {
  const good = parseTake(`VERDICT: worth_it
WHY: the cost is small and the payoff compounds
EFFORT: M
PLAN:
- inventory the parts
- price the suppliers
QUESTIONS:
- what budget exists
OWNER: runner`);
  assert.ok(good.take, "a well-formed take parses");
  assert.equal(good.take!.verdict, "worth_it");
  assert.equal(good.take!.plan.length, 2);
  const bad = parseTake("i think this is a pretty good idea honestly, maybe do it?");
  assert.equal(bad.take, undefined, "mumbling is not a take");
  assert.match(bad.error!, /VERDICT/);
  const noPlan = parseTake("VERDICT: maybe\nWHY: unclear\nEFFORT: S");
  assert.equal(noPlan.take, undefined, "a take without a plan is commentary, not a take");
});

test("recording a take moves the idea to ready with the strict shape", () => {
  const drop = dropIdea("automate the invoicing run", "person");
  const recorded = recordTake(drop.id!, `VERDICT: worth_it
WHY: it happens weekly by hand
EFFORT: S
PLAN:
- write the invoice check
- schedule the routine
OWNER: runner`);
  assert.equal(recorded.ok, true);
  const ideas = listIdeas("person").ideas!;
  const mine = ideas.find((i) => i.id === drop.id);
  assert.equal(mine.state, "ready", "the take is in — the person chooses what happens next");
});

test("DO-IT CREATES A DRAFT — nothing runs until the board approves, like any other plan", () => {
  const drop = dropIdea("build the weekly digest", "person");
  recordTake(drop.id!, `VERDICT: worth_it
WHY: manual assembly wastes an hour weekly
EFFORT: M
PLAN:
- gather the week's verified tasks
- draft the digest template
- wire the routine
OWNER: runner`);
  const decision = decideIdea(drop.id!, "do_it", "person");
  assert.equal(decision.ok, true);
  assert.ok(decision.missionId, "a mission materializes");
  const mission = getMission(decision.missionId!);
  assert.equal(mission.status, "draft", "DRAFT — the jar is never a backdoor into execution");
  const tasks = listTasks({ missionId: decision.missionId! });
  assert.equal(tasks.length, 3, "one task per plan step");
  assert.ok(tasks.every((t) => t.state === "backlog"), "nothing runs — chained in backlog until the person approves on the board");
});

test("bots never decide ideas — ideas never execute themselves", () => {
  const drop = dropIdea("another idea", "person");
  recordTake(drop.id!, "VERDICT: maybe\nWHY: unclear value\nEFFORT: S\nPLAN:\n- one step\nOWNER: runner");
  const botDecide = decideIdea(drop.id!, "do_it", "ambitious-bot");
  assert.equal(botDecide.ok, false);
  assert.match(botDecide.reason!, /only the person/);
});

test("not-now shelves honestly; edit requeues for a fresh look", () => {
  const drop = dropIdea("shelve me", "person");
  const shelved = decideIdea(drop.id!, "not_now", "person");
  assert.equal(shelved.ok, true);
  assert.equal(listIdeas("person").ideas!.find((i) => i.id === drop.id).state, "later", "the Later shelf — stopped asking, not erased");
  const drop2 = dropIdea("edit me", "person");
  const edited = decideIdea(drop2.id!, "edit", "person", "the edited, clearer version");
  assert.equal(edited.ok, true);
  const after = listIdeas("person").ideas!.find((i) => i.id === drop2.id);
  assert.equal(after.text, "the edited, clearer version");
  assert.equal(after.state, "new", "back in the jar for a fresh look");
});

test("do-it without a take refuses — look first, decide after", () => {
  const drop = dropIdea("unlooked idea", "person");
  const decision = decideIdea(drop.id!, "do_it", "person");
  assert.equal(decision.ok, false);
  assert.match(decision.reason!, /look first/);
});
