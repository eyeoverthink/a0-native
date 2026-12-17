// pulse laws — the nervous system answers to attack.
// doctrine under test: observability never authority, bounded observers,
// dead clients reaped, the ledger never depends on the stream.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-pulse-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pulseEmit, addPulseClient, dropPulseClient, pulseClientCount, resetPulse } from "../src/kernel/pulse.ts";
import { event, factoryDb, createTask } from "../src/kernel/factory.ts";

test("what the ledger witnesses, the pulse pushes — the beat carries the envelope", () => {
  resetPulse();
  const beats: any[] = [];
  addPulseClient((chunk) => {
    const line = chunk.replace(/^data: /, "").trim();
    if (line.startsWith("{")) beats.push(JSON.parse(line));
    return true;
  });
  const t = createTask({ title: "pulse witness " + Date.now(), acceptance: "x", createdBy: "person" });
  event(factoryDb(), t.id, null, "test_beat", "kwant", { probe: 1 }, "backlog", "ready");
  assert.ok(beats.some((b) => b.kind === "test_beat" && b.actor === "kwant"), "the ledger write arrived as a pushed beat");
  const beat = beats.find((b) => b.kind === "test_beat");
  assert.equal(beat.detail.from, "backlog");
  assert.equal(beat.detail.to, "ready");
});

test("OBSERVABILITY NEVER AUTHORITY: the stream carries envelopes, and the ledger stands even with no observers", () => {
  resetPulse(); // no clients at all
  const t = createTask({ title: "pulse none " + Date.now(), acceptance: "x", createdBy: "person" });
  event(factoryDb(), t.id, null, "witness_without_observers", "kwant", {});
  const row = factoryDb().prepare("SELECT kind FROM task_events WHERE kind = 'witness_without_observers'").get() as any;
  assert.ok(row, "the ledger records regardless — the stream is weather, never the truth");
});

test("dead clients are REAPED silently — weather, never error", () => {
  resetPulse();
  const good: string[] = [];
  addPulseClient(() => {
    throw new Error("the observer died mid-write");
  });
  addPulseClient((chunk) => {
    good.push(chunk);
    return true;
  });
  assert.doesNotThrow(() => pulseEmit({ kind: "probe", task_id: null, mission_id: null, actor: "test", at: new Date().toISOString() }));
  assert.equal(pulseClientCount(), 1, "the dead client was reaped — the living one remains");
  assert.equal(good.length, 1, "the living observer still receives");
});

test("the observer BOUND is honest — refusal at the cap, never silent overflow", () => {
  resetPulse();
  let admitted = 0;
  while (addPulseClient(() => true)) admitted++;
  assert.equal(admitted, 32, "the bound is exact");
  assert.equal(addPulseClient(() => true), false, "the 33rd observer is refused honestly, never dropped silently onto the floor");
});

test("a client returning false is reaped — backpressure is death on the wire", () => {
  resetPulse();
  addPulseClient(() => false); // write failed — the connection is gone
  pulseEmit({ kind: "probe", task_id: null, mission_id: null, actor: "test", at: new Date().toISOString() });
  assert.equal(pulseClientCount(), 0, "false means gone — reaped without ceremony");
});
