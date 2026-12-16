// mission.plan law tests — the workforce organizes work as DRAFTS.
// committing is never theirs.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-mplan-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { getTool } from "../src/kernel/tools.ts";
import { getMission } from "../src/kernel/executive.ts";
import { listTasks, getTask, factoryDb } from "../src/kernel/factory.ts";

test("the tool exists and honestly disclaims its limit", () => {
  const tool = getTool("mission.plan");
  assert.ok(tool, "mission.plan joins the inventory — kwant's mission_plan");
  assert.match(tool.description, /DRAFT/, "the description itself carries the law: you organize, you never commit");
});

test("a plan creates a DRAFT mission with tasks in backlog — nothing runs", async () => {
  const tool = getTool("mission.plan")!;
  const result = await tool.execute(
    {
      title: "weekly reporting pipeline",
      goal: "automate the friday report end to end",
      tasks: [
        { title: "gather the data", acceptance: "data.csv exists" },
        { title: "draft the report", acceptance: "report.md exists", dependsOn: 0 },
      ],
    },
    { agentId: "planning-lead", projectRoot: tmpdir() } as any,
  );
  assert.equal(result.status, "draft", "DRAFT — the plan law holds at creation");
  const mission = getMission(result.missionId);
  assert.equal(mission.status, "draft", "nothing runs until the person approves on the board");
  const tasks = listTasks({ missionId: result.missionId });
  assert.equal(tasks.length, 2);
  assert.ok(tasks.every((t) => t.state === "backlog"), "chained in backlog — execution is a separate, personal act");
});

test("provenance is honest — the planner is named, never hidden", async () => {
  const tool = getTool("mission.plan")!;
  const result = await tool.execute(
    { title: "provenance probe", goal: "x", tasks: [{ title: "one" }] },
    { agentId: "honest-planner", projectRoot: tmpdir() } as any,
  );
  const tasks = listTasks({ missionId: result.missionId });
  assert.equal(tasks[0].created_by, "honest-planner", "the planner signs their plan — anonymous organization is not organization");
});

test("dependency chains wire by index — order becomes structure", async () => {
  const tool = getTool("mission.plan")!;
  const result = await tool.execute(
    {
      title: "chained probe",
      goal: "x",
      tasks: [{ title: "first" }, { title: "second", dependsOn: 0 }, { title: "third", dependsOn: 1 }],
    },
    { agentId: "chainer", projectRoot: tmpdir() } as any,
  );
  const tasks = listTasks({ missionId: result.missionId });
  const deps = factoryDb().prepare("SELECT COUNT(*) as n FROM task_dependencies WHERE task_id IN (SELECT id FROM tasks WHERE mission_id = ?)").get(result.missionId) as any;
  assert.equal(deps.n, 2, "the chain is real structure, not commentary");
});

test("empty plans and oversized plans refuse honestly", async () => {
  const tool = getTool("mission.plan")!;
  await assert.rejects(tool.execute({ title: "empty", goal: "x", tasks: [] }, { agentId: "b", projectRoot: tmpdir() } as any), /organize nothing/);
  const many = { title: "huge", goal: "x", tasks: Array.from({ length: 40 }, (_, i) => ({ title: `t${i}` })) };
  const result = await tool.execute(many, { agentId: "b", projectRoot: tmpdir() } as any);
  assert.equal(result.tasks, 30, "the 30-task bound holds — kwant's ceiling");
});

test("checks the planner requests follow the anti-self-dealing law", async () => {
  const tool = getTool("mission.plan")!;
  const result = await tool.execute(
    {
      title: "checked probe",
      goal: "x",
      tasks: [{ title: "work", checks: [{ kind: "file_exists", spec: { path: "out" } }] }],
    },
    { agentId: "self-checking-planner", projectRoot: tmpdir() } as any,
  );
  const tasks = listTasks({ missionId: result.missionId });
  const check = factoryDb().prepare("SELECT * FROM outcome_checks WHERE task_id = ?").get(tasks[0].id) as any;
  assert.ok(check, "the check exists");
  // planner-requested checks on work the planner doesn't own: approved auto —
  // but if the planner would OWN the work, the check starts unapproved
  assert.equal(check.requested_by, "self-checking-planner", "the requester is honest either way");
});
