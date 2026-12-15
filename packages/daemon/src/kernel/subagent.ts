// subagent.ts — spawn_subagent: scoped delegation with isolated context.
// the child gets a fresh window, its own bounded loop, and returns a
// structured summary — the parent's context is never polluted by the
// child's working. the child inherits the same permission law: there is
// no privilege escalation through delegation, ever.

import { runLoop, type LoopConfig, type LoopResult } from "./loop.ts";
import type { ChatMessage } from "./router.ts";

let counter = 0;

export interface SubagentResult {
  childId: string;
  ok: boolean;
  summary: string;
  steps: number;
  ms: number;
}

export async function spawnSubagent(task: string, cfg: LoopConfig, profilePrompt?: string): Promise<SubagentResult> {
  counter++;
  const childId = `sub-${Date.now()}-${counter}`;
  const childCfg: LoopConfig = {
    ...cfg, // permissions inherit — the law does not dilute through delegation
    systemPrompt: profilePrompt
      ? `${cfg.systemPrompt}\n\nYou are a delegated sub-agent. Complete the scoped task and report concisely. Your parent only receives your final summary — make it count.`
      : cfg.systemPrompt,
    maxSteps: Math.min(cfg.maxSteps ?? 8, 5), // children are more tightly bounded than parents
  };
  const history: ChatMessage[] = []; // fresh context — isolation is the point
  try {
    const result: LoopResult = await runLoop(task, history, childCfg);
    return {
      childId,
      ok: result.honest,
      summary: result.reply.slice(0, 2000),
      steps: result.steps,
      ms: result.ms,
    };
  } catch (e) {
    return {
      childId,
      ok: false,
      summary: `sub-agent failed honestly: ${String(e.message || e).slice(0, 300)}`,
      steps: 0,
      ms: 0,
    };
  }
}
