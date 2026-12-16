// mission folder law tests — first-class workspace isolation.
// work lands in its mission's folder, never loose in the daemon root.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-mf-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, promoteIfReady, getTask } from "../src/kernel/factory.ts";
import { createMission, activateMission } from "../src/kernel/executive.ts";

function missionWithTasks(goal: string, titles: string[]): { missionId: string; taskIds: string[] } {
  const missionId = createMission({ title: goal, goal, createdBy: "person" });
  const taskIds = titles.map((t) => createTask({ title: t, acceptance: "done", createdBy: "person", missionId, taskClass: "mfclass" }).id);
  return { missionId, taskIds };
}
import { runnerTick, runnerStatus } from "../src/kernel/runner.ts";
import { factoryDb } from "../src/kernel/factory.ts";

function factoryDbPriority(taskId: string): void {
  factoryDb().prepare("UPDATE tasks SET priority = 99 WHERE id = ?").run(taskId);
}
function runnerBusy(): boolean {
  return runnerStatus().slots > 0;
}

test("activation materializes the mission folder — the workspace is real, not nominal", () => {
  // plan a mission through the real machinery: a draft, then the person's commit
  const planned = missionWithTasks("mission folder proof", ["write in the folder"]);
  const result = activateMission(planned.missionId, "person");
  assert.equal(result.ok, true);
  const folder = join(process.cwd(), ".agent-missions", planned.missionId);
  assert.ok(existsSync(folder), "the folder exists on disk — isolation is physical, not a label");
});

test("mission tasks inherit the folder at activation", () => {
  const planned = missionWithTasks("inheritance proof", ["inheriting task"]);
  activateMission(planned.missionId, "person");
  const tasks = planned.taskIds.map((id: string) => getTask(id)!);
  const folder = join(process.cwd(), ".agent-missions", planned.missionId);
  for (const t of tasks) {
    assert.equal(t.workspace, folder, "the task knows its folder — the runner will land work there");
  }
});

test("the runner lands work in the mission folder, not the daemon root", async () => {
  const planned = missionWithTasks("execution isolation proof", ["isolated work"]);
  activateMission(planned.missionId, "person");
  const taskId = planned.taskIds[0];
  factoryDbPriority(taskId);
  addCheck(taskId, { kind: "file_exists", spec: { path: "out.txt" }, requestedBy: "person" });
  promoteIfReady(taskId);
  const executor = async (_p: string, ws: string) => {
    mkdirSync(ws, { recursive: true });
    writeFileSync(join(ws, "out.txt"), "isolated");
    return { reply: "done", steps: 1, tokensUsed: 50 };
  };
  const alienDefault = mkdtempSync(join(tmpdir(), "a0-mf-alien-"));
  await runnerTick(executor, () => alienDefault);
  const folder2 = join(process.cwd(), ".agent-missions", planned.missionId);
  const deadline = Date.now() + 6000;
  while (!existsSync(join(folder2, "out.txt")) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 60));
    if (!runnerBusy()) await runnerTick(executor, () => alienDefault); // later ticks pick it if the first was crowded out — the pacemaker keeps pacing
  }
  const folder = join(process.cwd(), ".agent-missions", planned.missionId);
  assert.ok(existsSync(join(folder, "out.txt")), "the work landed in the MISSION folder");
  assert.ok(!existsSync(join(alienDefault, "out.txt")), "never in the runner's default — the task's own folder wins");
});

test("standalone work honestly defaults — no folder means the daemon root, admitted", async () => {
  const ws = mkdtempSync(join(tmpdir(), "a0-mf-default-"));
  const task = createTask({ title: "standalone", acceptance: "x", createdBy: "person", taskClass: "mfclass" });
  assert.equal(getTask(task.id)!.workspace ?? null, null, "standalone tasks carry no folder — the default is honest, not pretended");
  void ws;
});
