// goal law tests — keep-this-true with mode-gated autonomy, flap-quieting,
// conflict detection, honest recovery. the engine never raises its own power.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-goals-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createGoal, evaluateGoal, setMode, detectConflicts, listGoals, goalTimeline } from "../src/kernel/goals.ts";
import { factoryDb } from "../src/kernel/factory.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-goals-work-"));

// a real check function over the filesystem — execution, never vibes
function fileCheck(kind: string, spec: any, workspace: string): { passed: boolean; output: string } {
  if (kind === "file_exists") {
    const exists = existsSync(join(workspace, spec.path));
    return { passed: exists, output: exists ? "file present" : "file missing" };
  }
  if (kind === "file_contains") {
    const full = join(workspace, spec.path);
    if (!existsSync(full)) return { passed: false, output: "file missing" };
    const content = readFileSync(full, "utf8");
    const has = content.includes(spec.text);
    return { passed: has, output: has ? "text present" : "text missing" };
  }
  return { passed: false, output: "unknown check kind" };
}

function goalWithFile(mode: string, file = "heartbeat.txt"): string {
  writeFileSync(join(WORK, file), "alive");
  return createGoal({ title: `keep ${file} alive`, checkKind: "file_exists", checkSpec: { path: file }, workspace: WORK, mode: mode as any }).id;
}

test("met when the world complies — the check executes for real", () => {
  const id = goalWithFile("suggest");
  const result = evaluateGoal(id, fileCheck);
  assert.equal(result.state, "met", "the world complies — honestly met");
  assert.equal(result.transition, undefined, "no transition noise on first-met");
});

test("BREAK: the world drifts and the goal says so — one incident, not a stream", () => {
  const id = goalWithFile("suggest", "breakme.txt");
  evaluateGoal(id, fileCheck);
  rmSync(join(WORK, "breakme.txt"));
  const result = evaluateGoal(id, fileCheck);
  assert.equal(result.state, "not_met");
  assert.equal(result.transition, "broken");
  assert.match(result.notice!, /GOAL BROKEN/);
});

test("MODES ARE THE PERSON'S: watch never acts, suggest holds, fix readies", () => {
  for (const [mode, expectation] of [["watch", /reporting only/], ["suggest", /drafted in backlog/], ["fix", /fix task ready/]] as const) {
    const file = `mode-${mode}.txt`;
    const id = goalWithFile(mode, file);
    evaluateGoal(id, fileCheck);
    rmSync(join(WORK, file));
    const result = evaluateGoal(id, fileCheck);
    assert.match(result.remediation!, expectation, `${mode} mode behaves as its rung`);
  }
  // and the tasks themselves: suggest-mode fixes are inert
  const suggestFix = factoryDb().prepare("SELECT state FROM tasks WHERE source_kind = 'goal_fix' AND state IN ('backlog','ready') ORDER BY created_at DESC").all() as any[];
  assert.ok(suggestFix.some((t) => t.state === "backlog"), "suggest fixes are inert in backlog");
  assert.ok(suggestFix.some((t) => t.state === "ready"), "fix-mode fixes are ready");
});

test("ONLY THE PERSON SETS MODE — the workforce cannot raise autonomy", () => {
  const id = goalWithFile("watch", "modeguard.txt");
  const byBot = setMode(id, "fix", "worker-ambitious");
  assert.equal(byBot.ok, false, "the workforce never raises autonomy");
  assert.match(byBot.reason, /only the person/);
  const byPerson = setMode(id, "fix", "person");
  assert.equal(byPerson.ok, true);
});

test("FLAP-QUIETING: after 3 broken notices in 24h, the flapping goal goes quiet", () => {
  const file = "flapper.txt";
  // watch mode isolates the cap: no remediation means no fix-budget freezing
  // interfering — flap-quieting is tested pure
  const id = goalWithFile("watch", file);
  evaluateGoal(id, fileCheck);
  const outcomes: string[] = [];
  for (let i = 0; i < 5; i++) {
    rmSync(join(WORK, file));
    const broken = evaluateGoal(id, fileCheck);
    if (broken.notice) outcomes.push(broken.notice);
    writeFileSync(join(WORK, file), "alive");
    evaluateGoal(id, fileCheck); // recover
  }
  const capped = outcomes.filter((n) => n.includes("notice_capped"));
  assert.ok(capped.length >= 2, `flapping capped — got ${capped.length} caps in 5 cycles`);
  const caps = goalTimeline(id).filter((e) => e.kind === "notice_capped");
  assert.ok(caps.length >= 1, "capping is ledgered — silence is also honest data");
});

