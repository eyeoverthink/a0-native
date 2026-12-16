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
import { composeSystemPrompt } from "./kernel/profiles.ts";
import { tick as cronTick, loadJobs as cronJobs, type CronJob } from "./kernel/cron.ts";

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

// the approval broker: irreversible and write actions the tier does not
// auto-allow become pending cards here. the loop awaits the operator's answer;
// silence is refusal. this is the executable form of "irreversible writes are
// human-owned" — the gate is interactive, not merely refusive.
interface PendingApproval {
  id: string;
  question: string;
  createdAt: number;
  resolve: (approved: boolean) => void;
}
const pendingApprovals = new Map<string, PendingApproval>();
let approvalCounter = 0;

function brokerApproval(question: string): Promise<boolean> {
  const id = `ap-${Date.now().toString(36)}-${++approvalCounter}`;
  return new Promise<boolean>((resolve) => {
    const entry: PendingApproval = { id, question, createdAt: Date.now(), resolve };
    pendingApprovals.set(id, entry);
    // no answer is false — fail closed. two minutes is generous; the operator
    // may be reading the diff carefully. timeout entries clean themselves.
    setTimeout(() => {
      if (pendingApprovals.delete(id)) resolve(false);
    }, 120_000);
  });
}

function answerApproval(id: string, approved: boolean): boolean {
  const entry = pendingApprovals.get(id);
  if (!entry) return false;
  pendingApprovals.delete(id);
  entry.resolve(approved);
  return true;
}

function loopConfig(tier: Tier, projectRoot: string, approve?: (q: string) => Promise<boolean>, profileId?: string): LoopConfig {
  const composed = composeSystemPrompt(loadSystemPrompt(), profileId);
  return {
    mainModel: { provider: "ollama", model: cfg.mainModel },
    systemPrompt: composed.prompt,
    tier,
    projectRoot,
    maxSteps: 8,
    requestApproval: approve || brokerApproval,
    allowedTools: composed.profile?.defaultTools || null,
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
        // the approval broker is live for every request — the operator answers
        // cards through /approvals while the loop awaits. fail closed on silence.
        const result = await runLoop(message, history, loopConfig(tier, projectRoot, undefined, body.profile ? String(body.profile) : undefined));
        history.push({ role: "user", content: message }, { role: "assistant", content: result.reply });
        if (history.length > 30) history.splice(0, history.length - 30);
        sessions.set(sessionId, history);
        return sendJson(res, 200, { ok: true, ...result, sessionId });
      }
      if (url.pathname === "/approvals" && req.method === "GET") {
        return sendJson(res, 200, {
          ok: true,
          pending: [...pendingApprovals.values()].map((p) => ({
            id: p.id,
            question: p.question,
            ageMs: Date.now() - p.createdAt,
          })),
        });
      }
      const approvalMatch = url.pathname.match(/^\/approvals\/(ap-[\w-]+)$/);
      if (approvalMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const answered = answerApproval(approvalMatch[1], body.approved === true);
        return sendJson(res, answered ? 200 : 404, { ok: answered, id: approvalMatch[1] });
      }
      // cowork sync: peers exchange Yjs updates as base64 over HTTP. polling
      // transport v1 — convergence is transport-independent and proven in tests.
      const coworkMatch = url.pathname.match(/^\/cowork\/([\w-]+)\/(state|update)$/);
      if (coworkMatch) {
        const [, docName, action] = coworkMatch;
        const projectRoot = url.searchParams.get("projectRoot") || process.cwd();
        const { applyRemoteUpdate, encodeStateAsUpdate } = await import("./kernel/cowork.ts");
        if (action === "update" && req.method === "POST") {
          const body = JSON.parse(await readBody(req) || "{}");
          const update = Buffer.from(String(body.update || ""), "base64");
          if (!update.length) return sendJson(res, 400, { ok: false, error: "update (base64) required" });
          const result = applyRemoteUpdate(projectRoot, docName, new Uint8Array(update));
          return sendJson(res, 200, { ok: true, ...result });
        }
        if (action === "state" && req.method === "GET") {
          const svParam = url.searchParams.get("stateVector");
          const sv = svParam ? new Uint8Array(Buffer.from(svParam, "base64")) : undefined;
          const update = encodeStateAsUpdate(projectRoot, docName, sv);
          return sendJson(res, 200, { ok: true, update: Buffer.from(update).toString("base64") });
        }
      }
      if (url.pathname === "/subagent" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const task = String(body.task || "").slice(0, 4000);
        if (!task) return sendJson(res, 400, { ok: false, error: "task required" });
        const tier = (["ask", "project_auto", "full_agency"].includes(body.tier) ? body.tier : "ask") as Tier;
        const result = await spawnSubagent(task, loopConfig(tier, String(body.projectRoot || process.cwd())));
        return sendJson(res, 200, { ok: true, ...result });
      }
      if (url.pathname === "/cron" && req.method === "GET") {
        return sendJson(res, 200, { ok: true, jobs: cronJobs() });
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
    // the cron heartbeat: unattended does not mean ungoverned. jobs run through
    // the same loop, the same gate, the same laws — irreversibles will await an
    // operator who may not be watching, and time out refused. that is correct.
    const executeJob = async (job: CronJob) => {
      return runLoop(job.task, [], loopConfig(job.tier || "ask", job.projectRoot || process.cwd(), undefined, job.profile));
    };
    setInterval(() => {
      cronTick(executeJob).then(({ fired, errors }) => {
        for (const id of fired) console.log(`  cron: fired ${id} — evidence in ~/.agent/cron-runs/`);
        for (const e of errors) console.log(`  cron: ${e.job} errored honestly: ${e.error}`);
      }).catch(() => {});
    }, 30_000);
    const jobs = cronJobs();
    if (jobs.length) console.log(`  cron: ${jobs.filter((j) => j.enabled).length} enabled jobs watching`);
  });
}
