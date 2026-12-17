// ————————————————————————————————————————————————————————————————
// cachedoctor.ts — the prompt cache doctor, extracted VERBATIM from
// fraymus-logic-agent/server/media/promptCacheDoctor.js. FIRMX-05's
// namesake machinery: prefix-cache stability analysis — volatile
// timestamps, mutable todos, conditional domain bloat, rule conflicts —
// and the deterministic cleaner. the doctrine is inference economics:
// a volatile first line invalidates the whole prefix cache, and every
// turn pays for what caching would amortize. the factory's own prompts
// are subject to the same physics — this machinery audits them too.
// the db-bound meter (recordPrefixCacheTurn) stays at the floor.
// ————————————————————————————————————————————————————————————————

import { createHash } from "node:crypto";

function estimateTokenCount(text = "") {
  const s = String(text || "");
  return s.length > 0 ? Math.ceil(s.length / 4) : 0;
}

const TIMESTAMP_OR_TURN_RE =
  /(?:last\s+updated\s*:|\btoday\s*:|\bcurrent\s+time\s*:|\bturn\s*(?:#|number)?\s*\d+|\b20\d{2}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2})?)/i;
const VOLATILE_TODO_RE =
  /^(?:\s*[-*]\s*\[\s*[ xX]?\s*\]|\s*(?:TODO|FIXME|Current\s+Task|Status|Meeting\s+Notes)\s*:)/i;
const CONDITIONAL_DOMAIN_RE =
  /(?:^#{1,4}\s*.*?\b(?:email|ad\s*copy|blog|monthly\s*report|social\s*captions?)\b|\b(?:email\s+rules|ad\s+copy\s+rules|blog\s+rules|reporting\s+routine)\b\s*:)/i;
const LOG_LINE_RE =
  /(?:\b(?:Error|TypeError|ReferenceError):|\bat\s+\S+\s+\([^)]+:\d+:\d+\)|^\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/;

function detectRuleConflicts(lines) {
  const conflicts = [];
  const lowerLines = lines.map((l, idx) => ({ line: idx + 1, raw: l, lower: l.toLowerCase() }));

  const findPair = (aRe, bRe, topic, winnerPolicy) => {
    const a = lowerLines.find((x) => aRe.test(x.lower));
    const b = lowerLines.find((x) => bRe.test(x.lower));
    if (a && b && a.line !== b.line) {
      conflicts.push({
        type: "conflicting_rules",
        topic,
        lines: [a.line, b.line],
        message: `Contradictory ${topic} rules on lines ${a.line} and ${b.line} waste thinking tokens.`,
        resolution: winnerPolicy,
      });
    }
  };

  findPair(/\b(?:uk|british)\s+spelling\b/, /\b(?:us|american)\s+spelling\b/, "spelling_locale", "Keep single canonical locale");
  findPair(/\bbe\s+concise\b|\bshort\s+answers\b/, /\balways\s+write\s+long\b|\bmaximum\s+verbosity\b/, "verbosity", "Prefer concise default unless task requests depth");
  findPair(/\bnever\s+use\s+emojis\b/, /\balways\s+use\s+emojis\b/, "emoji_style", "Keep one explicit formatting policy");

  return conflicts;
}

function auditRulesCacheStabilityCore({
  rules_text = "",
  skills_tokens = 0,
  always_on_budget = 20_000,
} = {}) {
  const raw = String(rules_text || "");
  const lines = raw ? raw.split(/\r?\n/) : [];
  const estimatedTokens = estimateTokenCount(raw);
  const skillsTok = Math.max(0, Number(skills_tokens) || 0);
  const totalPrefixTokens = estimatedTokens + skillsTok;
  const budget = Math.max(1000, Number(always_on_budget) || 20_000);
  const issues = [];

  let logLikeCount = 0;
  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    if (TIMESTAMP_OR_TURN_RE.test(line)) {
      issues.push({
        line: lineNo,
        type: "dynamic_timestamp",
        severity: "critical",
        message: "Dynamic date/timestamp or turn counter inside always-on rules invalidates prefix cache on every turn.",
        snippet: line.trim().slice(0, 100),
      });
    }
    if (VOLATILE_TODO_RE.test(line)) {
      issues.push({
        line: lineNo,
        type: "volatile_todo_status",
        severity: "high",
        message: "Volatile TODO/status/meeting note mutates the prompt prefix; move to TODO.md loaded on demand.",
        snippet: line.trim().slice(0, 100),
      });
    }
    if (CONDITIONAL_DOMAIN_RE.test(line)) {
      issues.push({
        line: lineNo,
        type: "conditional_domain_bloat",
        severity: "medium",
        message: "Task-specific domain rule inside global rules; split into lazy-triggered rule/skill file.",
        snippet: line.trim().slice(0, 100),
      });
    }
    if (LOG_LINE_RE.test(line)) {
      logLikeCount += 1;
    }
  });

  if (logLikeCount >= 3 || raw.length > 6000) {
    issues.push({
      line: 1,
      type: "inline_log_bloat",
      severity: "high",
      message: "Large log/trace paste or >6KB rules file inflates every turn; reference files by path instead.",
      snippet: `${lines.length} lines / ${estimatedTokens} est tokens`,
    });
  }

  if (totalPrefixTokens > budget) {
    issues.push({
      line: 1,
      type: "budget_overflow",
      severity: "critical",
      message: `Always-on prefix (${totalPrefixTokens} tokens) exceeds ${budget}-token budget.`,
      snippet: `rules=${estimatedTokens}, skills=${skillsTok}`,
    });
  }

  const conflicts = detectRuleConflicts(lines);
  for (const c of conflicts) {
    issues.push({
      line: c.lines[1],
      type: "conflicting_rules",
      severity: "high",
      message: c.message,
      snippet: `lines ${c.lines.join(" vs ")}`,
    });
  }

  const criticalPenalty = issues.filter((i) => i.severity === "critical").length * 35;
  const highPenalty = issues.filter((i) => i.severity === "high").length * 15;
  const medPenalty = issues.filter((i) => i.severity === "medium").length * 8;
  const score = Math.max(0, 100 - criticalPenalty - highPenalty - medPenalty);

  return {
    ok: issues.length === 0,
    cache_health_score: score,
    estimated_tokens: estimatedTokens,
    skills_tokens: skillsTok,
    total_prefix_tokens: totalPrefixTokens,
    always_on_budget: budget,
    budget_utilization_pct: Number(((totalPrefixTokens / budget) * 100).toFixed(1)),
    issue_count: issues.length,
    issues,
    conflicts,
  };
}

function cleanRulesFileCore({ rules_text = "" } = {}) {
  const raw = String(rules_text || "");
  const before = auditRulesCacheStabilityCore({ rules_text: raw });
  const lines = raw ? raw.split(/\r?\n/) : [];

  const coreLines = [];
  const todoLines = [];
  const domainSections = [];
  const conflictsResolved = [];
  let activeDomain = null;

  for (const line of lines) {
    if (TIMESTAMP_OR_TURN_RE.test(line)) {
      todoLines.push(`<!-- stripped volatile timestamp --> ${line.trim()}`);
      activeDomain = null;
      continue;
    }
    if (VOLATILE_TODO_RE.test(line)) {
      todoLines.push(line.trim());
      activeDomain = null;
      continue;
    }
    if (CONDITIONAL_DOMAIN_RE.test(line)) {
      const slug = line
        .replace(/^#+\s*/, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "domain-rule";
      activeDomain = {
        name: slug,
        trigger_description: `Load only when task involves "${slug.replace(/-/g, " ")}"`,
        lines: [line],
      };
      domainSections.push(activeDomain);
      continue;
    }
    if (activeDomain) {
      if (/^#{1,4}\s+/.test(line)) {
        activeDomain = null;
      } else if (line.trim() !== "" || activeDomain.lines.length > 0) {
        activeDomain.lines.push(line);
        continue;
      }
    }
    if (!LOG_LINE_RE.test(line)) {
      coreLines.push(line);
    }
  }

  // Resolve conflicting pairs deterministically (keep the later rule, drop earlier conflicting line)
  const conflictList = detectRuleConflicts(coreLines);
  const dropLineIndexes = new Set();
  for (const c of conflictList) {
    const firstIdx = c.lines[0] - 1;
    if (firstIdx >= 0 && firstIdx < coreLines.length) {
      dropLineIndexes.add(firstIdx);
      conflictsResolved.push({
        topic: c.topic,
        dropped_line: coreLines[firstIdx].trim(),
        kept_line: coreLines[c.lines[1] - 1]?.trim() || "",
      });
    }
  }

  const dedupedCore = coreLines
    .filter((_, idx) => !dropLineIndexes.has(idx))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const after = auditRulesCacheStabilityCore({ rules_text: dedupedCore });

  return {
    ok: after.issue_count === 0,
    before_issues: before.issue_count,
    after_issues: after.issue_count,
    before_tokens: before.estimated_tokens,
    after_tokens: after.estimated_tokens,
    token_reduction_pct:
      before.estimated_tokens > 0
        ? Number((((before.estimated_tokens - after.estimated_tokens) / before.estimated_tokens) * 100).toFixed(1))
        : 0,
    core_rules_md: dedupedCore,
    extracted_domain_rules: domainSections.map((d) => ({
      name: d.name,
      trigger_description: d.trigger_description,
      content_md: d.lines.join("\n").trim(),
    })),
    extracted_todo_md: todoLines.join("\n").trim(),
    conflicts_resolved: conflictsResolved,
    remaining_issues: after.issues,
  };
}

function estimateCachePrefixMetrics({
  systemPrompt = "",
  toolsJson = "",
  userPrompt = "",
  previousPrefixHash = "",
  model = "",
  previousModel = "",
  effort = "medium",
} = {}) {
  const stablePrefix = `${String(systemPrompt || "")}\n${String(toolsJson || "")}`;
  const prefixHash = createHash("sha256").update(stablePrefix, "utf8").digest("hex").slice(0, 24);
  const prefixTokens = estimateTokenCount(stablePrefix);
  const userTokens = estimateTokenCount(userPrompt);
  const effortScale = effort === "low" ? 400 : effort === "high" ? 3200 : 1200;

  const modelChanged = Boolean(previousModel && model && previousModel !== model);
  const prefixChanged = Boolean(previousPrefixHash && previousPrefixHash !== prefixHash);
  const cacheHit = Boolean(previousPrefixHash && !prefixChanged && !modelChanged);

  let cacheBrokenReason = null;
  if (modelChanged) cacheBrokenReason = "model_switch";
  else if (prefixChanged) cacheBrokenReason = "prefix_mutation";
  else if (!previousPrefixHash) cacheBrokenReason = "cold_start";

  const cachedTokens = cacheHit ? prefixTokens : 0;
  const newInputTokens = cacheHit ? userTokens : prefixTokens + userTokens;
  const effectiveWeightedTokens = Math.round(newInputTokens + cachedTokens * 0.05 + effortScale);

  return {
    prefix_hash: prefixHash,
    model: String(model || "local"),
    effort: String(effort || "medium"),
    cache_hit: cacheHit,
    cache_broken_reason: cacheBrokenReason,
    prefix_tokens: prefixTokens,
    new_input_tokens: newInputTokens,
    cached_tokens: cachedTokens,
    thinking_tokens_est: effortScale,
    effective_weighted_tokens: effectiveWeightedTokens,
  };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
const asInp = (opts: unknown): any => (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;

export function auditCacheStability(opts: unknown): unknown {
  return auditRulesCacheStabilityCore(asInp(opts));
}
export function cleanRulesFile(opts: unknown): unknown {
  return cleanRulesFileCore(asInp(opts));
}
export function estimateCachePrefix(opts: unknown): unknown {
  return estimateCachePrefixMetrics(asInp(opts));
}
export function estimateTokens(opts: unknown): unknown {
  return estimateTokenCount(String(typeof opts === "string" ? opts : ""));
}
