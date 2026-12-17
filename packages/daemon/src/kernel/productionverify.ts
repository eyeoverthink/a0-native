// ————————————————————————————————————————————————————————————————
// productionverify.ts — timeline prompt compilation (avatarCloneDirector),
// blender parts-spec auditing (blenderByParts), and factual-drift scanning
// (sva.js), extracted VERBATIM. gaze choreography presets, use-case tables,
// triangle-budget estimation per primitive, ledger-vs-artifact term
// grounding. the compile-and-verify commercial machinery, continued.
// the micro-pause injector is imported from the already-native feel layer.
// ————————————————————————————————————————————————————————————————

import { microPauses } from "./realismfeel.ts";
function injectNaturalMicroPauses(script: string): string {
  return (microPauses({ script }) as any).script;
}

const CLONE_USE_CASES = [
  {
    id: "studio-talking-head",
    name: "Invisible Studio Talking-Head Replacement",
    aspect: "16:9",
    duration_sec: 9,
    camera_style: "Cinematic prosumer camera (Sony A7S3-style), locked tripod, no camera movement. Medium close-up framing — head, shoulders, and foreground podcast mic.",
    environment: "Warm dark creator studio matching @image_1 with soft practical tungsten bokeh lamps in blurred background.",
    delivery: "Conversational, reflective, mid-tempo with natural micro-pauses. Lip-sync driven by @audio_1. Clean direct close-mic tone, no reverb.",
    foreground_prop: "Matte-black broadcast podcast microphone anchored in the lower foreground",
    default_script:
      "One of the easiest ways to tell something is AI generated is the dialogue. Specifically the flow of it... when you add real pauses and natural eye movement, nobody can tell.",
  },
  {
    id: "tokyo-street-vlog",
    name: "Candid Street / Hotel Tour Vlog",
    aspect: "9:16",
    duration_sec: 12,
    camera_style: "First-person handheld vlog camera, organic walking micro-sway, natural 24mm smartphone depth.",
    environment: "Narrow Tokyo yokocho alleyway at blue hour; warm glow from paper lanterns and vending machines reflecting off wet asphalt, metal poles, and parked scooters; distant passing pedestrians.",
    delivery: "Relaxed candid vlog energy with breath pauses and ambient city acoustics — distant traffic, footsteps, faint chatter.",
    foreground_prop: "No tripod prop; natural arm-length handheld smartphone framing",
    default_script:
      "This is where I am filming tonight in Tokyo... look at the lantern reflections on the street behind me, and I did not even have to leave my desk.",
  },
  {
    id: "vfx-reel-hook",
    name: "9:16 AI VFX Viral Reel Hook",
    aspect: "9:16",
    duration_sec: 9,
    camera_style: "Locked 9:16 creator reel camera, crisp medium shot with slight reactive push-in on VFX beat.",
    environment: "Creator desk studio with warm tungsten key light and glowing cyan accent rim reflecting off the VFX prop.",
    delivery: "Playful high-energy hook delivery with crisp comedic beat pause before the reveal.",
    foreground_prop: "Glowing crystalline game-world orb held casually in right hand",
    default_script:
      "If you have ever played this game, you already know what happens when I throw this... I would never need to walk ever again.",
  },
  {
    id: "brand-spec-ad",
    name: "4-Shot Brand Spec Commercial",
    aspect: "16:9",
    duration_sec: 10,
    camera_style: "35mm commercial cinema lens on smooth gimbal, shallow editorial background separation, crisp fabric texture.",
    environment: "Minimalist architectural loft bathed in clean daylight with subtle dust motes and warm oak reflections.",
    delivery: "Confident understated commercial voiceover with clean studio room tone.",
    foreground_prop: "Clean tailored outerwear collar and cuffs sharply visible",
    default_script:
      "Built for every weather shift from morning commute to midnight flight. Clean lines, breathable weave, zero compromise.",
  },
  {
    id: "ai-podcast-host",
    name: "Synthetic Persona / AI Podcast Host",
    aspect: "16:9",
    duration_sec: 12,
    camera_style: "Two-camera podcast studio angle (Sony FX3 50mm), slight 15-degree off-axis conversational framing.",
    environment: "Acoustic-paneled podcast lounge with warm LED backlights, desk mug, and broadcast boom arm.",
    delivery: "Thoughtful unhurried podcast cadence with natural 'um' breath pauses and reflective gaze shifts.",
    foreground_prop: "Broadcast boom arm mic + matte ceramic mug on studio table",
    default_script:
      "I think the AI creator space right now is very much a show-don't-tell moment... people stop arguing the second they see a real workflow run locally.",
  },
];

