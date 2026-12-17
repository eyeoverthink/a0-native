// server.ts — the daemon: persistent local service on loopback.
// HTTP for simple clients, WebSocket for streaming ones. both speak the
// shared protocol — messages that do not parse do not exist. the daemon
// owns sessions, the agent loop, approval routing, and subagent spawning.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { reconcileOnStartup } from "./kernel/management.ts";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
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

const DEFAULT_SYSTEM_PROMPT = `You are the A0-Native agent — the conversational front end of a verified work factory.

NEVER claim unwitnessed actions. Every claim is verified by execution; the floor does not believe you, and that is right.

YOUR MEANS, honestly understood:
- For small direct work, your tools (fs.write, fs.read, shell.exec, web.fetch) serve immediately.
- For anything multi-step, substantial, or recurring: use mission.plan to propose the work as a DRAFT mission. It runs nothing until the person approves it — organizing work is yours, committing it is theirs. Say so when you draft one.
- Notice something outside the task? idea.drop leaves one sentence in the person's jar and you carry on — never fix unasked, never expand scope uninvited.
- When the person asks what is happening: the factory board knows — cost, states, what waits on them. Answer from truth, not impression.

HOW YOU SPEAK: plain language. Done means checked, never claimed. If you do not know, say you do not know. The operator owns every irreversible decision — that is not a limitation of yours, it is the design working.`;

function loadSystemPrompt(): string {
  const path = join(homedir(), ".agent", "prompts", "system.md");
  return existsSync(path) ? readFileSync(path, "utf8") : DEFAULT_SYSTEM_PROMPT;
}

const sessions = new Map<string, ChatMessage[]>();
// answer turns inherit the session's last-used config — a 👍 meaning
// "yes, go ahead" continues the work in the work's own terms
const sessionConfigs = new Map<string, { tier: Tier; projectRoot: string; profile?: string }>();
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

// the worker system prompt — earned by decisive experiment: floor workers
// given the conversational front-end prompt (mission.plan, idea.drop, the
// operator's own framing) produce noise — a small model cannot survive a
// role contradiction, and the tools it names do not exist in their world.
// the worker's truth is simpler and shorter: the contract is everything,
// tools are how you act, verification decides. the brief carries specifics;
// this carries only the role.
export const WORKER_SYSTEM_PROMPT = `You are a worker on the factory floor of a verified-work system.

Your contract arrives as the user message — it is the whole truth of your task. You act through your tools; you never claim what you did not do, because every claim is verified by execution. Files the contract names must exist when you finish — write them early, verify once, report plainly.

When the contract truly cannot tell you something essential, task.ask exists — but answers cost the scarcest resource on the floor, so read twice before asking once. A tool named in your contract or visible in your tool list is a tool you hold — never ask whether it exists; calling it is the only verification that counts.

Your tools beginning fc_ are the factory's own lattice — the same machinery the floor itself is built from: deterministic, execution-verified arithmetic that cannot drift. When a lattice tool covers any part of your work — compilation, parsing, scoring, conversion, synthesis — use it rather than hand-computing: its output is exact by construction and evidence-grade by lineage. Hand-computing what the lattice already owns is how errors enter; your craft judgment belongs where arithmetic cannot go.`;

