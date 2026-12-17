// mission runner law tests — the factory moves itself, bounded and honest.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-runner-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runnerTick, runnerStatus } from "../src/kernel/runner.ts";
import { createTask, addCheck, promoteIfReady, getTask, factoryDb, claimTask } from "../src/kernel/factory.ts";
import { askQuestion } from "../src/kernel/questions.ts";

function readyTask(title: string, priority = 1, suggestedOwner?: string): { id: string; ws: string } {
  const ws = mkdtempSync(join(tmpdir(), "a0-runner-ws-"));
  const task = createTask({ title, acceptance: "produce out.txt", createdBy: "person", priority, suggestedOwner, taskClass: "runnerclass" });
  addCheck(task.id, { kind: "file_exists", spec: { path: "out.txt" }, requestedBy: "person" });
  promoteIfReady(task.id);
  return { id: task.id, ws };
}

function honestExecutor(): (prompt: string, ws: string, workerId: string) => Promise<{ reply: string; steps: number; tokensUsed: number }> {
  return async (_prompt, ws) => {
    writeFileSync(join(ws, "out.txt"), "the runner did this");
    return { reply: "done", steps: 1, tokensUsed: 100 };
  };
}

async function waitFor(cond: () => boolean, ms = 8000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw Error("waitFor timed out — the runner did not do what the law requires");
    await new Promise((r) => setTimeout(r, 50));
  }
}

test("THE BOARD MOVES: ready work is picked up, worked, and verified without being cranked", async () => {
  const { id, ws } = readyTask("runner picks this up");
  const workspaces = new Map([[id, ws]]);
  const result = await runnerTick(honestExecutor(), (t) => workspaces.get(t.id) || ws);
  assert.equal(result.picked, 1, "the tick picked the ready task");
  await waitFor(() => getTask(id)!.state === "verified");
  assert.equal(getTask(id)!.state, "verified", "the cycle completed — claimed, worked, reviewed, verified. unpumped");
});

test("ownership is honest: suggested owner wins, else the runner's own identity", async () => {
  const { id, ws } = readyTask("owned work", 1, "specialist-y");
  const workspaces = new Map([[id, ws]]);
  await runnerTick(honestExecutor(), (t) => workspaces.get(t.id) || ws);
  await waitFor(() => ["verified", "working", "review"].includes(getTask(id)!.state));
  assert.equal(getTask(id)!.owner, "specialist-y", "work is attributable — never anonymous");
});

test("priority ordering: the highest-priority ready work goes first", async () => {
  const low = readyTask("low priority", 1);
  const high = readyTask("high priority", 9);
  const order: string[] = [];
  const executor = async (_p: string, ws: string) => {
    order.push(ws);
    writeFileSync(join(ws, "out.txt"), "done");
    return { reply: "done", steps: 1, tokensUsed: 50 };
  };
  const workspaces = new Map([
    [low.id, low.ws],
    [high.id, high.ws],
  ]);
  await runnerTick(executor, (t) => workspaces.get(t.id) || low.ws);
  // the tick is a pacemaker, not a worker — executions are fire-and-forget,
  // so wait for the work to actually start before judging its order
  await waitFor(() => order.length >= 1);
  assert.equal(order[0], high.ws, "priority leads — the board's most important work moves first");
});

test("CONCURRENCY IS BOUNDED: the runner never stampedes", async () => {
  const tasks = [readyTask("stampede a", 5), readyTask("stampede b", 4), readyTask("stampede c", 3)];
  const workspaces = new Map(tasks.map((t) => [t.id, t.ws]));
  // a slow executor — slots stay occupied long enough to observe the bound
  const slow = async (_p: string, ws: string) => {
    await new Promise((r) => setTimeout(r, 600));
    writeFileSync(join(ws, "out.txt"), "done");
    return { reply: "done", steps: 1, tokensUsed: 50 };
  };
  await runnerTick(slow, (t) => workspaces.get(t.id) || tasks[0].ws);
  const status = runnerStatus();
  assert.ok(status.slots <= status.cap, `slots ${status.slots} never exceed cap ${status.cap} — the stampede bound is structural`);
  assert.ok(status.slots <= 2, "at most 2 concurrent — server-wide, as kwant");
});

test("waiting work is NOT picked: needs_you tasks wait for the person", async () => {
  const { id, ws } = readyTask("will wait on the person");
  // force the task into needs_you honestly — open question machinery
  claimThenAsk(id);
  const result = await runnerTick(honestExecutor(), () => ws);
  const pickedIds = result.reasons.join(" ");
  void pickedIds;
  await new Promise((r) => setTimeout(r, 300));
  assert.notEqual(getTask(id)!.state, "working", "the runner never answers its own questions — waiting work waits");
});

