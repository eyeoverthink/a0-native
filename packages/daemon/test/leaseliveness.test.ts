// lease-liveness laws — earned live 2026-12-17: a gpt-oss:20b reasoning turn
// legitimately outlasted its 30-minute lease. the lease expired mid-work, the
// task was reclaimed, two overlapping turns of the same task ran at once, and
// the machine drowned in doubled inference. leases exist to reclaim DEAD work
// — never to interrupt LIVE work. the measure of life is motion, not the clock.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-lease-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createTask, claimTask, expireLeases, getTask, factoryDb } from "../src/kernel/factory.ts";
import { beginExecution, stepStart, endExecution, resetActivity, liveActivity } from "../src/kernel/liveactivity.ts";

function workingTask(title: string, worker = "worker-live"): string {
  const t = createTask({ title: title + Date.now(), acceptance: "x", createdBy: "person" });
  factoryDb().prepare("UPDATE tasks SET state = 'ready' WHERE id = ?").run(t.id);
  claimTask(t.id, worker);
  // force the lease into the past — the clock says expired
  factoryDb().prepare("UPDATE agent_claims SET expires_at = datetime('now', '-1 minute') WHERE task_id = ?").run(t.id);
  return t.id;
}

test("DEAD work expires as it always did — no activity is no evidence of life", () => {
  resetActivity();
  const id = workingTask("dead-work-", "worker-dead");
  const returned = expireLeases();
  assert.ok(returned.includes(id), "the dead task returned to the pool");
  assert.equal(getTask(id)!.state, "ready");
});

test("LIVE work extends, never expires — a step in motion is proof of life", () => {
  resetActivity();
  const id = workingTask("live-work-", "worker-live2");
  beginExecution(id, "worker-live2");
  stepStart(id, "thinking", "reasoning about the work");
  const returned = expireLeases();
  assert.ok(!returned.includes(id), "live work is NOT reclaimed");
  assert.equal(getTask(id)!.state, "working", "still working — uninterrupted");
  const lease = factoryDb().prepare("SELECT expires_at, released_at FROM agent_claims WHERE task_id = ?").get(id) as any;
  assert.ok(!lease.released_at, "the claim was never released");
  assert.ok(lease.expires_at > new Date().toISOString().replace("T", " ").slice(0, 19), "the lease extended forward");
  const ev = factoryDb().prepare("SELECT kind FROM task_events WHERE task_id = ? AND kind = 'lease_extended'").get(id);
  assert.ok(ev, "the extension is witnessed — the floor never silently rewrites time");
  endExecution(id);
});

test("a JUST-ENDED turn reads as grace, not death — motion inside the window is motion", () => {
  resetActivity();
  const id = workingTask("grace-work-", "worker-grace");
  beginExecution(id, "worker-live");
  stepStart(id, "thinking", "did some work");
  endExecution(id); // ended seconds ago — the final beat is inside the window
  const returned = expireLeases();
  assert.ok(!returned.includes(id), "the grace protects the hand-in moment — the cycle is submitting right now");
  // and the deeper law: once motion truly stops beyond the window, expiry proceeds.
  // (the window itself is 15 minutes — the watchdog bounds honest inference inside it,
  // so production work can never legitimately sit silent that long)
});
