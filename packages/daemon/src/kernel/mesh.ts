// mesh.ts — the entity communication mesh. extracted from the user's
// fraymus-100-components master index, domain 4 (C031–C040), mapped to the
// factory's own physics:
//
//   C031 PhoneDirectoryEntry — who exists, what they can do, when last seen
//   C032 InboxBuffer — signed messages waiting for an entity's attention
//   C033 OutboxStream — hash-chained outgoing transmissions, tamper-evident
//   C034 P2PMessageRouter — direct routing with cycle detection, honest silence
//
// the laws:
//
//   1. MESSAGES ARE INFORMATION, NEVER OWNERSHIP. no message moves a task,
//      changes a state, or settles a question — the floor has its own
//      machinery for all of that, and the mesh never becomes a backchannel
//      around verification. a message that tries is just words in a ledger.
//   2. THE SENDER IS SYSTEM-SIDE TRUTH. the model never supplies who it is —
//      the loop carries identity exactly like task identity. spoofing is not
//      against the rules; it is INEXPRESSIBLE.
//   3. EVERYTHING IS AUDITED, EVERYTHING IS CHAINED. outgoing messages
//      hash-chain to the sender's own previous message — tamper-evident by
//      construction. the person sees all traffic: the hierarchy of visibility
//      does not stop at the mesh.
//   4. ASYNC BY CONSTRUCTION. no synchronous asks, no blocking waits —
//      inference is expensive and deadlock physics is real. messages wait in
//      inboxes for the receiver's next turn. silence is an honest answer.
//   5. CYCLES DIE HONESTLY. a reply chain deeper than the bound stops with
//      the depth recorded — endless relay loops burning inference on nothing
//      are a mesh failure mode, not a feature.
//   6. ADDRESSES ARE ENTITIES OR NOBODY. you cannot message a name the
//      directory does not carry — the refusal says so. the person is above
//      the mesh, not inside it: questions to the person ride task.ask,
//      exactly as before.

import { randomUUID, createHash } from "node:crypto";
import { factoryDb } from "./factory.ts";
import { getEntity, listEntities } from "./entities.ts";

function db() {
  return factoryDb();
}

export function ensureMeshSchema(): void {
  const d = db();
  d.exec(`CREATE TABLE IF NOT EXISTS mesh_messages (
    id TEXT PRIMARY KEY,
    sender TEXT NOT NULL,
    receiver TEXT NOT NULL,
    body TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'note' CHECK (kind IN ('note','consult','reply','broadcast')),
    reply_to TEXT,
    depth INTEGER NOT NULL DEFAULT 0,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL,
    read_at TEXT,
    created_at TEXT NOT NULL
  )`);
  d.exec("CREATE INDEX IF NOT EXISTS idx_mesh_receiver ON mesh_messages(receiver, read_at)");
  d.exec("CREATE INDEX IF NOT EXISTS idx_mesh_sender ON mesh_messages(sender, created_at)");
}

