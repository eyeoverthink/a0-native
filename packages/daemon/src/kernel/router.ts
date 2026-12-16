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
  };
  if (tools.length) {
    body.tools = tools.map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.inputSchema },
    }));
  }
  const res = await fetch(`${ollamaEndpoint(ep.endpoint)}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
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
