// ————————————————————————————————————————————————————————————————
// epistemicjudge.ts — the two-pass epistemic judge, extracted VERBATIM
// from fraymus-logic-agent/server/media/svaSecurityHub.js. verbatim
// quote verification (>=12 chars must exist verbatim in the source),
// zero-llm invented-term detection (invented cves, metrics, urls),
// the planted-fake canary trap — the judge tests ITSELF, and if the
// canary passes detection the detection itself is broken — wilson
// confidence arithmetic. doctrine adaptation, marked: the provenance
// glyph (db-coupled) is stripped — the lattice evidence chain owns
// provenance.
// ————————————————————————————————————————————————————————————————


import { wilsonInterval, extractSpecialTerms } from "./membrane.ts";

function runEpistemicJudgeAuditDb(_entries, { source_text = "", draft_text = "", plant_fake_trap = true } = {}) {
  const src = String(source_text || "").trim();
  const draft = String(draft_text || "").trim();
  const srcLower = src.toLowerCase();

  // Extract quoted spans (>=12 chars) from draft and verify verbatim presence in source
  const rawQuotes = [];
  const quoteRe = /"([^"]{12,240})"/g;
  let m;
  while ((m = quoteRe.exec(draft)) !== null) rawQuotes.push(m[1]);
  const quoteChecks = rawQuotes.map((q) => ({
    quote: q,
    verified_verbatim: srcLower.includes(q.toLowerCase()),
  }));

  // Zero-LLM new_terms hallucination scan (catches invented CVEs, metrics, tickets, URLs)
  const srcTerms = new Set(extractSpecialTerms(src).map((t) => t.toLowerCase()));
  const draftTerms = extractSpecialTerms(draft);
  const inventedTerms = draftTerms.filter((t) => !srcTerms.has(t.toLowerCase()));

  // Planted-fake claim trap control
  const trapClaim = "CVE-2099-99999 achieves 999.9% throughput";
  const trapDetected = plant_fake_trap
    ? extractSpecialTerms(trapClaim).some((t) => !srcTerms.has(t.toLowerCase()))
    : true;

  const totalChecks = Math.max(1, quoteChecks.length + draftTerms.length + (plant_fake_trap ? 1 : 0));
  const passedChecks =
    quoteChecks.filter((q) => q.verified_verbatim).length +
    (draftTerms.length - inventedTerms.length) +
    (plant_fake_trap && trapDetected ? 1 : 0);

  const wilson = wilsonInterval(passedChecks, totalChecks);
  const verdict =
    inventedTerms.length === 0 && quoteChecks.every((q) => q.verified_verbatim) && trapDetected
      ? "VERIFIED_GROUNDED"
      : inventedTerms.length > 0
      ? "FLAGGED_NEW_TERMS"
      : "NEEDS_SOURCE_QUOTES";

  
  return {
    schema: "SVA-JEV/1",
    verdict,
    epistemic_label: "stability-signal-not-correctness",
    passed_checks: passedChecks,
    total_checks: totalChecks,
    wilson_ci_95: wilson,
    quote_checks: quoteChecks,
    invented_terms: inventedTerms,
    planted_fake_trap: {
      enabled: Boolean(plant_fake_trap),
      canary: trapClaim,
      caught: trapDetected,
    },
    // doctrine adaptation: glyph provenance (db-coupled) and audited_at
    // (invented wall-clock) stripped — the lattice evidence chain owns both.
  };
}

// ———————————————————————————— the lattice surface ————————————————————————————
export function judgeEpistemic(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return runEpistemicJudgeAuditDb(null, {
    source_text: o.source_text ?? o.source ?? "",
    draft_text: o.draft_text ?? o.draft ?? "",
    plant_fake_trap: o.plant_fake_trap !== false,
  });
}
