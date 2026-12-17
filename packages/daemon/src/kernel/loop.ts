// loop.ts — the agent loop. this is where the system breathes:
// message -> inference -> tool calls -> permission gate -> execution ->
// results back to inference -> reply. the loop is bounded (max steps),
// honest (dead endpoints surface as honest failure, never invented success),
// and every tool execution passes the permission gate — the model requests,
// the law decides, the operator owns irreversibility.

import { isAbsolute, resolve } from "node:path";
import { infer, type ChatMessage, type ModelEndpoint } from "./router.ts";
import { getTool } from "./tools.ts";
import { decide, insideScope, type Tier } from "./permissions.ts";
import { classifyShell } from "./shellrisk.ts";

export interface LoopConfig {
  mainModel: ModelEndpoint;
  systemPrompt: string;
  tier: Tier;
  projectRoot: string;
  // the worker identity — system-side truth for tool enforcement. absent in
  // conversational use; present when the loop works a factory task
  agentId?: string;
  taskId?: string; // system-side — the loop knows what work it is running; the model never supplies it
  maxSteps?: number;
  // the approval callback: the daemon wires this to the operator's UI.
  // in tests it is the harness. it must answer true/false — no answer is false.
  requestApproval: (question: string) => Promise<boolean>;
  // the profile boundary: when set, ONLY these tools exist for this session.
  // not "hidden from the model" — nonexistent. enforced at declaration AND
  // at execution, because a model can guess names it was never shown.
  allowedTools?: string[] | null;
}

export interface LoopResult {
  reply: string;
  steps: number;
  tokensUsed: number; // measured across every inference in the loop — 0 means the provider did not count
  toolExecutions: { tool: string; ok: boolean; ms: number; effect: string }[];
  ms: number;
  honest: boolean; // false only if the loop could not reach inference at all
  stopped?: string; // set when the turn ended for a structural reason — handed_back, budget — never just "the model stopped"
  failoverNotices?: string[]; // visibility is law: every model switch is said
}

export async function runLoop(userMessage: string, history: ChatMessage[], cfg: LoopConfig): Promise<LoopResult> {
  // the spending stop's measurement half: every finished turn counts its
  // tokens exactly once, here, centrally — kwant's "what counts: every
  // finished turn's fresh tokens". deterministic crystal work never passes
  // through this function at all — free by construction, not by exception
  const result = await runLoopInner(userMessage, history, cfg);
  try {
    const { recordSpend } = await import("./spendstop.ts");
    recordSpend(result.tokensUsed || 0);
  } catch {
    /* measurement failure never eats the turn — the reply is the work */
  }
  return result;
}

