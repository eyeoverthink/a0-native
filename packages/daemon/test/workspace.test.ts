// workspace doctrine laws — earned live 2026-12-17: the runner's fallback was
// the daemon's own cwd. production floor work wrote into the factory's source
// tree — the extraction-map artifact literally landed in packages/daemon and
// nearly committed to git. the daemon's tree is the factory's BODY; workers
// never write in it. each task gets its own mission folder, stable across turns.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-ws-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { taskWorkspace, createTask } from "../src/kernel/factory.ts";

test("each task gets its OWN folder inside the agent home — never the daemon tree", () => {
  const t = createTask({ title: "ws-isolation " + Date.now(), acceptance: "x", createdBy: "person" });
  const ws = taskWorkspace(t);
  assert.ok(ws.includes("factory-workspaces"), `workspace is the mission folder: ${ws}`);
  assert.ok(ws.includes(t.id), "keyed by the task itself");
  assert.ok(!ws.includes("a0-native"), "NEVER inside the daemon's own tree — the factory's body is not a workspace");
  assert.ok(existsSync(ws), "created on demand — the folder exists before the worker needs it");
});

test("the workspace is STABLE across turns — same task, same folder, every time", () => {
  const t = createTask({ title: "ws-stable " + Date.now(), acceptance: "x", createdBy: "person" });
  const first = taskWorkspace(t);
  const second = taskWorkspace(t);
  assert.equal(first, second, "a retry continues where the last attempt left off — memory of place");
});

test("two tasks never share a folder — isolation is per-mission", () => {
  const a = createTask({ title: "ws-a " + Date.now(), acceptance: "x", createdBy: "person" });
  const b = createTask({ title: "ws-b " + Date.now(), acceptance: "x", createdBy: "person" });
  assert.notEqual(taskWorkspace(a), taskWorkspace(b), "no cross-contamination between missions");
});

test("an explicit workspace WINS — the operator's choice is sovereign over the default", () => {
  const explicit = join(tmpdir(), "operator-chosen-" + Date.now());
  const t = createTask({ title: "ws-explicit " + Date.now(), acceptance: "x", createdBy: "person" });
  const ws = taskWorkspace({ id: t.id, workspace: explicit });
  assert.equal(ws, explicit, "the person said where — the system honors it exactly");
});
