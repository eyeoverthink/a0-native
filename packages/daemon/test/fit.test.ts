// fit law tests — assignment by fit, kwant's channel-routing doctrine on the
// factory floor. attack-first: vetoes, weak words, phantom corrections.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-fit-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { seedCapabilities } from "../src/kernel/capabilities.ts";
import { composeEntity } from "../src/kernel/entities.ts";
import { assignByFit, learnCorrection, scoreEntity, cleanEntries, words } from "../src/kernel/fit.ts";
import { createTask, factoryDb } from "../src/kernel/factory.ts";

seedCapabilities();

// the test org: two specialists and a generalist shape
composeEntity({ name: "memo-clerk", role: "worker", roster: ["cap.fs-write"], covers: ["memo", "letter"], createdBy: "person" });
composeEntity({ name: "code-wright", role: "worker", roster: ["cap.shell"], covers: ["typescript", "refactor"], avoids: ["memo"], createdBy: "person" });
composeEntity({ name: "plain-worker", role: "worker", roster: ["cap.fs-write"], createdBy: "person" });

test("FIT: a covered shape routes to its specialist, with the basis in the open", () => {
  const assignment = assignByFit("write the weekly memo for the board", "memo-writing");
  assert.equal(assignment.entity, "memo-clerk", "the memo shape goes to the memo specialist");
  assert.equal(assignment.basis, "fit");
  assert.ok(assignment.fit >= 0.6, `fit ${assignment.fit} crosses kwant's routing threshold`);
  assert.ok(assignment.reasons.some((r) => r.includes("covers 'memo'")), "the reason is stated — assignment explains itself or it is favoritism");
});

test("AVOIDS VETO: the declared nature outranks even a strong match", () => {
  // 'memo' is in the text — memo-clerk covers it, but code-wright AVOIDS it.
  // a text matching both must never land on the avoider
  const scores = ["code-wright", "memo-clerk"].map((name) => {
    const entity = { name, roster: [], profile: null, model: null, folder: null, role: "worker" as const, id: "", createdBy: "person",
      covers: name === "code-wright" ? ["typescript", "refactor"] : ["memo", "letter"],
      avoids: name === "code-wright" ? ["memo"] : [] };
    return scoreEntity("write the memo in typescript formatting", "memo-writing", entity as any);
  });
  const wright = scores.find((s) => s.entity === "code-wright")!;
  assert.equal(wright.vetoed, true, "the avoid vetoes — no score can overcome the declared nature");
  assert.equal(wright.fit, 0);
});

test("WEAK WORDS never carry a pick — kwant's doctrine exactly", () => {
  // 'report' and 'error' are weak — a task built only of weak matches
  // must NOT reach threshold on those words alone
  const assignment = assignByFit("report the error in the file", "general");
  assert.notEqual(assignment.entity, "memo-clerk", "weak words are cheap — no pick rides them");
});

test("MEASURED PERFORMANCE SPEAKS: verified history in the class raises fit", () => {
  // the clerk has verified memo-writing work — measurement joins the score
  const t1 = createTask({ title: "m1", acceptance: "x", createdBy: "person", taskClass: "memo-writing" });
  const t2 = createTask({ title: "m2", acceptance: "x", createdBy: "person", taskClass: "memo-writing" });
  for (const t of [t1, t2]) {
    factoryDb().prepare("UPDATE tasks SET owner = 'memo-clerk', state = 'verified', attempts = 1 WHERE id = ?").run(t.id);
  }
  const entity = { name: "memo-clerk", roster: [], profile: null, model: null, folder: null, role: "worker" as const, id: "", createdBy: "person", covers: [], avoids: [] };
  const score = scoreEntity("something neutral", "memo-writing", entity as any);
  assert.ok(score.reasons.some((r) => r.includes("Wilson-lo")), `measurement speaks in the reasons — ${score.reasons}`);
  assert.ok(score.fit > 0, "measured performance alone contributes — truth with error bars");
});

test("NO HISTORY, NO CONTRIBUTION — never an invented prior", () => {
  const entity = { name: "plain-worker", roster: [], profile: null, model: null, folder: null, role: "worker" as const, id: "", createdBy: "person", covers: [], avoids: [] };
  const score = scoreEntity("anything", "never-done-class", entity as any);
  assert.ok(!score.reasons.some((r) => r.includes("Wilson")), "silence is honest — no measurement, no voice");
});

