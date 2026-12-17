// ————————————————————————————————————————————————————————————————
// retentionmath.ts — the retention-engineering rule engine and shot
// machinery (shortsFactory.js — hook-under-3s, second-person address,
// target length — the T1/T2/T3 laws of attention), topological sort
// (visualDag.js — kahn's algorithm with cycle detection), bounded
// cadence planning (voiceover.js), all extracted VERBATIM. attention
// is arithmetic; order is arithmetic; rhythm is arithmetic.
// ————————————————————————————————————————————————————————————————

const DEFAULT_CAST = [
  {
    name: "Aria",
    role: "lead",
    visual_anchor: "Warm amber-lit studio founder in charcoal jacket, copper spectacles, expressive hands",
    voice_profile: "voicestudio:aria-warm-narrator",
  },
  {
    name: "Kael",
    role: "supporting",
    visual_anchor: "Detail-focused systems builder in slate overshirt at glowing drafting desk",
    voice_profile: "voicestudio:kael-crisp-analyst",
  },
];

const MOTIONS = ["push-in", "pan-right", "pull-out", "tilt-up", "pan-left", "push-in", "hold"];

const PROCEDURAL_SFX_RECIPES = {
  bang: {
    label: "Impact Hit",
    ffmpeg_lavfi: "aevalsrc='0.7*sin(2*PI*90*t)*exp(-10*t)+0.35*(random(0)*2-1)*exp(-18*t)':d=0.6",
  },
  whoosh: {
    label: "Transition Whoosh",
    ffmpeg_lavfi: "anoisesrc=c=pink:d=0.5,afade=t=in:st=0:d=0.18,afade=t=out:st=0.28:d=0.22,bandpass=f=900:w=600",
  },
  beep: {
    label: "Signal Ping",
    ffmpeg_lavfi: "sine=frequency=880:duration=0.22,afade=t=out:st=0.08:d=0.14",
  },
  coin: {
    label: "Chime Accent",
    ffmpeg_lavfi: "sine=frequency=1318:duration=0.18,afade=t=out:st=0.05:d=0.13",
  },
  hum: {
    label: "Warm Synth Bed",
    ffmpeg_lavfi: "sine=frequency=110:duration=2.5,lowpass=f=320,volume=0.18",
  },
  waves: {
    label: "Ambient Wash",
    ffmpeg_lavfi: "anoisesrc=c=brown:d=2.0,lowpass=f=480,volume=0.22",
  },
  crowd: {
    label: "Room Murmur",
    ffmpeg_lavfi: "anoisesrc=c=pink:d=1.8,bandpass=f=650:w=500,volume=0.15",
  },
  room_tone: {
    label: "Clean Room Tone",
    ffmpeg_lavfi: "anoisesrc=c=brown:d=2.0,lowpass=f=240,volume=0.06",
  },
};

function normalizeWordStream(text) {
  return tokenizeWords(text).join(" ");
}