test("BOUNDS: fixes-per-day exhaustion goes needs_you with the honest reason", () => {
  const file = "bounds.txt";
  writeFileSync(join(WORK, file), "alive");
  const id = createGoal({ title: "bounded goal", checkKind: "file_exists", checkSpec: { path: file }, workspace: WORK, mode: "fix" }).id;
  // simulate the day's fix budget already spent
  for (let i = 0; i < 3; i++) {
    factoryDb().prepare("INSERT INTO goal_events (id, goal_id, kind, detail, created_at) VALUES (lower(hex(randomblob(16))), ?, 'fix_opened', '{}', datetime('now'))").run(id);
  }
  rmSync(join(WORK, file));
  evaluateGoal(id, fileCheck);
  const goal = factoryDb().prepare("SELECT state FROM goals WHERE id = ?").get(id) as any;
  assert.equal(goal.state, "needs_you", "past the bound: needs_you, honestly stopped");
  const timeline = goalTimeline(id);
  assert.ok(timeline.some((e) => e.kind === "needs_you" && e.detail.includes("max_fixes")), "the reason is max_fixes — exact truth");
});

test("needs_you is terminal until the person acts — evaluation does not unfreeze it", () => {
  const file = "frozen.txt";
  writeFileSync(join(WORK, file), "alive");
  const id = createGoal({ title: "frozen goal", checkKind: "file_exists", checkSpec: { path: file }, workspace: WORK, mode: "fix" }).id;
  factoryDb().prepare("UPDATE goals SET state = 'needs_you' WHERE id = ?").run(id);
  const result = evaluateGoal(id, fileCheck);
  assert.equal(result.state, "needs_you", "frozen — the engine never unfreezes itself");
});

test("RECOVERY: self-recovery withdraws the held fix as not_needed", () => {
  const file = "recoverer.txt";
  const id = goalWithFile("fix", file);
  evaluateGoal(id, fileCheck);
  rmSync(join(WORK, file));
  evaluateGoal(id, fileCheck); // breaks, fix readied
  const fixBefore = factoryDb().prepare("SELECT state FROM tasks WHERE source_kind = 'goal_fix' AND source_id = ?").get(id) as any;
  assert.equal(fixBefore.state, "ready", "the fix was ready");
  writeFileSync(join(WORK, file), "alive again");
  const result = evaluateGoal(id, fileCheck);
  assert.equal(result.transition, "recovered");
  assert.match(result.remediation!, /not_needed/, "the held fix withdraws honestly");
  const fixAfter = factoryDb().prepare("SELECT state, blocked_reason FROM tasks WHERE source_kind = 'goal_fix' AND source_id = ?").get(id) as any;
  assert.equal(fixAfter.state, "cancelled", "withdrawn — not executed pointlessly");
  assert.match(fixAfter.blocked_reason, /not_needed/);
});

test("CONFLICT: a fix that breaks a sibling freezes the sibling — two goals cannot undo each other", () => {
  // two goals sharing a workspace: one verifies, the other's re-check fails
  writeFileSync(join(WORK, "sibling-b.txt"), "alive");
  const a = createGoal({ title: "goal A", checkKind: "file_exists", checkSpec: { path: "sibling-a.txt" }, workspace: WORK, mode: "fix" }).id;
  const b = createGoal({ title: "goal B", checkKind: "file_exists", checkSpec: { path: "sibling-b.txt" }, workspace: WORK, mode: "fix" }).id;
  evaluateGoal(b, fileCheck); // b is met
  // simulate: A's fix deleted B's file — the re-check catches it
  rmSync(join(WORK, "sibling-b.txt"));
  const conflicts = detectConflicts(a, (id) => evaluateGoal(id, fileCheck));
  assert.ok(conflicts.includes(b), "the conflict is detected");
  const bAfter = factoryDb().prepare("SELECT state FROM goals WHERE id = ?").get(b) as any;
  assert.equal(bAfter.state, "needs_you", "needs_you — NO automatic fix for conflicts");
  assert.ok(goalTimeline(b).some((e) => e.kind === "conflict"), "the conflict is ledgered");
});

test("goal_events is append-only — the incident record cannot be erased", () => {
  const file = "appendonly.txt";
  const id = goalWithFile("watch", file);
  evaluateGoal(id, fileCheck);
  rmSync(join(WORK, file));
  evaluateGoal(id, fileCheck); // the break lands a real event row
  const countBefore = (factoryDb().prepare("SELECT COUNT(*) c FROM goal_events WHERE goal_id = ?").get(id) as any).c;
  assert.ok(countBefore > 0, "an event exists to defend");
  assert.throws(() => {
    factoryDb().prepare("DELETE FROM goal_events WHERE goal_id = ?").run(id);
  }, /append-only/);
});
