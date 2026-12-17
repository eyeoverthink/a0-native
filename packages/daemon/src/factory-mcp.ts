// factory-mcp.ts — the factory AS an MCP server: the outbound half of the
// bridge doctrine. the user's Ouroboros/AUTONOMOUS-AGENT-FACTORY extraction:
// a factory that cannot describe and offer its capability upward is a dead
// end in the component ecology — this adapter makes the factory itself a
// composable component.
//
// the laws:
//
//   1. ZERO LOGIC DUPLICATION — this process is a PROTOCOL ADAPTER, nothing
//      more. every answer comes from the running daemon's routes; all truth
//      lives in the kernel. an adapter that re-implements is a second
//      factory, and two factories are no factory.
//   2. HONEST ABSENCE — daemon unreachable means honest error content in
//      the protocol's own shape. capability is never faked, never cached,
//      never remembered from a time the daemon was alive.
//   3. THE SURFACE IS CURATED — foreign systems get what composition needs:
//      post work, read the floor, read the self-description, observe the org
//      and the mesh. person-only powers (composing entities, registering
//      servers, deciding crystals, spending) NEVER cross the protocol
//      boundary — governance is not a composable surface.
//   4. READS ARE READS — effect annotations are honest: only post_task
//      writes. a client reading its tools knows exactly what can mutate.
//   5. THE PROTOCOL DEGRADES, NEVER DIES — malformed lines are dropped, not
//      crashed on. a server that falls over on garbage input is a worse
//      citizen than one that answers nothing.
//
// usage: spawn as a stdio MCP server —
//   node factory-mcp.ts            (daemon at http://127.0.0.1:7777)
//   A0_DAEMON_URL=http://host:port node factory-mcp.ts

const DAEMON = (process.env.A0_DAEMON_URL || "http://127.0.0.1:7777").replace(/\/$/, "");
const PROTOCOL_VERSION = "2024-11-05";

// ———————————————————————————— the curated surface ————————————————————————————

interface SurfaceTool {
  name: string;
  description: string;
  inputSchema: object;
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; title: string };
  // the mapping: which route, what method, how input becomes the call.
  // the adapter never interprets beyond this table — law 1 made mechanical
  route: (input: any) => { path: string; method: string; body?: object };
}

const SURFACE: SurfaceTool[] = [
  {
    name: "factory_post_task",
    description:
      "Post work to the factory floor — the task enters backlog, fit assigns it, verification is executable. this is a DEMAND, not a result: the board is where outcomes live. writes floor state.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "what the work is, in one line" },
        acceptance: { type: "string", description: "when it is done — crisp enough to check by execution" },
        taskClass: { type: "string", description: "the class of work (fit uses it to choose hands)" },
        priority: { type: "number" },
        checks: { type: "array", items: { type: "object", properties: { kind: { type: "string" }, spec: { type: "object" } } }, description: "executable outcome checks — file_exists, file_contains, shell, jsonl, http" },
      },
      required: ["title", "acceptance"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, title: "Post work to the factory" },
    route: (input) => ({
      path: "/factory/tasks",
      method: "POST",
      body: {
        title: String(input.title || "").slice(0, 300),
        acceptance: String(input.acceptance || "").slice(0, 4000),
        taskClass: input.taskClass ? String(input.taskClass) : undefined,
        priority: typeof input.priority === "number" ? input.priority : undefined,
        checks: Array.isArray(input.checks) ? input.checks.slice(0, 10) : undefined,
      },
    }),
  },
  {
    name: "factory_board",
    description: "The floor as it stands — every task with its state, counts, cost, open questions, crystallization balance, chain permanence. outcomes live here, never in the posting.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, title: "Read the factory floor" },
    route: () => ({ path: "/factory/board", method: "GET" }),
  },
  {
    name: "factory_self",
    description: "The factory's machine-readable self-description — workforce with rosters and resolved tools, capability inventory, lattice, fleet, permanence state. live-derived, never a hand-maintained catalog.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, title: "Read the factory's self-description" },
    route: () => ({ path: "/factory/self", method: "GET" }),
  },
  {
    name: "factory_org",
    description: "Who works here — composed entities, what they are made of, what they have verifiably done, what they cost.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, title: "Read the org map" },
    route: () => ({ path: "/factory/entities", method: "GET" }),
  },
  {
    name: "factory_mesh",
    description: "The entity communication mesh — directory and recent signed traffic. entities coordinate here; the mesh carries information, never task state.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, title: "Read mesh traffic" },
    route: () => ({ path: "/factory/mesh", method: "GET" }),
  },
];

