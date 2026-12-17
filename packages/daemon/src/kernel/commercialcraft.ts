// ————————————————————————————————————————————————————————————————
// commercialcraft.ts — the commercial compile layer, extracted VERBATIM
// from fraymus-logic-agent: adMultiplierStudio.js (lookbook presets,
// platform modes, sku tables, leaked-subject sanitization, the sha-256
// sku dedup, the ad blueprint compiler) and influencerRealismLab.js
// (intake options, ambience presets, locked voice profiles, the anti-
// plastic negative prompt, the realism spec compiler — which reuses the
// already-native anti-ai vocabulary rather than duplicating it).
// ————————————————————————————————————————————————————————————————

import crypto from "node:crypto";
import { antiAiVocabulary, getBackground3Layer } from "./realismfeel.ts";
function applyAntiAiVocabularyRules(input: string): any { return antiAiVocabulary({ text: input }); }

const LOOKBOOK_STYLE_PRESETS = [
  {
    id: "fincher-teal-practical",
    name: "Fincher Teal & Practicals",
    base_style_block:
      "35mm cinema film look, motivated practical overhead fixtures with controlled shadow falloff, subtle cyan-green midtone cast, muted tungsten highlights, crisp anamorphic contrast, restrained natural grain, balanced theatrical color grade.",
    levers: [
      { id: "overhead-top", label: "Practical Overhead Top-Light", fragment: "hard practical overhead top-light carving clean cheek shadows" },
      { id: "deep-silhouette", label: "Deep Shadow Falloff", fragment: "deep dramatic shadow falloff with crisp rim separation" },
      { id: "wet-specular", label: "Wet Specular Sheen", fragment: "subtle wet specular highlights across matte and metallic surfaces" },
    ],
  },
  {
    id: "clinical-editorial-lab",
    name: "Clinical Editorial Skincare",
    base_style_block:
      "Medium-format commercial photography look, soft diffused north-window key light, pure alabaster and slate neutral palette, razor-sharp micro-contrast, clean true-to-life tonal neutrality, subtle contact shadows, zero oversaturation.",
    levers: [
      { id: "glass-caustics", label: "Refractive Glass Caustics", fragment: "crisp refractive daylight caustics through translucent surfaces" },
      { id: "high-key", label: "High-Key Minimalist Wrap", fragment: "airy high-key tonal wrap with delicate shadow gradients" },
      { id: "macro-clarity", label: "Macro Print Clarity", fragment: "tack-sharp optical clarity preserving fine micro-typography" },
    ],
  },
  {
    id: "warm-tungsten-craft",
    name: "Warm Tungsten Craft Commercial",
    base_style_block:
      "Cinema prime lens look on Kodak 5219 tungsten balance, rich golden amber practical warmth, soft atmospheric haze, velvety lifted shadows, organic halation on bright edges, timeless narrative commercial color grade.",
    levers: [
      { id: "golden-hour", label: "Golden Window Shafts", fragment: "angled golden-hour window light shafts with subtle dust motes" },
      { id: "anamorphic-flare", label: "Subtle Amber Flare", fragment: "restrained warm horizontal optical flare along specular edges" },
      { id: "rich-blacks", label: "Velvet Film Contrast", fragment: "rich cinema S-curve contrast preserving shadow texture" },
    ],
  },
  {
    id: "neon-street-snack",
    name: "High-Contrast Urban Snack Pop",
    base_style_block:
      "Modern commercial cinema look, punchy practical street and interior bounce lighting, deep obsidian shadows paired with saturated warm-amber and electric-cyan accents, crisp shutter clarity, lively editorial color grade.",
    levers: [
      { id: "rim-pop", label: "Electric Edge Rim Pop", fragment: "crisp saturated rim light isolating packaging silhouette" },
      { id: "night-bounce", label: "Urban Night Bounce", fragment: "subtle practical neon bounce reflections across glossy foil" },
      { id: "punch-grade", label: "Commercial Punch Grade", fragment: "high-clarity commercial contrast tuned for mobile feeds" },
    ],
  },
];

