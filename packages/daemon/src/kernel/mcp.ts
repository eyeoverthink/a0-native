// mcp.ts — external capability joins the inventory, under the same law.
// ported from kwant's MCP doctrine:
//
//   "mcp__<server>__<tool> of one of the bot's active servers (only the
//    server is checked: kwant can't list a server's tools without starting
//    it)" — and MCP tools classify as `external` in the tier table, with
//    the payment floor above everything: "no tier lifts the payment floor".
//
// the laws:
//   1. REGISTRATION IS THE PERSON'S ALONE — a bot that could register a
//      server could grant itself arbitrary capability. capability sources
//      are never self-provisioned
//   2. FAIL CLOSED — an unreachable server contributes NOTHING to the
//      inventory. absence is honest; capability is never assumed
//   3. FOREIGN EFFECTS ARE UNKNOWABLE — we cannot read a foreign tool's
//      effect, so it is honest: `external` at minimum, the server's floor
//      if higher. never optimistic, never guessed downward
//   4. THE PAYMENT FLOOR IS ABOVE EVERYTHING — no tier, no session allow,
//      no checkpoint lifts it. money moves only with the person's card
//   5. the server never runs when disabled — a disabled server is absent,
//      not dormant

import { randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { factoryDb } from "./factory.ts";
import { resolveEnvRefs } from "./vault.ts";

export interface McpServer {
  id: string;
  name: string;
  command: string;
  args: string[];
  env?: Record<string, any>; // REFERENCES to vault secrets, never values — resolution is spawn-time, system-side
  floor: "external" | "payment";
  enabled: boolean;
}

export function registerServer(input: { name: string; command: string; args?: string[]; env?: Record<string, any>; floor?: McpServer["floor"]; actor: string }): { ok: boolean; reason: string; id?: string } {
  if (input.actor !== "person") {
    return { ok: false, reason: "only the person registers capability sources — a bot that could register servers could grant itself anything" };
  }
  if (!input.name?.trim() || !/^[\w-]{1,40}$/.test(input.name)) return { ok: false, reason: "server names are slug-shaped, 1-40 chars" };
  if (!input.command?.trim()) return { ok: false, reason: "a server needs a command" };
  const db = factoryDb();
  if (db.prepare("SELECT 1 FROM mcp_servers WHERE name = ?").get(input.name)) return { ok: false, reason: `a server named '${input.name}' already exists` };
  // the env law: values that look like secrets are REFUSED in config —
  // the vault holds them, config holds references. a plaintext-looking
  // value is fine (honest non-secret); a key-shaped value is not
  const envSpec = input.env || {};
  for (const [k, v] of Object.entries(envSpec)) {
    if (typeof v === "string" && /^(sk-|ghp_|xai-|AKIA|xox[baprs]-)/.test(v)) {
      return { ok: false, reason: `'${k}' looks like a secret — store it in the vault (POST /factory/vault/${k.toLowerCase()}) and reference it as { secret: "name" }. secrets never live in config` };
    }
  }
  const id = randomUUID();
  db.prepare("INSERT INTO mcp_servers (id, name, command, args, env, floor, enabled, registered_by, created_at) VALUES (?,?,?,?,?,?,1,'person', datetime('now'))").run(
    id,
    input.name,
    input.command,
    JSON.stringify(input.args || []),
    JSON.stringify(envSpec),
    input.floor || "external",
  );
  return { ok: true, reason: `registered — tools join the inventory as external-or-higher, under the same gate as everything`, id };
}

export function listServers(): McpServer[] {
  return (factoryDb().prepare("SELECT * FROM mcp_servers ORDER BY name").all() as any[]).map((r) => ({
    id: r.id,
    name: r.name,
    command: r.command,
    args: JSON.parse(r.args || "[]"),
    floor: r.floor,
    enabled: !!r.enabled,
    env: JSON.parse(r.env || "{}"),
  }));
}

export function setServerEnabled(name: string, enabled: boolean, actor: string): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "only the person switches capability sources" };
  const db = factoryDb();
  const result = db.prepare("UPDATE mcp_servers SET enabled = ? WHERE name = ?").run(enabled ? 1 : 0, name) as any;
  if (!result.changes) return { ok: false, reason: "no such server" };
  return { ok: true, reason: enabled ? "enabled" : "disabled — absent, not dormant" };
}

// ———————————————————————— the stdio client ————————————————————————
// MCP speaks JSON-RPC over stdio, newline-delimited JSON messages.
// minimal, honest: initialize, tools/list, tools/call. timeouts fail closed.

interface JsonRpc {
  jsonrpc: "2.0";
  id?: number;
  method?: string;
  params?: any;
  result?: any;
  error?: { code: number; message: string };
}

class McpConnection {
  private proc: ChildProcess;
  private buffer = "";
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>();
  private nextId = 1;
  private killed = false;