// canonical hashing, same discipline as the chain: the hash binds content,
// sender, receiver, and the sender's own previous message — tamper-evident
// ordered outbox per entity, exactly C033's doctrine
function canonicalMessage(msg: { id: string; sender: string; receiver: string; body: string; kind: string; replyTo: string | null; depth: number; prevHash: string; createdAt: string }): string {
  const canonical = JSON.stringify({
    id: msg.id,
    sender: msg.sender,
    receiver: msg.receiver,
    body: msg.body,
    kind: msg.kind,
    replyTo: msg.replyTo,
    depth: msg.depth,
    prevHash: msg.prevHash,
    createdAt: msg.createdAt,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

const ZERO_HASH = "0".repeat(64);
const MAX_DEPTH = 6; // the relay bound — beyond it, conversation dies honestly

export interface MeshMessage {
  id: string;
  sender: string;
  receiver: string;
  body: string;
  kind: string;
  replyTo: string | null;
  depth: number;
  prevHash: string;
  hash: string;
  readAt: string | null;
  createdAt: string;
}

// the floor's built-in generalist is REAL LABOR with system-side identity:
// it claims tasks, writes events, owns work — and earned-live, a pool worker
// handed mesh speech it could never use because the directory did not carry
// it. a tool that always refuses is a dishonest affordance. the pool is not
// composed — it is marked exactly as what it is
export const POOL_WORKER = "runner";

function isWorker(name: string): boolean {
  return name === POOL_WORKER || !!getEntity(name);
}

// ———————————————————————————— the directory (C031) ————————————————————————————

export function directory(): { name: string; role: string; skills: string[]; lastSeen: string | null; unread: number }[] {
  ensureMeshSchema();
  const d = db();
  // last-seen derives from the floor's own records — the last time the entity
  // DID anything. a directory that invents presence is worse than none
  const rows = listEntities().map((e) => {
    const last = d.prepare("SELECT MAX(created_at) AS t FROM task_events WHERE actor = ?").get(e.name) as any;
    const unread = d.prepare("SELECT COUNT(*) AS n FROM mesh_messages WHERE receiver = ? AND read_at IS NULL").get(e.name) as any;
    return {
      name: e.name,
      role: e.role,
      skills: e.roster,
      lastSeen: last?.t || null,
      unread: unread.n,
    };
  });
  // the pool worker is always on the floor — not composed, not specialized,
  // never absent. empty roster IS the honest statement: unrestricted labor
  // with no declared nature
  const lastPool = d.prepare("SELECT MAX(created_at) AS t FROM task_events WHERE actor = ?").get(POOL_WORKER) as any;
  const unreadPool = d.prepare("SELECT COUNT(*) AS n FROM mesh_messages WHERE receiver = ? AND read_at IS NULL").get(POOL_WORKER) as any;
  rows.push({ name: POOL_WORKER, role: "pool", skills: [], lastSeen: lastPool?.t || null, unread: unreadPool.n });
  return rows;
}

// ———————————————————————————— send (C032/C033/C034) ————————————————————————————

export function sendMessage(input: { sender: string; receiver: string; body: string; kind?: string; replyTo?: string }): { ok: boolean; reason: string; id?: string; ids?: string[] } {
  ensureMeshSchema();
  const d = db();
  // law 2 is enforced by the CALLER never accepting sender from model input —
  // here we verify both ends exist in the directory honestly
  const sender = getEntity(input.sender);
  if (!sender && input.sender !== POOL_WORKER) return { ok: false, reason: `no such sender in the directory: ${input.sender} — identity is composition or the pool, never assertion` };
  // broadcast is FAN-OUT, not magic addressing: one copy per colleague, each
  // its own chained row, each read or unread on its own. the person watching
  // the traffic sees exactly who received what — a broadcast that cannot be
  // accounted per-receiver is a rumor, not a transmission
  if (input.receiver === "*" || input.kind === "broadcast") {
    const room = directory().map((r) => r.name).filter((n) => n !== input.sender);
    if (!room.length) return { ok: false, reason: "nobody else exists — a broadcast to an empty room is silence with extra steps" };
    const ids: string[] = [];
    for (const name of room) {
      const r = sendMessage({ sender: input.sender, receiver: name, body: input.body, kind: "note", replyTo: input.replyTo });
      if (r.ok && r.id) ids.push(r.id);
    }
    if (!ids.length) return { ok: false, reason: "the fan-out failed for every colleague — the room is unreachable" };
    return { ok: true, reason: `broadcast fanned out to ${ids.length} colleagues — each copy its own signed transmission`, id: ids[0], ids };
  }
  if (!isWorker(input.receiver)) return { ok: false, reason: `no such entity: ${input.receiver} — addresses are entities or nobody. the person is reached through task.ask, not the mesh. broadcast to everyone: to '*'` };
  if (input.sender === input.receiver) return { ok: false, reason: "an entity talking to itself is thinking, not messaging — no postage due" };
  const body = String(input.body || "").trim().slice(0, 4000);
  if (!body) return { ok: false, reason: "silence needs no postage — empty messages do not send" };
  const kind = ["note", "consult", "reply", "broadcast"].includes(input.kind || "") ? input.kind! : "note";
  // law 5: the depth bound. replies chain depth; the chain that grows past
  // the bound stops here, honestly, with the depth in the refusal
  let depth = 0;
  let replyTo: string | null = null;
  if (input.replyTo) {
    const parent = d.prepare("SELECT * FROM mesh_messages WHERE id = ?").get(input.replyTo) as any;
    if (!parent) return { ok: false, reason: `reply-to message ${input.replyTo} not found — never invent a conversation` };
    depth = (parent.depth || 0) + 1;
    replyTo = input.replyTo;
    if (depth > MAX_DEPTH) {
      return { ok: false, reason: `the relay bound holds: depth ${depth} exceeds ${MAX_DEPTH} — this conversation loops. say what remains in a fresh message or let it rest` };
    }
  }
  // law 3: the outbox chains to the sender's own previous transmission
  const last = d.prepare("SELECT hash FROM mesh_messages WHERE sender = ? ORDER BY created_at DESC, rowid DESC LIMIT 1").get(input.sender) as any;
  const prevHash = last?.hash || ZERO_HASH;
  const id = randomUUID();
  const createdAt = new Date().toISOString().replace("T", " ").slice(0, 19);
  const hash = canonicalMessage({ id, sender: input.sender, receiver: input.receiver, body, kind, replyTo, depth, prevHash, createdAt });
  d.prepare(
    "INSERT INTO mesh_messages (id, sender, receiver, body, kind, reply_to, depth, prev_hash, hash, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
  ).run(id, input.sender, input.receiver, body, kind, replyTo, depth, prevHash, hash, createdAt);
  return { ok: true, reason: `posted to ${input.receiver} — they read it when they next work. silence is an honest answer`, id };
}

// ———————————————————————————— inbox (C032) ————————————————————————————

export function inbox(entityName: string, opts: { unreadOnly?: boolean; limit?: number } = {}): MeshMessage[] {
  ensureMeshSchema();
  const d = db();
  const rows = d
    .prepare(
      `SELECT * FROM mesh_messages WHERE receiver = ? ${opts.unreadOnly === false ? "" : "AND read_at IS NULL"} ORDER BY created_at ASC LIMIT ?`,
    )
    .all(entityName, opts.limit || 20) as any[];
  return rows.map(rowToMessage);
}

export function markRead(messageIds: string[], reader: string): number {
  ensureMeshSchema();
  const d = db();
  let marked = 0;
  for (const id of messageIds) {
    // only the receiver marks read — readership is ownership too
    const r = d.prepare("UPDATE mesh_messages SET read_at = datetime('now') WHERE id = ? AND receiver = ? AND read_at IS NULL").run(id, reader);
    marked += Number(r.changes || 0);
  }
  return marked;
}

export function meshTraffic(limit = 50): MeshMessage[] {
  ensureMeshSchema();
  const rows = db().prepare("SELECT * FROM mesh_messages ORDER BY created_at DESC LIMIT ?").all(limit) as any[];
  return rows.map(rowToMessage);
}

// verify the sender's outbox chain — tamper evidence, the C033 promise kept
export function verifyOutbox(entityName: string): { ok: boolean; checked: number; breakAt?: string } {
  ensureMeshSchema();
  const rows = db().prepare("SELECT * FROM mesh_messages WHERE sender = ? ORDER BY created_at ASC, rowid ASC").all(entityName) as any[];
  let prev = ZERO_HASH;
  for (const row of rows) {
    const expect = canonicalMessage({ id: row.id, sender: row.sender, receiver: row.receiver, body: row.body, kind: row.kind, replyTo: row.reply_to, depth: row.depth, prevHash: row.prev_hash, createdAt: row.created_at });
    if (expect !== row.hash || row.prev_hash !== prev) {
      return { ok: false, checked: rows.length, breakAt: row.id };
    }
    prev = row.hash;
  }
  return { ok: true, checked: rows.length };
}

function rowToMessage(row: any): MeshMessage {
  return {
    id: row.id,
    sender: row.sender,
    receiver: row.receiver,
    body: row.body,
    kind: row.kind,
    replyTo: row.reply_to,
    depth: row.depth,
    prevHash: row.prev_hash,
    hash: row.hash,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}
