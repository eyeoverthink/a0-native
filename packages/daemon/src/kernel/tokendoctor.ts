// ————————————————————————————————————————————————————————————————
// tokendoctor.ts — the GEMINI.md doctor, extracted VERBATIM from
// fraymus-logic-agent/server/media/tokenCacheDoctor.js. the second
// half of FIRMX-05's cache expertise: contradiction detection (the
// rules that fight each other waste uncached thinking tokens on every
// turn), volatility analysis, situational-rule extraction with
// refactoring, and the per-turn cache economics arithmetic. the
// fs-bound workspace walker stays product-side.
// ————————————————————————————————————————————————————————————————

const ALWAYS_ON_BUDGET_TOKENS = 20_000;

function estimateTokens(text = "") {
  const s = String(text || "");
  if (!s.trim()) return 0;
  return Math.max(1, Math.ceil(s.length / 4));
}

const CONTRADICTION_PAIRS = [
  {
    id: "spelling-uk-us",
    a: /\b(uk spelling|british spelling|colour|organise)\b/i,
    b: /\b(us spelling|american spelling)\b/i,
    msg: "Contradictory spelling rules detected (UK vs US spelling) — wastes uncached thinking tokens.",
  },
  {
    id: "indent-tabs-spaces",
    a: /\b(always use tabs|indent with tabs)\b/i,
    b: /\b(always use spaces|indent with spaces|2 spaces|4 spaces)\b/i,
    msg: "Contradictory indentation rules detected (tabs vs spaces).",
  },
  {
    id: "verbosity-short-exhaustive",
    a: /\b(always concise|short sentences|keep replies brief)\b/i,
    b: /\b(always exhaustive|write long detailed|never summarize)\b/i,
    msg: "Contradictory verbosity rules detected (short/concise vs exhaustive/long).",
  },
  {
    id: "quotes-single-double",
    a: /\b(always use single quotes)\b/i,
    b: /\b(always use double quotes)\b/i,
    msg: "Contradictory quote-style rules detected (single vs double quotes).",
  },
];