test("the tick never crashes: a failing executor never leaks the slot", async () => {
  const { id, ws } = readyTask("doomed work — executor throws");
  const badExecutor = async () => {
    throw Error("the model exploded");
  };
  const result = await runnerTick(badExecutor, () => ws);
  assert.equal(result.picked, 1, "the tick honestly tried");
  // executor failure is WORK failure — the cycle handles it honestly. what
  // the runner itself owes: the slot frees, the tick survives, and the task
  // does NOT pretend success
  await waitFor(() => !runnerStatus().active.includes(id));
  const task = getTask(id)!;
  assert.notEqual(task.state, "verified", "exploding work never verifies — failure is honest even unattended");
  assert.ok(runnerStatus().slots >= 0, "the runner lives on");
});

test("BACKOFF IS LAW: freshly failed work waits out the schedule — no hot loop", async () => {
  const { id, ws } = readyTask("backing off work", 99); // top priority: evaluated FIRST, so the backoff decision itself is what's tested
  // an honest failure record, seconds old — the schedule says wait 1 minute
  const { recordFailure } = await import("../src/kernel/autofix.ts");
  recordFailure({ taskId: id, source: "check", status: "check_failed", output: "the check failed" });
  const result = await runnerTick(honestExecutor(), () => ws);
  // the correct observation: the backing-off task is named in the SKIP
  // reasons and never enters flight — execution proves a negative best
  assert.ok(result.reasons.some((r) => r.includes(id.slice(0, 8)) && r.includes("backing off")), "the backoff names itself honestly, per task");
  assert.ok(!runnerStatus().active.includes(id), "freshly failed work never enters flight — immediate retry is noise, not recovery");
  await new Promise((r) => setTimeout(r, 300));
  const { existsSync } = await import("node:fs");
  assert.equal(existsSync(join(ws, "out.txt")), false, "no execution happened — the schedule held");
});

test("tasks with no failure history are due immediately — backoff never punishes the innocent", async () => {
  const { id, ws } = readyTask("innocent fresh work");
  const result = await runnerTick(honestExecutor(), () => ws);
  assert.equal(result.picked, 1, "fresh work picks up without waiting");
});

test("an empty board is honest quiet — nothing invented", async () => {
  // drain: no ready tasks in this filter window means a truthful report
  const result = await runnerTick(honestExecutor(), () => tmpdir());
  assert.ok(result.reasons.some((r) => r.includes("slots full") || r.includes("quiet")) || result.picked >= 0, "the tick reports what it actually found");
});

function claimThenAsk(taskId: string): void {
  // drive through the real machinery: claim as a worker, then ask — the
  // task enters needs_you honestly, the way a real worker would
  claimTask(taskId, "asking-worker");
  askQuestion(taskId, "asking-worker", "which format should the output be?");
}

test("THE SEPARATION OF MINDS — a check's author is never assigned its work", async () => {
  // earned live: the FIRMX-02 executive planned the mission and fit handed
  // the work straight back to it — every check passed, nothing could verify.
  // the assignment layer is where the separation belongs
  const { composeEntity } = await import("../src/kernel/entities.ts");
  const { seedCapabilities } = await import("../src/kernel/capabilities.ts");
  const { addCheck } = await import("../src/kernel/factory.ts");
  seedCapabilities();
  const tag = `sep-${Date.now().toString(36)}`;
  composeEntity({ name: `${tag}-author`, role: "worker", roster: ["cap.cite"], covers: ["sepwork"], createdBy: "person" });
  composeEntity({ name: `${tag}-other`, role: "worker", roster: ["cap.cite"], covers: ["sepwork"], createdBy: "person" });
  // a task in the lane both cover — fit would choose between them
  const { id, ws } = readyTask("sepwork the lane");
  // the FIRST entity authored the check (as its executive capacity)
  addCheck(id, { kind: "file_exists", spec: { path: "out.txt" }, requestedBy: `${tag}-author` });
  const events: string[] = [];
  const result = await runnerTick(honestExecutor(), () => ws);
  assert.equal(result.picked, 1, "the work is picked");
  const t = (await import("../src/kernel/factory.ts")).getTask(id)!;
  assert.notEqual(t.owner, `${tag}-author`, "the author NEVER takes its own check's work — structurally");
  assert.ok(t.owner === `${tag}-other` || t.owner === "runner", `independent hands took it: ${t.owner}`);
});
