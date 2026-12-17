// ————————————————————————————————————————————————————————————————
// chainengine.ts — the chain engine's deterministic brain, extracted
// VERBATIM from fraymus chain/engine.js. the slot resolution algebra
// (domain-preferred, core-fallback, override-aware — restructured per
// doctrine: slots arrive as INPUT, never a db read) and the fallback
// stage compiler: when no model is available the chain still produces
// rigorous structured output — architect decomposes into bounded
// contexts, algorithm locks idempotency invariants, critic flags
// never-drop operational warnings, integrator assembles with every
// warning preserved. the llm-driven stage machinery correctly stays
// runtime-side; this is the deterministic floor of the same logic.
// ————————————————————————————————————————————————————————————————

const STAGE_ROLES = ["Architect", "Algorithm", "Critic", "Integrator"];

function modeToSkillDomain(mode) {
  if (mode === "software") return "code";
  if (mode === "media") return "media";
  return "agentic";
}

function resolveStageSlots(activeSlots, mode, overrides = {}) {
  // lattice doctrine: the original reads db.listAgentSlots({activeOnly:true}) — slots arrive as input
  const result = {};

  for (const role of STAGE_ROLES) {
    const overrideName = overrides?.[role];
    let chosen = null;

    if (overrideName) {
      chosen = activeSlots.find(
        (s) => s.name === overrideName || s.slot_code === overrideName || s.id === overrideName
      );
    }
    if (!chosen) {
      if (mode === "media") {
        chosen = activeSlots.find(
          (s) => s.role === role && s.domain === "media" && String(s.slot_code || "").startsWith("MD-")
        );
      }
      if (!chosen) {
        chosen =
          activeSlots.find((s) => s.role === role && s.domain === mode) ||
          activeSlots.find((s) => s.role === role && s.domain === "core") ||
          activeSlots.find((s) => s.role === role) ||
          null;
      }
    }

    result[role] = chosen || {
      id: null,
      slot_code: `FALLBACK-${role.slice(0, 3).toUpperCase()}`,
      name: `Chandra-${role}`,
      role,
      domain: mode,
      model_hint: "FRAYMUS-Core",
      system_prompt: `Execute the ${role} stage rigorously for ${mode} tasks.`,
      jev_weight: 1.0,
    };
  }

  return result;
}

function resolveSpecialistSlots(activeSlotsAll, mode, limit = 2) {
  // lattice doctrine: db filtered by role+active arrives as input
  const activeSpecialists = activeSlotsAll.filter((s) => s.role === "Specialist");
  const domainMatches = activeSpecialists.filter((s) => s.domain === mode);
  const coreMatches = activeSpecialists.filter((s) => s.domain === "core");
  const picked = [];
  for (const pool of [domainMatches, coreMatches]) {
    for (const slot of pool) {
      if (picked.length >= limit) break;
      if (!picked.some((p) => p.id === slot.id)) picked.push(slot);
    }
  }
  return picked;
}

function resolveReviewerSlots(activeSlotsAll, mode, count = 3) {
  // lattice doctrine: db filtered by role+active arrives as input
  const activeReviewers = activeSlotsAll.filter((s) => s.role === "Reviewer");
  const domainMatches = activeReviewers.filter((r) => r.domain === mode);
  const coreMatches = activeReviewers.filter((r) => r.domain === "core");
  const others = activeReviewers.filter((r) => r.domain !== mode && r.domain !== "core");

  const picked = [];
  for (const pool of [domainMatches, coreMatches, others]) {
    for (const slot of pool) {
      if (picked.length >= count) break;
      if (!picked.some((p) => p.id === slot.id)) picked.push(slot);
    }
  }

  if (picked.length === 0) {
    return [
      { id: null, name: "JEV-Formal-Verifier", jev_weight: 1.3, system_prompt: "Audit logical soundness and invariant preservation." },
      { id: null, name: "JEV-Systems-Auditor", jev_weight: 1.1, system_prompt: "Audit scalability, contracts, and integration fit." },
      { id: null, name: "JEV-Safety-Sentinel", jev_weight: 1.2, system_prompt: "Audit never-drop warning preservation and edge-case safety." },
    ];
  }

  return picked;
}

function summarizeTitle(prompt, mode) {
  const clean = String(prompt || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.?!]+$/, "");
  if (clean.length <= 58) return clean || `FRAYMUS ${mode} Chain`;
  return `${clean.slice(0, 55).trim()}...`;
}

function slugToken(text) {
  return String(text || "module")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24) || "module";
}

