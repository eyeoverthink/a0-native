// router.ts — dual-model routing. every inference is an explicit choice:
// main model reasons, utility model compresses and titles. providers are
// named, endpoints explicit, and the default is local ollama — the operator's
// words stay on their machine unless they configure otherwise. no hidden
// cloud fallback exists in this file because none may exist.

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
  tool_calls?: ToolCallRequest[];
}

export interface ToolCallRequest {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface InferenceResult {
  content: string;
  toolCalls: ToolCallRequest[];
  model: string;
  ms: number;
  tokensUsed: number; // measured, never estimated — 0 means the provider did not count
}

export interface ModelEndpoint {
  provider: string;
  model: string;
  endpoint?: string;
  // the context window the caller may use. ollama's default is puny (often
  // 4096 regardless of what the model supports) — a floor worker's brief,
  // tools, evidence and lessons overflow it within a few turns, and the
  // failure costs a whole task cycle to discover. earned live: 'request
  // (17147 tokens) exceeds the available context size' on work that never
  // had a chance. unset means the honest default below, never ollama's
  numCtx?: number;
}

// the floor's working context: big enough for a real brief plus turns,
// small enough to stay honest about CPU-bound memory. callers override
// per-endpoint when the model genuinely carries more or less
export const DEFAULT_NUM_CTX = 32768;

// THE WATCHDOG — extracted from the user's phi-harmonic Rule 3 (bounded
// concurrency watchdog) and the gauntlet's sandbox timeouts: inference that
// never returns is not patience, it is infrastructure dying silently. CPU
// inference legitimately takes minutes, so the bound is generous — but it
// is FINITE, because an unbounded wait is indistinguishable from death and
// the floor cannot tell the difference. the timeout classifies through the
// same machinery as endpoint death: infrastructure, never work failure
// read lazily, never captured at load — a constant frozen at import time is
// a constant nothing can test or tune per-process
export function inferWatchdogMs(): number {
  return Number(process.env.A0_INFER_WATCHDOG_MS) || 8 * 60 * 1000;
}

const ollamaEndpoint = (ep?: string) => (ep || "http://127.0.0.1:11434").replace(/\/$/, "");

// ollama chat with tool support: tools are declared in the OpenAI-compatible
// shape ollama understands. deterministic failure — a dead endpoint throws,
// the loop decides what honesty looks like, never the transport.
export async function infer(
  ep: ModelEndpoint,
  messages: ChatMessage[],
  tools: { name: string; description: string; inputSchema: Record<string, unknown> }[] = [],
): Promise<InferenceResult> {
  const started = Date.now();
  if (ep.provider !== "ollama") {
    throw Error(`provider '${ep.provider}' not yet implemented — ollama is the local-first default, others land with their keychain wiring`);
  }
  const body: Record<string, unknown> = {
    model: ep.model,
    messages: messages.map((m) => {
      const out: Record<string, unknown> = { role: m.role, content: m.content };
      if (m.tool_calls) out.tool_calls = m.tool_calls.map((tc) => ({ function: { name: tc.name, arguments: tc.arguments } }));
      return out;
    }),
    stream: false,
    options: { num_ctx: ep.numCtx ?? DEFAULT_NUM_CTX },
  };
  if (tools.length) {
    body.tools = tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.inputSchema },
    }));
  }
  let res: Response;
  try {
    res = await fetch(`${ollamaEndpoint(ep.endpoint)}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(inferWatchdogMs()),
    });
  } catch (e: any) {
    // the watchdog speaking is infrastructure truth, named exactly: the model
    // never finished answering, so nothing about the work was learned. the
    // message must carry the class because the loop classifies BY the error
    if (e?.name === "TimeoutError" || e?.name === "AbortError") {
      throw Error(`unreachable: inference watchdog fired after ${Math.round(inferWatchdogMs() / 60000)} minutes — the engine hung, never the work. patience is finite or it is indistinguishable from death`);
    }
    // endpoint death already arrives here as fetch failure — name the class
    // plainly so nothing downstream has to guess whether the model spoke
    throw Error(`unreachable: ${String(e?.message || e).slice(0, 200)}`);
  }
  if (!res.ok) throw Error(`ollama ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const msg = data.message || {};
  const toolCalls: ToolCallRequest[] = (msg.tool_calls || []).map((tc: { function?: { name?: string; arguments?: Record<string, unknown> } }, i: number) => ({
    id: `tc-${Date.now()}-${i}`,
    name: tc.function?.name || "unknown",
    arguments: tc.function?.arguments || {},
  }));
  return {
    content: msg.content || "",
    toolCalls,
    model: ep.model,
    ms: Math.round((data.total_duration || 0) / 1e6) || (Date.now() - started),
    // cost is measured truth: ollama counts prompt_eval_count + eval_count.
    // zero means the provider did not count — honest zero, never an estimate
    tokensUsed: (data.prompt_eval_count || 0) + (data.eval_count || 0),
  };
}

// ———————————————————————————— failover ————————————————————————————
// kwant's llm-profiles doctrine, scoped to what is honest here: "when the
// profile is out of usage or signed out, and nothing has been shown or done
// yet in the turn, the turn moves to the next enabled profile — the chat
// shows a notice." for a0-native's local-first shape the failure mode is
// simpler and meaner: the endpoint is down, or the model isn't there.
//
// the laws:
//   1. FAILOVER IS VISIBLE — the result carries which model actually answered
//      and which ones failed before it. a silent failover is a hidden cloud
//      fallback wearing local clothes; the doctrine forbids it exactly here
//   2. NOTHING IS RETRIEVED MID-THOUGHT — failover happens before the first
//      token, per call. a call that answered is never re-asked elsewhere:
//      the model that spoke is the model that spoke
//   3. THE ORDER IS THE OPERATOR'S — the chain is configuration, never
//      discovery. the router never invents a fallback the person didn't name
//   4. TOTAL FAILURE IS HONEST — when every endpoint fails, the error names
//      every attempt. the loop decides what honesty looks like, never the
//      transport — that law is unchanged

export interface FailoverResult extends InferenceResult {
  answeredBy: string; // the model that actually answered — visibility is law
  failedOver: string[]; // the endpoints that failed first, in order — empty means the first choice answered
}

export async function inferWithFailover(
  chain: ModelEndpoint[],
  messages: ChatMessage[],
  tools: { name: string; description: string; inputSchema: Record<string, unknown> }[] = [],
): Promise<FailoverResult> {
  if (!chain.length) throw Error("an empty chain is not a chain — the operator names the order or there is nothing to try");
  const failures: string[] = [];
  const errors: string[] = [];
  for (const ep of chain) {
    try {
      const result = await infer(ep, messages, tools);
      return { ...result, answeredBy: ep.model, failedOver: [...failures] };
    } catch (e) {
      failures.push(ep.model);
      errors.push(`${ep.model}: ${String((e as Error).message || e).slice(0, 120)}`);
    }
  }
  throw Error(`every endpoint in the chain failed — ${errors.join("; ")}`.slice(0, 400));
}

// chain parsing: "model-a, model-b" in config is the operator's order.
// one name is a chain of one — failover never invents what wasn't named.
// the endpoint carries to every entry: one server can serve many models,
// and dropping it would strand the chain away from the configured host
export function parseChain(spec: string, provider = "ollama", endpoint?: string): ModelEndpoint[] {
  return spec.split(",").map((s) => s.trim()).filter(Boolean).map((model) => ({ provider, model, endpoint }));
}