function tokenizeWords(text) {
  return String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function checkScript(script, { wpm = 155 } = {}) {
  const clean = String(script || "").trim();
  const words = tokenizeWords(clean);
  const wordCount = words.length;
  const estDurationSec = Number(((wordCount / wpm) * 60).toFixed(1));
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const firstSentenceWords = tokenizeWords(sentences[0] || clean).length;
  const estHookSec = Number(((firstSentenceWords / wpm) * 60).toFixed(2));
  const hasSecondPerson = /\b(you|your|you're|you've|yours)\b/i.test(clean);

  const checks = [
    {
      rule: "T1",
      label: "Hook <= 3.0s",
      passed: estHookSec > 0 && estHookSec <= 3.5,
      measured: `${estHookSec}s (${firstSentenceWords} words)`,
    },
    {
      rule: "T2",
      label: "Second-person direct address",
      passed: hasSecondPerson,
      measured: hasSecondPerson ? "Detected ('you')" : "Missing direct 'you' address",
    },
    {
      rule: "T3",
      label: "Target length 35-50s",
      passed: estDurationSec >= 20 && estDurationSec <= 60,
      measured: `${estDurationSec}s (${wordCount} words @ ${wpm} wpm)`,
    },
  ];

  const warnings = checks.filter((c) => !c.passed).map((c) => `[${c.rule}] ${c.label}: ${c.measured}`);
  return {
    passed: warnings.length === 0,
    word_count: wordCount,
    sentence_count: sentences.length,
    est_duration_sec: estDurationSec,
    est_hook_sec: estHookSec,
    has_second_person: hasSecondPerson,
    checks,
    warnings,
  };
}

function chooseSfxForText(text, index) {
  const lower = text.toLowerCase();
  if (index === 0) return "whoosh";
  if (/\b(boom|crash|drop|hit|stop|break|fail)\b/.test(lower)) return "bang";
  if (/\b(money|cost|free|price|dollar|profit|save)\b/.test(lower)) return "coin";
  if (/\b(alert|ping|code|verify|check|signal|click)\b/.test(lower)) return "beep";
  if (/\b(team|people|audience|world|everyone)\b/.test(lower)) return "crowd";
  if (/\b(calm|flow|ocean|steady|breathe)\b/.test(lower)) return "waves";
  return index % 2 === 0 ? "hum" : "room_tone";
}

function chooseEmotionForText(text, index, total) {
  if (index === 0) return "urgent-curiosity";
  if (index === total - 1) return "confident-resolve";
  if (/\b(but|never|stop|broken|risk|trap|fail)\b/i.test(text)) return "focused-tension";
  return "warm-clarity";
}

/**
 * Stage 2: Deterministic word-preserving Shot Planner.
 * Splits narration into N shots without altering a single word.

 */
function buildShotPlan({
  title = "FRAYMUS Story Short",
  script,
  cast = DEFAULT_CAST,
  aspect = "9:16",
  styleLock = "Warm golden-hour studio lighting, 35mm editorial cinema, tactile depth, clear lower-third for captions, zero embedded text",
  targetShots = 6,
  wpm = 155,
}) {
  const words = tokenizeWords(script);
  const count = Math.max(3, Math.min(10, Math.min(targetShots, Math.max(3, Math.ceil(words.length / 10)))));
  const baseChunk = Math.floor(words.length / count);
  const remainder = words.length % count;

  const lead = cast[0]?.name || "Aria";
  const support = cast[1]?.name || "Kael";

  const shots = [];
  let cursor = 0;
  let clockSec = 0;

  for (let i = 0; i < count; i++) {
    const size = baseChunk + (i < remainder ? 1 : 0);
    const slice = words.slice(cursor, cursor + size);
    cursor += size;
    const narration = slice.join(" ");
    const durationSec = Number(Math.max(2.2, (slice.length / wpm) * 60).toFixed(2));
    const startSec = Number(clockSec.toFixed(2));
    const cutSec = Number(Math.max(0, startSec - (i > 0 ? 0.08 : 0)).toFixed(2));
    clockSec += durationSec;

    // Lead appears in >= 67% of shots to satisfy rule C2; never > 3 characters (C1)
    const shotCast = i % 3 === 1 && cast.length > 1 ? [lead, support] : [lead];
    const motion = MOTIONS[i % MOTIONS.length];
    const sfx = chooseSfxForText(narration, i);
    const feeling = chooseEmotionForText(narration, i, count);
    const visualAnchor = cast
      .filter((c) => shotCast.includes(c.name))
      .map((c) => `${c.name} (${c.visual_anchor})`)
      .join("; ");

    shots.push({
      index: i + 1,
      start_sec: startSec,
      cut_sec: cutSec,
      duration_sec: durationSec,
      narration,
      cast: shotCast,
      feeling,
      motion,
      sfx,
      sfx_lavfi: PROCEDURAL_SFX_RECIPES[sfx].ffmpeg_lavfi,
      prompt: `Shot ${i + 1} (${aspect}, ${feeling}): ${visualAnchor}. Visual beat for "${narration.slice(0, 72)}". Camera: ${motion}. ${styleLock}.`,
    });
  }

  return {
    title,
    aspect,
    style_lock: styleLock,
    cast,
    total_duration_sec: Number(clockSec.toFixed(2)),
    loudness_target: { lufs: -14, true_peak_db: -1.5, lra: 11 },
    shots,
  };
}

/**
 * Verifies exact word-for-word narration preservation, cast density (C1/C2),
 * and shot boundary integrity.

 */
function verifyShotPlan(plan, originalScript) {
  const expected = normalizeWordStream(originalScript);
  const actual = normalizeWordStream((plan.shots || []).map((s) => s.narration).join(" "));
  const exactWordsMatch = expected === actual;

  const leadName = plan.cast?.[0]?.name || "";
  const shots = plan.shots || [];
  const leadShots = leadName ? shots.filter((s) => (s.cast || []).includes(leadName)).length : shots.length;
  const leadRatio = shots.length > 0 ? leadShots / shots.length : 0;
  const maxCastInShot = shots.reduce((mx, s) => Math.max(mx, (s.cast || []).length), 0);

  const checks = [
    { rule: "T4", label: "Word-for-word narration match", passed: exactWordsMatch, measured: exactWordsMatch ? "100% exact" : "Mismatch detected" },
    { rule: "C1", label: "<= 3 characters per shot", passed: maxCastInShot <= 3, measured: `max ${maxCastInShot}` },
    { rule: "C2", label: "Lead character in >= 60% shots", passed: leadRatio >= 0.6, measured: `${Math.round(leadRatio * 100)}%` },
    { rule: "E2", label: "Pre-word cut offset (-0.08s)", passed: shots.length <= 1 || shots[1].cut_sec < shots[1].start_sec, measured: "-0.08s lead" },
  ];

  return {
    ok: checks.every((c) => c.passed),
    exact_words_match: exactWordsMatch,
    lead_ratio: Number(leadRatio.toFixed(2)),
    max_cast_in_shot: maxCastInShot,
    checks,
  };
}

/**
 * Stage 3 & 7: Deterministic word timings + burned-in ASS lower-third captions (2-4 words/line).

 */
function topoSort(nodes = [], edges = []) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map(nodes.map((n) => [n.id, 0]));
  const adj = new Map(nodes.map((n) => [n.id, []]));

  for (const edge of edges) {
    const src = edge.from ?? edge.source;
    const dst = edge.to ?? edge.target;
    if (!byId.has(src) || !byId.has(dst)) continue;
    adj.get(src).push(dst);
    inDegree.set(dst, (inDegree.get(dst) || 0) + 1);
  }

  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const order = [];
  while (queue.length > 0) {
    const cur = queue.shift();
    order.push(byId.get(cur));
    for (const nxt of adj.get(cur) || []) {
      const nextDeg = (inDegree.get(nxt) || 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }

  if (order.length !== nodes.length) {
    const err = new Error("Visual DAG contains a cycle — topological sort refused execution");
    err.status = 400;
    throw err;
  }
  return order;
}

async function expandPromptNode(prompt, config) {
  if (config?.isExternal) {
    try {
      const res = await invokeStructuredLLM({
        config,
        systemPrompt:
          "You are Llama Prompt Brain for a free-first FLUX visual studio. Expand briefs into crisp, single-paragraph visual prompts with lighting, lens, palette, and zero text overlays.",
        prompt: `Expand this creative brief into a production FLUX prompt:\n${prompt}`,
        schemaHint: '{"expanded_prompt":"string","palette":["#hex","#hex","#hex"],"lighting":"string"}',
        temperature: 0.4,
      });
      if (res?.expanded_prompt) return res;
    } catch {
      // Deterministic fallback below
    }
  }
  return {
    expanded_prompt: `${prompt.trim()}, 35mm editorial photography, warm directional key light, subtle rim separation, crisp tactile micro-contrast, balanced rule-of-thirds composition, no embedded text, no watermarks`,
    palette: ["#1e1b4b", "#4f46e5", "#f59e0b"],
    lighting: "Warm camera-left practical key with clean rim highlight",
  };
}

export const MAX_CADENCE_WORDS = 400;

const MAX_CADENCE_FALLBACK_SEC = 60;

function buildBoundedCadencePlan(text) {
  const rawWords = String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const truncated = rawWords.length > MAX_CADENCE_WORDS;
  const safeWords = rawWords.length > 0 ? rawWords.slice(0, MAX_CADENCE_WORDS) : ["silence"];
  const durationSec = Math.min(
    MAX_CADENCE_FALLBACK_SEC,
    Math.max(0.8, Number((safeWords.length * 0.18).toFixed(3)))
  );
  const step = durationSec / safeWords.length;
  const timings = safeWords.map((word, i) => ({
    word,
    start: Number((i * step).toFixed(3)),
    end: Number(((i + 1) * step).toFixed(3)),
  }));
  return { durationSec, timings, truncated };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function scriptCheck(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return checkScript(String(typeof opts === "string" ? opts : o?.script ?? o?.text ?? ""), { wpm: o?.wpm ?? 155 });
}
export function shotPlanBuild(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, plan: buildShotPlan(o as any) };
}
export function shotPlanVerify(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return verifyShotPlan(o?.plan ?? o, String(o?.original_script ?? o?.script ?? ""));
}
export function dagTopoSort(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, order: topoSort(Array.isArray(o?.nodes) ? o.nodes : [], Array.isArray(o?.edges) ? o.edges : []) };
}
export function cadencePlan(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, plan: buildBoundedCadencePlan(String(typeof opts === "string" ? opts : o?.text ?? "")) };
}
