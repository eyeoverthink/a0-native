// tools.ts — the typed tool layer. every tool declares its effect class
// (part of the tool, never the model), validates input, executes for real.
// zero stubs: a tool in this file works end-to-end or is not in this file.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import type { EffectClass } from "./permissions.ts";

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
];

export function getTool(name: string): Tool | undefined {
  return tools.find((t) => t.name === name);
}