const AD_PLATFORM_MODES = [
  {
    id: "scroll-stopper-9x16",
    name: "Social Scroll-Stopper (9:16 · 8s · <=5s Interrupt)",
    aspect: "9:16",
    duration_sec: 8,
    interrupt_deadline_sec: 5.0,
    default_concept:
      "Continuous 8-second shot: calm everyday moment enjoying the hero product until a sudden comedic pattern interrupt smashes into frame at 3.2s to steal the pack.",
    default_vo: "Wait for it... nothing survives between you and that first crunch. Zero compromise.",
  },
  {
    id: "benefit-narrative-16x9",
    name: "Cinematic Benefit Narrative (16:9 · 12s)",
    aspect: "16:9",
    duration_sec: 12,
    interrupt_deadline_sec: null,
    default_concept:
      "3-beat benefit narrative: chaotic office evacuation erupts in the background while the lead stays completely locked in at the desk with the product — 'Sorry man, I was focused.'",
    default_vo: "When everything around you turns into noise, stay locked in. Sorry man, I was focused.",
  },
];

const DEFAULT_AD_SKUS = [
  {
    id: "sku_zesty_lime",
    variant_name: "Zesty Lime & Chili",
    accent_hex: "#22c55e",
    bg_hex: "#0a1f14",
    label_lines: ["ZESTA", "FRESH ZESTY LIME", "BOLD CHILI KICK", "CRUNCHY POTATO CHIPS"],
  },
  {
    id: "sku_smoky_chipotle",
    variant_name: "Smoky Chipotle Crunch",
    accent_hex: "#f97316",
    bg_hex: "#241107",
    label_lines: ["ZESTA", "SMOKY CHIPOTLE", "FIRE ROASTED HEAT", "CRUNCHY POTATO CHIPS"],
  },
  {
    id: "sku_sea_salt",
    variant_name: "Sea Salt & Cracked Pepper",
    accent_hex: "#38bdf8",
    bg_hex: "#091826",
    label_lines: ["ZESTA", "ATLANTIC SEA SALT", "CRACKED BLACK PEPPER", "CRUNCHY POTATO CHIPS"],
  },
];

const LEAKED_SUBJECT_PATTERNS = [
  /\b(man|woman|person|girl|boy|actor|model|character|dog|horse)\b/gi,
  /\b(holding|sitting|walking|running|smiling|eating|pointing|standing)\b/gi,
  /\b(dolly|pan left|pan right|zoom in|tracking shot|handheld push|close-up|wide shot|medium shot)\b/gi,
];

function resolveDrawtextFontOption() {
  const candidates = [
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return `fontfile='${p.replace(/:/g, "\\:")}':expansion=none:`;
    }
  }
  return "expansion=none:";
}

