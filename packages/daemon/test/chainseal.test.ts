// chainseal.test.ts — the permanence laws. attack-first: a chain that cannot
// catch an edit is worse than no chain, because it lends false confidence to
// exactly the corruption it claims to detect
import { test, before } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "a0-chain-test-"));
process.env.A0_AGENT_HOME = home;

const { factoryDb } = await import("../src/kernel/factory.ts");
const { sealEvents, verifyChain, chainStatus, ensureChainSchema } = await import("../src/kernel/chainseal.ts");

function plantEvents(n: number, tag = "") {
  const d = factoryDb();
  const stmt = d.prepare("INSERT INTO task_events (task_id, mission_id, kind, actor, from_state, to_state, detail, created_at) VALUES (?,?,?,?,?,?,?, datetime('now'))");
  for (let i = 0; i < n; i++) {
    stmt.run(`task-${tag}${i}`, null, "state", "system", "ready", "working", `event ${tag}${i}`);
  }
}

// the trigger enforcement note: task_events may carry append-only triggers
// from the floor's own schema. the attack tests must bypass them — exactly
// as a file-level attacker would. that is the POINT of the chain
function dropAppendOnlyTriggers() {
  const d = factoryDb();
  const triggers = d.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all() as any[];
  for (const t of triggers) {
    try {
      d.prepare(`DROP TRIGGER IF EXISTS ${t.name}`).run();
    } catch {}
  }
  return triggers.length;
}

before(() => {
  plantEvents(5, "genesis-");
});

test("sealing binds events in order, incrementally", () => {
  const first = sealEvents();
  assert.ok(first.sealed >= 5, `the genesis events seal: ${first.sealed}`);
  assert.equal(first.unsealed, 0, "nothing pending after a full pass");
  // incremental: new events seal on the next pass, exactly as blocks confirm
  plantEvents(3, "later-");
  const second = sealEvents();
  assert.equal(second.sealed, 3, "only the new events seal");
  assert.equal(second.unsealed, 0);
});

test("the chain verifies clean when nothing is tampered", () => {
  const verdict = verifyChain();
  assert.equal(verdict.ok, true, verdict.reason);
  assert.ok(verdict.sealedCount >= 8);
  assert.equal(verdict.unsealedTail, 0);
});

test("attack: editing a sealed row is detected by event id — the exact file-level attack", () => {
  dropAppendOnlyTriggers();
  const d = factoryDb();
  const victim = d.prepare("SELECT id FROM task_events ORDER BY rowid LIMIT 1 OFFSET 2").get() as any;
  d.prepare("UPDATE task_events SET detail = 'forged history' WHERE id = ?").run(victim.id);
  const verdict = verifyChain();
  assert.equal(verdict.ok, false, "the edit MUST be caught");
  assert.match(verdict.reason, /edited after sealing|content no longer matches/i);
  assert.equal(String(verdict.brokenAt?.eventId), String(victim.id), "the broken link names the victim row");
  // restore — the other attacks need a clean chain
  d.prepare("UPDATE task_events SET detail = 'event genesis-2' WHERE id = ?").run(victim.id);
  assert.equal(verifyChain().ok, true, "restoring the content restores the chain — the seal is over content, nothing else");
});

test("attack: deleting a sealed row is detected as deletion-after-sealing", () => {
  const d = factoryDb();
  const victim = d.prepare("SELECT id, detail FROM task_events ORDER BY rowid DESC LIMIT 1").get() as any;
  const full = d.prepare("SELECT * FROM task_events WHERE id = ?").get(victim.id) as any;
  d.prepare("DELETE FROM task_events WHERE id = ?").run(victim.id);
  const verdict = verifyChain();
  assert.equal(verdict.ok, false);
  assert.match(verdict.reason, /no longer exists|deletion/i);
  // restore the row exactly — content identity is what binds
  d.prepare("INSERT INTO task_events (id, task_id, mission_id, kind, actor, from_state, to_state, detail, created_at) VALUES (?,?,?,?,?,?,?,?,?)").run(
    full.id, full.task_id, full.mission_id, full.kind, full.actor, full.from_state, full.to_state, full.detail, full.created_at,
  );
  assert.equal(verifyChain().ok, true, "exact restoration heals — proof the binding is content-complete");
});

test("the unsealed tail is honestly reported, never pretended", () => {
  plantEvents(2, "tail-");
  const verdict = verifyChain();
  assert.equal(verdict.ok, true, "unsealed tail rows do not break the chain — they await their pass");
  assert.equal(verdict.unsealedTail, 2, "the tail count is honest");
  const status = chainStatus();
  assert.equal(status.unsealedTail, 2);
  assert.ok(status.tip, "the chain tip surfaces");
  sealEvents();
  assert.equal(chainStatus().unsealedTail, 0, "the maintenance pass catches permanence up");
});

test("the genesis link is the zero hash, said aloud", () => {
  const d = factoryDb();
  const first = d.prepare("SELECT prev_hash FROM event_chain ORDER BY seq ASC LIMIT 1").get() as any;
  assert.equal(first.prev_hash, "0".repeat(64), "nothing pretends to precede genesis");
});

test("the chain alters nothing about how events are written", () => {
  // law 2: parallel structure. writing events requires no awareness of the chain
  const before2 = (factoryDb().prepare("SELECT COUNT(*) n FROM event_chain").get() as any).n;
  plantEvents(1, "unaware-");
  const afterCount = (factoryDb().prepare("SELECT COUNT(*) n FROM event_chain").get() as any).n;
  assert.equal(afterCount, before2, "event writes never touch the chain — sealing is the maintenance pass, not the write path");
});
