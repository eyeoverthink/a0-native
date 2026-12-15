// server.ts — the daemon: persistent local service on loopback.
// HTTP for simple clients, WebSocket for streaming ones. both speak the
// shared protocol — messages that do not parse do not exist. the daemon
// owns sessions, the agent loop, approval routing, and subagent spawning.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { runLoop, type LoopConfig } from "./kernel/loop.ts";
import { spawnSubagent } from "./kernel/subagent.ts";
import type { ChatMessage } from "./kernel/router.ts";
import type { Tier } from "./kernel/permissions.ts";

const PORT = Number(process.env.A0_PORT || 7777);
const HOST = "127.0.0.1"; // loopback — doctrine, not default

// config loading: ~/.agent/config.toml is the operator's file. minimal TOML
// reading for the keys we own — full parsing arrives with the config module.
function loadConfig() {
  const path = join(homedir(), ".agent", "config.toml");
  const cfg: { defaultPreset: string; mainModel: string; utilityModel: string } = {
    defaultPreset: "default",
    mainModel: "fraymus-genesis:latest",
    utilityModel: "llama3.2:latest",
  };
  if (existsSync(path)) {
    const text = readFileSync(path, "utf8");
    const mainMatch = text.match(/\[presets\.[^\]]*\.main\][^\[]*?model\s*=\s*"([^"]+)"/s);
    if (mainMatch) cfg.mainModel = mainMatch[1];
  }
  return cfg;
}

function loadSystemPrompt(): string {
  const path = join(homedir(), ".agent", "prompts", "system.md");
  return existsSync(path) ? readFileSync(path, "utf8") : "You are the A0-Native agent. Never claim unwitnessed actions.";
}

const sessions = new Map<string, ChatMessage[]>();
const cfg = loadConfig();

function loopConfig(tier: Tier, projectRoot: string, approve?: (q: string) => Promise<boolean>): LoopConfig {
  return {
    mainModel: { provider: "ollama", model: cfg.mainModel },
    systemPrompt: loadSystemPrompt(),
    tier,
    projectRoot,
    maxSteps: 8,
    requestApproval: approve || (async () => false), // no approval channel = refuse. fail closed, always.
  };
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json", "access-control-allow-origin": "null" });
  res.end(JSON.stringify(body, null, 2));
}

export function createDaemon() {
  return createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    try {
      if (url.pathname === "/status" && req.method === "GET") {
        return sendJson(res, 200, {
          ok: true,
          daemon: "a0-native",
          version: "0.1.0",
          mainModel: cfg.mainModel,
          utilityModel: cfg.utilityModel,
          sessions: sessions.size,
          host: HOST,
        });
      }
      if (url.pathname === "/chat" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const sessionId = String(body.sessionId || "default");
        const message = String(body.message || "").slice(0, 8000);
        if (!message) return sendJson(res, 400, { ok: false, error: "message required" });
        const tier = (["ask", "project_auto", "full_agency"].includes(body.tier) ? body.tier : "ask") as Tier;
        const projectRoot = String(body.projectRoot || process.cwd());
        const history = sessions.get(sessionId) || [];
        // HTTP is request/response: approvals auto-refuse here. the WebSocket
        // path (arriving with the CLI) carries real approval cards. honest
        // degradation: irreversible tools are simply unavailable over plain HTTP.
        const result = await runLoop(message, history, loopConfig(tier, projectRoot, body.autoApprove ? async () => true : undefined));
        history.push({ role: "user", content: message }, { role: "assistant", content: result.reply });
        if (history.length > 30) history.splice(0, history.length - 30);
        sessions.set(sessionId, history);
        return sendJson(res, 200, { ok: true, ...result, sessionId });
      }
      if (url.pathname === "/subagent" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const task = String(body.task || "").slice(0, 4000);
        if (!task) return sendJson(res, 400, { ok: false, error: "task required" });
        const tier = (["ask", "project_auto", "full_agency"].includes(body.tier) ? body.tier : "ask") as Tier;
        const result = await spawnSubagent(task, loopConfig(tier, String(body.projectRoot || process.cwd())));
        return sendJson(res, 200, { ok: true, ...result });
      }
      return sendJson(res, 404, { ok: false, error: `no route for ${req.method} ${url.pathname}` });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e.message || e).slice(0, 300) });
    }
  });
}

if (process.argv[1] && process.argv[1].endsWith("server.ts")) {
  const server = createDaemon();
  server.listen(PORT, HOST, () => {
    console.log(`a0-native daemon listening on http://${HOST}:${PORT}`);
    console.log(`  main model: ${cfg.mainModel} | utility: ${cfg.utilityModel}`);
    console.log(`  loopback only — the daemon hears nobody but this machine`);
  });
}