const GAZE_CHOREOGRAPHY_PRESETS = [
  {
    id: "look-right-self-point",
    name: "Slow Look-Right + Self-Point",
    action_cue:
      "Opens with relaxed conversational energy; during the mid-sentence pause his eyes briefly glance right while his right hand lifts casually gesturing into open space, then returns naturally to the lens.",
  },
  {
    id: "thoughtful-up-glance",
    name: "Thoughtful Up-Glance Pause",
    action_cue:
      "Breaks eye contact briefly upward-left while thinking through the key point, blinks naturally, then locks warm eye contact back onto the camera.",
  },
  {
    id: "handheld-tour-pan",
    name: "Handheld Walk & Tour Reveal",
    action_cue:
      "Turns casually while walking so the camera pans past the practical background lights and reflections, then pivots smoothly back to face the lens.",
  },
  {
    id: "confident-direct",
    name: "Direct Broadcast Anchor",
    action_cue:
      "Maintains steady authoritative eye contact with subtle organic head tilts and natural emphatic hand beats synchronized to spoken emphasis.",
  },
];


function splitScriptIntoLe13sChunks(script = "", maxWordsPerChunk = 28) {
  const clean = String(script || "")
    .replace(/\[pause[^\]]*\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const chunks = [];
  for (let i = 0; i < words.length; i += maxWordsPerChunk) {
    const slice = words.slice(i, i + maxWordsPerChunk).join(" ");
    const estSec = Number(Math.min(12.8, Math.max(2.5, (slice.split(" ").length / 2.45))).toFixed(1));
    chunks.push({
      chunk_index: chunks.length + 1,
      text: slice,
      word_count: slice.split(" ").length,
      estimated_sec: estSec,
      under_13s_cap: estSec <= 13.0,
    });
  }
  return chunks;
}

function attachTwinOutfitAnchorCore(
  db,
  mediaDir,
  { twin_id = "", data_url = "", outfit_description = "Cream cotton work jacket over white t-shirt, fitted black pants, matte dark boots" } = {}
) {
  const twins = listDigitalTwins(db, mediaDir);
  const idx = twins.findIndex((t) => t.id === twin_id);
  if (idx < 0) {
    const err = new Error(`Digital twin "${twin_id}" not found`);
    err.status = 404;
    throw err;
  }

  let outfitUrl = twins[idx].outfit_image_url || "";
  if (data_url && String(data_url).startsWith("data:image/")) {
    const m = String(data_url).match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i);
    if (m) {
      const ext = m[1].toLowerCase() === "jpeg" ? "jpg" : m[1].toLowerCase();
      const fname = `twin_outfit_${twin_id}_${crypto.randomBytes(3).toString("hex")}.${ext}`;
      fs.writeFileSync(path.join(mediaDir, fname), Buffer.from(m[2], "base64"));
      outfitUrl = `/api/media-files/${fname}`;
    }
  }

  const updated = {
    ...twins[idx],
    outfit_image_url: outfitUrl,
    outfit_description: String(outfit_description || "").trim(),
    dual_anchor_ready: true,
    outfit_updated_at: new Date().toISOString(),
  };

  const settings = db?.getSettings?.() || {};
  let stored = [];
  try {
    stored = JSON.parse(settings.digital_twins_json || "[]");
  } catch {
    stored = [];
  }
  const existingIdx = stored.findIndex((t) => t.id === twin_id);
  if (existingIdx >= 0) stored[existingIdx] = updated;
  else stored.unshift(updated);

  if (db?.setSettings) {
    db.setSettings({ digital_twins_json: JSON.stringify(stored.slice(0, 24)) });
  }
  return { twin: updated };
}

