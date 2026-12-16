// the floor-connection law test: deterministic execution, zero model,
// and the checks — not the chain — decide done-ness.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-compfloor-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, addCheck, getTask, factoryDb } from "../src/kernel/factory.ts";
import { seedComponents, registerWorkflow, runWorkflowTask } from "../src/kernel/components.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-compfloor-work-"));
seedComponents();

test("DETERMINISTIC TASK EXECUTION: no model, full lifecycle, checks decide", () => {
  // a workflow that writes output.txt inside the workspace
  registerWorkflow({
    name: "output-writer",
    chain: [{ use: "text.trim" }, { use: "file.write-output" }],
    sampleInput: "  sample content  ",
    createdBy: "person",
    workspace: WORK,
  });
  // the floor contract: output.txt must contain the magic word
  const task = createTask({
    title: "Produce output.txt containing HELLO",
    acceptance: "output.txt exists containing HELLO",
    createdBy: "person",
    taskClass: "text-production",
  });
  addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "HELLO" }, requestedBy: "person" });
  // execute deterministically — ZERO inference happened in this test
  const result = runWorkflowTask(task.id, "output-writer", "  HELLO WORLD  ", WORK, "component-executor");
  assert.equal(result.deterministic, true);
  assert.equal(result.verdict, "verified", `verified by execution — ${result.reason}`);
  // independent confirmation outside the machinery
  assert.ok(existsSync(join(WORK, "output.txt")));
  assert.match(readFileSync(join(WORK, "output.txt"), "utf8"), /HELLO/);
  // the evidence is system-witnessed
  const evidence = factoryDb().prepare("SELECT * FROM evidence WHERE task_id = ?").all(task.id) as any[];
  assert.ok(evidence.length >= 1, "evidence attached");
  assert.equal(evidence[0].captured_by, "floor", "the floor witnessed it — no self-report");
  assert.match(evidence[0].excerpt, /outputHash/, "the excerpt carries the hash");
  // the full execution record — untruncated — lives in the append-only runs ledger
  const runs = factoryDb().prepare("SELECT * FROM component_runs ORDER BY created_at DESC LIMIT 1").all() as any[];
  assert.ok(runs.length >= 1, "the run is ledgered");
  const trace = JSON.parse(runs[0].trace);
  assert.equal(trace.length, 2, "the full chain trace is evidence");
  assert.ok(runs[0].output_hash, "the output is hashed in the ledger");
});

test("THE LYING CHAIN test-in-miniature: correct execution, wrong content — checks catch it", () => {
  const task = createTask({
    title: "Produce output.txt containing REQUIRED-WORD",
    acceptance: "output.txt exists containing REQUIRED-WORD",
    createdBy: "person",
    taskClass: "text-production",
  });
  addCheck(task.id, { kind: "file_contains", spec: { path: "output.txt", text: "REQUIRED-WORD" }, requestedBy: "person" });
  // the chain runs perfectly — but writes the wrong content.
  // execution success is not task success: the CHECKS decide
  const result = runWorkflowTask(task.id, "output-writer", "  wrong content entirely  ", WORK, "component-executor-2");
  assert.notEqual(result.verdict, "verified", "the chain executed fine and the task still fails — checks are the law");
  assert.equal(getTask(task.id)!.state !== "verified", true, "not verified — honest failure");
});

test("unregistered workflows refuse — no such composition is no such execution", () => {
  const task = createTask({ title: "x", acceptance: "y", createdBy: "person", taskClass: "text-production" });
  assert.throws(() => {
    runWorkflowTask(task.id, "nonexistent-workflow", null, WORK, "w");
  }, /unknown workflow/, "refused honestly");
});