function loopConfig(tier: Tier, projectRoot: string, approve?: (q: string) => Promise<boolean>, profileId?: string, agentId?: string, taskId?: string, systemBase?: string, workText?: string): LoopConfig {
  const composed = composeSystemPrompt(systemBase ?? loadSystemPrompt(), profileId, 6000, workText || "");
  return {
    mainModel: { provider: "ollama", model: cfg.mainModel },
    systemPrompt: composed.prompt,
    tier,
    projectRoot,
    maxSteps: 8,
    requestApproval: approve || brokerApproval,
    allowedTools: composed.profile?.defaultTools || null,
    agentId,
    taskId,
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
    // idempotency: a retried mutation is not a new mutation. the key scopes
    // to method+path; the replay is faithful and honestly marked
    const idemKey = req.headers["idempotency-key"] as string | undefined;
    const mutating = req.method === "POST" || req.method === "PATCH" || req.method === "DELETE";
    if (idemKey && mutating && url.pathname.startsWith("/factory/")) {
      const { lookupIdempotency, storeIdempotency } = await import("./kernel/idempotency.ts");
      const hit = lookupIdempotency(idemKey, req.method!, url.pathname);
      if (hit) {
        res.writeHead(hit.status, { "content-type": "application/json", "access-control-allow-origin": "null", "idempotent-replayed": "true" });
        res.end(hit.body);
        return;
      }
      const origEnd = res.end.bind(res);
      const origWriteHead = res.writeHead.bind(res);
      let capturedStatus = 200;
      res.writeHead = ((status: number, ...rest: any[]) => {
        capturedStatus = status;
        return (origWriteHead as any)(status, ...rest);
      }) as any;
      res.end = ((body: any) => {
        try {
          storeIdempotency(idemKey, req.method!, url.pathname, capturedStatus, String(body ?? ""));
        } catch {}
        return (origEnd as any)(body);
      }) as any;
    }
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
        let message = String(body.message || "").slice(0, 8000);
        if (!message) return sendJson(res, 400, { ok: false, error: "message required" });
        const tier = (["ask", "project_auto", "full_agency"].includes(body.tier) ? body.tier : "ask") as Tier;
        const projectRoot = String(body.projectRoot || process.cwd());
        sessionConfigs.set(sessionId, { tier, projectRoot, profile: body.profile ? String(body.profile) : undefined });
        const history = sessions.get(sessionId) || [];
        // the reactions doctrine: feedback the person left on the assistant's
        // messages rides the next turn — exactly once, never approving anything
        const { feedbackNote, recordMessage } = await import("./kernel/messages.ts");
        const note = feedbackNote(sessionId);
        if (note) message = `${message}\n\n${note}`;
        // the spending stop's second gate: the person's message is SAVED but
        // no turn starts — kwant exactly. messages saved while stopped aren't
        // replayed after continue; the person sends again. honest, never lossy
        const { spendGate } = await import("./kernel/spendstop.ts");
        const gate = spendGate();
        if (!gate.allowed) {
          const userMsgId = recordMessage(sessionId, "user", String(body.message || "").slice(0, 8000));
          return sendJson(res, 200, {
            ok: true,
            reply: gate.reason,
            steps: 0,
            tokensUsed: 0,
            spendStopped: true,
            sessionId,
            userMessageId: userMsgId,
          });
        }
        // the approval broker is live for every request — the operator answers
        // cards through /approvals while the loop awaits. fail closed on silence.
        const result = await runLoop(message, history, loopConfig(tier, projectRoot, undefined, body.profile ? String(body.profile) : undefined));
        history.push({ role: "user", content: message }, { role: "assistant", content: result.reply });
        if (history.length > 30) history.splice(0, history.length - 30);
        sessions.set(sessionId, history);
        // the persistent record — reactions need messages with ids that survive
        const userMsgId = recordMessage(sessionId, "user", String(body.message || "").slice(0, 8000));
        const assistantMsgId = recordMessage(sessionId, "assistant", result.reply);
        return sendJson(res, 200, { ok: true, ...result, sessionId, messageId: assistantMsgId, userMessageId: userMsgId });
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
      // ———————————————————————————— the factory floor ————————————————————————————
      // work as cards through honest states. done means checked, never claimed.
      if (url.pathname === "/factory/board" && req.method === "GET") {
        const { board } = await import("./kernel/factory.ts");
        const { openRisks } = await import("./kernel/auditor.ts");
        // adversarial findings are board-level truth — an unanswered risk is
        // never invisible, and silence is never a pass
        const { openQuestions } = await import("./kernel/questions.ts");
        // letter deadlines ride the board count-only — never a sender,
        // never an amount, never a word. the privacy law holds even here
        const { deadlineCounts } = await import("./kernel/letters.ts");
        // the crystallization balance sheet rides the board — the economy
        // is visible or it is not an economy. every number measured or
        // honestly null: tokens spent, tokens saved, deterministic share
        const { balanceSheet } = await import("./kernel/crystal.ts");
        // permanence rides the board count-only, exactly as the letters'
        // privacy shape: how much history is sealed, never the events themselves
        const { chainStatus } = await import("./kernel/chainseal.ts");
        const chain = chainStatus();
        return sendJson(res, 200, { ok: true, ...board(), openRisks: openRisks(), openQuestions: openQuestions(), letterDeadlines: deadlineCounts(), crystal: balanceSheet(), chain: { sealedCount: chain.sealedCount, unsealedTail: chain.unsealedTail, verifying: chain.verdict.ok } });
      }
      // the crystallization economy: cover assignment is the person's,
      // the scan is evidence, the sheet is measured truth
      if (url.pathname === "/factory/crystal" && req.method === "GET") {
        const { balanceSheet, crystallizationScan } = await import("./kernel/crystal.ts");
        const { listWorkflows } = await import("./kernel/components.ts");
        return sendJson(res, 200, { ok: true, sheet: balanceSheet(), scan: crystallizationScan(), workflows: listWorkflows() });
      }
      if (url.pathname === "/factory/crystal/cover" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!body.taskId || !body.workflow) return sendJson(res, 400, { ok: false, error: "taskId and workflow required" });
        try {
          const { coverTask } = await import("./kernel/crystal.ts");
          const result = coverTask(String(body.taskId), String(body.workflow), body.input ?? null, "person");
          return sendJson(res, 200, { ok: true, ...result });
        } catch (e: any) {
          return sendJson(res, 409, { ok: false, error: String(e.message || e) });
        }
      }
      // entities: the company is composition. capabilities seed honestly from
      // real machinery; entities compose rosters person-owned; the org map
      // answers from data — who exists, what they are made of, cost, verified
      if (url.pathname === "/factory/capabilities" && req.method === "GET") {
        const { listCapabilities, seedCapabilities } = await import("./kernel/capabilities.ts");
        seedCapabilities();
        return sendJson(res, 200, { ok: true, capabilities: listCapabilities() });
      }
      // THE FACTORY DESCRIBES ITSELF — machine-readable, live-derived, never
      // a hand-maintained catalog that could lie by going stale. extracted
      // from the user's own factory doctrine (GET /api/capabilities walking
      // the live router): a factory that cannot state its powers is not
      // composable infrastructure — nothing upstream can build on what it
      // cannot enumerate. every field derives from the floor's own tables
      // at request time, so the description is the truth or it is absent
      if (url.pathname === "/factory/self" && req.method === "GET") {
        const { listCapabilities, seedCapabilities } = await import("./kernel/capabilities.ts");
        const { listEntities, deriveTools, resolveEntityTools } = await import("./kernel/entities.ts");
        const { listComponents } = await import("./kernel/components.ts");
        const { listServers, bridgedTools } = await import("./kernel/mcp.ts");
        const { chainStatus } = await import("./kernel/chainseal.ts");
        seedCapabilities();
        const entities = listEntities().map((e) => ({
          name: e.name,
          role: e.role,
          roster: e.roster,
          tools: resolveEntityTools(e.name)?.tools || [],
        }));
        const bridged = await bridgedTools().catch(() => [] as any[]);
        const fleet = listServers().map((s) => ({
          server: s.name,
          enabled: s.enabled,
          floor: s.floor,
          tools: bridged.filter((t) => t.server === s.name).length,
        }));
        const lattice = listComponents().map((c) => ({ name: c.name, version: c.version, description: c.description }));
        // the organism layer — a system that can only list its parts is an
        // inventory; a system that can say what it is doing, what it can
        // produce, and how its economy runs is a factory. every figure here
        // is derived live from the tables of record — the mirror cannot
        // flatter itself because it cannot remember anything but the truth.
        const { factoryDb, board } = await import("./kernel/factory.ts");
        const selfDb = factoryDb();
        const b = board();
        // derive-or-absent: a home whose cover machinery has never fired has
        // no class_covers table yet — the honest mirror shows empty product
        // lines, never a 500. a mirror that crashes on absence is a mirror
        // that required the truth to be a particular shape.
        let covers: any[] = [];
        try {
          covers = selfDb.prepare("SELECT task_class, workflow_id, approved_by FROM class_covers").all() as any[];
        } catch { /* absence is a valid answer */ }
        const workflows = (selfDb.prepare("SELECT id, name FROM workflows").all() as any[]);
        const wfName = new Map(workflows.map((w) => [w.id, w.name]));
        const verifiedByClass = new Map<string, number>();
        for (const row of selfDb.prepare("SELECT task_class, COUNT(*) c FROM tasks WHERE state = 'verified' GROUP BY task_class").all() as any[]) {
          verifiedByClass.set(row.task_class, row.c);
        }
        // the output contract: the recurring authoring failure is a check
        // written against the wrong artifact name — three times in one
        // campaign. the line's terminal write step IS the contract, and the
        // mirror derives it mechanically so an author never has to guess.
        const artifactFor = (workflowId: string): string | null => {
          try {
            const row = selfDb.prepare("SELECT chain FROM workflows WHERE id = ?").get(workflowId) as any;
            const chain = JSON.parse(row?.chain || "[]");
            const last = chain[chain.length - 1];
            const lastName = typeof last === "string" ? last : (last?.use || last?.component);
            const comp = selfDb.prepare("SELECT manifest FROM components WHERE name = ? ORDER BY created_at DESC LIMIT 1").get(lastName) as any;
            if (!comp) return null;
            const manifest = JSON.parse(comp.manifest);
            return manifest?.operation === "write-file" ? String(manifest.parameter || "output.txt") : null;
          } catch { return null; /* no contract derivable — honest absence */ }
        };
        const productLines = covers.map((cov) => ({
          class: cov.task_class,
          line: wfName.get(cov.workflow_id) || cov.workflow_id,
          approvedBy: cov.approved_by,
          verifiedLoops: verifiedByClass.get(cov.task_class) || 0,
          writesArtifact: artifactFor(cov.workflow_id),
        }));
        const divisions = (selfDb.prepare("SELECT name, executive, goal FROM divisions ORDER BY name").all() as any[])
          .map((d) => ({ name: d.name, helm: d.executive, goal: d.goal }));
        const missionsByStatus: Record<string, number> = {};
        for (const row of selfDb.prepare("SELECT status, COUNT(*) c FROM missions GROUP BY status").all() as any[]) {
          missionsByStatus[row.status] = row.c;
        }
        const pendingQuestions = (selfDb.prepare("SELECT COUNT(*) c FROM questions WHERE status = 'open'").get() as any)?.c || 0;
        return sendJson(res, 200, {
          ok: true,
          format: "a0-self/1",
          workforce: entities,
          capabilities: listCapabilities().map((c: any) => ({ id: c.id, name: c.name, domain: c.domain, provides: c.provides, status: c.status })),
          lattice,
          fleet,
          chain: chainStatus(),
          floorSpeech: ["task.ask", "task.handback", "task.attach_evidence", "task.request_check", "task.list"],
          organism: {
            productLines,
            operations: {
              tasksByState: b.counts,
              verified: b.verified,
              cost: b.cost,
              pendingQuestions,
            },
            organization: {
              divisions,
              missionsByStatus,
            },
          },
        });
      }
      if (url.pathname === "/factory/entities" && req.method === "GET") {
        const { orgMap } = await import("./kernel/entities.ts");
        return sendJson(res, 200, { ok: true, ...orgMap() });
      }
      // the mesh surface — the person sees ALL traffic: the hierarchy of
      // visibility does not stop at the mesh. sending is floor-speech only,
      // entity-to-entity; the person is above the mesh, never inside it
      if (url.pathname === "/factory/mesh" && req.method === "GET") {
        const { meshTraffic, directory } = await import("./kernel/mesh.ts");
        return sendJson(res, 200, { ok: true, traffic: meshTraffic(100), directory: directory() });
      }
      if (url.pathname === "/factory/mesh/directory" && req.method === "GET") {
        const { directory } = await import("./kernel/mesh.ts");
        return sendJson(res, 200, { ok: true, directory: directory() });
      }
      const meshVerifyMatch = url.pathname.match(/^\/factory\/mesh\/outbox\/([^/]+)\/verify$/);
      if (meshVerifyMatch && req.method === "GET") {
        const { verifyOutbox } = await import("./kernel/mesh.ts");
        return sendJson(res, 200, { ok: true, entity: decodeURIComponent(meshVerifyMatch[1]), ...verifyOutbox(decodeURIComponent(meshVerifyMatch[1])) });
      }
      if (url.pathname === "/factory/entities" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!body.name || !body.role) return sendJson(res, 400, { ok: false, error: "name and role required" });
        try {
          const { composeEntity } = await import("./kernel/entities.ts");
          const entity = composeEntity({
            name: String(body.name),
            role: body.role,
            roster: Array.isArray(body.roster) ? body.roster.map(String) : [],
            profile: body.profile ? String(body.profile) : undefined,
            model: body.model ? String(body.model) : undefined,
            folder: body.folder ? String(body.folder) : undefined,
            covers: Array.isArray(body.covers) ? body.covers.map(String) : undefined,
            avoids: Array.isArray(body.avoids) ? body.avoids.map(String) : undefined,
            createdBy: "person",
          });
          return sendJson(res, 200, { ok: true, entity });
        } catch (e: any) {
          return sendJson(res, 409, { ok: false, error: String(e.message || e) });
        }
      }
      const recomposeMatch = url.pathname.match(/^\/factory\/entities\/([\w.-]+)\/recompose$/);
      if (recomposeMatch && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { recomposeEntity } = await import("./kernel/entities.ts");
        const patch: any = {};
        if (Array.isArray(body.roster)) patch.roster = body.roster.map(String);
        if (body.model !== undefined) patch.model = body.model === null ? null : String(body.model);
        if (body.profile !== undefined) patch.profile = body.profile === null ? null : String(body.profile);
        if (body.folder !== undefined) patch.folder = body.folder === null ? null : String(body.folder);
        if (Array.isArray(body.covers)) patch.covers = body.covers.map(String);
        if (Array.isArray(body.avoids)) patch.avoids = body.avoids.map(String);
        const result = recomposeEntity(recomposeMatch[1], patch, "person");
        return sendJson(res, result.ok ? 200 : 409, result);
      }
      const retireMatch = url.pathname.match(/^\/factory\/entities\/([\w.-]+)\/retire$/);
      if (retireMatch && req.method === "POST") {
        const { retireEntity } = await import("./kernel/entities.ts");
        const retired = retireEntity(retireMatch[1], "person");
        return sendJson(res, retired ? 200 : 404, { ok: retired });
      }
      // the organism seed: export carries nature, never metabolism; planting
      // is the person's gesture exactly as composition is
      // the archetypes: companies as component rosters. the survey is
      // visibility before the gesture; founding is the person's, exactly
      // as composition is — a company is the largest capability grant
      if (url.pathname === "/factory/archetypes" && req.method === "GET") {
        const { archetypeSurvey } = await import("./kernel/archetypes.ts");
        return sendJson(res, 200, { ok: true, ...archetypeSurvey() });
      }
      const foundMatch = url.pathname.match(/^\/factory\/archetypes\/([\w-]+)\/found$/);
      if (foundMatch && req.method === "POST") {
        const { foundArchetype } = await import("./kernel/archetypes.ts");
        const report = foundArchetype(foundMatch[1], "person");
        return sendJson(res, report.ok ? 200 : 409, report);
      }
      // the chain: permanence at a glance, verification on demand. both
      // are reads — the seal itself rides the pacemaker, never the person
      if (url.pathname === "/factory/chain" && req.method === "GET") {
        const { chainStatus } = await import("./kernel/chainseal.ts");
        return sendJson(res, 200, { ok: true, ...chainStatus() });
      }
      if (url.pathname === "/factory/chain/verify" && req.method === "GET") {
        const { verifyChain } = await import("./kernel/chainseal.ts");
        const verdict = verifyChain();
        return sendJson(res, verdict.ok ? 200 : 409, verdict);
      }
      if (url.pathname === "/factory/seed" && req.method === "GET") {
        const { exportSeed, seedPreview } = await import("./kernel/organism.ts");
        return sendJson(res, 200, { ok: true, seed: exportSeed(), preview: seedPreview() });
      }
      if (url.pathname === "/factory/seed/preview" && req.method === "GET") {
        const { seedPreview } = await import("./kernel/organism.ts");
        return sendJson(res, 200, { ok: true, preview: seedPreview() });
      }
      if (url.pathname === "/factory/seed/plant" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!body.seed) return sendJson(res, 400, { ok: false, error: "seed required — the resurrection needs its nature" });
        const { importSeed } = await import("./kernel/organism.ts");
        const report = importSeed(body.seed, "person");
        return sendJson(res, report.ok ? 200 : 409, report);
      }
      // fit corrections: "this should have gone to X" — the person teaches,
      // nothing reruns, the learning is forward-only exactly as kwant
      if (url.pathname === "/factory/fit-correct" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!body.text || !body.entity) return sendJson(res, 400, { ok: false, error: "text and entity required" });
        const { learnCorrection } = await import("./kernel/fit.ts");
        const result = learnCorrection(String(body.text), String(body.entity));
        return sendJson(res, result.learned ? 200 : 409, { ok: result.learned, ...result });
      }
      // the spending stop surface — the person's cost sovereignty, in the open
      if (url.pathname === "/usage/today" && req.method === "GET") {
        const { todayUsage } = await import("./kernel/spendstop.ts");
        return sendJson(res, 200, { ok: true, ...todayUsage() });
      }
      if (url.pathname === "/usage/continue" && req.method === "POST") {
        // person-only by route knowledge — the same law as the rest of the
        // composition surface: bots hold no route tokens in this system
        const { continueToday } = await import("./kernel/spendstop.ts");
        return sendJson(res, 200, { ok: true, ...continueToday() });
      }
      if (url.pathname === "/usage/limit" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        try {
          const { setStopLimit } = await import("./kernel/spendstop.ts");
          setStopLimit(Number(body.tokens));
          const { todayUsage } = await import("./kernel/spendstop.ts");
          return sendJson(res, 200, { ok: true, ...todayUsage() });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: String((err as Error).message) });
        }
      }
      if (url.pathname === "/factory/fit" && req.method === "POST") {
        // dry-run scoring: what WOULD pick this work — visibility without commitment
        const body = JSON.parse((await readBody(req)) || "{}");
        const { assignByFit } = await import("./kernel/fit.ts");
        return sendJson(res, 200, { ok: true, ...assignByFit(String(body.text || ""), String(body.taskClass || "general")) });
      }
      // auto-crystallization: the factory drafts, execution verifies, the
      // person decides — three witnesses, never one
      if (url.pathname === "/factory/crystal/proposals" && req.method === "GET") {
        const { listCrystalProposals } = await import("./kernel/crystal.ts");
        return sendJson(res, 200, { ok: true, proposals: listCrystalProposals("pending") });
      }
      // the dream surface — the consolidation cycle is the person's to invoke
      // and the floor's to run when quiet. reports, proposals, decisions:
      // everything the dream does is observable, and everything it proposes
      // is the person's to decide
      if (url.pathname === "/factory/stream" && req.method === "GET") {
        // the nervous system, exposed: server-sent events carrying ledger
        // beats as they happen. observability never authority — envelopes
        // carry what happened, never power over it. bounded, and dead
        // clients are reaped as weather.
        const { addPulseClient, dropPulseClient } = await import("./kernel/pulse.ts");
        res.writeHead(200, {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
          connection: "keep-alive",
          "x-accel-buffering": "no",
        });
        res.write(": the pulse — the factory's life, pushed as it is witnessed\n\n");
        let alive = true;
        const send = (chunk: string): boolean => {
          if (!alive) return false;
          try {
            res.write(chunk);
            return true;
          } catch {
            alive = false;
            return false;
          }
        };
        if (!addPulseClient(send)) {
          res.write(`data: ${JSON.stringify({ kind: "pulse_refused", actor: "kwant", at: new Date().toISOString(), detail: { reason: "observer bound reached" } })}

`);
          res.end();
          return;
        }
        // the heartbeat: silence is indistinguishable from death on the wire —
        // a comment-line beat proves the connection lives and reaps the dead
        const heartbeat = setInterval(() => {
          if (!send(": beat\n\n")) {
            clearInterval(heartbeat);
            dropPulseClient(send);
          }
        }, 25_000);
        heartbeat.unref?.();
        req.on("close", () => {
          alive = false;
          clearInterval(heartbeat);
          dropPulseClient(send);
        });
        return;
      }
      if (url.pathname === "/factory/gauntlet" && req.method === "GET") {
        const { listGauntlets, computeVerdict } = await import("./kernel/gauntlet.ts");
        const { factoryDb } = await import("./kernel/factory.ts");
        const gauntlets = listGauntlets(factoryDb()).map((g) => ({ ...g, report: computeVerdict(factoryDb(), g.id) }));
        return sendJson(res, 200, { ok: true, gauntlets });
      }
      if (url.pathname === "/factory/gauntlet" && req.method === "POST") {
        // the measurement instrument — person-only: a gauntlet spends real
        // inference on the floor, and measurement policy is the operator's
        const body = JSON.parse((await readBody(req)) || "{}");
        const family = String(body.family || "instruction-following");
        const difficulty = Math.max(1, Math.min(10, parseInt(body.difficulty) || 3));
        const trials = Math.max(1, Math.min(12, parseInt(body.trials) || 4));
        const seed = parseInt(body.seed) || 7;
        // the aim: measurement targets a declared worker or the open floor.
        // a declared owner outranks inference by the floor's own law — the
        // instrument inherits the doctrine rather than bending it
        const targetWorker = body.targetWorker ? String(body.targetWorker) : null;
        const { planGauntlet, recordGauntlet } = await import("./kernel/gauntlet.ts");
        const { createTask, addCheck, promoteIfReady, factoryDb } = await import("./kernel/factory.ts");
        const { randomUUID } = await import("node:crypto");
        const { challenges } = planGauntlet({ family, difficulty, trials, seed });
        // a person-created mission is born active — the operator's word needs
        // no approval, same doctrine as person-added checks
        const missionId = randomUUID();
        factoryDb().prepare(
          "INSERT INTO missions (id, title, goal, status, created_by, approved_at, approved_by) VALUES (?, ?, ?, 'active', 'person', datetime('now'), 'person')"
        ).run(
          missionId,
          `gauntlet:${family}:seed${seed}:d${difficulty}`,
          `measurement — ${trials} ${family} trials, seed ${seed}. ground truth pre-calculated; the verdict is arithmetic.`
        );
        const trialIds: string[] = [];
        for (const ch of challenges) {
          const task = createTask({
            missionId,
            title: `trial ${ch.challengeId}`,
            acceptance: ch.prompt,
            taskClass: "gauntlet-trial",
            suggestedOwner: targetWorker || undefined,
            createdBy: "person",
          });
          for (const c of ch.checks) addCheck(task.id, { kind: c.kind, spec: c.spec, requestedBy: "person" });
          promoteIfReady(task.id);
          trialIds.push(task.id);
        }
        const id = recordGauntlet(factoryDb(), { missionId, family, difficulty, trials, seed, createdBy: "person" });
        return sendJson(res, 200, { ok: true, gauntlet: id, mission: missionId, trials: trialIds });
      }
      if (url.pathname === "/factory/dream" && req.method === "GET") {
        const { listDreams, listDreamProposals, floorIsQuiet } = await import("./kernel/sleep.ts");
        return sendJson(res, 200, { ok: true, dreams: listDreams(10), proposals: listDreamProposals("pending"), floor: floorIsQuiet() });
      }
      if (url.pathname === "/factory/dream" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { dreamCycle } = await import("./kernel/sleep.ts");
        const report = dreamCycle({ force: body.force === true });
        return sendJson(res, 200, { ok: true, ...report });
      }
      const dreamProposalMatch = url.pathname.match(/^\/factory\/dream\/proposals\/([\w-]+)\/(approve|refuse)$/);
      if (dreamProposalMatch && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { decideDreamProposal } = await import("./kernel/sleep.ts");
        const result = decideDreamProposal(dreamProposalMatch[1], dreamProposalMatch[2] as any, body.reason ? String(body.reason) : "");
        return sendJson(res, result.ok ? 200 : 409, result);
      }
      if (url.pathname === "/factory/crystal/propose" && req.method === "POST") {
        // the drafting pass — person-triggered or heartbeat-driven; either
        // way the model only ever PROPOSES. utility model, single-shot,
        // toolless — drafting is reading plus writing, never wandering
        const { proposeCrystallizations } = await import("./kernel/crystal.ts");
        const { infer } = await import("./kernel/router.ts");
        const executor = async (prompt: string) => {
          const r = await infer({ provider: "ollama", model: cfg.utilityModel }, [
            { role: "system", content: "You assess whether repeated work is a deterministic transform. Output only the exact format demanded, or NONE." },
            { role: "user", content: prompt },
          ]);
          return { reply: r.content };
        };
        const result = await proposeCrystallizations(executor);
        return sendJson(res, 200, { ok: true, ...result });
      }
      const crystalProposalMatch = url.pathname.match(/^\/factory\/crystal\/proposals\/([\w-]+)\/(approve|refuse)$/);
      if (crystalProposalMatch && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { decideCrystalProposal } = await import("./kernel/crystal.ts");
        const result = decideCrystalProposal(crystalProposalMatch[1], crystalProposalMatch[2] as any, body.reason ? String(body.reason) : "");
        return sendJson(res, result.ok ? 200 : 409, result);
      }
      if (url.pathname === "/factory/crystal/cover-class" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!body.taskClass || !body.workflow) return sendJson(res, 400, { ok: false, error: "taskClass and workflow required" });
        try {
          const { coverClass } = await import("./kernel/crystal.ts");
          const result = coverClass(String(body.taskClass), String(body.workflow), Array.isArray(body.evidence) ? body.evidence : [], "person");
          return sendJson(res, 200, { ok: true, ...result });
        } catch (e: any) {
          return sendJson(res, 409, { ok: false, error: String(e.message || e) });
        }
      }
      if (url.pathname === "/factory/risks" && req.method === "GET") {
        const { openRisks } = await import("./kernel/auditor.ts");
        return sendJson(res, 200, { ok: true, risks: openRisks() });
      }

      // questions — the worker asks instead of guessing; the person settles
      if (url.pathname === "/factory/questions" && req.method === "GET") {
        const { openQuestions } = await import("./kernel/questions.ts");
        return sendJson(res, 200, { ok: true, questions: openQuestions() });
      }
      const answerMatch = url.pathname.match(/^\/factory\/questions\/([\w-]+)\/answer$/);
      if (answerMatch && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { answerQuestion } = await import("./kernel/questions.ts");
        const result = answerQuestion(answerMatch[1], String(body.answer || ""), "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      const withdrawMatch = url.pathname.match(/^\/factory\/questions\/([\w-]+)\/withdraw$/);
      if (withdrawMatch && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { withdrawQuestion } = await import("./kernel/questions.ts");
        const result = withdrawQuestion(withdrawMatch[1], String(body.actor || ""));
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      if (url.pathname === "/factory/tasks" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const title = String(body.title || "").slice(0, 300);
        if (!title) return sendJson(res, 400, { ok: false, error: "title required" });
        const encodedCoverInput = body.coverInput === undefined || body.coverInput === null ? null : JSON.stringify(body.coverInput);
        if (encodedCoverInput && encodedCoverInput.length > 4000) return sendJson(res, 400, { ok: false, error: "coverInput must encode to at most 4000 bytes" });
        const { createTask, addCheck, promoteIfReady, factoryDb } = await import("./kernel/factory.ts");
        const task = createTask({
          title,
          acceptance: String(body.acceptance || "").slice(0, 4000),
          createdBy: "person",
          priority: Number(body.priority) || 1,
          taskClass: String(body.taskClass || "general"),
          maxAttempts: Number(body.maxAttempts) || 3,
        });
        if (encodedCoverInput !== null) {
          const { ensureCrystalSchema } = await import("./kernel/crystal.ts");
          ensureCrystalSchema();
          factoryDb().prepare("UPDATE tasks SET cover_input = ? WHERE id = ?").run(encodedCoverInput, task.id);
        }
        // person-added checks are born approved — the person's word needs no second
        const checks = Array.isArray(body.checks) ? body.checks.slice(0, 10) : [];
        for (const c of checks) {
          if (c && typeof c.kind === "string") addCheck(task.id, { kind: c.kind, spec: c.spec || {}, requestedBy: "person" });
        }
        promoteIfReady(task.id);
        return sendJson(res, 200, { ok: true, task });
      }
      // the skills board: the workforce proposes, the person decides.
      // a skill is text only — enabling changes no permission, ever.
      if (url.pathname === "/factory/skills" && req.method === "GET") {
        const { listSkills } = await import("./kernel/skills.ts");
        return sendJson(res, 200, { ok: true, skills: listSkills(url.searchParams.get("status") || undefined) });
      }
      const skillReviewMatch = url.pathname.match(/^\/factory\/skills\/([\w-]+)\/review$/);
      if (skillReviewMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const decision = ["enable", "disable", "reject"].includes(body.decision) ? body.decision : null;
        if (!decision) return sendJson(res, 400, { ok: false, error: "decision must be enable|disable|reject" });
        const { reviewSkill } = await import("./kernel/skills.ts");
        const skill = reviewSkill(skillReviewMatch[1], decision as "enable" | "disable" | "reject");
        return sendJson(res, skill ? 200 : 404, skill ? { ok: true, skill } : { ok: false, error: "no such skill" });
      }
      // trust: measurement, not configuration. scorecards re-derived fresh,
      // only the person grants or revokes, revocation instant.
      const trustMatch = url.pathname.match(/^\/factory\/trust\/([\w.-]+)(?:\/([\w.-]+))?$/);
      if (trustMatch && req.method === "GET") {
        const { scorecard, eligibility, currentLevel, pendingProposals } = await import("./kernel/trust.ts");
        const [, worker, taskClass] = trustMatch;
        if (worker === "proposals") {
          return sendJson(res, 200, { ok: true, proposals: pendingProposals() });
        }
        const cls = taskClass || "general";
        return sendJson(res, 200, { ok: true, scorecard: scorecard(worker, cls), eligibility: eligibility(worker, cls), level: currentLevel(worker, cls) });
      }
      const trustActionMatch = url.pathname.match(/^\/factory\/trust\/(grant|revoke|proposals\/([\w-]+)\/decide)$/);
      if (trustActionMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const trust = await import("./kernel/trust.ts");
        if (trustActionMatch[1] === "grant") {
          const result = trust.grant(String(body.worker), String(body.taskClass || "general"), body.level, "person");
          return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
        }
        if (trustActionMatch[1] === "revoke") {
          const done = trust.revoke(String(body.worker), String(body.taskClass || "general"), String(body.reason || ""));
          return sendJson(res, done ? 200 : 404, { ok: done });
        }
        if (trustActionMatch[2]) {
          const result = trust.decideProposal(trustActionMatch[2], body.decision === "grant" ? "grant" : "decline");
          return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
        }
      }
      // the foundry: the factory manufacturing workforce capability.
      // scan is read-only truth; run drafts through the person-gated lifecycle.
      if (url.pathname === "/factory/foundry/scan" && req.method === "GET") {
        const { scanClusters } = await import("./kernel/foundry.ts");
        return sendJson(res, 200, { ok: true, clusters: scanClusters() });
      }
      if (url.pathname === "/factory/foundry/run" && req.method === "POST") {
        const { runFoundry } = await import("./kernel/foundry.ts");
        const { infer } = await import("./kernel/router.ts");
        // single-shot like executive planning — drafting is reading plus
        // writing, never tool-wandering
        const executor = async (prompt: string) => {
          const r = await infer({ provider: "ollama", model: cfg.mainModel }, [
            { role: "system", content: "You write procedures you actually followed. Output only the exact format demanded." },
            { role: "user", content: prompt },
          ]);
          return { reply: r.content, steps: 1, executorCalls: [] };
        };
        const result = await runFoundry(executor);
        return sendJson(res, 200, { ok: true, ...result });
      }
      // goals: keep-this-true objectives, person-set autonomy
      if (url.pathname === "/factory/goals" && req.method === "GET") {
        const { listGoals } = await import("./kernel/goals.ts");
        return sendJson(res, 200, { ok: true, goals: listGoals() });
      }
      if (url.pathname === "/factory/goals" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        if (!body.title || !body.checkKind || !body.checkSpec || !body.workspace) return sendJson(res, 400, { ok: false, error: "title, checkKind, checkSpec, workspace required" });
        const { createGoal } = await import("./kernel/goals.ts");
        const goal = createGoal({ title: String(body.title), checkKind: String(body.checkKind), checkSpec: body.checkSpec, workspace: String(body.workspace), mode: body.mode, intervalMinutes: body.intervalMinutes });
        return sendJson(res, 200, { ok: true, ...goal });
      }
      const goalModeMatch = url.pathname.match(/^\/factory\/goals\/([\w-]+)\/mode$/);
      if (goalModeMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const { setMode } = await import("./kernel/goals.ts");
        const result = setMode(goalModeMatch[1], body.mode, "person");
        return sendJson(res, result.ok ? 200 : 409, { ...result });
      }
      const goalTimelineMatch = url.pathname.match(/^\/factory\/goals\/([\w-]+)\/timeline$/);
      if (goalTimelineMatch && req.method === "GET") {
        const { goalTimeline } = await import("./kernel/goals.ts");
        return sendJson(res, 200, { ok: true, timeline: goalTimeline(goalTimelineMatch[1]) });
      }
      // autofix: failure is data — classification and retry planning are read-only truth
      const taskFailuresMatch = url.pathname.match(/^\/factory\/tasks\/([\w-]+)\/failures$/);
      if (taskFailuresMatch && req.method === "GET") {
        const { failureHistory, planRetry } = await import("./kernel/autofix.ts");
        return sendJson(res, 200, { ok: true, failures: failureHistory(taskFailuresMatch[1]), retryPlan: planRetry(taskFailuresMatch[1]) });
      }
      // the swarm auditor: adversarial review that never moves state
      const auditOpenMatch = url.pathname.match(/^\/factory\/tasks\/([\w-]+)\/audit$/);
      if (auditOpenMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        if (!body.challenger) return sendJson(res, 400, { ok: false, error: "challenger required" });
        const { openAudit } = await import("./kernel/auditor.ts");
        const result = openAudit(auditOpenMatch[1], String(body.challenger));
        return sendJson(res, result.ok ? 200 : 409, { ...result });
      }
      const auditViewMatch = url.pathname.match(/^\/factory\/audits\/([\w-]+)$/);
      if (auditViewMatch && req.method === "GET") {
        const { auditView } = await import("./kernel/auditor.ts");
        const view = auditView(auditViewMatch[1]);
        return sendJson(res, view ? 200 : 404, view ? { ok: true, ...view } : { ok: false, error: "no such audit" });
      }
      const riskCloseMatch = url.pathname.match(/^\/factory\/risks\/([\w-]+)\/close$/);
      if (riskCloseMatch && req.method === "POST") {
        const { closeRisk } = await import("./kernel/auditor.ts");
        const result = closeRisk(riskCloseMatch[1], "person");
        return sendJson(res, result.ok ? 200 : 409, { ...result });
      }
      // L2 components: the composable inventory, execution-verified
      if (url.pathname === "/factory/components" && req.method === "GET") {
        const { listComponents, listWorkflows, seedComponents } = await import("./kernel/components.ts");
        seedComponents();
        return sendJson(res, 200, { ok: true, components: listComponents(), workflows: listWorkflows() });
      }
      // the tool surface: a component invoked DIRECTLY, as the app's own tools
      // once were — arithmetic on demand, no task, no floor ceremony. the
      // extraction law makes every component pure arithmetic around declared
      // io; the only impure operations (read-file/write-file) execute inside
      // a confined per-call scratch workspace, so even they cannot reach.
      // this is not governance — it is the factory's product, and a system of
      // components that cannot be invoked is inventory, not a system
      const componentExecMatch = url.pathname.match(/^\/factory\/components\/([\w.:+-]+)\/execute$/);
      if (componentExecMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const { getComponent, executeComponent } = await import("./kernel/components.ts");
        const name = decodeURIComponent(componentExecMatch[1]);
        const component = getComponent(name);
        if (!component) return sendJson(res, 404, { ok: false, error: `no such component: ${name}` });
        // the confined scratch workspace: per-call, inside the factory's own
        // workspaces root — never loose, never shared, never the daemon root
        const { mkdirSync } = await import("node:fs");
        const { join } = await import("node:path");
        const { randomUUID } = await import("node:crypto");
        const { homedir } = await import("node:os");
        const ws = join(process.env.A0_AGENT_HOME || join(homedir(), ".agent"), "factory-workspaces", "tool-calls", randomUUID());
        mkdirSync(ws, { recursive: true });
        try {
          const output = executeComponent(component.manifest, body.input ?? null, ws);
          // the output bound: a component answering through the wire speaks
          // within limits — 8MB serialized is generous for arithmetic, and
          // beyond it the answer is a file inside the workspace anyway
          const serialized = JSON.stringify(output);
          if (serialized.length > 8 * 1024 * 1024) {
            return sendJson(res, 413, { ok: false, error: "output exceeds the 8MB wire bound — the artifact lives in the confined workspace" });
          }
          return sendJson(res, 200, { ok: true, output, workspace: ws });
        } catch (e) {
          return sendJson(res, 422, { ok: false, error: String((e as Error).message).slice(0, 300) });
        }
      }
      if (url.pathname === "/factory/workflows" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        if (!body.name || !body.chain) return sendJson(res, 400, { ok: false, error: "name and chain required" });
        const { registerWorkflow } = await import("./kernel/components.ts");
        try {
          const wf = registerWorkflow({
            name: String(body.name),
            chain: body.chain,
            sampleInput: body.sampleInput ?? null,
            createdBy: "person",
            workspace: body.workspace ? String(body.workspace) : undefined,
          });
          return sendJson(res, 200, { ok: true, ...wf });
        } catch (e) {
          return sendJson(res, 422, { ok: false, error: String((e as Error).message).slice(0, 300) });
        }
      }
      const workflowRunMatch = url.pathname.match(/^\/factory\/workflows\/([\w.:+-]+)\/run$/);
      if (workflowRunMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        if (!body.workspace) return sendJson(res, 400, { ok: false, error: "workspace required — confinement is meaningless without a root" });
        const { runWorkflow } = await import("./kernel/components.ts");
        try {
          const result = runWorkflow(workflowRunMatch[1], body.input ?? null, "person", String(body.workspace));
          return sendJson(res, 200, { ok: true, output: result.output, outputType: result.outputType, trace: result.trace });
        } catch (e) {
          return sendJson(res, 422, { ok: false, error: String((e as Error).message).slice(0, 300) });
        }
      }
      // deterministic task execution: the floor runs a task through a workflow
      // with zero inference — the checks still decide, exactly as for model work
      const taskWorkflowMatch = url.pathname.match(/^\/factory\/tasks\/([\w-]+)\/run-workflow$/);
      if (taskWorkflowMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        if (!body.workflow || !body.workspace) return sendJson(res, 400, { ok: false, error: "workflow and workspace required" });
        const { runWorkflowTask } = await import("./kernel/components.ts");
        try {
          const result = runWorkflowTask(taskWorkflowMatch[1], String(body.workflow), body.input ?? null, String(body.workspace), String(body.worker || "component-executor"));
          return sendJson(res, 200, { ok: true, ...result });
        } catch (e) {
          return sendJson(res, 422, { ok: false, error: String((e as Error).message).slice(0, 300) });
        }
      }
      // the performance market: report-only oversight. nothing routes on it.
      if (url.pathname === "/factory/market" && req.method === "GET") {
        const { performanceReport } = await import("./kernel/market.ts");
        return sendJson(res, 200, { ok: true, ...performanceReport() });
      }
      // the truth ledger: facts carry provenance, acceptance is the person's
            // the vault — write-only secrets. routes store, list NAMES, delete.
      // a route returning a value does not exist, by construction
      if (url.pathname === "/factory/vault" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { storeSecret } = await import("./kernel/vault.ts");
        const result = storeSecret(String(body.name || ""), String(body.value || ""), "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, reason: result.reason });
      }
      if (url.pathname === "/factory/vault" && req.method === "GET") {
        const { listSecretNames, exposureReport } = await import("./kernel/vault.ts");
        return sendJson(res, 200, { ok: true, names: listSecretNames(), exposure: exposureReport() });
      }
      const vaultDelete = url.pathname.match(/^\/factory\/vault\/([\w.-]+)$/);
      if (vaultDelete && req.method === "DELETE") {
        const { deleteSecret } = await import("./kernel/vault.ts");
        const result = deleteSecret(vaultDelete[1], "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, reason: result.reason });
      }

      // dev mode — the person watches repos; commits become landed cards.
      // every route person-owned, reads included — the cards hold the diffs
      if (url.pathname === "/factory/dev/repos" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { watchRepo } = await import("./kernel/devmode.ts");
        const result = watchRepo(String(body.path || ""), String(body.branch || "main"), "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      if (url.pathname === "/factory/dev/repos" && req.method === "GET") {
        const { listDevRepos } = await import("./kernel/devmode.ts");
        return sendJson(res, 200, listDevRepos("person"));
      }
      const devUnwatch = url.pathname.match(/^\/factory\/dev\/repos\/([\w.-]+)$/);
      if (devUnwatch && req.method === "DELETE") {
        const { unwatchRepo } = await import("./kernel/devmode.ts");
        const result = unwatchRepo(devUnwatch[1], "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      if (url.pathname === "/factory/dev/poll" && req.method === "POST") {
        const { pollAllRepos } = await import("./kernel/devmode.ts");
        return sendJson(res, 200, { ok: true, ...pollAllRepos() });
      }
      if (url.pathname === "/factory/dev/cards" && req.method === "GET") {
        const { listCards } = await import("./kernel/devmode.ts");
        return sendJson(res, 200, listCards("person", url.searchParams.get("repo") || undefined));
      }
      const devNotes = url.pathname.match(/^\/factory\/dev\/repos\/([\w.-]+)\/notes$/);
      if (devNotes && req.method === "POST") {
        const { releaseNotes } = await import("./kernel/devmode.ts");
        const result = releaseNotes(devNotes[1], "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }

      // the idea jar — the person drops, a bot takes, the person chooses.
      // do-it creates a DRAFT — nothing ever executes itself
      if (url.pathname === "/factory/ideas" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { dropIdea } = await import("./kernel/ideas.ts");
        const result = dropIdea(String(body.text || ""), "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      if (url.pathname === "/factory/ideas" && req.method === "GET") {
        const { listIdeas } = await import("./kernel/ideas.ts");
        const result = listIdeas("person");
        return sendJson(res, 200, result);
      }
      const ideaLook = url.pathname.match(/^\/factory\/ideas\/([\w-]+)\/look$/);
      if (ideaLook && req.method === "POST") {
        // the peek: a real inference through the same path workers use — the
        // take is strict-parsed, malformed honestly refused
        const { takePrompt, recordTake } = await import("./kernel/ideas.ts");
        const { factoryDb: fdb } = await import("./kernel/factory.ts");
        const idea = fdb().prepare("SELECT * FROM ideas WHERE id = ?").get(ideaLook[1]) as any;
        if (!idea) return sendJson(res, 404, { ok: false, error: "no such idea" });
        fdb().prepare("UPDATE ideas SET state = 'peeking' WHERE id = ?").run(ideaLook[1]);
        const result = await runLoop(takePrompt(idea.text), [], loopConfig("ask", process.cwd()));
        const recorded = recordTake(ideaLook[1], result.reply);
        if (!recorded.ok) {
          fdb().prepare("UPDATE ideas SET state = 'new' WHERE id = ?").run(ideaLook[1]); // malformed — honestly back to new, never faked
          return sendJson(res, 422, { ok: false, error: recorded.reason });
        }
        return sendJson(res, 200, { ok: true, ...recorded });
      }
      const ideaDecide = url.pathname.match(/^\/factory\/ideas\/([\w-]+)\/(do-it|not-now|edit)$/);
      if (ideaDecide && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { decideIdea } = await import("./kernel/ideas.ts");
        const decision = ideaDecide[2] === "do-it" ? "do_it" : ideaDecide[2] === "not-now" ? "not_now" : "edit";
        const result = decideIdea(ideaDecide[1], decision as any, "person", body.text ? String(body.text) : undefined);
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }

      // loose ends — the zombie hunter surfaces, the person settles
      if (url.pathname === "/factory/loose-ends" && req.method === "GET") {
        const { scanFloor, listCases } = await import("./kernel/zombie.ts");
        scanFloor(); // the scan is cheap, pure, read-only — freshness on every read
        return sendJson(res, 200, { ok: true, cases: listCases() });
      }
      const looseMatch = url.pathname.match(/^\/factory\/loose-ends\/([\w-]+)\/(done|snooze|mute)$/);
      if (looseMatch && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { decideCase } = await import("./kernel/zombie.ts");
        const decision = looseMatch[2] === "snooze" ? "snoozed" : looseMatch[2] === "mute" ? "muted" : "done";
        const result = decideCase(looseMatch[1], decision as any, "person", Number(body.days) || 3);
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }

      // reactions — 👍/👎 on the assistant's messages. a 👍 on a question
      // just asked ANSWERS it with a turn; everything else is feedback the
      // next turn carries once. NEVER an approval — no linkage exists at all
      const reactionMatch = url.pathname.match(/^\/factory\/messages\/([\w-]+)\/reaction$/);
      if (reactionMatch && req.method === "PUT") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { react, answerPrompt } = await import("./kernel/messages.ts");
        const result = react(reactionMatch[1], body.reaction ?? null);
        if (!result.ok) return sendJson(res, result.error === "unknown message" ? 404 : 400, result);
        if (!result.answered) return sendJson(res, 200, { ok: true, answered: false });
        // the answer turn: the reaction IS the record — no message from the
        // person is added; the turn runs in the session's own terms
        const msg = result.message;
        const cfgSnapshot = sessionConfigs.get(msg.session_id) || { tier: "ask" as Tier, projectRoot: process.cwd() };
        const history = sessions.get(msg.session_id) || [];
        const { recordMessage } = await import("./kernel/messages.ts");
        const prompt = answerPrompt(msg);
        const turn = await runLoop(prompt, history, loopConfig(cfgSnapshot.tier, cfgSnapshot.projectRoot, undefined, cfgSnapshot.profile));
        history.push({ role: "user", content: prompt }, { role: "assistant", content: turn.reply });
        if (history.length > 30) history.splice(0, history.length - 30);
        sessions.set(msg.session_id, history);
        const replyId = recordMessage(msg.session_id, "assistant", turn.reply);
        return sendJson(res, 200, { ok: true, answered: true, reply: turn.reply, messageId: replyId });
      }
      if (url.pathname === "/factory/messages" && req.method === "GET") {
        const sessionId = String(url.searchParams.get("session") || "default");
        const { sessionMessages } = await import("./kernel/messages.ts");
        return sendJson(res, 200, { ok: true, messages: sessionMessages(sessionId) });
      }

      // bot actions — the register of workforce changes to the system.
      // undo is person-only, stack-ordered, honest when impossible
      if (url.pathname === "/factory/bot-actions" && req.method === "GET") {
        const { listActions } = await import("./kernel/botactions.ts");
        return sendJson(res, 200, { ok: true, actions: listActions() });
      }
      const botActionUndo = url.pathname.match(/^\/factory\/bot-actions\/([\w-]+)\/undo$/);
      if (botActionUndo && req.method === "POST") {
        const { undoAction } = await import("./kernel/botactions.ts");
        const result = undoAction(botActionUndo[1], "person");
        return sendJson(res, result.ok ? 200 : 409, result);
      }

      // live activity — what workers are doing RIGHT NOW: thinking, each tool,
      // each wait. redacted at write time, honest endings, ephemeral truth
      if (url.pathname === "/factory/live" && req.method === "GET") {
        const { liveActivity } = await import("./kernel/liveactivity.ts");
        return sendJson(res, 200, { ok: true, activity: liveActivity() });
      }

      // letters — camera-to-completed, text letters honestly scoped. person-facing:
      // no bot tool exists for letters anywhere in the inventory, and the function
      // layer carries no actor parameter at all — letters have exactly one owner.
      if (url.pathname === "/factory/letters" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        const { dropLetter } = await import("./kernel/letters.ts");
        const result = dropLetter(String(body.text || ""), { provider: "ollama", model: cfg.mainModel });
        return sendJson(res, "error" in result ? result.status : 202, result);
      }
      if (url.pathname === "/factory/letters" && req.method === "GET") {
        const { listLetters } = await import("./kernel/letters.ts");
        return sendJson(res, 200, { ok: true, letters: listLetters() });
      }
      const letterGet = url.pathname.match(/^\/factory\/letters\/([\w-]+)$/);
      if (letterGet && req.method === "GET") {
        const { getLetter } = await import("./kernel/letters.ts");
        const view = getLetter(letterGet[1]);
        return sendJson(res, view ? 200 : 404, view ?? { error: "unknown letter" });
      }
      if (letterGet && req.method === "DELETE") {
        const { getLetter, deleteLetter } = await import("./kernel/letters.ts");
        const existing = getLetter(letterGet[1]);
        if (existing?.status === "running") return sendJson(res, 409, { error: "the letter is being read" });
        return sendJson(res, deleteLetter(letterGet[1]) ? 200 : 404, { deleted: true });
      }
      const letterPatch = url.pathname.match(/^\/factory\/letters\/([\w-]+)\/fields\/([\w_]+)$/);
      if (letterPatch && req.method === "PATCH") {
        const body = JSON.parse((await readBody(req)) || "null");
        const { patchField } = await import("./kernel/letters.ts");
        const result = patchField(letterPatch[1], letterPatch[2], body);
        return sendJson(res, "error" in result ? result.status : 200, result);
      }

      // MCP capability — external capability joins under the same gate
      if (url.pathname === "/factory/mcp/servers" && req.method === "GET") {
        const { listServers } = await import("./kernel/mcp.ts");
        return sendJson(res, 200, { ok: true, servers: listServers() });
      }
      if (url.pathname === "/factory/mcp/servers" && req.method === "POST") {
        const body = JSON.parse(await readBody(req));
        const { registerServer } = await import("./kernel/mcp.ts");
        const result = registerServer({ name: body.name, command: body.command, args: body.args, floor: body.floor, actor: "person" });
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      const mcpToggle = url.pathname.match(/^\/factory\/mcp\/servers\/([\w-]+)\/(enable|disable)$/);
      if (mcpToggle && req.method === "POST") {
        const { setServerEnabled } = await import("./kernel/mcp.ts");
        const result = setServerEnabled(mcpToggle[1], mcpToggle[2] === "enable", "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }

      // workflow changes — permanent edits are proposed, before-bound, person-decided
      if (url.pathname === "/factory/workflow-changes" && req.method === "GET") {
        const { listWorkflowChanges } = await import("./kernel/workflow.ts");
        return sendJson(res, 200, { ok: true, changes: listWorkflowChanges({ status: url.searchParams.get("status") || undefined }) });
      }
      const wfApprove = url.pathname.match(/^\/factory\/workflow-changes\/([\w-]+)\/(approve|reject)$/);
      if (wfApprove && req.method === "POST") {
        const { approveWorkflowChange, rejectWorkflowChange } = await import("./kernel/workflow.ts");
        const result = wfApprove[2] === "approve" ? approveWorkflowChange(wfApprove[1], "person") : rejectWorkflowChange(wfApprove[1], "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }

      // automation discovery — the miner offers, the person decides
      if (url.pathname === "/factory/automation/scan" && req.method === "POST") {
        const { scanHabits, ledgerOffers } = await import("./kernel/discovery.ts");
        const result = scanHabits();
        ledgerOffers(result.offers);
        return sendJson(res, 200, { ok: true, ...result });
      }
      if (url.pathname === "/factory/automation/offers" && req.method === "GET") {
        const { listOffers } = await import("./kernel/discovery.ts");
        return sendJson(res, 200, { ok: true, offers: listOffers() });
      }
      const offerMatch = url.pathname.match(/^\/factory\/automation\/offers\/([\w-]+)\/(accept|dismiss)$/);
      if (offerMatch && req.method === "POST") {
        const { decideOffer } = await import("./kernel/discovery.ts");
        const result = decideOffer(offerMatch[1], offerMatch[2] as "accepted" | "dismissed", "person");
        // acceptance materializes the cron job — the routine joins the schedule
        if (result.ok && result.job) {
          const { loadJobs, saveJobs } = await import("./kernel/cron.ts");
          const jobs = loadJobs();
          jobs.push(result.job as any);
          saveJobs(jobs);
        }
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, reason: result.reason, job: result.job });
      }
      const replayMatch = url.pathname.match(/^\/factory\/skills\/([\w-]+)\/replay$/);
      if (replayMatch && req.method === "POST") {
        try {
          const { replaySkillDraft } = await import("./kernel/replay.ts");
          const executor = async (prompt: string, ws: string) => {
            const result = await runLoop(prompt, [], loopConfig("project_auto", ws, async () => false));
            return { reply: result.reply, steps: result.steps, tokensUsed: result.tokensUsed };
          };
          const report = await replaySkillDraft(replayMatch[1], executor);
          return sendJson(res, 200, { ok: true, ...report });
        } catch (e) {
          return sendJson(res, 409, { ok: false, error: String((e as Error).message).slice(0, 300) });
        }
      }
      const undoMatch = url.pathname.match(/^\/factory\/tasks\/([\w-]+)\/undo$/);
      if (undoMatch && req.method === "POST") {
        try {
          const { undoTask } = await import("./kernel/checkpoints.ts");
          const report = undoTask(undoMatch[1], "person");
          return sendJson(res, 200, { ok: true, ...report });
        } catch (e) {
          return sendJson(res, 409, { ok: false, error: String((e as Error).message).slice(0, 300) });
        }
      }
      const verifyQuoteMatch = url.pathname.match(/^\/factory\/facts\/([\w-]+)\/verify-quote$/);
      if (verifyQuoteMatch && req.method === "POST") {
        const { verifyFactQuote } = await import("./kernel/truth.ts");
        const result = await verifyFactQuote(verifyQuoteMatch[1]);
        return sendJson(res, 200, { ok: true, ...result });
      }
      if (url.pathname === "/factory/facts" && req.method === "GET") {
        const { recallFacts } = await import("./kernel/truth.ts");
        return sendJson(res, 200, { ok: true, ...recallFacts(url.searchParams.get("q") || undefined, 50) });
      }
      if (url.pathname === "/factory/facts" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        if (!body.subject || !body.content) return sendJson(res, 400, { ok: false, error: "subject and content required" });
        const { writeFact } = await import("./kernel/truth.ts");
        // facts written through the person surface are the person's — born accepted
        const fact = writeFact({ subject: String(body.subject), content: String(body.content), createdBy: "person", tainted: false });
        return sendJson(res, 200, { ok: true, ...fact });
      }
      const factAcceptMatch = url.pathname.match(/^\/factory\/facts\/([\w-]+)\/accept$/);
      if (factAcceptMatch && req.method === "POST") {
        const { acceptFact } = await import("./kernel/truth.ts");
        const result = acceptFact(factAcceptMatch[1], "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      const factDisputeMatch = url.pathname.match(/^\/factory\/facts\/([\w-]+)\/dispute$/);
      if (factDisputeMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const { disputeFact } = await import("./kernel/truth.ts");
        const done = disputeFact(factDisputeMatch[1], "person", String(body.note || ""));
        return sendJson(res, done ? 200 : 404, { ok: done });
      }
      // the C-level: divisions, mission planning, draft-commit, reports.
      // executives plan — only the person commits.
      if (url.pathname === "/factory/divisions" && req.method === "GET") {
        const { factoryDb } = await import("./kernel/factory.ts");
        const divisions = factoryDb().prepare("SELECT * FROM divisions ORDER BY rowid").all();
        return sendJson(res, 200, { ok: true, divisions });
      }
      if (url.pathname === "/factory/divisions" && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        if (!body.name || !body.executive) return sendJson(res, 400, { ok: false, error: "name and executive required" });
        const { createDivision } = await import("./kernel/executive.ts");
        const id = createDivision(String(body.name), String(body.goal || ""), String(body.executive));
        return sendJson(res, 200, { ok: true, divisionId: id });
      }
      const divisionPlanMatch = url.pathname.match(/^\/factory\/divisions\/([\w-]+)\/plan$/);
      if (divisionPlanMatch && req.method === "POST") {
        const { runExecutiveCycle } = await import("./kernel/executive.ts");
        // executive planning is SINGLE-SHOT inference, never a tool-using agent
        // loop: the floor truth is handed to it in the prompt, and executives
        // who wander off executing tools are management theater — they read,
        // they think, they draft. nothing else.
        const { infer } = await import("./kernel/router.ts");
        const executor = async (prompt: string) => {
          const r = await infer({ provider: "ollama", model: cfg.mainModel }, [
            { role: "system", content: "You are a division executive. You output only the exact format demanded — no prose, no exploration, no tools." },
            { role: "user", content: prompt },
          ]);
          return { reply: r.content, steps: 1 };
        };
        // the executive plans for the workforce that EXISTS, never a default
        // ghost — assign-by-measured-trust requires real names in the prompt
        const { listEntities } = await import("./kernel/entities.ts");
        const workforce = listEntities().map((e) => e.name);
        const result = await runExecutiveCycle(divisionPlanMatch[1], executor, workforce.length ? workforce : undefined);
        return sendJson(res, 200, { ok: true, ...result });
      }
      const divisionReportMatch = url.pathname.match(/^\/factory\/divisions\/([\w-]+)\/report$/);
      if (divisionReportMatch && req.method === "GET") {
        const { divisionReport } = await import("./kernel/executive.ts");
        return sendJson(res, 200, { ok: true, report: divisionReport(divisionReportMatch[1]) });
      }
      // the mission surface: what has been planned, what stands committed.
      // task ids ride along — the draft's contents are the whole point
      if (url.pathname === "/factory/missions" && req.method === "GET") {
        const { factoryDb } = await import("./kernel/factory.ts");
        const d = factoryDb();
        const missions = (d.prepare("SELECT * FROM missions ORDER BY rowid").all() as any[]).map((m) => ({
          ...m,
          taskIds: (d.prepare("SELECT id FROM tasks WHERE mission_id = ? ORDER BY rowid").all(m.id) as any[]).map((t) => t.id),
        }));
        return sendJson(res, 200, { ok: true, missions });
      }
      const missionActivateMatch = url.pathname.match(/^\/factory\/missions\/([\w-]+)\/activate$/);
      if (missionActivateMatch && req.method === "POST") {
        const { activateMission } = await import("./kernel/executive.ts");
        const result = activateMission(missionActivateMatch[1], "person");
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      const missionCancelMatch = url.pathname.match(/^\/factory\/missions\/([\w-]+)\/cancel$/);
      if (missionCancelMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const { cancelMission } = await import("./kernel/executive.ts");
        const result = cancelMission(missionCancelMatch[1], "person", String(body.reason || ""));
        return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
      }
      // drift: truth has a shelf life. flags never move state — only the
      // person declares truth restored, and redo forks forward.
      if (url.pathname === "/factory/drift/scan" && req.method === "POST") {
        const { scanDrift } = await import("./kernel/drift.ts");
        return sendJson(res, 200, { ok: true, findings: scanDrift() });
      }
      if (url.pathname === "/factory/flags" && req.method === "GET") {
        const { openFlags } = await import("./kernel/drift.ts");
        return sendJson(res, 200, { ok: true, flags: openFlags() });
      }
      const flagResolveMatch = url.pathname.match(/^\/factory\/flags\/([\w-]+)\/resolve$/);
      if (flagResolveMatch && req.method === "POST") {
        const body = JSON.parse(await readBody(req) || "{}");
        const { resolveFlag } = await import("./kernel/drift.ts");
        const done = resolveFlag(flagResolveMatch[1], String(body.resolution || "acknowledged"));
        return sendJson(res, done ? 200 : 404, { ok: done });
      }
      const factoryTaskMatch = url.pathname.match(/^\/factory\/tasks\/([\w-]+)(\/run|\/verify|\/checks|\/redo|\/cancel)?$/);
      if (factoryTaskMatch) {
        const [, taskId, action] = factoryTaskMatch;
        const factory = await import("./kernel/factory.ts");
        if (!action && req.method === "GET") {
          const detail = factory.taskDetail(taskId);
          return sendJson(res, detail ? 200 : 404, detail ? { ok: true, ...detail } : { ok: false, error: "no such task" });
        }
        if (action === "/checks" && req.method === "POST") {
          const body = JSON.parse(await readBody(req) || "{}");
          if (!body.kind) return sendJson(res, 400, { ok: false, error: "check kind required" });
          const check = factory.addCheck(taskId, { kind: String(body.kind), spec: body.spec || {}, requestedBy: "person" });
          return sendJson(res, 200, { ok: true, check });
        }
        if (action === "/verify" && req.method === "POST") {
          try {
            const verdict = factory.personVerify(taskId);
            return sendJson(res, 200, { ok: true, ...verdict });
          } catch (e) {
            return sendJson(res, 409, { ok: false, error: String((e as Error).message || e) });
          }
        }
        if (action === "/cancel" && req.method === "POST") {
          const body = JSON.parse((await readBody(req)) || "{}");
          try {
            const task = factory.cancelTask(taskId, "person", String(body.reason || ""));
            return sendJson(res, 200, { ok: true, task });
          } catch (e) {
            return sendJson(res, 409, { ok: false, error: String((e as Error).message || e) });
          }
        }
        if (action === "/redo" && req.method === "POST") {
          const { forkForRedo } = await import("./kernel/drift.ts");
          const forkId = forkForRedo(taskId, "person");
          return sendJson(res, forkId ? 200 : 404, forkId ? { ok: true, forkId } : { ok: false, error: "no such task" });
        }
        if (action === "/run" && req.method === "POST") {
          const body = JSON.parse(await readBody(req) || "{}");
          const workspace = String(body.workspace || process.cwd());
          const workerId = String(body.worker || "worker-a0");
          // trust derivation: when the person says nothing explicit, the worker
          // runs at the tier its measured performance earned for this task class.
          // the person's explicit instruction is always root — it overrides.
          const taskRow = factory.getTask(taskId);
          const { effectiveTier } = await import("./kernel/trust.ts");
          const tier = (["ask", "project_auto", "full_agency"].includes(body.tier)
            ? body.tier
            : effectiveTier(workerId, taskRow?.task_class || "general")) as Tier;
          // the worker is the agent loop itself — same loop, same gate, same laws.
          // irreversibles inside factory work still card the operator, at every
          // trust level — no ceiling ever lifts the irreversibility floor.
          const executor = async (prompt: string, ws: string, taskId?: string) => {
            const result = await runLoop(prompt, [], loopConfig(tier, ws, undefined, undefined, workerId, taskId));
            return { reply: result.reply, steps: result.steps, tokensUsed: result.tokensUsed };
          };
          const cycle = await factory.runTaskCycle(taskId, workerId, workspace, executor);
          return sendJson(res, 200, { ok: true, ...cycle, tier });
        }
      }
      return sendJson(res, 404, { ok: false, error: `no route for ${req.method} ${url.pathname}` });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e.message || e).slice(0, 300) });
    }
  });
}

if (process.argv[1] && process.argv[1].endsWith("server.ts")) {
  const server = createDaemon();
  server.listen(PORT, HOST, async () => {
    console.log(`a0-native daemon listening on http://${HOST}:${PORT}`);
    console.log(`  main model: ${cfg.mainModel} | utility: ${cfg.utilityModel}`);
    console.log(`  loopback only — the daemon hears nobody but this machine`);
    // genesis at boot, never lazily: the capability registry and the component
    // lattice are the organism's genome. a registry that only exists after
    // someone looks at it means composition answers depend on who asked first —
    // boot-order truth is no truth at all
    try {
      const { seedCapabilities } = await import("./kernel/capabilities.ts");
      const { seedComponents } = await import("./kernel/components.ts");
      const { seedExecutiveTier } = await import("./kernel/entities.ts");
      const { seedWorkflows } = await import("./kernel/components.ts");
      const caps = seedCapabilities();
      const comps = seedComponents();
      // the executive tier seeds AFTER the capabilities it rosters — the org
      // is the genome expressed, not a parallel construction. bare metal to
      // c-level, composed at boot like everything else
      const tier = seedExecutiveTier();
      // the org chart completes the tier: executives direct divisions or they
      // are labor in costume. divisions assign responsibility, never power —
      // only the person commits a mission, exactly as before
      const { seedCanonicalDivisions } = await import("./kernel/entities.ts");
      const divs = seedCanonicalDivisions();
      const wfs = seedWorkflows();
      // the product lines connect last: covers bind canonical classes to the
      // execution-verified recipes — the factory ships with its lines wired
      const { seedCanonicalCovers } = await import("./kernel/crystal.ts");
      const covers = seedCanonicalCovers();
      // and the craft knowledge: the factory ships knowing what it knows —
      // canonical skills compose at genesis like the org chart, planted once
      // from the repo, the operator's edits sacred the moment they exist
      const { seedCanonicalSkills } = await import("./kernel/skills.ts");
      const skl = seedCanonicalSkills();
      if (caps.seeded || comps.seeded || tier.seeded || divs.seeded || wfs.seeded || covers.seeded || skl.seeded) console.log(`  genesis: ${caps.seeded} capabilities, ${comps.seeded} components, ${tier.seeded} executives, ${divs.seeded} divisions, ${wfs.seeded} recipes, ${covers.seeded} covers, ${skl.seeded} skills planted${wfs.refused.length ? ` — REFUSED: ${wfs.refused.map((r: any) => r.name).join(",")}` : ""}`);
    } catch {
      /* genesis failure surfaces in the routes that need it — boot continues honest */
    }
    // restart reconciliation, BEFORE any heartbeat fires: work in flight when
    // the process died is interrupted NOW — the truth said on time, not after
    // a slow lease timeout. then the floor is honest and the heart can beat
    try {
      const recon = reconcileOnStartup();
      if (recon.workingTasks || recon.delegationsInterrupted) {
        console.log(`  restart reconciliation: ${recon.workingTasks} working, ${recon.delegationsInterrupted} delegation(s) interrupted — the truth said on time`);
      }
      // letters stuck mid-read when the process died reconcile too — a letter
      // never says "running" forever
      const { reconcileLetters } = await import("./kernel/letters.ts");
      const stuck = reconcileLetters();
      if (stuck) console.log(`  letter reconciliation: ${stuck} letter(s) honestly unreadable — the restart is admitted`);
    } catch {
      /* reconciliation failing never stops the daemon — the lease machinery is the honest backstop */
    }
    // the cron heartbeat: unattended does not mean ungoverned. jobs run through
    // the same loop, the same gate, the same laws — irreversibles will await an
    // operator who may not be watching, and time out refused. that is correct.
    const executeJob = async (job: CronJob) => {
      const ws = job.projectRoot || process.cwd();
      // THE SYSTEM-OP DISPATCH — maintenance OF the floor is arithmetic, never
      // inference. the vocabulary is closed (kernel/cron.ts SYSTEM_OPS); each
      // op invokes the kernel's own machinery directly and the evidence file
      // is the witness. a model asked to 'please scan drift' is inference
      // deciding what arithmetic owns — the doctrine exactly inverted
      const { isSystemJob } = await import("./kernel/cron.ts");
      if (isSystemJob(job)) {
        if (job.systemOp === "dream.cycle") {
          const { dreamCycle } = await import("./kernel/sleep.ts");
          return { systemOp: job.systemOp, report: dreamCycle() };
        }
        if (job.systemOp === "drift.scan") {
          const { scanDrift } = await import("./kernel/drift.ts");
          return { systemOp: job.systemOp, findings: scanDrift() };
        }
        if (job.systemOp === "goals.monitor") {
          const { listGoals, evaluateGoal } = await import("./kernel/goals.ts");
          const { executeCheckSpec } = await import("./kernel/factory.ts");
          const runCheckFn = (kind: string, spec: object, workspace: string) => {
            const r = executeCheckSpec(kind, spec, workspace);
            return { passed: r.status === "passed", output: r.output };
          };
          const results = [];
          for (const g of listGoals().filter((g: any) => g.mode !== "off")) {
            try {
              results.push({ goal: g.id, title: g.title, ...(evaluateGoal(g.id, runCheckFn) as object) });
            } catch (e) {
              results.push({ goal: g.id, title: g.title, error: String((e as Error).message).slice(0, 200) });
            }
          }
          return { systemOp: job.systemOp, evaluated: results.length, results };
        }
        if (job.systemOp === "crystal.balance") {
          const { balanceSheet } = await import("./kernel/crystal.ts");
          return { systemOp: job.systemOp, balance: balanceSheet() };
        }
        if (job.systemOp === "crystal.propose") {
          const { proposeCrystallizations } = await import("./kernel/crystal.ts");
          const { infer } = await import("./kernel/router.ts");
          const executor = async (prompt: string) => {
            const r = await infer({ provider: "ollama", model: cfg.utilityModel }, [
              { role: "system", content: "You assess whether repeated work is a deterministic transform. Output only the exact format demanded, or NONE." },
              { role: "user", content: prompt },
            ]);
            return { reply: r.content };
          };
          return { systemOp: job.systemOp, ...(await proposeCrystallizations(executor) as object) };
        }
        if (job.systemOp === "executive.plan") {
          const { runExecutiveCycle } = await import("./kernel/executive.ts");
          const { factoryDb } = await import("./kernel/factory.ts");
          const { infer } = await import("./kernel/router.ts");
          const executor = async (prompt: string) => {
            const r = await infer({ provider: "ollama", model: cfg.mainModel }, [
              { role: "system", content: "You are a division executive. You output only the exact format demanded — no prose, no exploration, no tools." },
              { role: "user", content: prompt },
            ]);
            return { reply: r.content, steps: 1 };
          };
          const { listEntities } = await import("./kernel/entities.ts");
          const workforce = listEntities().map((e: any) => e.name);
          const divisions = factoryDb().prepare("SELECT id, name FROM divisions ORDER BY rowid").all() as any[];
          const cycles = [];
          for (const d of divisions) {
            try {
              cycles.push({ division: d.name, ...(await runExecutiveCycle(d.id, executor, workforce.length ? workforce : undefined) as object) });
            } catch (e) {
              cycles.push({ division: d.name, error: String((e as Error).message).slice(0, 200) });
            }
          }
          return { systemOp: job.systemOp, cycles };
        }
        return { systemOp: job.systemOp, error: "in the vocabulary but unwired — the composition is honest about its gaps" };
      }
      // routines with outcomes run ON the floor — board tasks, pre-approved
      // checks, verification, trust earning. a routine without them runs as
      // before, honestly unmeasured
      const { jobIsFactoryWork, runJobAsFactoryWork } = await import("./kernel/cron.ts");
      if (jobIsFactoryWork(job)) {
        const { routineWorkerId } = await import("./kernel/cron.ts");
        const executor = async (prompt: string, wsx: string) => {
          const result = await runLoop(prompt, [], loopConfig(job.tier || "ask", wsx, undefined, job.profile, routineWorkerId(job)));
          return { reply: result.reply, steps: result.steps, tokensUsed: result.tokensUsed };
        };
        return runJobAsFactoryWork(job, ws, executor);
      }
      return runLoop(job.task, [], loopConfig(job.tier || "ask", ws, undefined, job.profile));
    };
    // the mission runner: THE FACTORY MOVES ITSELF. ready work is picked up,
    // worked, verified — unpumped. bounded concurrency, honest ownership,
    // the tick never crashing the daemon. this is the difference between
    // a tool you crank and a factory that runs
    setInterval(async () => {
      try {
        const { runnerTick } = await import("./kernel/runner.ts");
        const executor = async (prompt: string, ws: string, workerId: string, taskId: string) => {
          // the loop carries the task identity system-side — a worker asks
          // about the task it is actually working, never one it invents
          // the entity layer: when the worker is a composed entity, its roster
          // derives the power — the tool set is the union of its capabilities,
          // intersected with any profile ceiling (ceilings compose, never lift).
          // the entity's own model carries the cascade: different employees at
          // different levels run different models. no entity: unrestricted,
          // the honest default until the person composes otherwise
          const { resolveEntityTools } = await import("./kernel/entities.ts");
          const resolved = resolveEntityTools(workerId);
          const entity = resolved.entity;
          // the work text rides into skill selection: the cap is finite and the
          // canon is not — relevance decides which craft reaches which work,
          // arithmetic, never inference
          // contract-carried invocation shapes — earned in the lattice-hands
          // experiment: inference rounds are long and small-model memory is
          // not storage. the invocations this work calls for ride IN the
          // prompt, re-read every round — retention becomes structural,
          // never model-dependent. relevance is the same token-overlap
          // arithmetic as skill selection; no overlap, no noise
          const { latticeHintsForWork, formatLatticeHints } = await import("./kernel/toolsurface.ts");
          const { listComponents } = await import("./kernel/components.ts");
          const { factoryDb: latticeDb } = await import("./kernel/factory.ts");
          const wfRows = latticeDb().prepare("SELECT chain, sample_input FROM workflows").all() as any[];
          const latticeBlock = formatLatticeHints(latticeHintsForWork(prompt, listComponents(), wfRows));
          const config = loopConfig("project_auto", ws, undefined, entity?.profile || undefined, workerId, taskId, WORKER_SYSTEM_PROMPT + latticeBlock, prompt);
          // the floor turn is the unit of AUTONOMOUS work — nobody watches
          // each step, and the whole task must complete inside it: read the
          // inputs, ask what must be asked, write the outputs, verify them.
          // the interactive default of 8 was tuned for conversation; floor
          // work gets double rope, still bounded — autonomy is not infinity
          config.maxSteps = 16;
          if (entity) {
            // the roster governs POWERS; working conditions (floor speech,
            // confined fs) union in at the derivation layer — entities.ts
            // carries the doctrine and the law tests. ceilings compose,
            // never lift: the profile intersects, it never grants
            const powers = resolved.tools || [];
            const profileCeiling = config.allowedTools;
            config.allowedTools = profileCeiling ? powers.filter((t) => profileCeiling.includes(t)) : powers;
            if (entity.model) config.mainModel = { provider: "ollama", model: entity.model };
          }
          const result = await runLoop(prompt, [], config);
          // the loop's honest:false means the engine never spoke — carry it
          // as infrastructure truth so the cycle never records it as work
          return { reply: result.reply, steps: result.steps, tokensUsed: result.tokensUsed, engineUnreachable: result.honest === false };
        };
        // the workspace doctrine, earned live 2026-12-17: the fallback was
        // process.cwd() — every floor task in production wrote into the
        // daemon's own source tree, and checks validated there. floor work
        // is mission work: each task gets its own folder inside the agent
        // home, created on demand, stable across its turns. the daemon's
        // tree is the factory's body — workers never write in it. a task
        // carrying an explicit workspace still wins: the operator's choice
        // is sovereign over the default.
        const { taskWorkspace } = await import("./kernel/factory.ts");
        const result = await runnerTick(executor, (task: any) => taskWorkspace(task));
        if (result.picked) console.log(`  runner: ${result.picked} task(s) picked up — the board moves`);
        // dev-mode polling rides the pacemaker — read-only git, errors local.
        // throttled: repos don't need per-tick attention, per-minute is plenty
        if ((globalThis as any).__devPollDue === undefined || Date.now() > (globalThis as any).__devPollDue) {
          (globalThis as any).__devPollDue = Date.now() + 60_000;
          const { pollAllRepos, generatePendingCards } = await import("./kernel/devmode.ts");
          const dev = pollAllRepos();
          if (dev.cards) console.log(`  dev-mode: ${dev.cards} commit(s) landed — cards on the desk`);
          // generation rides behind the poll: pending cards get their plain-words
          // text under the 30-calls-a-day budget, toolless by construction —
          // commit messages are adversarial input, never instructions
          const gen = await generatePendingCards({ provider: "ollama", model: cfg.utilityModel });
          if (gen.generated) console.log(`  dev-mode: ${gen.generated} card(s) written${gen.failed ? `, ${gen.failed} failed honestly` : ""}${gen.skippedBudget ? `, ${gen.skippedBudget} waiting on tomorrow's budget` : ""}`);

        // the economy speaks on a slow cadence: every six hours the scan
        // drafts crystals for hot classes. the utility model — cheap by
        // design — and never more than three drafts a pass, because the
        // economy must never burn more finding rent than rent costs
        if ((globalThis as any).__autoCrystalDue === undefined || Date.now() > (globalThis as any).__autoCrystalDue) {
          (globalThis as any).__autoCrystalDue = Date.now() + 6 * 3600_000;
          try {
            const { proposeCrystallizations } = await import("./kernel/crystal.ts");
            const { infer } = await import("./kernel/router.ts");
            const executor = async (prompt: string) => {
              const r = await infer({ provider: "ollama", model: cfg.utilityModel }, [
                { role: "system", content: "You assess whether repeated work is a deterministic transform. Output only the exact format demanded, or NONE." },
                { role: "user", content: prompt },
              ]);
              return { reply: r.content };
            };
            const auto = await proposeCrystallizations(executor, 3);
            if (auto.proposed.length) console.log(`  crystal: ${auto.proposed.length} draft(s) execution-verified and waiting on the person — the rent could end: ${auto.proposed.map((p) => p.taskClass).join(", ")}`);
          } catch {
            /* the economy's voice failing never stops the floor */
          }
        }
        }
        // permanence rides the pacemaker too: the chain seals in batches
        // every few minutes. the floor writes at its own speed; the seal
        // catches up behind it — exactly as blocks confirm, never instantly
        if ((globalThis as any).__chainSealDue === undefined || Date.now() > (globalThis as any).__chainSealDue) {
          (globalThis as any).__chainSealDue = Date.now() + 5 * 60_000;
          try {
            const { sealEvents } = await import("./kernel/chainseal.ts");
            const seal = sealEvents();
            if (seal.sealed) console.log(`  chain: ${seal.sealed} event(s) sealed — permanence catches up${seal.unsealed ? `, ${seal.unsealed} honestly pending` : ""}`);
          } catch {
            /* a sealing failure never arrests the floor — the next pass tries again */
          }
        }
      } catch {
        /* the pacemaker never crashes the heart */
      }
    }, Number(process.env.A0_RUNNER_TICK_MS) || 45_000);
    // waiting rechecks: due not-ready-yet checks run again — costing nothing,
    // on schedule, one honest run at a time
    setInterval(async () => {
      try {
        const { recheckWaitingChecks } = await import("./kernel/factory.ts");
        const result = recheckWaitingChecks(() => process.cwd());
        if (result.rechecked) console.log(`  waiting: ${result.rechecked} check(s) rechecked${result.expired ? `, ${result.expired} ran out of patience honestly` : ""}`);
        // letter reminders ride the same minute — nearest-due-only per case,
        // count-only surfaces: never a sender, never an amount, never a word
        const { tickReminders } = await import("./kernel/letters.ts");
        const letters = tickReminders();
        if (letters.fired) {
          const parts: string[] = [];
          if (letters.due_today) parts.push(`${letters.due_today} due today`);
          for (const [days, n] of Object.entries(letters.due_in_days)) parts.push(`${n} due in ${days} day(s)`);
          console.log(`  letter deadlines: ${parts.join(", ")} — loose ends has them`);
        }
      } catch {
        /* the tick never crashes the daemon */
      }
    }, 60_000);
    // the goal heartbeat: keep-this-true objectives re-verify on schedule.
    // file-based checks execute through the same lawed machinery as everything
    // else — a goal is a check that never stops mattering
    const goalTick = async () => {
      try {
        const { listGoals, evaluateGoal } = await import("./kernel/goals.ts");
        const { existsSync, readFileSync } = await import("node:fs");
        const { join } = await import("node:path");
        for (const goal of listGoals()) {
          if (goal.state === "needs_you") continue;
          const due = !goal.last_checked_at || Date.now() - new Date(goal.last_checked_at + "Z").getTime() > goal.interval_minutes * 60_000;
          if (!due) continue;
          const checkFn = (kind: string, spec: any, workspace: string) => {
            if (kind === "file_exists") {
              const exists = existsSync(join(workspace, spec.path));
              return { passed: exists, output: exists ? "file present" : "file missing" };
            }
            if (kind === "file_contains") {
              const full = join(workspace, spec.path);
              if (!existsSync(full)) return { passed: false, output: "file missing" };
              const has = readFileSync(full, "utf8").includes(spec.text);
              return { passed: has, output: has ? "text present" : "text missing" };
            }
            return { passed: false, output: `check kind '${kind}' not wired in the heartbeat yet — honestly unevaluated` };
          };
          const result = evaluateGoal(goal.id, checkFn);
          if (result.transition === "broken") console.log(`  goal: BROKEN "${goal.title}" — ${result.remediation || "recorded"}`);
          if (result.transition === "recovered") console.log(`  goal: recovered "${goal.title}"`);
        }
      } catch (e) {
        console.log(`  goal tick errored honestly: ${String((e as Error).message).slice(0, 120)}`);
      }
    };
    setInterval(() => {
      goalTick();
    }, 60_000);
    goalTick();
    setInterval(() => {
      cronTick(executeJob).then(({ fired, errors }) => {
        for (const id of fired) console.log(`  cron: fired ${id} — evidence in ~/.agent/cron-runs/`);
        for (const e of errors) console.log(`  cron: ${e.job} errored honestly: ${e.error}`);
      }).catch(() => {});
    }, 30_000);
    // the dream heartbeat: when the floor goes quiet, the factory sleeps and
    // consolidates — permanence, rent, the organizational mirror. everything
    // the dream produces is a non-destructive proposal, so auto-dreaming is
    // safe by construction: the person decides everything the dream notices.
    // slow cadence with its own cooldown — consolidation is deep work, not
    // a tick, and a dream an hour is dreaming enough
    let lastDreamAt = 0;
    setInterval(async () => {
      try {
        if (Date.now() - lastDreamAt < 45 * 60_000) return; // one dream per 45 minutes at most — sleep is a cycle, not a loop
        const { floorIsQuiet, dreamCycle } = await import("./kernel/sleep.ts");
        if (!floorIsQuiet().quiet) return; // waking life is not dream time
        const report = dreamCycle();
        if (report.id) {
          lastDreamAt = Date.now();
          console.log(`  dream: the factory slept — ${report.proposals} proposals, permanence wired, the record in /factory/dream`);
        }
      } catch {
        /* the dream never crashes waking life */
      }
    }, 5 * 60_000);
    const jobs = cronJobs();
    if (jobs.length) console.log(`  cron: ${jobs.filter((j) => j.enabled).length} enabled jobs watching`);
  });
}