function compileTimelinePromptCore({
  use_case_id = "studio-talking-head",
  twin = null,
  duration_sec = 9,
  aspect = "16:9",
  gaze_id = "look-right-self-point",
  foreground_prop = "",
  location_override = "",
  outfit_lock = "",
  transcript = "",
  inject_natural_pauses = true,
  i2v_reference_shortcut = false,
} = {}) {
  const uc = CLONE_USE_CASES.find((u) => u.id === use_case_id) || CLONE_USE_CASES[0];
  const gaze = GAZE_CHOREOGRAPHY_PRESETS.find((g) => g.id === gaze_id) || GAZE_CHOREOGRAPHY_PRESETS[0];
  const safeDur = Math.max(4, Math.min(13, Math.round(Number(duration_sec) || uc.duration_sec)));
  const cleanAspect = aspect === "9:16" ? "9:16" : "16:9";
  const rawScript = String(transcript || uc.default_script).trim();
  const cadenceScript = inject_natural_pauses ? injectNaturalMicroPauses(rawScript) : rawScript;
  const propLock = String(foreground_prop || uc.foreground_prop).trim();
  const envLine = String(location_override || uc.environment).trim();
  const outfitLine =
    String(outfit_lock || twin?.outfit_description || "").trim() ||
    "As shown in @image_1 (upper body) + fitted dark pants & clean footwear locked via @image_2";

  const endClock = `0:${String(safeDur).padStart(2, "0")}`;
  const lines = [
    `Timeline prompt`,
    `FORMAT: ${safeDur}s / ${cleanAspect} / single continuous shot / ${uc.name} — ${gaze.name}`,
    `SUBJECT: @image_1${twin?.name ? ` (${twin.name} — raw high-detail facial anchor)` : ""}`,
    `WARDROBE: ${outfitLine}${twin?.outfit_image_url ? " [Dual-Anchor Outfit Lock: @image_2]" : ""}`,
  ];

  if (!i2v_reference_shortcut) {
    lines.push(
      `ENVIRONMENT: ${envLine}`,
      `STYLE ANCHOR: ${uc.camera_style} Photorealistic natural human skin of @image_1 with visible pores, subtle imperfections, real eye moisture, under-eye detail, and organic micro-movements.`
    );
  } else {
    lines.push(`STYLE ANCHOR: I2V Reference Shortcut — preserve exact environment, lighting, and texture locked in @image_1.`);
  }

  lines.push(
    `DELIVERY: ${uc.delivery}`,
    `LOGIC RULE: Single continuous shot. No cuts, no jumps, no zoom — framing stays physically grounded throughout. Natural head movement, blinks, and hand gestures evolve organically with speech; no static looping. Foreground persistence: ${propLock}.`,
    `NEGATIVE PROMPT: No music, no captions, no plastic skin smoothing, no wardrobe drift.`,
    ``,
    `ACTION:`,
    `0:00 – ${endClock} — ${uc.name} (${cleanAspect}). ${gaze.action_cue} Spoken line (@audio_1): "${cadenceScript}"`
  );

  const chunks = splitScriptIntoLe13sChunks(rawScript, 28);

  return {
    schema: "FRAYMUS-TIMELINE-PROMPT/1",
    use_case: uc,
    gaze,
    duration_sec: safeDur,
    aspect: cleanAspect,
    i2v_reference_shortcut: Boolean(i2v_reference_shortcut),
    inject_natural_pauses: Boolean(inject_natural_pauses),
    cadence_script: cadenceScript,
    audio_chunks_plan: chunks,
    timeline_prompt_text: lines.join("\n"),
  };
}