import { toolNameForComponent, inputSchemaForComponent, generateComponentTools } from "./kernel/toolsurface.ts";

// ———————————————————————————— the daemon call ————————————————————————————

async function callDaemon(path: string, method: string, body?: object): Promise<{ ok: boolean; data?: any; error?: string }> {
  try {
    const res = await fetch(`${DAEMON}${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => null);
    if (data === null) return { ok: false, error: `the daemon answered ${res.status} with no readable body — absence is honest` };
    return { ok: true, data };
  } catch (e: any) {
    return {
      ok: false,
      error: `the factory daemon is unreachable at ${DAEMON} (${e?.message || e}) — no capability is faked: start the daemon or accept the absence`,
    };
  }
}

// ———————————————————————————— the protocol loop ————————————————————————————

function writeMessage(msg: object): void {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

function result(id: number | string, value: object): void {
  writeMessage({ jsonrpc: "2.0", id, result: value });
}

function errorResult(id: number | string, code: number, message: string): void {
  writeMessage({ jsonrpc: "2.0", id, error: { code, message } });
}

// MCP tool results are content arrays — the adapter renders the daemon's
// truth as text the client can read, never summarized into falsehood
function toolContent(data: any): { content: { type: string; text: string }[] } {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function toolError(message: string): { content: { type: string; text: string }[]; isError: true } {
  return { content: [{ type: "text", text: message }], isError: true };
}

async function handle(msg: any): Promise<void> {
  // notifications carry no id and receive no answer — the protocol's shape
  if (msg.id === undefined) return;
  const id = msg.id;
  if (msg.method === "initialize") {
    return result(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: { name: "a0-native-factory", version: "0.1" },
    });
  }
  if (msg.method === "ping") return result(id, {});
  if (msg.method === "tools/list") {
    // the inventory is live-derived at every listing — never cached, never
    // remembered from a time the daemon was alive. unreachable daemon means
    // the governance surface alone, and the absence is the truth
    const inventory = await callDaemon("/factory/components", "GET");
    const components = inventory.ok ? inventory.data?.components || [] : [];
    const generated = generateComponentTools(components, inventory.data?.workflows || []);
    return result(id, {
      tools: [...SURFACE, ...generated.tools].map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations })),
    });
  }
  if (msg.method === "tools/call") {
    const name = String(msg.params?.name || "");
    const input = msg.params?.arguments || {};
    let tool = SURFACE.find((t) => t.name === name) as any;
    if (!tool && name.startsWith("fc_")) {
      // component tools resolve live — the inventory at call time is the truth,
      // exactly as at list time. a component that vanished between list and
      // call is absent honestly, never executed stale
      const inventory = await callDaemon("/factory/components", "GET");
      const components = inventory.ok ? inventory.data?.components || [] : [];
      const generated = generateComponentTools(components, inventory.data?.workflows || []);
      tool = generated.tools.find((t: any) => t.name === name);
    }
    if (!tool) {
      return result(id, toolError(`no such tool: ${name} — the surface is the governance five plus every lattice component as fc_*. governance never crosses this boundary`));
    }
    let route: { path: string; method: string; body?: object };
    try {
      route = tool.route(input);
    } catch (e: any) {
      return result(id, toolError(`input refused at the boundary: ${e?.message || e}`));
    }
    const r = await callDaemon(route.path, route.method, route.body);
    if (!r.ok) return result(id, toolError(r.error!));
    return result(id, toolContent(r.data));
  }
  return errorResult(id, -32601, `method not found: ${msg.method} — this server speaks initialize, ping, tools/list, tools/call`);
}

let buffer = "";
process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx: number;
  while ((idx = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let msg: any;
    try {
      msg = JSON.parse(line);
    } catch {
      // law 5 — malformed input is dropped, never crashed on
      continue;
    }
    handle(msg).catch(() => {
      // a handler failure answers honestly if it can, dies silent if it cannot —
      // the process itself must never die: clients inherit the crash as their own
      try {
        if (msg.id !== undefined) errorResult(msg.id, -32603, "internal adapter error — the protocol lives, the request failed honestly");
      } catch {}
    });
  }
});

process.stdin.on("end", () => process.exit(0));