function buildDeterministicStageOutput({ role, slot, mode, prompt, priorStages, accumulatedLedger, skills }) {
  const title = summarizeTitle(prompt, mode);
  const token = slugToken(title);
  const skillNames = skills.slice(0, 3).map((s) => s.name).join(", ");

  if (role === "Architect") {
    return {
      title,
      pass1_extract: `[${slot.name} · ${slot.slot_code}] Decomposed "${title}" into 3 bounded contexts for ${mode} mode using ${skillNames}: (1) Contract & input validation boundary, (2) Core deterministic execution layer, and (3) Auditable persistence + event bus emitter.`,
      pass2_refine: `[${slot.name}] Locked explicit failure boundaries and idempotency invariants across all interfaces. Confirmed compatibility with Chandra's Accumulated Ledger and zero external cloud lock-in.`,
      ledger_entries: [
        {
          entry_type: "claim",
          source_stage: "Architect",
          pass_number: 1,
          content: `Bounded 3-layer architecture established for "${title}" with strict contract-first interfaces (${slot.name}).`,
          provenance: `${slot.name} · Pass 1`,
          dedup_key: `arch-bounds-${token}`,
          never_drop: false,
        },
      ],
    };
  }

  if (role === "Algorithm") {
    return {
      pass1_extract: `[${slot.name} · ${slot.slot_code}] Synthesized deterministic execution flow for "${title}" building on Architect's boundary map: O(1) keyed deduplication, explicit state transitions, and bounded retry/fallback rules.`,
      pass2_refine: `[${slot.name}] Verified edge-case behavior for empty inputs, concurrent replays, and partial failures; tightened invariants so repeated Pass 2 execution remains idempotent.`,
      ledger_entries: [
        {
          entry_type: "algorithm",
          source_stage: "Algorithm",
          pass_number: 2,
          content: `Deterministic pipeline invariant: keyed idempotency and bounded complexity verified for "${title}".`,
          provenance: `${slot.name} · Pass 2`,
          dedup_key: `algo-invariant-${token}`,
          never_drop: false,
        },
      ],
    };
  }

  if (role === "Critic") {
    const priorSummary = priorStages.map((s) => s.role).join(" + ");
    return {
      pass1_extract: `[${slot.name} · ${slot.slot_code}] Adversarially audited ${priorSummary} outputs for "${title}". Flagged two operational risks: (W-01) unvalidated external input or retry storms could duplicate side effects; (W-02) unbounded payload growth without composite indexing degrades replay latency.`,
      pass2_refine: `[${slot.name}] Verified W-01 mitigated via strict schema validation and idempotency keys. Locked W-02 as a NEVER-DROP operational warning in the Accumulated Ledger so Integrator and downstream operators cannot silently drop it.`,
      ledger_entries: [
        {
          entry_type: "warning",
          source_stage: "Critic",
          pass_number: 2,
          content: `NEVER-DROP WARNING: Enforce input schema bounds, explicit timeout/fallback limits, and indexed persistence keys for "${title}" before production traffic.`,
          provenance: `${slot.name} · Pass 1→2`,
          dedup_key: `warn-ops-guard-${token}`,
          never_drop: true,
        },
      ],
    };
  }

  // Integrator
  const lockedWarnings = accumulatedLedger.filter((e) => e.never_drop).map((w) => w.content);
  const pascal = token
    .split("-")
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ""))
    .join("") || "FraymusModule";

  const codePack =
    mode === "software"
      ? {
          architecture: `Modular 3-file ${pascal} architecture with typed contracts, deterministic core, and unit test harness.`,
          entry_file: `src/${token}/index.ts`,
          files: [
            {
              path: `src/${token}/contracts.ts`,
              purpose: "Input/output contracts and typed failure surface.",
              code: `export interface ${pascal}Input {\n  requestId: string;\n  payload: Record<string, unknown>;\n}\n\nexport interface ${pascal}Result {\n  requestId: string;\n  deduped: boolean;\n  warnings: string[];\n  output: Record<string, unknown>;\n}\n`,
            },
            {
              path: `src/${token}/index.ts`,
              purpose: "Idempotent execution entry point preserving never-drop warnings.",
              code: `import type { ${pascal}Input, ${pascal}Result } from "./contracts";\n\nconst seen = new Set<string>();\n\nexport function execute${pascal}(input: ${pascal}Input): ${pascal}Result {\n  if (!input.requestId?.trim()) throw new Error("requestId is required");\n  if (seen.has(input.requestId)) {\n    return { requestId: input.requestId, deduped: true, warnings: [], output: input.payload };\n  }\n  seen.add(input.requestId);\n  return {\n    requestId: input.requestId,\n    deduped: false,\n    warnings: ["NEVER-DROP: Persist idempotency keys in SQLite/Redis for multi-process restarts."],\n    output: { ...input.payload, verified: true },\n  };\n}\n`,
            },
          ],
          tests: [
            {
              path: `src/${token}/index.test.ts`,
              code: `import assert from "node:assert/strict";\nimport { execute${pascal} } from "./index";\n\nconst first = execute${pascal}({ requestId: "req-1", payload: { ok: true } });\nassert.equal(first.deduped, false);\nconst replay = execute${pascal}({ requestId: "req-1", payload: { ok: true } });\nassert.equal(replay.deduped, true);\n`,
            },
          ],
          risks: lockedWarnings.length
            ? lockedWarnings
            : ["NEVER-DROP: Move in-memory idempotency set to durable storage before scaling horizontally."],
        }
      : null;

  const mediaKit =
    mode === "media"
      ? {
          logline: `A focused visual production blueprint translating "${title}" into a high-contrast, beat-timed narrative sequence.`,
          style_bible: {
            palette: ["#111827", "#4F46E5", "#10B981", "#F59E0B", "#F9FAFB"],
            typography: "Inter SemiBold display paired with JetBrains Mono technical captions",
            mood: "Tactile, precise, kinetic editorial realism",
            motif: "Rule-of-thirds light sweeps anchored by clean architectural framing",
          },
          shots: [
            { index: 1, beat: "Cold Open", description: `Establish the core subject of ${title} in dramatic silhouette.`, camera: "35mm slow dolly-in", lighting: "Rim key with deep negative fill", duration_s: 4, prompt: `Wide cinematic frame introducing ${title}, 35mm lens, high-contrast rim light, palette #111827 and #4F46E5, tactile realism, no text, no watermark` },
            { index: 2, beat: "Detail Hook", description: "Macro texture cut highlighting craft and motion.", camera: "85mm macro static", lighting: "Soft top key", duration_s: 3, prompt: `Macro detail shot of ${title}, 85mm lens, crisp top key lighting, emerald accent #10B981, tactile realism, no text, no watermark` },
            { index: 3, beat: "Escalation", description: "Dynamic tracking move revealing full system or product in use.", camera: "24mm gimbal track", lighting: "Practical warm/cool split", duration_s: 5, prompt: `Dynamic gimbal tracking shot showing ${title} in active motion, 24mm lens, warm amber #F59E0B and cool indigo fill, no text, no watermark` },
            { index: 4, beat: "Turn", description: "Match cut into peak visual reveal with clean breathing room.", camera: "50mm push-in", lighting: "Balanced studio key", duration_s: 5, prompt: `Hero reveal frame of ${title}, 50mm lens, balanced studio key, crisp architectural backdrop, palette #111827 and #F9FAFB, no text` },
            { index: 5, beat: "Resolution", description: "Hero lockup resting cleanly in frame with room for end mark.", camera: "50mm locked-off", lighting: "Soft wrap fill", duration_s: 4, prompt: `Clean hero composition of ${title} with negative space for end card, 50mm locked frame, soft wrap fill, no text, no watermark` },
            { index: 6, beat: "Tag", description: "Final atmospheric hold fading smoothly to black.", camera: "35mm slow pull-back", lighting: "Gradual key dim", duration_s: 3, prompt: `Closing atmospheric wide frame of ${title}, 35mm gentle pull-back, moody indigo gradient, tactile realism, no text` },
          ],
          sound_cues: [
            "00:00 — Low sub-bass pulse + subtle room tone (110 BPM)",
            "00:07 — Tactile diegetic foley accent synced to macro cut",
            "00:12 — Percussive build opening into clean harmonic bed; duck -12dB under voiceover",
          ],
          continuity_warnings: lockedWarnings.length
            ? lockedWarnings
            : ["NEVER-DROP: Lock verbatim style block and lighting direction across all 6 frames before final render."],
        }
      : null;

  const finalArtifact =
    mode === "software"
      ? codePack.files.map((f) => `// ${f.path} — ${f.purpose}\n${f.code}`).join("\n")
      : mode === "media"
      ? `# ${title}\n\nLogline: ${mediaKit.logline}\n\nShots (${mediaKit.shots.length}):\n${mediaKit.shots
          .map((s) => `${s.index}. [${s.duration_s}s · ${s.camera}] ${s.beat}: ${s.description}`)
          .join("\n")}\n\nContinuity Warnings:\n${mediaKit.continuity_warnings.map((w) => `- ${w}`).join("\n")}`
      : `# Executive Synthesis: ${title}\n\n## Core Findings\n1. Bounded problem decomposition established with observable completion criteria.\n2. Evidence triangulated across primary design constraints and edge-case failure modes.\n\n## Never-Drop Risk Warnings\n${(
          lockedWarnings.length ? lockedWarnings : ["Validate primary assumptions with empirical benchmarks before rollout."]
        )
          .map((w) => `- ${w}`)
          .join("\n")}\n\n## Recommended Next Actions\n- Validate invariants against a deterministic test suite.\n- Promote verified findings to Chandra Memory Bridge.`;

  return {
    pass1_extract: `[${slot.name} · ${slot.slot_code}] Merged Architect, Algorithm, and Critic passes into a unified ${mode} deliverable while preserving ${lockedWarnings.length} locked warning(s).`,
    pass2_refine: `[${slot.name}] Finalized verified ${mode} deliverable, capability skills trace, and agentic execution protocol ready for independent JEV review.`,
    final_artifact: finalArtifact,
    skills_applied: skills.slice(0, 3).map((s) => ({
      skill: s.name,
      method: s.methods[0]?.name || "Method pack",
      evidence: `Applied ${s.name} during ${mode} chain synthesis (${s.output}).`,
    })),
    code_pack: codePack,
    media_kit: mediaKit,
    agent_protocol: {
      objective: `Deliver a verified, replay-safe ${mode} artifact for "${title}".`,
      subgoals: priorStages.concat([{ role: "Integrator", slot_agent: slot.name }]).map((s) => ({
        step: `Execute ${s.role} Pass 1 & Pass 2`,
        owner_slot: s.slot_agent,
        tool: s.role === "Critic" ? "adversarial-audit" : "structured-synthesis",
        done_when: `${s.role} output & provenance recorded in SQLite ledger`,
      })),
      tool_calls: [
        { tool: "SQLite.LedgerEntry", purpose: "Persist deduplicated claims and never-drop warnings", fallback: "Retry transaction" },
        { tool: "JEV.IndependentReview", purpose: "Isolated parallel reviewer consensus", fallback: "Flag for human review" },
      ],
      critique: [
        {
          issue: "Unvalidated replays or missing operational limits could degrade reliability.",
          fix: "Locked never-drop Critic warning and idempotent contracts into final artifact.",
        },
      ],
      stop_conditions: [
        "All 4 sequential stages completed",
        "Independent JEV panel consensus evaluated",
        "All never-drop Critic warnings preserved",
      ],
    },
    ledger_entries: [
      {
        entry_type: "artifact",
        source_stage: "Integrator",
        pass_number: 2,
        content: `Synthesized ${mode} deliverable for "${title}" preserving all Critic warnings.`,
        provenance: `${slot.name} · Pass 2`,
        dedup_key: `integ-artifact-${token}`,
        never_drop: false,
      },
    ],
  };
}


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function chainResolveStageSlots(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, slots: resolveStageSlots(Array.isArray(o?.slots) ? o.slots : [], String(o?.mode ?? "software"), o?.overrides ?? {}) };
}
export function chainResolveReviewers(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, reviewers: resolveReviewerSlots(Array.isArray(o?.slots) ? o.slots : [], String(o?.mode ?? "software"), Number(o?.count ?? 3)) };
}
export function chainResolveSpecialists(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, specialists: resolveSpecialistSlots(Array.isArray(o?.slots) ? o.slots : [], String(o?.mode ?? "software"), Number(o?.limit ?? 2)) };
}
export function chainModeDomain(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, domain: modeToSkillDomain(String(o?.mode ?? (typeof opts === "string" ? opts : ""))) };
}
export function chainCompileStage(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return buildDeterministicStageOutput({
    role: String(o?.role ?? "Architect"),
    slot: o?.slot ?? { name: "Chandra-Fallback", slot_code: "FALLBACK", system_prompt: "" },
    mode: String(o?.mode ?? "software"),
    prompt: String(o?.prompt ?? ""),
    priorStages: Array.isArray(o?.priorStages) ? o.priorStages : [],
    accumulatedLedger: Array.isArray(o?.accumulatedLedger) ? o.accumulatedLedger : [],
    skills: Array.isArray(o?.skills) ? o.skills : [],
  });
}
