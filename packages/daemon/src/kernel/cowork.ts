// cowork.ts — the CRDT cowork engine. operator and agent edit the same
// markdown concurrently and the documents converge — no locks, no
// last-write-wins, no merge conflicts. the merge is mathematical, not
// negotiated.
//
// file-first doctrine: every update ever applied is appended to a binary
// log on disk in the operator's home. the document can be replayed from
// its witnesses — memory is files, not process state. killing the daemon
// loses nothing.
//
// transport honesty: this engine speaks Yjs updates as bytes. HTTP polling
// carries them v1 (the Canvas may upgrade to WS later) — the hard part is
// convergence, and convergence is proven here transport-independent.

import * as Y from "yjs";
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";

function agentHome(): string {
  return process.env.A0_AGENT_HOME || join(homedir(), ".agent");
}

function coworkDir(): string {
  const dir = join(agentHome(), "cowork");
  mkdirSync(dir, { recursive: true });
  return dir;
}

// docids carry the project they belong to — cowork docs are project-scoped.
function docKey(projectRoot: string, name: string): string {
  const proj = createHash("sha256").update(projectRoot).digest("hex").slice(0, 8);
  const safe = name.replace(/[^\w-]/g, "_").slice(0, 48);
  return `${proj}-${safe}`;
}

interface CoworkDoc {
  doc: Y.Doc;
  key: string;
  path: string;
  updates: number;
}

const open = new Map<string, CoworkDoc>();

function logPath(key: string): string {
  return join(coworkDir(), `${key}.yjslog`);
}

// load or create: replay every witnessed update in order. the file is truth.
export function openDoc(projectRoot: string, name: string): CoworkDoc {
  const key = docKey(projectRoot, name);
  const existing = open.get(key);
  if (existing) return existing;

  const doc = new Y.Doc();
  const path = logPath(key);
  let updates = 0;
  if (existsSync(path)) {
    // the log format: [4-byte length][update bytes] repeated — append-safe,
    // partial-tail tolerant: a torn final write is dropped, not fatal
    const buf = readFileSync(path);
    let off = 0;
    while (off + 4 <= buf.length) {
      const len = buf.readUInt32LE(off);
      if (off + 4 + len > buf.length) break; // torn tail — discard honestly
      const update = new Uint8Array(buf.subarray(off + 4, off + 4 + len));
      Y.applyUpdate(doc, update);
      updates++;
      off += 4 + len;
    }
  }
  const entry: CoworkDoc = { doc, key, path, updates };
  open.set(key, entry);

  // every local transaction becomes a witnessed append — automatically,
  // by construction, for operator edits and agent edits alike
  doc.on("update", (update: Uint8Array) => {
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32LE(update.length);
    appendFileSync(path, Buffer.concat([lenBuf, Buffer.from(update)]));
    entry.updates++;
  });
  return entry;
}

// agent/operator edits over the markdown text, executed as Yjs transactions —
// they merge correctly with concurrent edits instead of clobbering them.
export type EditOp =
  | { kind: "insert"; offset: number; text: string }
  | { kind: "delete"; offset: number; length: number }
  | { kind: "replace"; offset: number; length: number; text: string };

export function edit(projectRoot: string, name: string, ops: EditOp[]): { applied: number; chars: number } {
  const entry = openDoc(projectRoot, name);
  const text = entry.doc.getText("markdown");
  entry.doc.transact(() => {
    for (const op of ops) {
      if (op.kind === "insert") {
        text.insert(Math.min(op.offset, text.length), op.text);
      } else if (op.kind === "delete") {
        text.delete(Math.min(op.offset, text.length), Math.min(op.length, text.length - op.offset));
      } else if (op.kind === "replace") {
        const start = Math.min(op.offset, text.length);
        text.delete(start, Math.min(op.length, text.length - start));
        text.insert(start, op.text);
      }
    }
  });
  return { applied: ops.length, chars: text.length };
}

export function read(projectRoot: string, name: string): { content: string; chars: number; updates: number } {
  const entry = openDoc(projectRoot, name);
  const content = entry.doc.getText("markdown").toString();
  return { content, chars: content.length, updates: entry.updates };
}

// sync primitives: a peer sends updates it has, receives the state it lacks.
// Yjs makes both directions idempotent — re-applying known updates is a no-op.
export function applyRemoteUpdate(projectRoot: string, name: string, update: Uint8Array): { applied: true; chars: number } {
  const entry = openDoc(projectRoot, name);
  // NOTE: remote updates are applied but NOT double-logged — the doc's own
  // update event only fires for the merge result when it produces new state
  Y.applyUpdate(entry.doc, update);
  return { applied: true, chars: entry.doc.getText("markdown").length };
}

export function encodeStateAsUpdate(projectRoot: string, name: string, stateVector?: Uint8Array): Uint8Array {
  const entry = openDoc(projectRoot, name);
  return Y.encodeStateAsUpdate(entry.doc, stateVector);
}

export function encodeStateVector(projectRoot: string, name: string): Uint8Array {
  const entry = openDoc(projectRoot, name);
  return Y.encodeStateVector(entry.doc);
}

export function listDocs(): { key: string; updates: number; bytes: number }[] {
  const dir = coworkDir();
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".yjslog"))
    .map((f) => {
      const full = join(dir, f);
      return { key: f.replace(/\.yjslog$/, ""), updates: open.get(f.replace(/\.yjslog$/, ""))?.updates ?? -1, bytes: readFileSync(full).length };
    });
}

// test hook — drop the in-memory cache so reload-from-disk can be proven
export function _evictAll() {
  for (const entry of open.values()) entry.doc.destroy();
  open.clear();
}
