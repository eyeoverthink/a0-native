// protocol.ts — the shared contract every part of A0-Native speaks.
// daemon, CLI, and canvas all validate through these schemas: a message that
// does not parse does not exist. strict TypeScript, executable directly by
// Node 24 type-stripping — no build step between truth and running.

import { z } from "zod";

// ---- identity and sessions ----
export const AgentProfile = z.object({
  id: z.string().min(1),
  persona: z.string().default("developer"),
  systemPromptFile: z.string().optional(), // resolved under ~/.agent/prompts or profiles/
  defaultTools: z.array(z.string()).default([]),
});

export const ModelPreset = z.object({
  name: z.string().min(1),
  main: z.object({
    provider: z.enum(["ollama", "openai-compatible", "anthropic", "local-llamacpp"]),
    model: z.string().min(1),
    endpoint: z.string().optional(), // defaults per provider; ollama = http://127.0.0.1:11434
  }),
  utility: z.object({
    provider: z.enum(["ollama", "openai-compatible", "anthropic", "local-llamacpp"]),
    model: z.string().min(1),
    endpoint: z.string().optional(),
  }),
});

// ---- permission doctrine: configurable, honest, never hidden ----
export const PermissionTier = z.enum(["ask", "project_auto", "full_agency"]);
export type PermissionTierT = z.infer<typeof PermissionTier>;

export const ProjectScope = z.object({
  id: z.string().min(1),
  root: z.string().min(1), // absolute path — the hard workspace boundary
  permissions: PermissionTier.default("ask"),
  modelPreset: z.string().default("default"),
  memoryNamespace: z.string().min(1),
});

// ---- tool contracts: the typed syscall boundary, same doctrine as the kernel ----
export const ToolContract = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_.]{1,63}$/),
  description: z.string().max(500),
  inputSchema: z.record(z.string(), z.unknown()), // JSON-schema shaped; validated before execution
  mutates: z.boolean().default(false), // mutation tools snapshot before executing — time travel law
  requiresApproval: z.boolean().default(false),
});

export const ToolCall = z.object({
  id: z.string().min(1),
  tool: z.string().min(1),
  input: z.unknown(),
  sessionId: z.string().min(1),
  projectId: z.string().optional(),
});

export const ToolResult = z.object({
  id: z.string().min(1),
  ok: z.boolean(),
  output: z.unknown().optional(),
  error: z.object({ code: z.string(), message: z.string() }).optional(),
  snapshotId: z.string().optional(), // time travel: present whenever a mutation executed
  ms: z.number().nonnegative(),
});

// ---- wire messages: daemon <-> CLI/canvas over websocket ----
export const WsRequest = z.discriminatedUnion("type", [
  z.object({ type: z.literal("chat.send"), id: z.string(), sessionId: z.string(), message: z.string().max(32000), projectId: z.string().optional() }),
  z.object({ type: z.literal("tool.invoke"), id: z.string(), call: ToolCall }),
  z.object({ type: z.literal("approval.respond"), id: z.string(), approvalId: z.string(), approved: z.boolean() }),
  z.object({ type: z.literal("session.create"), id: z.string(), projectId: z.string().optional(), profile: z.string().optional() }),
  z.object({ type: z.literal("snapshot.list"), id: z.string(), projectId: z.string() }),
  z.object({ type: z.literal("snapshot.rollback"), id: z.string(), projectId: z.string(), snapshotId: z.string() }),
  z.object({ type: z.literal("daemon.status"), id: z.string() }),
]);

export const WsEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("chat.token"), sessionId: z.string(), token: z.string() }),
  z.object({ type: z.literal("chat.complete"), sessionId: z.string(), messageId: z.string(), ms: z.number() }),
  z.object({ type: z.literal("tool.result"), result: ToolResult }),
  z.object({ type: z.literal("approval.required"), approvalId: z.string(), call: ToolCall, reason: z.string() }),
  z.object({ type: z.literal("subagent.spawned"), parentSessionId: z.string(), childId: z.string(), task: z.string() }),
  z.object({ type: z.literal("subagent.reported"), childId: z.string(), summary: z.string(), ok: z.boolean() }),
  z.object({ type: z.literal("error"), code: z.string(), message: z.string() }),
]);

export const WsResponse = z.object({
  id: z.string(),
  ok: z.boolean(),
  payload: z.unknown().optional(),
  error: z.object({ code: z.string(), message: z.string() }).optional(),
});

// ---- plugin manifests: validated or never loaded ----
export const PluginManifest = z.object({
  name: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  version: z.string().min(1),
  provides: z.object({
    tools: z.array(z.string()).default([]),
    providers: z.array(z.string()).default([]),
    canvasPanels: z.array(z.string()).default([]),
    memoryBackends: z.array(z.string()).default([]),
  }),
  entry: z.string().min(1),
});

// ---- daemon config: ~/.agent/config.toml parsed into this shape ----
export const DaemonConfig = z.object({
  port: z.number().int().min(1024).max(65535).default(7777),
  host: z.string().default("127.0.0.1"), // loopback only unless the operator says otherwise
  defaultPreset: z.string().default("default"),
  presets: z.record(z.string(), ModelPreset).default({}),
  profiles: z.record(z.string(), AgentProfile).default({}),
});

export type WsRequestT = z.infer<typeof WsRequest>;
export type WsEventT = z.infer<typeof WsEvent>;
export type ToolContractT = z.infer<typeof ToolContract>;
export type DaemonConfigT = z.infer<typeof DaemonConfig>;
