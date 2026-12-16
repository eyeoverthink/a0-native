// live activity laws — the operator watches work AS it happens, and every
// step ends how it honestly ended. kwant's doctrine, test-verified.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-liveact-home-"));

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  beginExecution, stepStart, stepEnd, endExecution, liveActivity, resetActivity,
} from "../src/kernel/liveactivity.ts";

beforeEach(() => resetActivity());

test("steps track their lifecycle — running open, ended measured", () => {
  beginExecution("task-1", "worker-a");
  const s = stepStart("task-1", "thinking", "Thinking");
  const live = liveActivity();
  assert.equal(live.length, 1);
  assert.equal(live[0].steps[0].status, "running");
  assert.equal(live[0].steps[0].ended_at, undefined, "an open step has no end — it has not ended");
  stepEnd("task-1", s, "ok");
  const after = liveActivity()[0].steps[0];
  assert.equal(after.status, "ok");
  assert.ok(after.ended_at, "ended steps witness their end");
  assert.ok(typeof after.duration_ms === "number" && after.duration_ms >= 0, "duration is measured truth");
});

test("approval waits are 'waiting', not 'running' — the distinction IS the information", () => {
  beginExecution("task-2", "worker-b");
  const s = stepStart("task-2", "approval", "Waiting for approval: shell.exec", { waiting: true });
  assert.equal(liveActivity()[0].steps[0].status, "waiting");
  stepEnd("task-2", s, "done", "approved");
  assert.equal(liveActivity()[0].steps[0].status, "done");
});

test("kwant's exact honesty: declined is not failed — 'you said no; nothing ran'", () => {
  beginExecution("task-3", "worker-c");
  const s = stepStart("task-3", "tool", "shell.exec", { tool: "shell.exec" });
  stepEnd("task-3", s, "declined", "you said no; nothing ran");
  const step = liveActivity()[0].steps[0];
  assert.equal(step.status, "declined");
  assert.equal(step.detail, "you said no; nothing ran");
  assert.notEqual(step.status, "failed", "nothing failing is different from nothing being allowed");
});

test("THE CRASH LAW: endExecution stops every open step — nothing stays running when nothing is", () => {
  beginExecution("task-4", "worker-d");
  stepStart("task-4", "thinking", "Thinking");
  stepStart("task-4", "tool", "fs.write", { tool: "fs.write" });
  const ended = stepStart("task-4", "tool", "fs.read", { tool: "fs.read" });
  stepEnd("task-4", ended, "ok");
  endExecution("task-4");
  const steps = liveActivity()[0].steps;
  assert.equal(steps[0].status, "stopped", "the open thinking step admits the stop");
  assert.equal(steps[1].status, "stopped", "the open tool step admits the stop");
  assert.equal(steps[2].status, "ok", "honestly-ended steps keep their truth — the crash does not rewrite history");
  assert.ok(steps[0].duration_ms! >= 0, "stopped steps measure what they lived");
});

test("an ended step never re-ends — history is append-only", () => {
  beginExecution("task-5", "worker-e");
  const s = stepStart("task-5", "tool", "fs.read", { tool: "fs.read" });
  stepEnd("task-5", s, "ok");
  const firstEnd = liveActivity()[0].steps[0].ended_at;
  stepEnd("task-5", s, "failed", "late rewrite attempt");
  const step = liveActivity()[0].steps[0];
  assert.equal(step.status, "ok", "the first ending is the truth");
  assert.equal(step.ended_at, firstEnd);
});

test("THE REDACTION LAW: secrets in titles and details never reach the surface at all", () => {
  beginExecution("task-6", "worker-f");
  stepStart("task-6", "tool", "shell.exec", {
    tool: "shell.exec",
    detail: `curl -H "Authorization: Bearer sk-test-secretkey-123456" https://api.example.com`,
  });
  const step = liveActivity()[0].steps[0];
  assert.ok(!step.detail!.includes("sk-test-secretkey-123456"), "the secret is redacted AT WRITE — what is stored is already safe");
});

test("ephemeral truth: unknown keys are no-ops, never errors", () => {
  // activity is what is happening now — writing to a finished execution
  // is the past tense, and the past does not change
  stepStart("never-began", "thinking", "orphan");
  stepEnd("never-began", "s999", "ok");
  endExecution("never-began");
  assert.equal(liveActivity().length, 0, "nothing conjured from nothing");
});

test("multiple executions track independently — the floor parallelizes honestly", () => {
  beginExecution("task-7a", "worker-g");
  beginExecution("task-7b", "worker-h");
  stepStart("task-7a", "thinking", "Thinking");
  stepStart("task-7b", "tool", "shell.exec", { tool: "shell.exec" });
  const live = liveActivity();
  assert.equal(live.length, 2);
  const a = live.find((e) => e.key === "task-7a")!;
  const b = live.find((e) => e.key === "task-7b")!;
  assert.equal(a.steps[0].kind, "thinking");
  assert.equal(b.steps[0].kind, "tool");
  assert.equal(a.worker, "worker-g");
  assert.equal(b.worker, "worker-h");
});