  constructor(command: string, args: string[], envSpec?: Record<string, any>) {
    // secrets reach the process as spawn-time env ONLY — resolved system-side,
    // never through prompts, tools, logs or argv. missing secrets fail closed
    let env: Record<string, string> | undefined;
    if (envSpec && Object.keys(envSpec).length) {
      const resolved = resolveEnvRefs(envSpec);
      if (resolved.missing.length) throw Error(`secret(s) not in the vault: ${resolved.missing.join(", ")} — failing closed, never empty-string-into-use`);
      env = { ...process.env, ...resolved.env } as Record<string, string>;
    }
    this.proc = spawn(command, args, { stdio: ["pipe", "pipe", "ignore"], env });
    this.proc.stdout!.on("data", (chunk) => {
      this.buffer += chunk.toString();
      let idx: number;
      while ((idx = this.buffer.indexOf("\n")) >= 0) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line) as JsonRpc;
          if (msg.id !== undefined && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id)!;
            this.pending.delete(msg.id);
            clearTimeout(p.timer);
            if (msg.error) p.reject(new Error(`rpc ${msg.error.code}: ${msg.error.message}`));
            else p.resolve(msg.result);
          }
        } catch {
          // malformed line — ignored honestly; the protocol doesn't die for it
        }
      }
    });
    const failAll = (why: string) => {
      this.killed = true;
      for (const [, p] of this.pending) {
        clearTimeout(p.timer);
        p.reject(new Error(why));
      }
      this.pending.clear();
    };
    this.proc.on("exit", () => failAll("server process exited — failing closed"));
    // a server that never spawns is the same honest absence — the error
    // event must be caught or it escapes as an uncaught exception and the
    // fail-closed path itself becomes the crash. failing closed means
    // NOTHING fails open, including the failure machinery
    this.proc.on("error", (err) => failAll(`server failed to spawn: ${err.message} — failing closed`));
  }

  call(method: string, params: any, timeoutMs = 15000): Promise<any> {
    if (this.killed) return Promise.reject(new Error("server process is dead"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`timeout after ${timeoutMs}ms — failing closed`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.proc.stdin!.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }

  notify(method: string, params: any): void {
    if (!this.killed) this.proc.stdin!.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
  }

  close(): void {
    this.killed = true;
    try {
      this.proc.kill();
    } catch {}
  }
}

// connect, handshake, list tools — fail closed at every step
export async function connectAndListTools(server: McpServer, timeoutMs = 10000): Promise<{ ok: boolean; tools: { name: string; description: string; inputSchema: any }[]; error?: string }> {
  const conn = new McpConnection(server.command, server.args, server.env);
  try {
    await conn.call(
      "initialize",
      { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "a0-native", version: "0.1" } },
      timeoutMs,
    );
    conn.notify("notifications/initialized", {});
    const result = await conn.call("tools/list", {}, timeoutMs);
    return { ok: true, tools: (result?.tools || []).map((t: any) => ({ name: String(t.name), description: String(t.description || ""), inputSchema: t.inputSchema || {} })) };
  } catch (error) {
    return { ok: false, tools: [], error: error instanceof Error ? error.message : String(error) };
  } finally {
    conn.close();
  }
}

// call a tool on a server — one connection per call (honest resource use:
// no pooled connections to leak or stale). timeout fails closed.
export async function callServerTool(server: McpServer, tool: string, args: object, timeoutMs = 30000): Promise<{ ok: boolean; result?: any; error?: string }> {
  const conn = new McpConnection(server.command, server.args, server.env);
  try {
    await conn.call("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "a0-native", version: "0.1" } }, 10000);
    conn.notify("notifications/initialized", {});
    const result = await conn.call("tools/call", { name: tool, arguments: args }, timeoutMs);
    return { ok: true, result };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    conn.close();
  }
}

// the inventory bridge: external tools join under the gate. effect is honest:
// foreign effects are unknowable — external at minimum, the floor if higher
// the honest cache: a server's tool list is its own truth, fresh for 60
// seconds. this is never capability-assumption — the list itself is cheap
// truth, reachability at CALL time still fails closed, and a server that
// dies mid-window simply errors honestly on invoke. without the window,
// every turn of every worker respawns every server in the fleet — seconds
// of latency bought with nothing, and the floor does not run on waste
const listCache = new Map<string, { at: number; tools: { name: string; description: string; inputSchema: any }[] }>();
const LIST_TTL_MS = 60_000;

async function listToolsCached(server: McpServer): Promise<{ name: string; description: string; inputSchema: any }[]> {
  const hit = listCache.get(server.name);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.tools;
  const listed = await connectAndListTools(server, 8000).catch(() => ({ ok: false, tools: [] as any[] }));
  if (!listed.ok) return []; // fail closed — unreachable means absent, never assumed
  listCache.set(server.name, { at: Date.now(), tools: listed.tools });
  return listed.tools;
}

// the cache is process-local truth — tests and the freshly-registered both
// need a way to say "the world changed, re-read it"
export function invalidateToolCache(name?: string): void {
  if (name) listCache.delete(name);
  else listCache.clear();
}

export async function bridgedTools(): Promise<{ name: string; description: string; effect: string; server: string; tool: string; inputSchema: any; execute: (input: any) => Promise<any> }[]> {
  const out: any[] = [];
  for (const server of listServers()) {
    if (!server.enabled) continue; // absent, not dormant
    const tools = await listToolsCached(server);
    if (!tools.length) continue;
    const listed = { ok: true, tools };
    for (const tool of listed.tools) {
      out.push({
        name: `mcp__${server.name}__${tool.name}`,
        description: `[${server.name}] ${tool.description || tool.name}`,
        // kwant's classification: external — in this taxonomy, write-tier.
        // the honest operational meaning: the operator's TIER governs foreign
        // tools (carded at ask, flowing at project_auto), because foreign
        // effects are unknowable but mostly not irreversible-in-truth — a
        // health check is a read, whatever the protocol can't say. servers
        // whose floor is payment keep the stronger law through the payment
        // floor itself, which no tier lifts. irreversible-in-truth foreign
        // operations are the person's to gate by tier choice — exactly as
        // kwant: the floor above everything, the tier governing the rest
        effect: "write",
        server: server.name,
        tool: tool.name,
        inputSchema: tool.inputSchema,
        execute: async (input: any) => {
          const result = await callServerTool(server, tool.name, input || {});
          if (!result.ok) throw Error(result.error);
          return result.result;
        },
      });
    }
  }
  return out;
}
