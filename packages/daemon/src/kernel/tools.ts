// tools.ts — the typed tool layer. every tool declares its effect class
// (part of the tool, never the model), validates input, executes for real.
// zero stubs: a tool in this file works end-to-end or is not in this file.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import type { EffectClass } from "./permissions.ts";
import { snapshot, listSnapshots, diff as timeDiff, rollback } from "./timetravel.ts";
import { remember, recall, memoryStats } from "./memory.ts";
import { edit as coworkEdit, read as coworkRead, listDocs as coworkList, type EditOp } from "./cowork.ts";

export interface Tool {
  name: string;
  description: string;
  effect: EffectClass;
  // internal: effects confined to agent-internal state — memory, the skills
  // board, the factory floor. never project files, never the outside world.
  // internal writes are in-scope by construction (kwant doctrine: self-tools
  // that change only the board never card) — they are still writes: journaled,
  // tier-visible, and irreversible-classified tools are unaffected.
  internal?: boolean;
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
    description: "Write a memory entry — append-only, file-first, on disk in the operator's home. Effect: write — internal, agent-own state.",
    effect: "write",
    internal: true,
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
      // the truth ledger surfaces with memory: facts carry provenance labels —
      // outside-proposed truth is visible but never presented as settled
      let facts: unknown[] = [];
      try {
        const { recallFacts } = await import("./truth.ts");
        facts = recallFacts(input.query ? String(input.query) : undefined, Number(input.limit) || 10).facts
          .map((f) => ({ subject: f.subject, content: f.content.slice(0, 300), trust: f.trust, status: f.status, label: f.label }));
      } catch {
        /* truth-ledger unavailable — file memory still answers */
      }
      return {
        entries: recall(root, input.query ? String(input.query) : undefined, Number(input.limit) || 10),
        facts,
        stats: memoryStats(root),
      };
    },
  },
  {
    name: "cowork.read",
    description: "Read a cowork document — the shared markdown you and the operator edit together. Effect: read.",
    effect: "read",
    inputSchema: { type: "object", properties: { projectRoot: { type: "string" }, name: { type: "string" } }, required: ["name"] },
    execute: async (input) => {
      const root = String(input.projectRoot || process.cwd());
      return coworkRead(root, String(input.name));
    },
  },
  {
    name: "cowork.edit",
    description: "Edit a cowork document with insert/delete/replace operations. Merges conflict-free with concurrent operator edits — your edits never clobber theirs. Effect: write.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        projectRoot: { type: "string" },
        name: { type: "string" },
        ops: { type: "array", items: { type: "object" } },
      },
      required: ["name", "ops"],
    },
    execute: async (input) => {
      const root = String(input.projectRoot || process.cwd());
      const ops = (Array.isArray(input.ops) ? input.ops : []) as EditOp[];
      if (!ops.length) throw Error("cowork.edit requires at least one op");
      for (const op of ops) {
        if (!["insert", "delete", "replace"].includes(op.kind)) throw Error(`unknown op kind: ${op.kind}`);
      }
      return coworkEdit(root, String(input.name), ops);
    },
  },
  {
    name: "cowork.list",
    description: "List cowork documents witnessed on disk. Effect: read.",
    effect: "read",
    inputSchema: { type: "object", properties: {} },
    execute: async () => ({ docs: coworkList() }),
  },

  {
    name: "skill.propose",
    description: "Propose a learned skill — a written procedure that worked, for the operator to review. Pending skills never reach prompts; only the person enables. A skill is text only: it grants nothing. Effect: write — internal, the skills board.",
    effect: "write",
    internal: true,
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: "string" },
        body: { type: "string" },
        evidenceTaskId: { type: "string" },
      },
      required: ["name", "body"],
    },
    execute: async (input) => {
      const { proposeSkill } = await import("./skills.ts");
      const result = proposeSkill({
        name: String(input.name || ""),
        description: input.description ? String(input.description) : "",
        body: String(input.body || ""),
        proposedBy: "worker",
        evidenceTaskId: input.evidenceTaskId ? String(input.evidenceTaskId) : undefined,
      });
      if (result.error) throw Error(result.error);
      return { ...result, law: "pending until the person enables — a skill is text, never permission" };
    },
  },
  {
    name: "component.list",
    description: "List registered components and workflows — the composable inventory. Effect: read.",
    effect: "read",
    internal: true,
    inputSchema: { type: "object", properties: {} },
    execute: async () => {
      const { listComponents, listWorkflows } = await import("./components.ts");
      return { components: listComponents(), workflows: listWorkflows() };
    },
  },
  {
    name: "component.run",
    description:
      "Run a registered workflow on input, inside a confined workspace. Effect: write — chains can write files, but ONLY inside the workspace: confinement is structural, enforced by the machinery, paths cannot escape.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        workflow: { type: "string" },
        input: {},
        path: { type: "string", description: "the workspace the chain is confined to — all file effects land inside it, nowhere else" },
      },
      required: ["workflow", "path"],
    },
    execute: async (input) => {
      const { runWorkflow } = await import("./components.ts");
      const result = runWorkflow(String(input.workflow), input.input ?? null, "bot", String(input.path));
      return { output: result.output, outputType: result.outputType, trace: result.trace };
    },
  },
  {
    name: "component.compose",
    description:
      "Compose components into a new workflow. The chain is type-checked at compose time and execution-verified on your sample input before it persists — a composition that cannot run is refused. Effect: write (floor state only — grants nothing).",
    effect: "write",
    internal: true,
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        chain: { type: "array" },
        sampleInput: {},
        workspace: { type: "string" },
      },
      required: ["name", "chain", "sampleInput"],
    },
    execute: async (input) => {
      const { registerWorkflow } = await import("./components.ts");
      const wf = registerWorkflow({
        name: String(input.name),
        chain: input.chain as any,
        sampleInput: input.sampleInput ?? null,
        createdBy: "bot",
        workspace: input.workspace ? String(input.workspace) : undefined,
      });
      return wf;
    },
  },
];

export function getTool(name: string): Tool | undefined {
  return tools.find((t) => t.name === name);
}
