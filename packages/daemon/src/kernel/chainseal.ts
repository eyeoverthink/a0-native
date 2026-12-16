// chainseal.ts — C005, the HashChainLedger, honestly mapped. the 3-tier
// doctrine's permanent tier stripped to its mathematics: history you can
// VERIFY, not merely trust.
//
// the trigger-enforced append-only ledger already refuses casual edits.
// what it cannot refuse is the file-level one: copy the db, edit a row,
// drop and remake the trigger — the ledger still looks append-only and
// lies. the chain closes that: every event's hash binds its content AND
// its predecessor, so editing any sealed event silently is arithmetic
// the editor cannot do without breaking everything after it.
//
// the laws:
//
// 1. PERMANENCE ARRIVES ON A CADENCE, NOT INSTANTLY — exactly as a
//    blockchain confirms in blocks. events are sealed in order, in batches;
//    unsealed tail rows are honestly reported as unsealed, never pretended
// 2. THE CHAIN IS A PARALLEL STRUCTURE — it alters nothing about how
//    events are written. the floor's inserts stay exactly as they are;
//    the seal is built beside them, because retrofitting the writers is
//    how you break a working system
// 3. VERIFICATION IS COMPLETE OR LOUD — a verifier walks the whole sealed
//    chain every time. the first broken link is reported by event id with
//    what changed; there is no partial-pass quiet mode
// 4. THE GENESIS LINK IS HONEST — the first seal's prev_hash is the zero
//    hash, said aloud. nothing pretends to precede genesis
// 5. SEALING NEVER BLOCKS THE FLOOR — the sealer is a maintenance pass,
//    riding the heartbeat. the floor writes at its own speed; permanence
//    catches up behind it

import { factoryDb } from "./factory.ts";
import { createHash } from "node:crypto";

function db() {
  return factoryDb();
}

const ZERO_HASH = "0".repeat(64);

export function ensureChainSchema(): void {
  const d = db();
  d.prepare(
    `CREATE TABLE IF NOT EXISTS event_chain (
       event_id TEXT PRIMARY KEY,
       seq INTEGER NOT NULL,
       hash TEXT NOT NULL,
       prev_hash TEXT NOT NULL,
       sealed_at TEXT NOT NULL
     )`,
  ).run();
  d.prepare(`CREATE INDEX IF NOT EXISTS idx_event_chain_seq ON event_chain(seq)`).run();
}

