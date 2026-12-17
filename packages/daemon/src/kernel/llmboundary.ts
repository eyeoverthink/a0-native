// ————————————————————————————————————————————————————————————————
// llmboundary.ts — the deterministic boundary of the model boundary,
// extractJsonObject VERBATIM from fraymus server/llm.js. models speak
// text; machinery needs structure. the extraction law: try the whole
// text first, strip markdown fences second, brace-scan last — throw
// honestly when nothing parses, never return a guess shaped like JSON.
// plus the provider resolution precedence algebra, restructured per
// doctrine: env arrives as INPUT, never a process read.
// ————————————————————————————————————————————————————————————————

export function extractJsonObject(rawText) {
  const text = String(rawText || "").trim();
  if (!text) throw new Error("Empty response from LLM");

  try {
    return JSON.parse(text);
  } catch {
    // Strip markdown code fences if present
  }

  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // Fall through to brace scan
    }
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) {
    return JSON.parse(text.slice(start, end + 1));
  }

  throw new Error("Could not parse JSON from LLM output");
}

// the provider precedence law, restructured: dbSettings and env both arrive
// as inputs. resolution order — explicit db provider, then explicit env
// provider, then the env key auto-detection cascade (openai → openrouter →
// gemini → anthropic), then local. a key resolves: db direct key, then
// db provider-keys map, then the generic env key, then the provider env key.
function resolveProviderConfigPure(dbSettings = {}, env = {}) {
  const envProvider = String(env.LLM_PROVIDER || "").trim().toLowerCase();
  const autoEnvProvider = env.OPENAI_API_KEY
    ? "openai"
    : env.OPENROUTER_API_KEY
    ? "openrouter"
    : env.GEMINI_API_KEY
    ? "gemini"
    : env.ANTHROPIC_API_KEY
    ? "anthropic"
    : "";

  const provider = String(dbSettings.llm_provider || envProvider || autoEnvProvider || "local").toLowerCase();
  const isExternal = !["local", "ollama"].includes(provider);

  const envKeyByProvider = {
    openai: env.OPENAI_API_KEY,
    openrouter: env.OPENROUTER_API_KEY,
    gemini: env.GEMINI_API_KEY,
    anthropic: env.ANTHROPIC_API_KEY,
    ollama: env.OLLAMA_API_KEY || "ollama",
    custom: env.LLM_API_KEY || "",
    local: "",
  };

  const apiKey =
    String((dbSettings.llm_api_key ?? "")).trim() ||
    String((dbSettings.provider_keys?.[provider] ?? "")).trim() ||
    String(env.LLM_API_KEY || "").trim() ||
    String(envKeyByProvider[provider] || "").trim();

  return { provider, isExternal, hasKey: Boolean(apiKey) };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function llmExtractJson(opts: unknown): unknown {
  const text = typeof opts === "string" ? opts : String((opts as any)?.text ?? "");
  try {
    return { ok: true, parsed: extractJsonObject(text) };
  } catch (e) {
    return { ok: false, error: String((e as Error).message) };
  }
}
export function llmResolveProvider(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, ...resolveProviderConfigPure(o?.settings ?? {}, o?.env ?? {}) };
}