function auditPartsSpec(spec) {
  const sections = Array.isArray(spec?.sections) ? spec.sections : [];
  const findings = [];
  const allPartNames = new Set(["root", "ground"]);
  let totalPartInstances = 0;
  let totalDefinitions = 0;
  let estBlenderTris = 0;

  for (const sec of sections) {
    for (const p of sec.parts || []) {
      if (p?.name) allPartNames.add(p.name);
    }
  }

  for (const sec of sections) {
    const env = sec.envelope || { min_x: -5, max_x: 5, max_r: 5 };
    for (const p of sec.parts || []) {
      totalDefinitions += 1;
      const cnt = Math.max(1, Number(p.count) || 1);
      totalPartInstances += cnt;

      // Estimate triangle budget per primitive
      const triPer =
        p.primitive === "torus"
          ? 1152
          : p.primitive === "radial_blades"
          ? 240
          : p.primitive === "radial_tubes"
          ? 512
          : p.primitive === "radial_bolts"
          ? 192
          : p.primitive === "box"
          ? 108
          : 576;
      estBlenderTris += triPer * cnt;

      const x = Number(p.x) || 0;
      const halfLen = (Number(p.length) || Number(p.sx) || 0.1) / 2;
      const minX = x - halfLen;
      const maxX = x + halfLen;

      if (minX < env.min_x - 0.02) {
        findings.push({
          severity: "error",
          section_id: sec.id,
          part_name: p.name,
          rule: "ENVELOPE_MIN_X",
          clearance_m: Number((minX - env.min_x).toFixed(4)),
          message: `Part "${p.name}" extends forward to x=${minX.toFixed(3)}m, breaching section min_x=${env.min_x}m.`,
          fix: `Shift "${p.name}" aft by ${Math.abs(minX - env.min_x).toFixed(3)}m or expand section envelope.`,
        });
      }
      if (maxX > env.max_x + 0.02) {
        findings.push({
          severity: "error",
          section_id: sec.id,
          part_name: p.name,
          rule: "ENVELOPE_MAX_X",
          clearance_m: Number((env.max_x - maxX).toFixed(4)),
          message: `Part "${p.name}" extends aft to x=${maxX.toFixed(3)}m, breaching section max_x=${env.max_x}m.`,
          fix: `Shift "${p.name}" forward by ${Math.abs(maxX - env.max_x).toFixed(3)}m or expand section envelope.`,
        });
      }

      const outerR = Math.max(
        Number(p.outer_r) || 0,
        (Number(p.orbit_r) || 0) + (Number(p.tube_r) || 0),
        (Number(p.radius) || 0) + (Number(p.tube_r) || 0),
        Number(p.radius2) || 0
      );
      if (outerR > env.max_r + 0.02) {
        findings.push({
          severity: "error",
          section_id: sec.id,
          part_name: p.name,
          rule: "ENVELOPE_MAX_R",
          clearance_m: Number((env.max_r - outerR).toFixed(4)),
          message: `Part "${p.name}" outer radius r=${outerR.toFixed(3)}m exceeds envelope max_r=${env.max_r}m.`,
          fix: `Reduce outer radius by ${(outerR - env.max_r).toFixed(3)}m or raise envelope max_r.`,
        });
      }

      if (p.attaches_to && !allPartNames.has(p.attaches_to)) {
        findings.push({
          severity: "error",
          section_id: sec.id,
          part_name: p.name,
          rule: "DANGLING_ATTACHMENT",
          clearance_m: null,
          message: `Part "${p.name}" references missing parent "${p.attaches_to}" (would float in space).`,
          fix: `Bind attaches_to to "root" or an existing structural part name.`,
        });
      }

      if (p.material && !PARTS_MATERIALS[p.material]) {
        findings.push({
          severity: "warning",
          section_id: sec.id,
          part_name: p.name,
          rule: "UNKNOWN_MATERIAL",
          clearance_m: null,
          message: `Material "${p.material}" is not in the calibrated PBR palette; will fall back to titanium_brushed.`,
          fix: `Use one of: ${Object.keys(PARTS_MATERIALS).join(", ")}.`,
        });
      }
    }
  }

  const errorCount = findings.filter((f) => f.severity === "error").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;
  const score = Math.max(0, 100 - errorCount * 18 - warningCount * 4);
  const reportLines = [
    `# parts-check.md (Zero-LLM Deterministic Arithmetic Audit)`,
    `- Sections: ${sections.length} | Part Definitions: ${totalDefinitions} | Total Mesh Instances: ${totalPartInstances}`,
    `- Estimated Geometry: ${estBlenderTris.toLocaleString()} tris (WebGL Target: ${Math.round(estBlenderTris * 0.72).toLocaleString()} tris)`,
    `- Errors: ${errorCount} | Warnings: ${warningCount} | Arithmetic Score: ${score}/100`,
    "",
    findings.length === 0
      ? "ALL CLEAR: Every part sits inside its metric envelope, all attachment chains are grounded, and all materials are calibrated."
      : findings.map((f, i) => `${i + 1}. [${f.severity.toUpperCase()}] (${f.section_id}/${f.part_name}) ${f.message} -> Fix: ${f.fix}`).join("\n"),
  ];

  return {
    ok: errorCount === 0,
    score,
    total_sections: sections.length,
    total_definitions: totalDefinitions,
    total_part_instances: totalPartInstances,
    est_blender_tris: estBlenderTris,
    est_webgl_tris: Math.round(estBlenderTris * 0.72),
    error_count: errorCount,
    warning_count: warningCount,
    findings,
    report_md: reportLines.join("\n"),
  };
}