function hashOf(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

// canonical event content — the hash binds exactly what the event IS:
// every column, in schema order, because a partial binding is a partial truth
function eventContent(row: any): string {
  return [row.id, row.task_id, row.mission_id, row.kind, row.actor, row.from_state, row.to_state, row.detail, row.created_at].map((v) => String(v ?? "")).join("|");
}

// ———————————————————————————— the sealing pass ————————————————————————————

export function sealEvents(limit = 500): { sealed: number; through: string | null; unsealed: number } {
  ensureChainSchema();
  const d = db();
  // resume from the chain's tip — sealing is incremental, exactly as blocks
  const tip = d.prepare("SELECT seq, hash FROM event_chain ORDER BY seq DESC LIMIT 1").get() as any;
  let prevHash = tip?.hash || ZERO_HASH;
  let seq = tip?.seq || 0;
  // events in insertion order — rowid is sqlite's own sequence, the floor's truth
  const sealedIds = new Set((d.prepare("SELECT event_id FROM event_chain").all() as any[]).map((r) => String(r.event_id)));
  const events = d.prepare("SELECT * FROM task_events ORDER BY rowid ASC").all() as any[];
  const pending = events.filter((e) => !sealedIds.has(String(e.id))).slice(0, limit);
  const insert = d.prepare("INSERT INTO event_chain (event_id, seq, hash, prev_hash, sealed_at) VALUES (?,?,?,?, datetime('now'))");
  let sealed = 0;
  let lastId: string | null = null;
  // node:sqlite has no transaction helper — BEGIN/COMMIT plainly, and on
  // failure roll back so a half-written batch never masquerades as a chain
  d.prepare("BEGIN").run();
  try {
    for (const row of pending) {
      seq++;
      const hash = hashOf(prevHash + "|" + eventContent(row));
      insert.run(String(row.id), seq, hash, prevHash);
      prevHash = hash;
      sealed++;
      lastId = String(row.id);
    }
    d.prepare("COMMIT").run();
  } catch (e) {
    try {
      d.prepare("ROLLBACK").run();
    } catch {}
    throw e;
  }
  const unsealed = events.length - (sealedIds.size + sealed);
  return { sealed, through: lastId, unsealed: Math.max(0, unsealed) };
}

// ———————————————————————————— the verification ————————————————————————————

export interface ChainVerdict {
  ok: boolean;
  reason: string;
  sealedCount: number;
  unsealedTail: number;
  brokenAt?: { eventId: string; seq: number; detail: string };
}

export function verifyChain(): ChainVerdict {
  ensureChainSchema();
  const d = db();
  const chain = d.prepare("SELECT * FROM event_chain ORDER BY seq ASC").all() as any[];
  if (!chain.length) {
    const total = (d.prepare("SELECT COUNT(*) n FROM task_events").get() as any).n;
    return { ok: true, reason: total ? `nothing sealed yet — ${total} event(s) await the first pass, honestly unsealed` : "the ledger is empty — nothing to verify, nothing pretended", sealedCount: 0, unsealedTail: total };
  }
  const eventsById = new Map((d.prepare("SELECT * FROM task_events").all() as any[]).map((e) => [String(e.id), e]));
  let prevHash = ZERO_HASH;
  for (const link of chain) {
    if (link.prev_hash !== prevHash) {
      return {
        ok: false,
        reason: `chain linkage broken at seq ${link.seq} — the predecessor hash does not connect. the chain's continuity is violated`,
        sealedCount: chain.length,
        unsealedTail: 0,
        brokenAt: { eventId: link.event_id, seq: link.seq, detail: "prev_hash does not match the running chain — linkage tampering or corruption" },
      };
    }
    const row = eventsById.get(link.event_id);
    if (!row) {
      return {
        ok: false,
        reason: `sealed event '${link.event_id}' no longer exists in the ledger — deletion AFTER sealing, the exact attack the chain exists to catch`,
        sealedCount: chain.length,
        unsealedTail: 0,
        brokenAt: { eventId: link.event_id, seq: link.seq, detail: "the row is gone — the trigger was bypassed at file level" },
      };
    }
    const expected = hashOf(prevHash + "|" + eventContent(row));
    if (expected !== link.hash) {
      return {
        ok: false,
        reason: `event '${link.event_id}' (seq ${link.seq}) fails verification — its content no longer matches its seal. the row was edited after sealing`,
        sealedCount: chain.length,
        unsealedTail: 0,
        brokenAt: { eventId: link.event_id, seq: link.seq, detail: "content hash mismatch — edit after sealing, detected" },
      };
    }
    prevHash = link.hash;
  }
  const totalEvents = (d.prepare("SELECT COUNT(*) n FROM task_events").get() as any).n;
  const unsealedTail = totalEvents - chain.length;
  return {
    ok: true,
    reason: `the chain holds — ${chain.length} event(s) verified in order${unsealedTail ? `, ${unsealedTail} honestly unsealed at the tail` : ", nothing unsealed"}`,
    sealedCount: chain.length,
    unsealedTail,
  };
}

// the surface: permanence at a glance — how much of history is verified,
// how much awaits the next pass
export function chainStatus(): { sealedCount: number; unsealedTail: number; tip: string | null; verdict: { ok: boolean; reason: string } } {
  ensureChainSchema();
  const d = db();
  const tip = d.prepare("SELECT hash FROM event_chain ORDER BY seq DESC LIMIT 1").get() as any;
  const sealedCount = (d.prepare("SELECT COUNT(*) n FROM event_chain").get() as any).n;
  const totalEvents = (d.prepare("SELECT COUNT(*) n FROM task_events").get() as any).n;
  const verdict = verifyChain();
  return {
    sealedCount,
    unsealedTail: Math.max(0, totalEvents - sealedCount),
    tip: tip?.hash ? tip.hash.slice(0, 16) : null,
    verdict: { ok: verdict.ok, reason: verdict.reason },
  };
}