test("BELOW THRESHOLD IS HONEST: near-fit falls to the pool with the near-miss recorded", () => {
  // plain-worker has no covers — nothing here reaches 0.6 for anyone
  const assignment = assignByFit("xyzzy obscure unmatchable shape", "misc");
  assert.equal(assignment.entity, null, "no forced assignment — close is not fit");
  assert.equal(assignment.basis, "below-threshold");
});

test("THE PERSON'S CORRECTION TEACHES: overlapping shapes route by the lesson", () => {
  const taught = learnCorrection("quarterly pipeline metrics digest", "code-wright");
  assert.equal(taught.learned, true);
  // a later shape sharing the words goes to the corrected entity —
  // even though nothing in its covers says so
  const assignment = assignByFit("the quarterly pipeline metrics digest again", "misc");
  assert.equal(assignment.entity, "code-wright", "the correction routes — the person is the teacher");
  assert.equal(assignment.basis, "learned");
  assert.ok(assignment.fit >= 0.6);
});

test("CORRECTIONS REQUIRE TARGETS THAT EXIST — teaching nowhere is refused", () => {
  const result = learnCorrection("some text", "ghost-entity");
  assert.equal(result.learned, false);
  assert.match(result.reason!, /no entity named/, "the refusal says why");
});

test("corrections never rerun — learning is forward-only", () => {
  // the correction table only grows; nothing reaches back and reassigns
  // settled work. structural: learnCorrection returns no side effects to test
  // except the insert itself — proven by the absence of task mutation
  const before = factoryDb().prepare("SELECT COUNT(*) AS n FROM tasks").get() as any;
  learnCorrection("forward-only teaching text", "memo-clerk");
  const after = factoryDb().prepare("SELECT COUNT(*) AS n FROM tasks").get() as any;
  assert.equal(before.n, after.n, "no task created, none rerun — the teaching is forward-only by construction");
});

test("CORRECTIONS ARE APPEND-ONLY — the teaching record cannot be rewritten", () => {
  const row = factoryDb().prepare("SELECT id FROM fit_corrections LIMIT 1").get() as any;
  assert.ok(row, "a correction exists to attack");
  assert.throws(
    () => factoryDb().prepare("UPDATE fit_corrections SET entity_name = 'code-wright' WHERE id = ?").run(row.id),
    /append-only|abort/i,
    "rewriting what the person taught is refused structurally",
  );
  assert.throws(
    () => factoryDb().prepare("DELETE FROM fit_corrections WHERE id = ?").run(row.id),
    /append-only|abort/i,
    "erasing what the person taught is refused structurally",
  );
});

test("kwant's entry hygiene: 20 entries of 60 chars, trimmed, deduped ignoring case", () => {
  const entries = cleanEntries(["memo", "MEMO", "  letter  ", "x".repeat(70), ...Array(25).fill("filler")]);
  assert.ok(entries.length <= 20, "capped at 20");
  assert.equal(entries.filter((e) => e.toLowerCase() === "memo").length, 1, "case-insensitive dedupe");
  assert.ok(entries.every((e) => e.length <= 60), "60-char bound");
  assert.equal(entries[1], "letter", "trimmed");
});

test("word extraction: short noise drops, dedupe is structural", () => {
  const w = words("the memo memo MEMO a an pipe");
  assert.deepEqual(w.filter((x) => x === "memo"), ["memo"], "case-collapsed dedupe");
  assert.ok(!w.includes("a"), "noise words under 3 chars never enter");
});

test("THE TICK INTEGRATION: fit steers real assignment, the event carries the basis", async () => {
  const { runnerTick } = await import("../src/kernel/runner.ts");
  const task = createTask({
    title: "write the memo about weekly production",
    acceptance: "memo written",
    createdBy: "person",
    taskClass: "memo-writing",
  });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(task.id);
  const owners: string[] = [];
  const spy = async (prompt: string, ws: string, workerId: string) => {
    owners.push(workerId);
    return { reply: "done", steps: 1, tokensUsed: 10 };
  };
  await runnerTick(spy as any, () => mkdtempSync(join(tmpdir(), "a0-fit-work-")));
  await new Promise((r) => setTimeout(r, 400));
  assert.ok(owners.includes("memo-clerk"), `fit assigned the memo shape to the memo specialist — owners: ${owners}`);
  const event = factoryDb().prepare("SELECT * FROM task_events WHERE task_id = ? AND kind = 'fit_assigned'").get(task.id) as any;
  assert.ok(event, "the assignment is witnessed in the append-only trail");
  const detail = JSON.parse(event.detail);
  assert.ok(detail.fit >= 0.6, "the fit is recorded with the decision");
  assert.ok(detail.reasons.length, "the reasons too — assignment explains itself, forever");
});