function escapeDrawtext(text = "") {
  return String(text || "")
    .replace(/\\/g, "/")
    .replace(/:/g, "\\:")
    .replace(/'/g, "")
    .replace(/"/g, "")
    .replace(/%/g, "\\%")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/\r?\n/g, " ")
    .trim();
}

function listPacks(db) {
  const settings = db?.getSettings?.() || {};
  const raw = settings.ad_multiplier_packs_v58;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePacks(db, packs) {
  db?.setSettings?.({ ad_multiplier_packs_v58: JSON.stringify(packs.slice(0, 20)) });
}

function listAvailableVaultVideos(mediaDir) {
  if (!fs.existsSync(mediaDir)) return [];
  return fs
    .readdirSync(mediaDir)
    .filter((f) => f.endsWith(".mp4") && !f.includes("_temp") && !f.includes("_silent"))
    .map((f) => {
      const stat = fs.statSync(path.join(mediaDir, f));
      return {
        filename: f,
        url: `/api/media-files/${f}`,
        size_kb: Math.round(stat.size / 1024),
        mtime_ms: stat.mtimeMs,
      };
    })
    .sort((a, b) => b.mtime_ms - a.mtime_ms)
    .slice(0, 20);
}

function validateAndSanitizeStyleBlock(rawStyleBlock = "") {
  const found = [];
  let sanitized = String(rawStyleBlock || "").trim();
  for (const rx of LEAKED_SUBJECT_PATTERNS) {
    const matches = sanitized.match(rx);
    if (matches) {
      for (const m of matches) {
        if (!found.includes(m.toLowerCase())) found.push(m.toLowerCase());
      }
      sanitized = sanitized.replace(rx, "").replace(/\s{2,}/g, " ").replace(/,\s*,/g, ",").trim();
    }
  }
  return {
    clean: found.length === 0,
    leaked_terms: found,
    sanitized_style_block: sanitized,
  };
}

function compileAdBlueprintCore(opts = {}) {
  const lookbook = LOOKBOOK_STYLE_PRESETS.find((l) => l.id === opts.lookbook_id) || LOOKBOOK_STYLE_PRESETS[0];
  const mode = AD_PLATFORM_MODES.find((m) => m.id === opts.platform_mode_id) || AD_PLATFORM_MODES[0];
  const productName = String(opts.product_name || "ZESTA").trim();
  const shotScale = String(opts.shot_scale || "medium-close").toLowerCase();
  const concept = String(opts.concept || mode.default_concept).trim();
  const activeLevers = Array.isArray(opts.lever_ids) && opts.lever_ids.length
    ? lookbook.levers.filter((lv) => opts.lever_ids.includes(lv.id))
    : [lookbook.levers[0]];

  const rawBlock = String(opts.custom_style_block || lookbook.base_style_block).trim();
  const styleAudit = validateAndSanitizeStyleBlock(rawBlock);
  const leverText = activeLevers.map((l) => l.fragment).join("; ");
  const compiledStyleBlock = leverText
    ? `${styleAudit.sanitized_style_block} ${leverText}.`
    : styleAudit.sanitized_style_block;

  const skus = Array.isArray(opts.skus) && opts.skus.length ? opts.skus : DEFAULT_AD_SKUS;

  // SHA-256 SKU deduplication check
  const seenHashes = new Set();
  const skuRegistry = skus.map((s, idx) => {
    const lines = Array.isArray(s.label_lines)
      ? s.label_lines
      : String(s.label_lines || `${productName}\n${s.variant_name || `Variant ${idx + 1}`}`)
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
    const sig = JSON.stringify({
      product: productName.toLowerCase(),
      variant: String(s.variant_name || "").toLowerCase(),
      lines: lines.map((l) => l.toLowerCase()),
      accent: String(s.accent_hex || "").toLowerCase(),
    });
    const sha256 = crypto.createHash("sha256").update(sig).digest("hex").slice(0, 16);
    const isDuplicate = seenHashes.has(sha256);
    seenHashes.add(sha256);
    return {
      id: s.id || `sku_${idx + 1}`,
      variant_name: String(s.variant_name || `Variant ${idx + 1}`).trim(),
      accent_hex: s.accent_hex || "#22c55e",
      bg_hex: s.bg_hex || "#0a1f14",
      label_lines: lines,
      asset_sha256: sha256,
      duplicate_detected: isDuplicate,
    };
  });

  const primarySku = skuRegistry[0];
  const typographyGuardrail = {
    shot_scale: shotScale,
    status: shotScale === "wide" ? "warning" : "optimal",
    message:
      shotScale === "wide"
        ? "Wide shot detected: small front-label typography degrades in diffusion video models. Switch to close-up/medium-close OR enable planar FFmpeg label lock."
        : "Shot scale optimal (close-up / medium-close): @Image2 Front Label Close-Up Authority preserves crisp verbatim typography.",
  };

  const productSheetPrompt = [
    `Create a professional AI Video Production: Product / Props Sheet for ${productName} (${primarySku.variant_name}).`,
    `Polished 4:5 aspect ratio production reference sheet containing:`,
    `1. PRODUCT OVERVIEW - name, category, materials, dimensions/size`,
    `2. PRODUCT HERO VIEWS - front, back, side, 3/4, and functional/use view`,
    `3. PRODUCT CLOSE-UPS - logo/label, texture/material, key components, packaging details`,
    `4. PACKAGING / CONSTRUCTION - structural views`,
    `DO NOT CHANGE - lock shape, proportions, materials, colors, branding, typography, packaging.`,
    `Clean white/neutral studio background, premium commercial photography, soft controlled lighting.`,
  ].join("\n");

  const labelAuthorityPrompt =
    `@Image2 corresponds to the close-up of the front label for ${productName} (${primarySku.variant_name}). ` +
    `Use @Image2 as the strict typographic authority for exact wording, typeface, weight, color, line breaks and layout. ` +
    `Reading top to bottom verbatim: ${primarySku.label_lines.map((l) => `"${l}"`).join(" / ")}.`;

  const timelineBeats =
    mode.id === "scroll-stopper-9x16"
      ? [
          `0.0s–2.5s: Calm setup establishing hero subject with ${productName} (@Image1 + @Image2).`,
          `2.5s–4.8s [MANDATORY <=5s PATTERN INTERRUPT]: Sudden kinetic disruption enters frame targeting the product pack.`,
          `4.8s–8.0s: Crisp product hero payoff holding exact front-label legibility (@Image2).`,
        ]
      : [
          `0.0s–4.0s [SETUP]: Establish environment and hero holding ${productName} (@Image1 + @Image2).`,
          `4.0s–8.5s [ESCALATION]: High-energy contrast chaos unfolds in background while hero remains locked in.`,
          `8.5s–12.0s [BENEFIT PAYOFF]: Deadpan delivery + clean medium-close hero label read (@Image2).`,
        ];

  const heroAdPrompt =
    `[STYLE BLOCK — ZERO SUBJECT/POSE/CAMERA]: ${compiledStyleBlock}\n\n` +
    `[SUBJECT, ACTION & FRAMING (${mode.aspect} · ${mode.duration_sec}s · ${shotScale})]: ${concept}\n` +
    `[LABEL AUTHORITY]: ${labelAuthorityPrompt}\n` +
    `[TIMELINE BEATS]:\n${timelineBeats.map((b) => `- ${b}`).join("\n")}`;

  const multiplierPrompts = skuRegistry.map((sku) => ({
    sku_id: sku.id,
    variant_name: sku.variant_name,
    asset_sha256: sku.asset_sha256,
    global_style_preset: "NONE (Source Grade Locked)",
    prompt:
      `[AD MULTIPLIER SKU-SWAP — NO GLOBAL PRESET]: Preserve ALL non-product elements (hand, wardrobe, performer, text, environment, lighting, camera moves, timing). ` +
      `Render the held ${productName} pack with the complete pack design and front label artwork from @Image1 and @Image2 (${sku.variant_name}: ${sku.label_lines.map((l) => `"${l}"`).join(" / ")}), ` +
      `inheriting ONLY the source pack's position, motion, deformation, lighting response, and exact millisecond timing from @Video1. Silent render trimmed to exact source duration.`,
  }));

  return {
    product_name: productName,
    lookbook_id: lookbook.id,
    lookbook_name: lookbook.name,
    platform_mode_id: mode.id,
    platform_mode_name: mode.name,
    aspect: mode.aspect,
    duration_sec: mode.duration_sec,
    shot_scale: shotScale,
    style_audit: styleAudit,
    active_levers: activeLevers,
    compiled_style_block: compiledStyleBlock,
    typography_guardrail: typographyGuardrail,
    skus: skuRegistry,
    timeline_beats: timelineBeats,
    prompts: {
      product_sheet_4x5: productSheetPrompt,
      label_authority_closeup: labelAuthorityPrompt,
      hero_ad_master: heroAdPrompt,
      multiplier_swaps: multiplierPrompts,
    },
  };
}

async function render4x5ProductSheetPng(outPath, { productName, primarySku, lookbookName }) {
  const fontOpt = resolveDrawtextFontOption();
  await runFfmpegAsync(
    [
      "-y",
      "-f", "lavfi",
      "-i", "color=c=#f3f4f6:s=960x1200:d=0.1",
      "-vf",
      [
        `drawbox=x=28:y=24:w=904:h=84:color=#111827@1:t=fill`,
        `drawtext=${fontOpt}text='${escapeDrawtext(`${productName.toUpperCase()} · 4:5 PRODUCT / PROPS SHEET (@Image1)`)}':x=48:y=42:fontsize=22:fontcolor=white`,
        `drawtext=${fontOpt}text='${escapeDrawtext(`VARIANT: ${primarySku.variant_name} · DO NOT CHANGE GEOMETRY OR BRANDING`)}':x=48:y=76:fontsize=14:fontcolor=${primarySku.accent_hex}`,
        // 4 Hero Views Grid
        `drawbox=x=28:y=130:w=440:h=340:color=#ffffff@1:t=fill`,
        `drawbox=x=492:y=130:w=440:h=340:color=#ffffff@1:t=fill`,
        `drawbox=x=28:y=494:w=440:h=340:color=#ffffff@1:t=fill`,
        `drawbox=x=492:y=494:w=440:h=340:color=#ffffff@1:t=fill`,
        // Stylized Pack silhouettes inside each view
        `drawbox=x=168:y=186:w=160:h=224:color=${primarySku.bg_hex}@1:t=fill`,
        `drawbox=x=168:y=186:w=160:h=16:color=${primarySku.accent_hex}@1:t=fill`,
        `drawbox=x=632:y=186:w=160:h=224:color=#1e293b@1:t=fill`,
        `drawbox=x=208:y=550:w=80:h=224:color=${primarySku.bg_hex}@1:t=fill`,
        `drawbox=x=612:y=550:w=192:h=224:color=${primarySku.bg_hex}@1:t=fill`,
        `drawbox=x=612:y=550:w=192:h=18:color=${primarySku.accent_hex}@1:t=fill`,
        `drawtext=${fontOpt}text='1. FRONT HERO VIEW':x=48:y=438:fontsize=15:fontcolor=#334155`,
        `drawtext=${fontOpt}text='2. BACK PACKAGING VIEW':x=512:y=438:fontsize=15:fontcolor=#334155`,
        `drawtext=${fontOpt}text='3. SIDE PROFILE DEPTH':x=48:y=802:fontsize=15:fontcolor=#334155`,
        `drawtext=${fontOpt}text='4. 3/4 HERO PERSPECTIVE':x=512:y=802:fontsize=15:fontcolor=#334155`,
        // Overview + Spec Footer
        `drawbox=x=28:y=858:w=904:h=310:color=#111827@1:t=fill`,
        `drawbox=x=28:y=858:w=904:h=5:color=${primarySku.accent_hex}@1:t=fill`,
        `drawtext=${fontOpt}text='${escapeDrawtext(`LOCKED PRODUCTION SPECIFICATION (SHA-256: ${primarySku.asset_sha256})`)}':x=50:y=886:fontsize=18:fontcolor=${primarySku.accent_hex}`,
        `drawtext=${fontOpt}text='${escapeDrawtext(`STYLE LOOKBOOK: ${lookbookName} (ZERO-SUBJECT STYLE BLOCK)`)}':x=50:y=926:fontsize=16:fontcolor=white`,
        `drawtext=${fontOpt}text='${escapeDrawtext(`FRONT LABEL LINES: ${primarySku.label_lines.join("  |  ")}`)}':x=50:y=966:fontsize=15:fontcolor=#cbd5e1`,
        `drawtext=${fontOpt}text='FRAYMUS v5.8.0 · MULTI-REF GROUNDING (@Image1 Geometry + @Image2 Label Authority)':x=50:y=1124:fontsize=14:fontcolor=#94a3b8`,
      ].join(","),
      "-frames:v", "1",
      outPath,
    ],
    { timeoutMs: 25_000, label: "ad-product-sheet" }
  );
}

async function renderLabelAuthorityPng(outPath, { productName, sku }) {
  const fontOpt = resolveDrawtextFontOption();
  const lines = sku.label_lines || [productName, sku.variant_name];
  const lineDrawtexts = lines.slice(0, 4).map((line, i) => {
    const fsSize = i === 0 ? 74 : i === 1 ? 36 : 26;
    const yPos = i === 0 ? 270 : 370 + (i - 1) * 68;
    const color = i === 0 ? "white" : i === 1 ? sku.accent_hex : "#e2e8f0";
    return `drawtext=${fontOpt}text='${escapeDrawtext(line)}':x=(w-text_w)/2:y=${yPos}:fontsize=${fsSize}:fontcolor=${color}`;
  });
  await runFfmpegAsync(
    [
      "-y",
      "-f", "lavfi",
      "-i", `color=c=${sku.bg_hex}:s=1024x1024:d=0.1`,
      "-vf",
      [
        `drawbox=x=48:y=48:w=928:h=928:color=#090d16@0.72:t=fill`,
        `drawbox=x=48:y=48:w=928:h=10:color=${sku.accent_hex}@1:t=fill`,
        `drawbox=x=48:y=966:w=928:h=10:color=${sku.accent_hex}@1:t=fill`,
        `drawtext=${fontOpt}text='@Image2 · FRONT LABEL TYPOGRAPHY AUTHORITY':x=82:y=86:fontsize=20:fontcolor=${sku.accent_hex}`,
        `drawtext=${fontOpt}text='${escapeDrawtext(`SHA-256: ${sku.asset_sha256}`)}':x=730:y=88:fontsize=16:fontcolor=#94a3b8`,
        ...lineDrawtexts,
        `drawtext=${fontOpt}text='${escapeDrawtext(`SKU VARIANT: ${sku.variant_name} · VERBATIM LINE-BREAK LOCK`)}':x=82:y=918:fontsize=18:fontcolor=#cbd5e1`,
      ].join(","),
      "-frames:v", "1",
      outPath,
    ],
    { timeoutMs: 25_000, label: "ad-label-authority" }
  );
}

const INTAKE_OPTIONS = {
  genders: ["Woman", "Man", "Non-binary"],
  ages: ["Early 20s", "Late 20s", "Early 30s", "Late 30s", "40+"],
  ethnicities: [
    "Latin American",
    "Northern European",
    "West African",
    "East Asian",
    "South Asian",
    "Middle Eastern",
    "Southern European",
    "Mixed",
  ],
  hairs: [
    "Dark brown wavy",
    "Black straight",
    "Dark brown curly",
    "Light brown",
    "Blonde",
    "Red",
  ],
  unique_traits: ["Freckles", "Healing blemish", "Subtle scar", "Beauty mark", "Gap teeth", "None"],
  locations: ["Bedroom", "Bathroom", "Café", "Gym", "City street", "Kitchen", "Car interior"],
  moods: ["Candid", "Relaxed", "Confident", "Playful", "Laughing", "Serious"],
  wardrobes: ["White tank top", "Oversized hoodie", "Casual t-shirt", "Gym wear", "Smart casual"],
  accessories: ["Delicate necklace", "Small hoop earrings", "Sunglasses", "Watch", "Rings", "None"],
};

const AMBIENCE_PRESETS = [
  { id: "cafe", name: "Warm Café Murmur", description: "Soft indoor coffee-shop room tone with low-frequency warmth" },
  { id: "car-interior", name: "Car Cabin Idle", description: "Subtle low-end cabin rumble and muffled road ambience" },
  { id: "city-street", name: "City Street Breeze", description: "Distant urban air and light outdoor stereo texture" },
  { id: "quiet-bedroom", name: "Quiet Bedroom Morning", description: "Intimate natural room floor eliminating sterile digital silence" },
  { id: "studio-room-tone", name: "Podcast Room Floor", description: "Clean acoustic studio floor matched to close-mic dialogue" },
];

const LOCKED_VOICE_PROFILES = [
  { id: "en-US-JennyNeural", name: "Jessica-Style · Warm Candid Female (US)", gender: "female" },
  { id: "en-US-AriaNeural", name: "Aria · Playful UGC Creator Female (US)", gender: "female" },
  { id: "en-US-AndrewMultilingualNeural", name: "Andrew · Conversational Creator Male (US)", gender: "male" },
  { id: "en-US-GuyNeural", name: "Guy · Direct Studio Host Male (US)", gender: "male" },
  { id: "en-GB-SoniaNeural", name: "Sonia · Documentary Narrator Female (UK)", gender: "female" },
];

const ANTI_PLASTIC_NEGATIVE_PROMPT =
  "plastic skin, waxy skin, airbrushed skin, poreless skin, glass skin, beauty filter, skin smoothing, perfect symmetry, shallow depth of field, glossy eyes, dead eyes, over-sharpened iris, frozen expression, posed expression, symmetrical smile, 3D render, CGI, digital painting, studio lighting, professional retouching, heavy makeup, extra fingers, anatomy normalization, dataset-average face, oversaturated, uniform freckle pattern, painted-on freckles, freckles too clean, freckles too defined";

/**
 * Enforces Anti-AI Vocabulary Guardrails (Hdna2qPMlvQ):
 * Rewrites glossy/synthetic trigger words (e.g. "freckles" -> "melanin clustering with irregular sizing and depth").

 */
function compileRealismJsonSpecCore({
  gender = "Woman",
  age = "Early 20s",
  ethnicity = "Latin American",
  hair = "Dark brown wavy",
  unique_trait = "Freckles",
  location = "Bedroom",
  mood = "Candid",
  wardrobe = "White tank top",
  accessories = "Delicate necklace",
  product_name = "CeraVe Hydrating Cleanser",
  spoken_line = "Wait—nobody told me running this 100% locally could look this real.",
  voice_prompt = "American accent, medium-light pitch, soft and playful, voice lifts slightly at the end, light teasing energy, no background music",
} = {}) {
  const traitRewritten = applyAntiAiVocabularyRules(
    unique_trait && unique_trait !== "None"
      ? `${unique_trait} across cheeks and nose bridge`
      : "natural micro skin tone variation"
  );

  const skin6Anchors =
    `unretouched human skin featuring all 6 imperfection anchors: visible nose and cheek pores, natural T-zone sebum sheen, fine sunlit peach fuzz along jawline, faint natural redness around nostrils, one tiny healing blemish mark, and ${traitRewritten.text}`;

  const eyesTier =
    "natural left/right eye asymmetry, subtle warm iris flecks, elongated natural window catchlight, slightly clumped natural lashes, realistic eyelid fold weight";
  const hairTier =
    `${hair} hair with fine flyaways at temples, slight top-layer frizz, organic off-center part, and visible baby hairs catching the key light`;
  const expressionTier =
    `${mood.toLowerCase()} mid-moment expression caught glancing up naturally, asymmetric mouth lift, relaxed jaw, genuine eye crinkles`;
  const lightingTier =
    "single-source natural morning window light from camera-right creating warm highlight roll-off on right cheek, soft unlit shadow falloff on left side, subtle rim light across temple peach fuzz";
  const background3Layer = getBackground3Layer(location);
  const productDetail = product_name
    ? `holding ${product_name} casually at mid-chest in a relaxed natural finger grip with readable label typography and realistic plastic/matte specular reflection`
    : "hands resting naturally near collarbone in candid selfie posture";

  const positivePromptRaw = [
    `Candid phone-selfie documentary UGC portrait of a ${age.toLowerCase()} ${ethnicity} ${gender.toLowerCase()} wearing a ${wardrobe.toLowerCase()}${accessories && accessories !== "None" ? ` and ${accessories.toLowerCase()}` : ""}.`,
    `SKIN: ${skin6Anchors}.`,
    `EYES: ${eyesTier}.`,
    `HAIR: ${hairTier}.`,
    `EXPRESSION: ${expressionTier}.`,
    `PRODUCT: ${productDetail}.`,
    `LIGHTING: ${lightingTier}.`,
    `BACKGROUND: ${background3Layer}.`,
    `Captured on 24mm smartphone front camera, natural wide-angle perspective, unfiltered indoor sensor grain, zero beauty filter.`,
  ].join(" ");

  const rewritten = applyAntiAiVocabularyRules(positivePromptRaw);

  const jsonSpec = {
    schema: "FRAYMUS-UGC-REALISM/1",
    intake: { gender, age, ethnicity, hair, unique_trait, location, mood, wardrobe, accessories, product_name },
    anti_ai_rewrites: [...traitRewritten.replacements, ...rewritten.replacements].filter(
      (v, i, arr) => arr.findIndex((x) => x.from === v.from) === i
    ),
    prompt_tiers: {
      skin_6_anchors: skin6Anchors,
      eyes: eyesTier,
      hair: hairTier,
      expression: expressionTier,
      lighting: lightingTier,
      background_3_layer: background3Layer,
      product_micro_detail: productDetail,
    },
    positive_prompt: rewritten.text,
    negative_prompt: ANTI_PLASTIC_NEGATIVE_PROMPT,
    settings: {
      resolution: "1080x1920",
      aspect_ratio: "9:16",
      style: "phone-selfie, documentary realism, candid UGC",
      lighting: lightingTier,
      camera: {
        lens: "24mm equivalent, smartphone front camera",
        angle: "slight high-angle arm-extended selfie at eye level",
        framing: "medium close-up, face to mid-chest, product visible in hand",
        depth_of_field: "phone-natural — background soft but clearly identifiable",
        focus: "face sharp, product label readable, lived-in background present",
      },
      image_quality_simulation: {
        sharpness: "tack sharp face and product, subtle optical edge softness",
        noise: "minor unfiltered indoor smartphone sensor grain",
        compression_artifacts: true,
        dynamic_range: "phone-native limited dynamic range with mild window-side highlight roll-off",
        white_balance: "slightly warm indoor morning cast",
        lens_imperfections: ["minor 24mm wide-angle barrel distortion", "subtle corner vignetting"],
      },
    },
    video_prompts: {
      a_roll_i2v_shortcut: [
        "Handheld front-facing smartphone camera.",
        `The ${age.toLowerCase()} ${ethnicity} ${gender.toLowerCase()} from the reference image glances up naturally${product_name ? ` holding ${product_name}` : ""} and says warmly: "${spoken_line}" Then gives a relaxed natural blink and slight head nod.`,
        `AUDIO: ${voice_prompt}.`,
      ].join(" "),
      b_roll_silent_start_end: [
        "Handheld candid camera.",
        `The ${gender.toLowerCase()} looks down briefly at ${product_name || "their phone"} before turning naturally toward the lens with subtle shoulder motion.`,
        "Quiet, authentic candid moment. No dialogue, no background music.",
      ].join(" "),
    },
  };

  return jsonSpec;
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function compileAdBlueprint(opts: unknown): unknown {
  return compileAdBlueprintCore((opts && typeof opts === "object" ? opts : {}) as any);
}
export function sanitizeStyleBlock(opts: unknown): unknown {
  return validateAndSanitizeStyleBlock(String(typeof opts === "string" ? opts : (opts as any)?.style_block ?? (opts as any)?.text ?? ""));
}
export function compileRealismSpec(opts: unknown): unknown {
  return compileRealismJsonSpecCore((opts && typeof opts === "object" ? opts : {}) as any);
}
