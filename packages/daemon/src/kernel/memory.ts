// memory.ts — file-first memory. what the agent knows is files on disk,
// append-only, in the operator's own home. no vector database, no hidden
// index — a claim about prior state must have a file behind it, and the
// file is right there for the operator to read.

import { appendFileSync, readFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";

function agentHome(): string {
  return process.env.A0_AGENT_HOME || join(homedir(), ".agent");
}

function memoryDir(projectRoot: string): string {
  const key = createHash("sha256").update(projectRoot).digest("hex").slice(0, 16);
  const dir = join(agentHome(), "memory", key);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export interface MemoryEntry {
  at: string;
  tag: string;
  content: string;
}

export function remember(projectRoot: string, content: string, tag = "note"): MemoryEntry {
  const dir = memoryDir(projectRoot);
  const day = new Date().toISOString().slice(0, 10);
  const file = join(dir, `${day}.jsonl`);
  const entry: MemoryEntry = { at: new Date().toISOString(), tag, content: content.slice(0, 4000) };
  appendFileSync(file, JSON.stringify(entry) + "\n", "utf8");
  return entry;
}

function loadAll(projectRoot: string): MemoryEntry[] {
  const dir = memoryDir(projectRoot);
  const entries: MemoryEntry[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort()) {
    for (const line of readFileSync(join(dir, file), "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        entries.push(JSON.parse(line));
      } catch {
        // a corrupt line is skipped, not hidden — the file remains for inspection
      }
    }
  }
  return entries;
}

export function recall(projectRoot: string, query?: string, limit = 10): MemoryEntry[] {
  const all = loadAll(projectRoot);
  let matches = all;
  if (query) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    matches = all.filter((e) => {
      const hay = `${e.tag} ${e.content}`.toLowerCase();
      return terms.some((t) => hay.includes(t));
    });
  }
  // most recent first — recency is the honest default ordering
  return matches.slice(-limit).reverse();
}

export function memoryStats(projectRoot: string): { entries: number; files: number; path: string } {
  const dir = memoryDir(projectRoot);
  const files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
  return { entries: loadAll(projectRoot).length, files: files.length, path: dir };
}
