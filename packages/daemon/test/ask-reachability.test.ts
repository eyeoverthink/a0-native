// the reachability law — regression coverage for a REAL bug found by audit:
// task.ask originally required the MODEL to pass taskId as input, but the
// worker is never told its task id. the tool existed in the inventory yet
// was unreachable in practice — a control that cannot be reached is not a
// control. the fix: task identity is system-side, like agent identity.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-askreach-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { getTool } from "../src/kernel/tools.ts";
import { createTask, getTask, claimTask, factoryDb } from "../src/kernel/factory.ts";

function workingTask(worker: string): string {
  const t = createTask({ title: `work for ${worker}`, acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(t.id);
  claimTask(t.id, worker);
  return t.id;
}

test("THE REACHABILITY LAW: the worker asks with NO id at all — the system knows the task", async () => {
  const tool = getTool("task.ask")!;
  const taskId = workingTask("reachable-worker");
  // the model supplies ONLY the question — exactly what a worker can know
  const result: any = await tool.execute(
    { question: "which format should the output use?", choices: ["json", "csv"] },
    { agentId: "reachable-worker", projectRoot: tmpdir(), taskId } as any,
  );
  assert.equal(result.ok ?? true, true, "the ask lands");
  assert.equal(getTask(taskId)!.state, "needs_you", "the task waits on the person — the machinery actually reached");
});

test("the schema itself carries the law — taskId is not even askable", () => {
  const tool = getTool("task.ask")!;
  assert.deepEqual(tool.inputSchema.required, ["question"], "only the question is required — identity is never the model's to supply");
  assert.ok(!("taskId" in (tool.inputSchema.properties || {})), "taskId removed from the schema entirely — a model cannot supply what does not exist");
});

test("a model attempting to name another task cannot — there is no input hole", async () => {
  const tool = getTool("task.ask")!;
  const mine = workingTask("honest-asker");
  const other = workingTask("other-owner");
  // even if a hostile model passes taskId in the raw arguments, the tool
  // ignores it — the system context is the only identity channel
  const result: any = await tool.execute(
    { taskId: other, question: "probing another task" } as any,
    { agentId: "honest-asker", projectRoot: tmpdir(), taskId: mine } as any,
  );
  assert.equal(getTask(mine)!.state, "needs_you", "the question lands on the REAL task");
  assert.notEqual(getTask(other)!.state, "needs_you", "the other task is untouched — identity is unforgeable end to end");
});

test("the contract prompt never needed the id — the tool description says just ask", () => {
  const tool = getTool("task.ask")!;
  assert.match(tool.description, /the system knows which task/, "the inventory text itself teaches reachability");
});

test("without a task in context, asking refuses honestly — questions belong to work being worked", async () => {
  const tool = getTool("task.ask")!;
  await assert.rejects(
    tool.execute({ question: "contextless probe" }, { agentId: "someone", projectRoot: tmpdir() } as any),
    /questions belong to work being worked/,
  );
});
