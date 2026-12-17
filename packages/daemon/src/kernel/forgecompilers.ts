// ————————————————————————————————————————————————————————————————
// forgecompilers.ts — the forge compilers, extracted VERBATIM from
// fraymus chain/forges.js. deterministic template compilation: the
// 6-shot media blueprint (cold open, macro craft, motion beat, hero
// turn, context wide, lockup — with sound cues and never-drop
// continuity warnings) and the contract-first code packs in python,
// typescript, javascript — idempotency armor and replay protection
// compiled into every artifact. the never-drop risk doctrine travels
// with each pack.
// ————————————————————————————————————————————————————————————————

function methodPack(skill) {
  return skill.methods.map((m) => `- ${m.name}: ${m.detail}`).join("\n");
}

function slugToken(text) {
  return String(text || "module")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28) || "module";
}

function buildLocalMediaBlueprint(brief, skill, aspect) {
  const title = brief.replace(/\s+/g, " ").trim().slice(0, 56);
  const styleBlock = "35mm cinematic realism, crisp architectural key light, palette #0F172A #4F46E5 #10B981, no text overlays, no watermarks";
  return {
    title,
    logline: `A ${aspect} visual piece crafted via ${skill.name}: ${brief.slice(0, 140)}`,
    style_bible: {
      palette: ["#0F172A", "#4F46E5", "#10B981", "#F59E0B", "#F8FAFB"],
      typography: "Inter Bold display + JetBrains Mono technical subheads",
      mood: "High-craft, tactile, focused editorial cinema",
      motif: "Directional key-light sweep framing the hero subject",
    },
    hero_prompt: `Hero production still of ${title}, crisp directional studio key light, ${styleBlock}`,
    shots: [
      { index: 1, beat: "Cold Open", description: `Atmosphere and silhouette reveal for ${title}.`, camera: "35mm slow dolly-in", lighting: "Rim key + deep shadow", duration_s: 4, prompt: `Wide silhouette opening for ${title}, ${styleBlock}` },
      { index: 2, beat: "Macro Craft", description: "Close tactile detail shot anchoring authenticity.", camera: "85mm macro static", lighting: "Top soft key", duration_s: 3, prompt: `Macro tactile detail of ${title}, 85mm lens, ${styleBlock}` },
      { index: 3, beat: "Motion Beat", description: "Subject in active use demonstrating core value.", camera: "24mm gimbal track", lighting: "Warm/cool practical split", duration_s: 5, prompt: `Dynamic gimbal tracking shot of ${title} in action, ${styleBlock}` },
      { index: 4, beat: "Hero Turn", description: "Clean reveal into balanced hero framing.", camera: "50mm push-in", lighting: "Balanced studio key", duration_s: 5, prompt: `Hero reveal frame of ${title}, 50mm lens, ${styleBlock}` },
      { index: 5, beat: "Context Wide", description: "Environmental wide anchoring scale and mood.", camera: "28mm slow pan", lighting: "Naturalistic fill", duration_s: 4, prompt: `Environmental wide frame featuring ${title}, 28mm lens, ${styleBlock}` },
      { index: 6, beat: "Lockup", description: "Clean negative-space end frame ready for brand mark.", camera: "50mm locked-off", lighting: "Soft wrap", duration_s: 4, prompt: `Minimal hero end-card frame of ${title} with negative space, ${styleBlock}` },
    ],
    sound_cues: [
      "00:00 — Sub-bass pulse + clean room tone",
      "00:07 — Tactile foley accent on macro cut",
      "00:12 — Rhythmic harmonic swell; voiceover priority (-12dB duck)",
    ],
    continuity_warnings: [
      `NEVER-DROP: Reuse the exact style lock across all 6 frames (${skill.name}).`,
      "Maintain consistent key-light direction (camera-left) across cuts 2 → 4.",
    ],
  };
}