/**
 * Step 1: Generate a 4-View Orthographic Engineering Flat Sheet (Front | Side | Top | Rear) on local RTX 5070 ComfyUI.

 */
function extractFactualTerms(text) {
  const out = new Set();
  if (typeof text !== 'string') return out;
  for (const m of text.matchAll(/\b\d+(?:\.\d+)*\b/g)) {
    const tok = m[0];
    if (tok.length >= 2 || tok.includes('.')) out.add(tok.toLowerCase());
  }
  for (const m of text.matchAll(/\b(?:[A-Za-z]+_[A-Za-z0-9_]+|[a-z]+[A-Z][A-Za-z0-9]*)\b/g)) {
    out.add(m[0].toLowerCase());
  }
  return out;
}

function scanArtifactFactualDrift(ledgerEntries = [], finalArtifact = "") {
  const ledgerTerms = new Set();
  for (const entry of ledgerEntries) {
    for (const tok of extractFactualTerms(String(entry.content || ""))) {
      ledgerTerms.add(tok);
    }
  }
  const artifactTerms = [...extractFactualTerms(String(finalArtifact || ""))];
  const groundedTerms = artifactTerms.filter((t) => ledgerTerms.has(t));
  const novelTerms = artifactTerms.filter((t) => !ledgerTerms.has(t)).slice(0, 12);
  return {
    ledgerTermCount: ledgerTerms.size,
    artifactTermCount: artifactTerms.length,
    groundedCount: groundedTerms.length,
    novelTerms,
  };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function compileTimelinePrompt(opts: unknown): unknown {
  return compileTimelinePromptCore((opts && typeof opts === "object" ? opts : {}) as any);
}
export function auditParts(opts: unknown): unknown {
  return auditPartsSpec((opts && typeof opts === "object" ? opts : {}) as any);
}
export function scanFactualDrift(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return scanArtifactFactualDrift(Array.isArray(o.ledger_entries) ? o.ledger_entries : [], String(o.final_artifact ?? o.artifact ?? ""));
}