async function runLoopInner(userMessage: string, history: ChatMessage[], cfg: LoopConfig): Promise<LoopResult> {
  const started = Date.now();
  const maxSteps = cfg.maxSteps ?? 8;
  const toolExecutions: LoopResult["toolExecutions"] = [];
  const messages: ChatMessage[] = [
    { role: "system", content: cfg.systemPrompt },
    ...history,
    { role: "user", content: userMessage },
    // the step budget is physics the worker cannot see unless told — and a
    // worker who cannot see its rope cannot plan within it. stated once,
    // system-side, like the retry diagnostics: the situation, honestly
    {
      role: "system",
      content: `the step budget: this turn allows ${maxSteps} tool-using steps in total, then it ends — finished or not. plan the whole turn before spending the first step: read what you need, write outputs EARLY, verify once, report. wandering spends the rope; the work is what counts.`,
    },
  ];

  const { tools, refreshBridgedTools, refreshLatticeTools } = await import("./tools.ts");
  // external capability joins at turn start — honest enumeration, fail closed
  await refreshBridgedTools();
  // the lattice joins too — the system of components as the workforce's hands,
  // in-process, fresh at every turn: a component that vanished is absent honestly
  await refreshLatticeTools();
  const declarations = tools
    .filter((t) => !cfg.allowedTools || cfg.allowedTools.includes(t.name))
    .map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));

  let steps = 0;
  // enforcement machinery, not instruction: once an identical call (tool +
  // args) has been denied, requesting it again terminates the loop. the model
  // cannot wear down the gate by retrying — and small models that get stuck
  // in retry loops are stopped mechanically rather than by hoping they read
  // the denial message.
  const deniedSignatures = new Set<string>();
  // turn taint: outside text contaminates. shell output is always outside —
  // it is whatever the world printed; out-of-scope file reads are outside
  // too. once tainted, the turn stays tainted (coarse per-turn granularity,
  // documented honest limit). facts written afterward are outside/proposed.
  let tainted = false;
  let tokensUsed = 0;
  // live activity: the operator sees what this turn is doing while it does
  // it — thinking, each tool, each wait. keyed by task, then agent, then the
  // interactive session. steps end how they honestly end.
  const { beginExecution, stepStart, stepEnd, endExecution } = await import("./liveactivity.ts");
  const actKey = cfg.taskId ?? cfg.agentId ?? "interactive";
  beginExecution(actKey, cfg.agentId ?? "the operator's assistant");
  const finish = () => endExecution(actKey);
  // failover: the chain is the operator's order — one model is a chain of
  // one and nothing changes. a switch is NEVER silent: the notice is law
  const { inferWithFailover, parseChain } = await import("./router.ts");
  const chain = parseChain(cfg.mainModel.model, cfg.mainModel.provider, cfg.mainModel.endpoint);
  const failoverNotices: string[] = [];
  // CONTEXT IS BOUNDED BY CONSTRUCTION, not by luck. earned live: a floor
  // worker's prompt hit 17147 tokens against a window that could not hold
  // it, and the task spent its remaining cycles honestly reporting it could
  // not think. the discipline: system messages and the brief are sacred,
  // the last two steps' tool outputs stay whole (they are the active working
  // memory), and older tool outputs collapse to honest one-line markers —
  // the detail is never lost, it lives in evidence where detail belongs;
  // the prompt only needs to know it happened
  const compactMessages = () => {
    const budgetChars = 60000; // ≈15k tokens of tools+talk, leaving the brief and the reply honest headroom in a 32k window
    const toolIdx: number[] = [];
    let total = 0;
    messages.forEach((m, i) => {
      total += (m.content || "").length;
      if (m.role === "tool") toolIdx.push(i);
    });
    if (total <= budgetChars) return;
    const keepWhole = new Set(toolIdx.slice(-4)); // the last few tool outputs are working memory — they stay whole
    for (const i of toolIdx) {
      if (total <= budgetChars) break;
      if (keepWhole.has(i)) continue;
      const content = messages[i].content || "";
      if (content.length < 400) continue; // already a marker or small — compacting noise teaches nothing
      const collapsed = `[tool output elided after serving its turn — ${content.length} chars. the working detail lives in the task's evidence; this line only records that it happened]`;
      total -= content.length - collapsed.length;
      messages[i] = { ...messages[i], content: collapsed };
    }
  };
  while (steps < maxSteps) {
    compactMessages();
    steps++;
    // the rope-shortening warning: a worker deep in exploration cannot feel
    // the budget end approaching. when three steps remain the loop says so —
    // once, plainly — because finishing within the rope is the work
    if (maxSteps - steps === 3 && !messages.some((m) => m.content?.includes("the rope is short"))) {
      messages.push({
        role: "system",
        content: `the rope is short: 3 tool-steps remain in this turn. if outputs are unwritten, write them NOW — a partial artifact honestly reported beats a perfect plan that never landed. finish.`,
      });
    }
    let result;
    const thinkStep = stepStart(actKey, "thinking", steps === 1 ? "Thinking" : `Thinking (step ${steps})`);
    try {
      const r = await inferWithFailover(chain, messages, declarations);
      if (r.failedOver.length) {
        failoverNotices.push(`model failover: ${r.failedOver.join(", ")} unreachable — ${r.answeredBy} answered instead`);
        stepEnd(actKey, thinkStep, "ok", `failover: answered by ${r.answeredBy}`);
      } else {
        stepEnd(actKey, thinkStep, "ok");
      }
      result = r;
      tokensUsed += result.tokensUsed || 0;
    } catch (e) {
      stepEnd(actKey, thinkStep, "failed", String(e.message || e).slice(0, 140));
      finish();
      return {
        reply: `My reasoning engine is unreachable (${String(e.message || e).slice(0, 140)}). I will not invent a reply. The machinery is fine — the model is not answering.`,
        steps,
        toolExecutions,
        ms: Date.now() - started,
        tokensUsed,
        honest: false,
        failoverNotices,
      };
    }

    if (!result.toolCalls.length) {
      finish();
      return { reply: result.content, steps, toolExecutions, ms: Date.now() - started,
        tokensUsed, honest: true, failoverNotices };
    }

    // the model asked for tools — each passes the gate
    messages.push({ role: "assistant", content: result.content, tool_calls: result.toolCalls });
    for (const call of result.toolCalls) {
      const tool = getTool(call.name);
      const outsideProfile = cfg.allowedTools && !cfg.allowedTools.includes(call.name);
      if (!tool || outsideProfile) {
        messages.push({ role: "tool", content: `error: no such tool '${call.name}' — it does not exist, do not invent it`, tool_call_id: call.id });
        continue;
      }
      // path coherence, before anything else: relative paths resolve against
      // the project root — the mission folder is the execution context.
      // without this the scope check and the execution disagree about where
      // a write lands: the gate tests one path, the tool writes another.
      // resolution happens BEFORE the signature so semantically identical
      // calls in different spellings are the same call to the repeat law.
      // foreign tools are exempt: their paths live in the server's world, not
      // the mission workspace — rewriting them is pure corruption, and the
      // rewrite buys no security the tier does not already decide.
      if (!tool.name.startsWith("mcp__") && typeof call.arguments?.path === "string" && call.arguments.path && !isAbsolute(call.arguments.path)) {
        call.arguments = { ...call.arguments, path: resolve(cfg.projectRoot, call.arguments.path) };
      }
      const signature = `${call.name}:${JSON.stringify(call.arguments)}`;
      if (deniedSignatures.has(signature)) {
        finish();
        return {
          reply: `I requested '${tool.name}' again after it was already denied. Retrying an identical denied call cannot change the law — so the loop stops here, honestly, rather than wearing at the gate. What was denied: ${JSON.stringify(call.arguments).slice(0, 160)}. If you want this action, approve it explicitly or adjust the permission tier.`,
          steps,
          toolExecutions,
          ms: Date.now() - started,
        tokensUsed,
          honest: true,
          failoverNotices,
        };
      }
      // scope check for path-carrying tools. internal tools — memory, the
      // skills board — have effects confined to agent-own state: in-scope by
      // construction (kwant doctrine: self-tools never card). everything else
      // without a path is outside — fail closed.
      const targetPath = typeof call.arguments.path === "string" ? call.arguments.path : "";
      let inScope = targetPath ? insideScope(cfg.projectRoot, targetPath) : tool.internal === true;
      // foreign tools carry no filesystem scope — scope is a category error for
      // effects the bridge cannot see. kwant's written doctrine: the TIER governs
      // foreign tools — carded at ask, flowing at project_auto — because the fleet
      // registration is itself the person's trust decision. without this exemption
      // every bridged tool cards forever in autonomous floor turns: a composed
      // entity whose roster can never execute is a dishonest affordance. the
      // payment floor below still stands unconditional — no tier lifts it.
      // lattice components carry no path arguments — their effects are
      // workspace-confined by the lattice law itself. the same doctrine as
      // bridged tools applies: in floor turns they are the worker's own hands
      if (!inScope && (tool.name.startsWith("mcp__") || tool.name.startsWith("fc_"))) inScope = true;
      // per-command risk classification: shell.exec is declared irreversible
      // as a ceiling, but the gate re-classifies each command adversarially —
      // pure reads are observation, provably in-scope simple writes are writes,
      // everything else stays the operator's. the classification is part of
      // the system, never the model — the model cannot argue a command safer.
      let effectiveEffect = tool.effect;
      let classifiedReason = "";
      if (tool.name === "shell.exec" && typeof call.arguments.command === "string") {
        const shellVerdict = classifyShell(String(call.arguments.command), cfg.projectRoot);
        effectiveEffect = shellVerdict.effect;
        classifiedReason = shellVerdict.reason;
        // the classifier proves scope containment lexically for write-class
        // commands — reads do not care about scope at all
        if (effectiveEffect !== "irreversible") inScope = true;
      }
      const verdict = decide(effectiveEffect, cfg.tier, inScope);
      let verdictReason = classifiedReason ? `${classifiedReason} — ${verdict.reason}` : verdict.reason;

      // THE PAYMENT FLOOR — unconditional, above every tier. kwant's law:
      // "payments still ask... the same will hold at every Flight School
      // tier". no always-this-session, no smart verdict, no task field marks
      // a call as not-a-payment. an extra card costs a tap; a missed payment
      // costs money
      const { paymentFloor } = await import("./paymentfloor.ts");
      const payment = paymentFloor(tool.name, call.arguments || {});
      const floorActive = payment.payment;
      if (floorActive) verdictReason = `${payment.reason} — the payment floor is unconditional`;

      let allowed = verdict.allowed && !floorActive;
      let approvalStep = "";
      if ((!verdict.allowed && verdict.needsApproval) || floorActive) {
        const question = `Agent requests ${tool.name} (${effectiveEffect}): ${JSON.stringify(call.arguments).slice(0, 200)} — ${verdictReason}. Approve?`;
        approvalStep = stepStart(actKey, "approval", `Waiting for approval: ${tool.name}`, { tool: tool.name, detail: JSON.stringify(call.arguments).slice(0, 200), waiting: true });
        allowed = await cfg.requestApproval(question);
      }
      if (!allowed) {
        // kwant's exact honesty: a tool the person said no to ends 'declined'
        // with "you said no; nothing ran" — never 'failed', because nothing
        // failing is different from nothing being allowed
        if (approvalStep) stepEnd(actKey, approvalStep, "declined", "you said no; nothing ran");
        deniedSignatures.add(signature);
        const declinedStep = stepStart(actKey, "tool", `${tool.name}`, { tool: tool.name });
        stepEnd(actKey, declinedStep, "declined", "you said no; nothing ran");
        toolExecutions.push({ tool: tool.name, ok: false, ms: 0, effect: effectiveEffect });
        messages.push({ role: "tool", content: `denied: ${verdictReason}. the operator did not approve. do not retry the same call — report honestly what you could not do.`, tool_call_id: call.id });
        continue;
      }
      if (approvalStep) stepEnd(actKey, approvalStep, "done", "approved — the loop proceeds under your authority");
      const toolStep = stepStart(actKey, "tool", `${tool.name}`, { tool: tool.name, detail: JSON.stringify(call.arguments).slice(0, 200) });
      const tExec = Date.now();
      try {
        // the mutation→snapshot doctrine, automatic: before any effect beyond
        // read touches the world, the present is witnessed. time travel is
        // not a feature the model chooses — it is the law the loop enforces.
        if (tool.effect !== "read") {
          try {
            const { snapshot } = await import("./timetravel.ts");
            snapshot(cfg.projectRoot, `pre-${tool.name} ${new Date().toISOString()}`);
          } catch {
            // a snapshot failure must never silently block the action, but it
            // is witnessed in the tool result stream
            messages.push({ role: "tool", content: `witness: pre-mutation snapshot failed — the mutation proceeds without a safety net`, tool_call_id: call.id });
          }
        }
        // truth-ledger wiring, system-side: memory.remember also writes a fact
        // whose trust is derived from the turn's taint — the model cannot
        // untaint itself because the taint is decided HERE, never in arguments.
        let output: unknown;
        if (tool.name === "memory.remember") {
          output = await tool.execute(call.arguments, { agentId: cfg.agentId, projectRoot: cfg.projectRoot, taskId: cfg.taskId });
          try {
            const { writeFact } = await import("./truth.ts");
            writeFact({
              subject: String(call.arguments.tag || "note"),
              content: String(call.arguments.content || ""),
              createdBy: "bot",
              tainted,
              sourceNote: "memory.remember",
            });
          } catch {
            /* truth-ledger failure never blocks memory — degradation is visible, not fatal */
          }
        } else {
          output = await tool.execute(call.arguments, { agentId: cfg.agentId, projectRoot: cfg.projectRoot, taskId: cfg.taskId });
        }
        // taint accrues AFTER the tool runs: shell output is the world talking,
        // out-of-scope reads are outside text. in-scope reads and writes of
        // our own artifacts do not taint.
        if (tool.name === "shell.exec") tainted = true;
        if (tool.name === "web.fetch") tainted = true; // the world's words are outside text — always, no exceptions
        if (tool.name === "fs.read" && targetPath && !inScope) tainted = true;
        stepEnd(actKey, toolStep, "ok");
        toolExecutions.push({ tool: tool.name, ok: true, ms: Date.now() - tExec, effect: tool.effect });
        messages.push({ role: "tool", content: JSON.stringify(output).slice(0, 6000), tool_call_id: call.id });
        // hand-back is TERMINAL — the worker just renounced the task, the
        // claim is already released, and every further action on it would
        // be a ghost: incoherent work nobody owns. earned live: an entity
        // handed back mid-turn, kept working, and its hand-in was correctly
        // refused as a non-owner — noise and a false crash record for what
        // was simply a turn that should have ended. the honest end is here
        if (tool.name === "task.handback") {
          finish();
          return {
            reply: "I handed this task back — the honest incapacity is recorded and the task is no longer mine. Nothing further I produce on it is work.",
            steps,
            toolExecutions,
            ms: Date.now() - started,
            tokensUsed,
            honest: true,
            stopped: "handed_back",
            failoverNotices,
          };
        }
      } catch (e) {
        stepEnd(actKey, toolStep, "failed", String(e.message || e).slice(0, 300));
        toolExecutions.push({ tool: tool.name, ok: false, ms: Date.now() - tExec, effect: tool.effect });
        messages.push({ role: "tool", content: `error: ${String(e.message || e).slice(0, 300)}`, tool_call_id: call.id });
      }
    }
  }
  finish();
  return {
    reply: "I reached my step limit without finishing. That is the honest state — I would rather say so than improvise.",
    steps,
    toolExecutions,
    ms: Date.now() - started,
        tokensUsed,
    honest: true,
    failoverNotices,
  };
}