function buildLocalCodePack(brief, skill, language) {
  const title = brief.replace(/\s+/g, " ").trim().slice(0, 60);
  const token = slugToken(title);
  const ext = language === "python" ? "py" : language === "go" ? "go" : language === "sql" ? "sql" : language === "javascript" ? "js" : "ts";

  if (language === "python") {
    return {
      title,
      architecture: `Typed Python package (${skill.name}) split into contracts, deterministic core, and unittest harness.`,
      entry_file: `src/${token}/core.py`,
      files: [
        {
          path: `src/${token}/core.py`,
          purpose: "Idempotent core processor with explicit validation.",
          code: `from dataclasses import dataclass\nfrom typing import Any, Dict, Set\n\n_SEEN: Set[str] = set()\n\n@dataclass\nclass ExecutionResult:\n    request_id: str\n    deduped: bool\n    payload: Dict[str, Any]\n\ndef run_task(request_id: str, payload: Dict[str, Any]) -> ExecutionResult:\n    if not request_id.strip():\n        raise ValueError("request_id must not be empty")\n    if request_id in _SEEN:\n        return ExecutionResult(request_id=request_id, deduped=True, payload=payload)\n    _SEEN.add(request_id)\n    return ExecutionResult(request_id=request_id, deduped=False, payload={**payload, "verified": True})\n`,
        },
      ],
      tests: [
        {
          path: `tests/test_${token.replace(/-/g, "_")}.py`,
          code: `import unittest\nfrom src.${token.replace(/-/g, "_")}.core import run_task\n\nclass TestCore(unittest.TestCase):\n    def test_idempotency(self):\n        r1 = run_task("req-1", {"ok": True})\n        r2 = run_task("req-1", {"ok": True})\n        self.assertFalse(r1.deduped)\n        self.assertTrue(r2.deduped)\n`,
        },
      ],
      integration_notes: `Import run_task from src/${token}/core.py and pass a unique request_id per invocation.`,
      risks: ["NEVER-DROP: Replace in-process _SEEN set with SQLite or Redis before multi-worker deployment."],
    };
  }

  return {
    title,
    architecture: `Bounded ${language} implementation generated via ${skill.name} with contract-first boundaries and deterministic tests.`,
    entry_file: `src/${token}/index.${ext}`,
    files: [
      {
        path: `src/${token}/contracts.${ext}`,
        purpose: "Input validation and result contract.",
        code:
          ext === "ts"
            ? `export interface TaskInput {\n  requestId: string;\n  payload: Record<string, unknown>;\n}\n\nexport interface TaskResult {\n  requestId: string;\n  deduped: boolean;\n  data: Record<string, unknown>;\n}\n`
            : `export function validateInput(input) {\n  if (!input || typeof input.requestId !== "string" || !input.requestId.trim()) {\n    throw new Error("requestId is required");\n  }\n  return { requestId: input.requestId.trim(), payload: input.payload ?? {} };\n}\n`,
      },
      {
        path: `src/${token}/index.${ext}`,
        purpose: "Deterministic entry point with replay protection.",
        code:
          ext === "ts"
            ? `import type { TaskInput, TaskResult } from "./contracts";\n\nconst processed = new Map<string, TaskResult>();\n\nexport function executeTask(input: TaskInput): TaskResult {\n  if (!input.requestId?.trim()) throw new Error("requestId is required");\n  const existing = processed.get(input.requestId);\n  if (existing) return { ...existing, deduped: true };\n  const result: TaskResult = {\n    requestId: input.requestId,\n    deduped: false,\n    data: { ...input.payload, processedAt: new Date().toISOString() },\n  };\n  processed.set(input.requestId, result);\n  return result;\n}\n`
            : `import { validateInput } from "./contracts.js";\n\nconst processed = new Map();\n\nexport function executeTask(rawInput) {\n  const { requestId, payload } = validateInput(rawInput);\n  if (processed.has(requestId)) return { ...processed.get(requestId), deduped: true };\n  const result = { requestId, deduped: false, data: { ...payload, processedAt: new Date().toISOString() } };\n  processed.set(requestId, result);\n  return result;\n}\n`,
      },
    ],
    tests: [
      {
        path: `src/${token}/index.test.${ext}`,
        code: `import assert from "node:assert/strict";\nimport { executeTask } from "./index";\n\nconst first = executeTask({ requestId: "t-1", payload: { sample: true } });\nassert.equal(first.deduped, false);\nconst second = executeTask({ requestId: "t-1", payload: { sample: true } });\nassert.equal(second.deduped, true);\n`,
      },
    ],
    integration_notes: `Import executeTask from src/${token}/index.${ext} and supply a unique requestId per logical operation.`,
    risks: [
      "NEVER-DROP: Move processed idempotency map to persistent storage (SQLite/Redis) with TTL eviction before production scale.",
      "Bound payload size at the HTTP/RPC ingress layer.",
    ],
  };
}


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function forgeMediaBlueprint(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const skill = o?.skill ?? { name: "Sovereign Forge", methods: [] };
  return buildLocalMediaBlueprint(String(o?.brief ?? ""), skill, String(o?.aspect ?? "16:9"));
}
export function forgeCodePack(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const skill = o?.skill ?? { name: "Sovereign Forge", methods: [] };
  return buildLocalCodePack(String(o?.brief ?? ""), skill, String(o?.language ?? "typescript"));
}
export function forgeSlugToken(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, token: slugToken(String(o?.text ?? (typeof opts === "string" ? opts : ""))) };
}
