// ————————————————————————————————————————————————————————————————
// chainmachinery.ts — the chain layer's deterministic cores, extracted
// VERBATIM from fraymus chain/consensus.js, ledger.js, memory.js.
// the jev consensus arithmetic: weighted votes with confidence,
// revise at 0.45 weight, dispute at 0.25, REJECT IS A VETO, empty
// panels fail closed. the never-drop ledger lock: warnings cannot be
// overwritten or downgraded — evidence merges, provenance accumulates.
// the recall scoring algebra: keyword extraction with stop-word tables
// and overlap arithmetic.
// ————————————————————————————————————————————————————————————————

function computeJevConsensus(votes, threshold = 0.8) {
  const safeThreshold = Math.min(0.99, Math.max(0.5, Number(threshold) || 0.8));

  if (!Array.isArray(votes) || votes.length === 0) {
    return { jev_score: 0, jev_status: "disputed" };
  }

  let totalWeight = 0;
  let weightedApproval = 0;
  let hasRejectVeto = false;
  let hasDispute = false;

  for (const v of votes) {
    const weight = Math.max(0.1, Number(v.weight ?? v.jev_weight ?? 1.0) || 1.0);
    const conf = Math.min(1, Math.max(0, Number(v.confidence) || 0.8));
    totalWeight += weight;

    if (v.verdict === "approve") {
      weightedApproval += weight * conf;
    } else if (v.verdict === "revise") {
      weightedApproval += weight * conf * 0.45;
    } else if (v.verdict === "dispute") {
      hasDispute = true;
      weightedApproval += weight * conf * 0.25;
    } else if (v.verdict === "reject") {
      hasRejectVeto = true;
    }
  }

  const score = Number((weightedApproval / Math.max(0.1, totalWeight)).toFixed(2));
  const status = hasRejectVeto
    ? "rejected"
    : hasDispute
    ? "disputed"
    : score >= safeThreshold
    ? "approved"
    : "disputed";

  return { jev_score: score, jev_status: status };
}

function deduplicateLedgerEntries(rawEntries, chainRunId, chainTitle) {
  const byKey = new Map();

  for (const item of rawEntries || []) {
    const key = String(item.dedup_key || `${item.source_stage || "chain"}-${item.entry_type || "claim"}`)
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "entry";

    const isWarning = item.entry_type === "warning" || Boolean(item.never_drop);
    const existing = byKey.get(key);
    const content = String(item.content || "").trim().slice(0, 1200);
    if (!content) continue;

    if (!existing) {
      byKey.set(key, {
        chain_run_id: chainRunId,
        chain_title: chainTitle,
        entry_type: isWarning ? "warning" : item.entry_type || "claim",
        source_stage: item.source_stage || "Architect",
        pass_number: Number(item.pass_number) === 1 ? 1 : 2,
        content,
        provenance: String(item.provenance || `${item.source_stage || "Chain"} · Pass ${item.pass_number || 2}`),
        dedup_key: key,
        never_drop: isWarning,
        status: "active",
      });
    } else if (isWarning || existing.never_drop) {
      // Never-drop rule: warnings cannot be overwritten or downgraded; merge evidence & provenance
      existing.never_drop = true;
      existing.entry_type = "warning";
      if (!existing.content.includes(content)) {
        existing.content = `${existing.content} | ${content}`.slice(0, 1200);
      }
      const tag = item.source_stage || "Critic";
      if (!existing.provenance.includes(tag)) {
        existing.provenance = `${existing.provenance} + ${tag}`;
      }
    } else {
      // Non-warning entry: newer pass refines content while preserving dedup provenance
      if (!existing.provenance.includes("(deduped)")) {
        existing.provenance = `${existing.provenance} (deduped)`;
      }
      if (Number(item.pass_number) >= existing.pass_number) {
        existing.content = content;
        existing.pass_number = Number(item.pass_number) === 1 ? 1 : 2;
      }
    }
  }

  return Array.from(byKey.values());
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "over", "under", "about",
  "have", "will", "would", "could", "should", "must", "your", "their", "there", "where",
  "what", "when", "which", "make", "build", "create", "design", "system", "using", "based",
  "then", "than", "also", "just", "more", "some", "each", "only", "very", "such", "does",
]);

function extractKeywords(text) {
  const words = String(text || "")
    .toLowerCase()
    .match(/[a-z0-9][a-z0-9_-]{2,}/g) || [];
  return [...new Set(words.filter((w) => !STOP_WORDS.has(w)))];
}

function overlapScore(promptTokens, candidateText, domainMatch) {
  if (promptTokens.length === 0) return domainMatch ? 1 : 0;
  const hay = String(candidateText || "").toLowerCase();
  let hits = 0;
  for (const tok of promptTokens) {
    if (hay.includes(tok)) hits += 1;
  }
  return hits * 2 + (domainMatch ? 1 : 0);
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function chainConsensus(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return computeJevConsensus(o?.votes ?? [], o?.threshold);
}
export function chainDedupLedger(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, entries: deduplicateLedgerEntries(o?.entries ?? [], String(o?.chainRunId ?? ""), String(o?.chainTitle ?? "")) };
}
export function chainExtractKeywords(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, keywords: extractKeywords(String(o?.text ?? (typeof opts === "string" ? opts : ""))) };
}
export function chainOverlapScore(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, score: overlapScore(o?.tokens ?? [], String(o?.text ?? ""), Boolean(o?.domainMatch)) };
}