function slugifyRuleName(line) {
  const clean = String(line || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return clean || "situational-rule";
}

// ========================================================================= 1. GEMINI.md Doctor Static Analyzer & Refactorer
function auditGeminiMdCore(content = "", { filename = "GEMINI.md" } = {}) {
  const raw = String(content || "");
  const lines = raw.split(/\r?\n/);
  const issues = [];
  const keptLines = [];
  const extractedTodos = [];
  const extractedRules = [];

  const timestampRe =
    /(last updated\s*:|updated at\s*:|today'?s date\s*:|current date\s*:|\bturn\s*#?\d+\b|\b20[2-3]\d-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?|\b\d{1,2}:\d{2}:\d{2}\b)/i;
  const statusRe = /^\s*[-*]?\s*(currently working on|current task\s*:|current status\s*:|sprint status\s*:|status\s*:\s*(in progress|blocked|wip))/i;
  const todoRe = /^\s*([-*]\s*\[[ xX]\]|todo\s*:|meeting notes\b|standup notes\b|changelog\b)/i;
  const situationalRe =
    /^\s*[-*]?\s*(when writing\b|for client emails\b|for ad copy\b|for blog posts\b|when editing\b|if the user asks for\b|step\s*[1-9]\s*:)/i;
  const metaGuardRe = /\b(never put|do not put|avoid putting|don't put|keep this file static)\b/i;

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    const trimmed = line.trim();
    if (!trimmed) {
      keptLines.push(line);
      return;
    }

    // Do not false-positive on meta-rules instructing the agent NOT to add timestamps/TODOs
    const isMetaRule = metaGuardRe.test(trimmed);

    if (!isMetaRule && timestampRe.test(trimmed)) {
      issues.push({
        code: "DYNAMIC_TIMESTAMP",
        severity: "critical",
        line: lineNo,
        snippet: trimmed.slice(0, 120),
        message: "Dynamic timestamp, date, or turn counter inside always-on prefix invalidates 100% of Gemini prompt cache on every turn.",
        fix: "Remove from GEMINI.md (if needed for cron/scheduled prompts, append at the very END of the user message).",
      });
      return;
    }

    if (!isMetaRule && statusRe.test(trimmed)) {
      issues.push({
        code: "LIVE_STATUS_LINE",
        severity: "high",
        line: lineNo,
        snippet: trimmed.slice(0, 120),
        message: "Mutable live status / current task line breaks prefix cache whenever work advances.",
        fix: "Move active task tracking into TODO.md (never auto-loaded).",
      });
      extractedTodos.push(trimmed);
      return;
    }

    if (!isMetaRule && todoRe.test(trimmed)) {
      issues.push({
        code: "TODO_OR_MEETING_NOTES",
        severity: "medium",
        line: lineNo,
        snippet: trimmed.slice(0, 120),
        message: "To-do item or meeting note in GEMINI.md wastes prefix tokens on every request.",
        fix: "Move to TODO.md so it is only read on demand via @TODO.md.",
      });
      extractedTodos.push(trimmed);
      return;
    }

    if (!isMetaRule && situationalRe.test(trimmed)) {
      issues.push({
        code: "SITUATIONAL_RULE_OR_ROUTINE",
        severity: "medium",
        line: lineNo,
        snippet: trimmed.slice(0, 120),
        message: "Situational rule or multi-step routine does not belong in always-on GEMINI.md.",
        fix: "Move to lazy .agents/rules/<topic>.md (trigger: model_decision) or .agents/skills/<name>/SKILL.md.",
      });
      extractedRules.push({
        suggested_path: `.agents/rules/${slugifyRuleName(trimmed)}.md`,
        content: trimmed,
      });
      return;
    }

    keptLines.push(line);
  });

  // Detect contradictory directives anywhere in the file
  for (const pair of CONTRADICTION_PAIRS) {
    if (pair.a.test(raw) && pair.b.test(raw)) {
      issues.push({
        code: "CONTRADICTORY_RULES",
        severity: "high",
        line: 0,
        snippet: pair.id,
        message: pair.msg,
        fix: "Keep exactly one authoritative rule so the model stops burning uncached thinking tokens resolving conflicts.",
      });
    }
  }

  const estimatedTokens = estimateTokens(raw);
  const nonEmptyLines = lines.filter((l) => l.trim()).length;

  if (estimatedTokens > ALWAYS_ON_BUDGET_TOKENS) {
    issues.push({
      code: "BUDGET_OVERFLOW",
      severity: "critical",
      line: 0,
      snippet: `~${estimatedTokens} tokens > ${ALWAYS_ON_BUDGET_TOKENS} limit`,
      message: `Exceeds Antigravity's ~20,000-token always-on rules budget (large rule files collapse into pointers).`,
      fix: "Shrink GEMINI.md to ~1 screen and split specialized rules into .agents/rules/*.md.",
    });
  } else if (nonEmptyLines > 40) {
    issues.push({
      code: "RULE_BLOAT",
      severity: "medium",
      line: 0,
      snippet: `${nonEmptyLines} non-empty lines (~${estimatedTokens} tokens)`,
      message: "GEMINI.md exceeds ~1 screen (40 lines); keep only invariant identity and hard global rules.",
      fix: "Move domain-specific rules to .agents/rules/*.md and multi-step routines to .agents/skills/*/SKILL.md.",
    });
  }

  const refactored = keptLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const afterTokens = estimateTokens(refactored);

  let penalty = 0;
  for (const iss of issues) {
    if (iss.severity === "critical") penalty += 35;
    else if (iss.severity === "high") penalty += 20;
    else penalty += 8;
  }
  const score = Math.max(0, 100 - penalty);
  const hasCacheKiller = issues.some((i) => i.code === "DYNAMIC_TIMESTAMP" || i.code === "LIVE_STATUS_LINE");

  return {
    filename,
    score,
    cache_safe: !hasCacheKiller && estimatedTokens <= ALWAYS_ON_BUDGET_TOKENS,
    line_count: lines.length,
    non_empty_lines: nonEmptyLines,
    estimated_tokens: estimatedTokens,
    after_estimated_tokens: afterTokens,
    estimated_savings_pct:
      estimatedTokens > 0 ? Math.max(0, Math.round(((estimatedTokens - afterTokens) / estimatedTokens) * 100)) : 0,
    budget_limit_tokens: ALWAYS_ON_BUDGET_TOKENS,
    issue_count: issues.length,
    issues,
    refactored_gemini_md: refactored,
    extracted_rules: extractedRules,
    extracted_todos: extractedTodos,
  };
}

function calculateTurnCacheMetrics({
  new_input = 0,
  cached_read = 0,
  thinking = 0,
  output = 0,
} = {}) {
  const newIn = Math.max(0, Number(new_input) || 0);
  const cached = Math.max(0, Number(cached_read) || 0);
  const think = Math.max(0, Number(thinking) || 0);
  const out = Math.max(0, Number(output) || 0);
  const totalInput = newIn + cached;
  const rawTokens = totalInput + think + out;
  // Gemini prompt cache weights cached read tokens at 5% (~95% discount); thinking & output are never cached
  const costWeighted = Math.round(newIn + 0.05 * cached + think + out);
  const cacheHitRatio = totalInput > 0 ? Number((cached / totalInput).toFixed(4)) : 0;
  const savingsMultiplier = costWeighted > 0 ? Number((rawTokens / costWeighted).toFixed(2)) : 1;

  return {
    new_input: newIn,
    cached_read: cached,
    thinking: think,
    output: out,
    raw_tokens: rawTokens,
    cost_weighted_tokens: costWeighted,
    cache_hit_ratio: cacheHitRatio,
    cache_hit_pct: Number((cacheHitRatio * 100).toFixed(1)),
    savings_multiplier: savingsMultiplier,
  };
}

function listCacheMeterTurns(db) {
  if (db?.getSetting) {
    const val = db.getSetting(KV_CACHE_TURNS, []);
    return Array.isArray(val) ? val : [];
  }
  const settings = db?.getSettings?.() || {};
  try {
    const parsed = JSON.parse(settings[KV_CACHE_TURNS] || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function auditTokenDoc(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;
  return auditGeminiMdCore((o as any).content ?? "", { filename: (o as any).filename });
}
export function turnCacheMetrics(opts: unknown): unknown {
  return calculateTurnCacheMetrics((opts && typeof opts === "object" ? opts : {}) as any);
}
export function estimateTokenCount2(opts: unknown): unknown {
  return estimateTokens(String(typeof opts === "string" ? opts : ""));
}