test("THE TICK INTEGRATION: suggested owner outranks fit — declared word beats inference", async () => {
  const { runnerTick } = await import("../src/kernel/runner.ts");
  const task = createTask({
    title: "memo shaped but explicitly owned",
    acceptance: "x",
    createdBy: "person",
    taskClass: "memo-writing",
  });
  factoryDb().prepare("UPDATE tasks SET state = 'ready', suggested_owner = 'plain-worker' WHERE id = ?").run(task.id);
  const owners: string[] = [];
  const spy = async (prompt: string, ws: string, workerId: string) => {
    owners.push(workerId);
    return { reply: "done", steps: 1, tokensUsed: 10 };
  };
  await runnerTick(spy as any, () => mkdtempSync(join(tmpdir(), "a0-fit-work2-")));
  await new Promise((r) => setTimeout(r, 400));
  assert.ok(owners.includes("plain-worker"), "the declared owner wins — fit never overrides the person's or mission's word");
  assert.ok(!owners.includes("memo-clerk"), "the specialist does not steal declared work");
});

test("HAND-BACK: honest incapacity returns the work, witnessed, ownerless", async () => {
  const { handbackTask, handbackExclusions } = await import("../src/kernel/fit.ts");
  const task = createTask({ title: "hand-me-back shape", acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'working', owner = 'sys-wright' WHERE id = ?").run(task.id);
  const result = handbackTask(task.id, "sys-wright", "this is memo work, not shell work — not my area");
  assert.equal(result.ok, true, "the first hand-back is honest incapacity, honored");
  const row = factoryDb().prepare("SELECT state, owner FROM tasks WHERE id = ?").get(task.id) as any;
  assert.equal(row.state, "ready", "back to the pool");
  assert.equal(row.owner, null, "ownerless — who hands back holds nothing");
  assert.deepEqual(handbackExclusions(task.id), ["sys-wright"], "the exclusion is the append-only truth");
  const event = factoryDb().prepare("SELECT detail FROM task_events WHERE task_id = ? AND kind = 'handed_back'").get(task.id) as any;
  assert.ok(JSON.parse(event.detail).reason.includes("memo work"), "the reason is witnessed — the person reads WHY");
});

test("ONE HOP IS THE LAW: the second hand-back refuses, exactly as kwant", async () => {
  const { handbackTask } = await import("../src/kernel/fit.ts");
  const task = createTask({ title: "hot potato shape", acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'working', owner = 'sys-wright' WHERE id = ?").run(task.id);
  handbackTask(task.id, "sys-wright", "first hop — honest");
  factoryDb().prepare("UPDATE tasks SET state = 'working', owner = 'memo-clerk' WHERE id = ?").run(task.id);
  const second = handbackTask(task.id, "memo-clerk", "me neither");
  assert.equal(second.ok, false, "the potato stops here — no hot-potato routing");
  assert.match(second.reason!, /one hop is the law/, "the refusal teaches the honest alternatives");
});

test("hand-back requires ownership, reason, and work in hand — never abandonment", async () => {
  const { handbackTask } = await import("../src/kernel/fit.ts");
  const task = createTask({ title: "guarded handback", acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'working', owner = 'memo-clerk' WHERE id = ?").run(task.id);
  const noReason = handbackTask(task.id, "memo-clerk", "");
  assert.equal(noReason.ok, false, "reasonless hand-back is abandonment — refused");
  const wrongOwner = handbackTask(task.id, "sys-wright", "not even mine");
  assert.equal(wrongOwner.ok, false, "you cannot hand back what you do not hold");
  const ghost = handbackTask("no-such-task", "memo-clerk", "x");
  assert.equal(ghost.ok, false);
});

test("the exclusion holds in assignment: the hander-back is never re-picked", async () => {
  const { assignByFit } = await import("../src/kernel/fit.ts");
  // memo-clerk covers 'memo' — without exclusion it wins; excluded, the shape falls through
  const normal = assignByFit("write the memo", "memo-writing");
  assert.equal(normal.entity, "memo-clerk", "baseline: the specialist wins");
  const excluded = assignByFit("write the memo", "memo-writing", { exclude: ["memo-clerk"] });
  assert.notEqual(excluded.entity, "memo-clerk", "the exclusion is structural — honest incapacity must not loop");
});

test("THE TICK INTEGRATION: handed-back work re-assigns away from the hander", async () => {
  const { runnerTick } = await import("../src/kernel/runner.ts");
  const { handbackTask } = await import("../src/kernel/fit.ts");
  const task = createTask({ title: "write the memo for the newsletter", acceptance: "x", createdBy: "person", taskClass: "memo-writing" });
  factoryDb().prepare("UPDATE tasks SET state = 'working', owner = 'memo-clerk' WHERE id = ?").run(task.id);
  handbackTask(task.id, "memo-clerk", "demonstrating the re-pick");
  const owners: string[] = [];
  const spy = async (prompt: string, ws: string, workerId: string) => {
    owners.push(workerId);
    return { reply: "done", steps: 1, tokensUsed: 3 };
  };
  await runnerTick(spy as any, () => mkdtempSync(join(tmpdir(), "a0-hb-work-")));
  await new Promise((r) => setTimeout(r, 400));
  assert.ok(!owners.includes("memo-clerk"), "the hander is never re-picked — the loop cannot form");
});

test("HDC: morphology routes where spelling fails — memorandum is memo-shaped", async () => {
  // self-contained: a fresh specialist whose nature is DECLARED covers plus
  // its own verified work — the doctrine stands without accumulated state
  const { composeEntity } = await import("../src/kernel/entities.ts");
  composeEntity({ name: "dispatch-clerk", role: "worker", roster: ["cap.fs-write"], covers: ["dispatch", "bulletin"], createdBy: "person" });
  const t = createTask({ title: "write the dispatch for the all-hands bulletin", acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'verified', owner = 'dispatch-clerk' WHERE id = ?").run(t.id);
  const { assignByFit, hdcClassify } = await import("../src/kernel/fit.ts");
  // 'dispatches' / 'bulletin-board' — inflected shapes sharing no exact
  // cover word. exact evidence is impossible; only shape can speak
  const probe = "prepare the dispatches for the bulletin-board posting";
  const verdict = hdcClassify(probe);
  const assignment = assignByFit(probe, "never-seen-class");
  assert.equal(verdict.cls, "dispatch-clerk", "the hypervector knows the shape — morphology is geometry");
  assert.equal(assignment.entity, "dispatch-clerk", "the morphological shape routes — spelling is not shape");
  assert.equal(assignment.basis, "fit+hdc", "the basis names the channel that spoke");
  assert.ok(assignment.reasons.some((r) => r.includes("hypervector")), "the reason carries the margin — evidence, not magic");
  assert.ok(verdict.margin >= 0.04, `the margin is confident: ${verdict.margin.toFixed(3)}`);
});

test("HDC: noise stays silent — the margin gate is honest about unclassifiable shapes", async () => {
  const { hdcClassify } = await import("../src/kernel/fit.ts");
  const verdict = hdcClassify("xyzzy plugh blorple completely unrelated shape");
  assert.equal(verdict.confident, false, `noise margin ${verdict.margin.toFixed(3)} must stay under the confidence line`);
  const assignment = (await import("../src/kernel/fit.ts")).assignByFit("xyzzy plugh blorple completely unrelated", "never-seen-class");
  assert.notEqual(assignment.basis, "fit+hdc", "noise never rides the hypervector channel into an assignment");
});

test("HDC: vetoes still bind the hypervector — resemblance never triggers, but never excuses either", async () => {
  const { assignByFit } = await import("../src/kernel/fit.ts");
  // code-wright AVOIDS memo — even if the shape is memo-like, the veto binds.
  // the hypervector may speak, but the declared nature outranks every channel
  const assignment = assignByFit("the memorandum, drafted in typescript formatting", "general");
  assert.notEqual(assignment.entity, "code-wright", "the veto binds every channel — nature declared is nature kept");
});

test("HDC: corrections reshape the geometry — lessons bend the prototype", async () => {
  const { learnCorrection, hdcClassify } = await import("../src/kernel/fit.ts");
  // teach an unusual shape to code-wright, then watch classification bend
  learnCorrection("quintessential flux capacitor diagnostics", "code-wright");
  const verdict = hdcClassify("the quintessential flux capacitor diagnostics again");
  assert.equal(verdict.cls, "code-wright", "the lesson is geometry now — teaching bends the shape-vector itself");
});

test("HDC: proven work trains the prototype — nature is what you have verifiably done", async () => {
  const { hdcClassify } = await import("../src/kernel/fit.ts");
  // code-wright never declared anything about deployment — but it VERIFIED such work
  const t = createTask({ title: "deployment pipeline rollback procedure", acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'verified', owner = 'code-wright' WHERE id = ?").run(t.id);
  const verdict = hdcClassify("the deployment pipeline rollback procedure needs a rerun");
  assert.equal(verdict.cls, "code-wright", "verified work is nature — measurement become geometry, exactly as the doctrine says");
});

test("hand-back is TERMINAL in the loop — the turn ends, no ghost work follows", async () => {
  // earned live: an entity handed back mid-turn, kept working, and its
  // hand-in was refused as a ghost — noise plus a false crash record for
  // what was simply a turn that should have ended
  const { runLoop } = await import("../src/kernel/loop.ts");
  const { createServer } = await import("node:http");
  const task = createTask({ title: "terminal handback shape", acceptance: "x", createdBy: "person", taskClass: "terminal-hb" });
  const { addCheck, promoteIfReady, claimTask } = await import("../src/kernel/factory.ts");
  addCheck(task.id, { kind: "file_exists", spec: { path: "x" }, requestedBy: "person" });
  promoteIfReady(task.id);
  claimTask(task.id, "hb-worker");
  let calls = 0;
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      calls++;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ message: { role: "assistant", content: "", tool_calls: [
        { function: { name: "task.handback", arguments: { reason: "not my shape — honestly" } } },
      ] }, done: true, prompt_eval_count: 1, eval_count: 1 }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as any).port}`;
  const result = await runLoop("work the task", [], {
    mainModel: { provider: "ollama", model: "mock", endpoint: url },
    systemPrompt: "test",
    tier: "project_auto",
    projectRoot: process.cwd(),
    maxSteps: 6,
    requestApproval: async () => true,
    agentId: "hb-worker",
    taskId: task.id,
  } as any);
  server.close();
  assert.equal(result.stopped, "handed_back", "the turn ended structurally — not by the model's discretion, by the machinery's law");
  assert.equal(calls, 1, `exactly one inference — nothing burns after renunciation, got ${calls}`);
  assert.ok(result.reply.includes("no longer mine"), "the reply says the truth");
});

test("the cycle never submits what the worker no longer owns — no false crash, no ghost review", async () => {
  const { runTaskCycle, createTask: mkTask, getTask, factoryDb: fdb } = await import("../src/kernel/factory.ts");
  const task = mkTask({ title: "mid-turn renunciation", acceptance: "x", createdBy: "person", taskClass: "midturn-hb" });
  const { addCheck } = await import("../src/kernel/factory.ts");
  addCheck(task.id, { kind: "file_exists", spec: { path: "x" }, requestedBy: "person" });
  const { handbackTask } = await import("../src/kernel/fit.ts");
  // the executor hands back mid-turn, then returns a normal-looking reply —
  // exactly the ghost sequence the live floor produced
  const executor = async () => {
    handbackTask(task.id, "hb-worker2", "renounced mid-turn — honestly");
    return { reply: "here is my work product", steps: 2, tokensUsed: 100, stopped: "handed_back" };
  };
  const result = await runTaskCycle(task.id, "hb-worker2", process.cwd(), executor as any);
  assert.match(result.reason, /left the worker's hands|hand-back stands/, `honest end: ${result.reason}`);
  const t = getTask(task.id)!;
  assert.notEqual(t.state, "review", "nothing ghost-submits to review");
  const crashes = fdb().prepare("SELECT COUNT(*) c FROM failures WHERE task_id = ? AND source = 'worker_crash'").get(task.id) as any;
  assert.equal(crashes.c, 0, "no false crash record — a hand-back is not a crash");
});

test("the class word is the task's declared shape — covers meet it even when the text never repeats it", async () => {
  // earned live: the mesh live-fire posted a class-'scan' task whose text
  // said only 'mesh transmission probe' — the scan-covering specialist
  // scored zero and the pool took work shaped exactly like its nature
  const { composeEntity } = await import("../src/kernel/entities.ts");
  composeEntity({ name: "class-scan-specialist", role: "worker", roster: [], covers: ["scan"], createdBy: "person" });
  const hit = scoreEntity("mesh transmission probe — deliver a note", "scan", { name: "class-scan-specialist", covers: ["scan"] } as any);
  assert.ok(hit.fit >= 0.4, `the class word must reach the covers — got fit ${hit.fit}`);
  assert.ok(hit.reasons.some((r) => r.includes("scan")), "the basis names the meeting");
  // and 'general' is no class at all — it contributes nothing, never noise-matches
  composeEntity({ name: "general-cover-trap", role: "worker", roster: [], covers: ["general"], createdBy: "person" });
  const trap = scoreEntity("any work at all", "general", { name: "general-cover-trap", covers: ["general"] } as any);
  assert.equal(trap.fit, 0, "'general' is the ABSENCE of a class — it must never match");
});
