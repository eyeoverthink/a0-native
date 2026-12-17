// ————————————————————————————————————————————————————————————————
// realismfeel.ts — the feel layer, extracted VERBATIM from fraymus-
// logic-agent: influencerRealismLab.js (the anti-ai vocabulary —
// freckles become melanin clustering with irregular sizing, flawless
// skin becomes visible pores and sebum sheen — plus the lived-in
// 3-layer environments: rumpled duvets, half-drunk water glasses) and
// avatarCloneDirector.js (micro-pause injection — the rhythm of human
// thought — and the 13-second tts chunk arithmetic). the difference
// between generated plastic and something a person believes.
// ————————————————————————————————————————————————————————————————

function applyAntiAiVocabularyRules(input = "") {
  const replacements = [];
  let text = String(input || "");

  if (/\bfreckles?\b/i.test(text)) {
    text = text.replace(/\bfreckles?\b/gi, "subtle melanin clustering with irregular sizing and organic depth");
    replacements.push({ from: "freckles", to: "subtle melanin clustering with irregular sizing and organic depth" });
  }
  if (/\bflawless skin\b/i.test(text)) {
    text = text.replace(/\bflawless skin\b/gi, "unretouched human skin with visible pores and natural sebum sheen");
    replacements.push({ from: "flawless skin", to: "unretouched human skin with visible pores and natural sebum sheen" });
  }
  if (/\bperfect smile\b/i.test(text)) {
    text = text.replace(/\bperfect smile\b/gi, "asymmetric candid mouth lift with natural eye crinkles");
    replacements.push({ from: "perfect smile", to: "asymmetric candid mouth lift with natural eye crinkles" });
  }
  if (/\bcinematic lighting\b/i.test(text)) {
    text = text.replace(/\bcinematic lighting\b/gi, "single-source natural window light with unpolished ambient falloff");
    replacements.push({ from: "cinematic lighting", to: "single-source natural window light with unpolished ambient falloff" });
  }

  return { text, replacements };
}

export function getBackground3Layer(location) {
  const map = {
    Bedroom:
      "3-layer lived-in bedroom: rumpled linen duvet, slightly displaced pillow, loose white phone charger cable on wooden nightstand, half-drunk water glass, soft morning window halo bleeding lightly across temple hair",
    Bathroom:
      "3-layer lived-in bathroom: slightly fogged vanity mirror edge, ceramic toothbrush cup, folded hand towel on marble counter, overhead warm bulb mixing with cool morning window light",
    "Café":
      "3-layer candid café corner: ceramic espresso cup with foam ring on scratched wood table, blurred patrons seated two tables back, warm pendant lamp grazing background shoulder silhouette",
    Gym:
      "3-layer candid gym floor: scuffed rubber mat, stainless water bottle on bench, out-of-focus squat racks and overhead fluorescent tubes reflecting softly on skin sheen",
    "City street":
      "3-layer candid urban sidewalk: brick storefront facade, parked compact car, distant walking pedestrians, natural overcast daylight catching fine hair flyaways",
    Kitchen:
      "3-layer lived-in kitchen: ceramic mug beside toaster on stone counter, dish towel draped on oven handle, sunlit window curtains diffusing warm afternoon key light",
    "Car interior":
      "3-layer parked car interior: seatbelt strap across shoulder, steering wheel edge in lower foreground, dappled daylight through side window illuminating dashboard dust and natural skin texture",
  };
  return map[location] || map.Bedroom;
}

function injectNaturalMicroPauses(script = "") {
  const clean = String(script || "").trim();
  if (!clean) return "";
  if (clean.includes("[pause")) return clean;
  // Insert subtle human thinking pauses after ellipses or mid-sentence conjunctions/commas
  return clean
    .replace(/\.\.\./g, " [pause 0.45s] ")
    .replace(/,\s+(and|but|so|because|when)\s+/gi, ", [pause 0.30s] $1 ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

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

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function antiAiVocabulary(opts: unknown): unknown {
  return applyAntiAiVocabularyRules(String(typeof opts === "string" ? opts : (opts as any)?.text ?? ""));
}
export function background3Layer(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, description: getBackground3Layer(String(o.location ?? "Bedroom")) };
}
export function microPauses(opts: unknown): unknown {
  return { ok: true, script: injectNaturalMicroPauses(String(typeof opts === "string" ? opts : (opts as any)?.script ?? (opts as any)?.text ?? "")) };
}
export function chunkScript(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, chunks: splitScriptIntoLe13sChunks(String(o.script ?? o.text ?? ""), o.max_words ?? 28) };
}
