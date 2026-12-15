// tools.ts — the typed tool layer. every tool declares its effect class
// (part of the tool, never the model), validates input, executes for real.
// zero stubs: a tool in this file works end-to-end or is not in this file.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import type { EffectClass } from "./permissions.ts";
import { snapshot, listSnapshots, diff as timeDiff, rollback } from "./timetravel.ts";
import { remember, recall, memoryStats } from "./memory.ts";

export interface Tool {
  name: string;
  description: string;
  effect: EffectClass;
  inputSchema: Record<string, unknown>;
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

export const tools: Tool[] = [
  {
    name: "fs.read",
    description: "Read a file's contents. Effect: read — always allowed.",
    effect: "read",
    inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
    execute: async (input) => {
      const path = String(input.path || "");
      if (!existsSync(path)) throw Error(`no such file: ${path}`);
      const content = readFileSync(path, "utf8");
      return { path, bytes: content.length, content: content.slice(0, 8000) };
    },
  },
  {
    name: "fs.write",
    description: "Write content to a file. Effect: write — permissioned by tier and scope.",
    effect: "write",
    inputSchema: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
    execute: async (input) => {
      const path = String(input.path || "");
      const content = String(input.content ?? "");
      writeFileSync(path, content);
      return { path, bytes: content.length, written: true };
    },
  },
  {
    name: "shell.exec",
    description: "Execute a shell command. Effect: irreversible — arbitrary commands can have arbitrary consequences, so the operator confirms every one.",
    effect: "irreversible",
    inputSchema: { type: "object", properties: { command: { type: "string" }, cwd: { type: "string" } }, required: ["command"] },
    execute: async (input) => {
      const command = String(input.command || "");
      const out = execSync(command, {
        cwd: input.cwd ? String(input.cwd) : undefined,
        timeout: 30000,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      });
      return { command, output: out.slice(0, 6000) };
    },
  },
  {
    name: "time.list",
    description: "List Time Travel snapshots of the project — commit, timestamp, label. Effect: read.",
    effect: "read",
    inputSchema: { type: "object", properties: { projectRoot: { type: "string" }, limit: { type: "number" } } },
    execute: async (input) => {
      const root = String(input.projectRoot || process.cwd());
      return { snapshots: listSnapshots(root, Number(input.limit) || 20) };
    },
  },
  {
    name: "time.diff",
    description: "Diff between two Time Travel snapshots (or one snapshot and current state). Effect: read.",
    effect: "read",
    inputSchema: { type: "object", properties: { projectRoot: { type: "string" }, fromRef: { type: "string" }, toRef: { type: "string" } }, required: ["fromRef"] },
    execute: async (input) => {
      const root = String(input.projectRoot || process.cwd());
      return { diff: timeDiff(root, String(input.fromRef), input.toRef ? String(input.toRef) : undefined) };
    },
  },
  {
    name: "time.rollback",
    description: "Restore the project to a past snapshot. A safety snapshot of the present is taken first — nothing is ever lost. Effect: irreversible — it rewrites files wholesale, so the operator confirms.",
    effect: "irreversible",
    inputSchema: { type: "object", properties: { projectRoot: { type: "string" }, ref: { type: "string" } }, required: ["ref"] },
    execute: async (input) => {
      const root = String(input.projectRoot || process.cwd());
      return rollback(root, String(input.ref));
    },
  },
  {
    name: "memory.remember",
    description: "Write a memory entry — append-only, file-first, on disk in the operator's home. Effect: write.",
    effect: "write",
    inputSchema: { type: "object", properties: { projectRoot: { type: "string" }, content: { type: "string" }, tag: { type: "string" } }, required: ["content"] },
    execute: async (input) => {
      const root = String(input.projectRoot || process.cwd());
      return remember(root, String(input.content), input.tag ? String(input.tag) : "note");
    },
  },
  {
    name: "memory.recall",
    description: "Recall memory entries, most recent first, optionally filtered by terms. Effect: read.",
    effect: "read",
    inputSchema: { type: "object", properties: { projectRoot: { type: "string" }, query: { type: "string" }, limit: { type: "number" } } },
    execute: async (input) => {
      const root = String(input.projectRoot || process.cwd());
      return {
        entries: recall(root, input.query ? String(input.query) : undefined, Number(input.limit) || 10),
        stats: memoryStats(root),
      };
    },
  },
];

export function getTool(name: string): Tool | undefined {
  return tools.find((t) => t.name === name);
}
