// timetravel + memory law tests. temp trees, real git, real rollback.
// isolation: agent home redirects to a temp dir — the operator's real
// memory and snapshots are never touched by tests. (read at call time,
// so setting it here is enough even with static imports.)
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-agenthome-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { snapshot, listSnapshots, rollback, diff } from "../src/kernel/timetravel.ts";
import { remember, recall, memoryStats } from "../src/kernel/memory.ts";

function tempProject(): string {
  const dir = mkdtempSync(join(tmpdir(), "a0-tt-"));
  mkdirSync(join(dir, "src"), { recursive: true });
  writeFileSync(join(dir, "src", "main.txt"), "version one");
  return dir;
}

test("snapshot: the present is witnessed and listed", () => {
  const root = tempProject();
  const snap = snapshot(root, "genesis");
  assert.ok(snap.commit.length >= 8, "commit hash returned");
  const list = listSnapshots(root);
  assert.equal(list.length, 1);
  assert.equal(list[0].label, "genesis");
});

test("time travel: mutate, snapshot, rollback restores the past", () => {
  const root = tempProject();
  const file = join(root, "src", "main.txt");
  const first = snapshot(root, "v1");
  writeFileSync(file, "version two — mutated");
  snapshot(root, "v2");
  assert.equal(readFileSync(file, "utf8"), "version two — mutated");
  const result = rollback(root, first.commit);
  assert.equal(result.restored, first.commit);
  assert.equal(readFileSync(file, "utf8"), "version one", "the past is restored");
});

test("rollback never destroys: the safety net captures the mutated present", () => {
  const root = tempProject();
  const file = join(root, "src", "main.txt");
  const first = snapshot(root, "v1");
  writeFileSync(file, "version two — mutated");
  snapshot(root, "v2");
  rollback(root, first.commit);
  const list = listSnapshots(root);
  const safety = list.find((s) => s.label.includes("pre-rollback safety net"));
  assert.ok(safety, "a safety snapshot exists");
  // rolling forward to the safety net restores the mutated state — nothing lost
  rollback(root, safety.commit);
  assert.equal(readFileSync(file, "utf8"), "version two — mutated", "the future survives the trip to the past");
});

test("rollback refuses a past that does not exist", () => {
  const root = tempProject();
  snapshot(root, "v1");
  assert.throws(() => rollback(root, "deadbeef99"), /does not exist/);
});

test("diff witnesses change between snapshots", () => {
  const root = tempProject();
  const first = snapshot(root, "v1");
  writeFileSync(join(root, "src", "main.txt"), "version two — mutated");
  snapshot(root, "v2");
  const d = diff(root, first.commit);
  assert.ok(d.includes("main.txt"), "diff names the changed file");
});

test("memory: append-only file-first recall, most recent first", () => {
  const root = tempProject();
  remember(root, "the operator prefers explicit gates", "preference");
  remember(root, "fraymus confabulated storage fullness once", "incident");
  const all = recall(root);
  assert.ok(all.length >= 2);
  assert.equal(all[0].content, "fraymus confabulated storage fullness once", "newest first");
  const filtered = recall(root, "confabulated");
  assert.equal(filtered.length, 1);
  const stats = memoryStats(root);
  assert.ok(stats.entries >= 2 && stats.files >= 1);
  assert.ok(stats.path.startsWith(process.env.A0_AGENT_HOME!), "memory lives in the agent home — redirected here, the operator's ~/.agent in production");
});
