// ————————————————————————————————————————————————————————————————
// productionpresets.ts — the feel layer's data tables, extracted
// VERBATIM from the fraymus production line: the anti-plastic
// broadcast finish filters (35mm halation, broadcast softness,
// vice sunset hdr, neo-noir anamorphic — the ffmpeg grammars that
// kill the ai sheen), the style dna presets with drawing treatments,
// palette lighting and camera grammars and exclusion vocabularies,
// the empire campaign presets, loudness and ducking profiles, twin
// style presets, reframe modes, switcher layouts and default cues,
// distribution platforms. data-as-truth: the accumulated production
// craft of the original system, as lookup arithmetic.
// ————————————————————————————————————————————————————————————————

const BROADCAST_FINISH_FILTERS = [
  {
    id: "none",
    name: "Clean Digital (No Finish)",
    ffmpeg: "",
    summary: "Direct crisp digital pass-through without film softness or grain.",
  },
  {
    id: "35mm-kodak-halation",
    name: "35mm Kodak Halation & Grain",
    ffmpeg: "eq=contrast=1.06:saturation=1.07:gamma_r=1.03,unsharp=3:3:-0.32:3:3:0.0,noise=alls=6:allf=t+u,vignette=PI/6",
    summary: "Subtle optical softness, warm Kodak halation tint, and organic 35mm fine grain to kill plastic AI sheen.",
  },
  {
    id: "90s-broadcast-cartoon",
    name: "90s Broadcast Sitcom Finish",
    ffmpeg: "eq=contrast=1.03:saturation=1.08:brightness=0.01,unsharp=5:5:-0.42:5:5:0.0,noise=alls=4:allf=t+u",
    summary: "Intentional broadcast softness, gentle contrast, and subtle low-luminance grain (Dan Kieft Cartoon Show finish).",
  },
  {
    id: "gta-sunset-hdr",
    name: "Vice Sunset HDR Trailer Grade",
    ffmpeg: "eq=contrast=1.10:saturation=1.18:gamma_r=1.06:gamma_b=0.96,noise=alls=4:allf=t+u,vignette=PI/5.5",
    summary: "Golden-hour sunset warmth, saturated neon reflections, and punchy theatrical trailer contrast.",
  },
  {
    id: "neo-noir-anamorphic",
    name: "Neo-Noir Anamorphic Film",
    ffmpeg: "eq=contrast=1.12:saturation=1.06:gamma_b=1.04,unsharp=3:3:-0.25:3:3:0.0,noise=alls=7:allf=t+u,vignette=PI/5",
    summary: "Deep cyan shadows, moody highlights, and gritty 35mm night texture.",
  },
];;

const STYLE_DNA_PRESETS = [
  {
    id: "broadcast-2d-sitcom",
    name: "2D Broadcast Animated Sitcom",
    checkpoint: "animagine-xl-4.0-opt.safetensors",
    finish_id: "90s-broadcast-cartoon",
    drawing_treatment:
      "masterpiece, best quality, anime screencap, single continuous 2D animated television comedy scene, bold clean ink outlines, flat cel-shaded colors, expressive animated face, hand-painted cozy interior background",
    palette_lighting:
      "warm inviting amber lamp lighting, rich cozy room palette, crisp foreground-to-background separation",
    camera_grammar:
      "eye-level 16:9 widescreen television show frame, medium shot of one main scene",
    exclusions:
      "character sheet, reference sheet, multiple views, turnaround, grid, collage, sprites, outfit catalog, comic panels, split screen, 4koma, realistic 3d, photographic skin, text, watermark, speech bubbles, lowres, worst quality",
  },
  {
    id: "vice-sunset-gta",
    name: "Vice Sunset Action Trailer",
    checkpoint: "sd_xl_base_1.0.safetensors",
    finish_id: "gta-sunset-hdr",
    drawing_treatment:
      "Hyper-detailed next-gen open-world action cinematic keyframe, stylized photorealism with dramatic silhouette clarity, glossy automotive reflections and realistic fabrics",
    palette_lighting:
      "Tropical golden-hour sunset sky melting from warm amber into violet-magenta dusk, neon cyan reflections on coastal asphalt and chrome",
    camera_grammar:
      "Dynamic low-angle hero tracking shots, sweeping helicopter aerials, rapid beat-synced montage cuts",
    exclusions:
      "no dull flat grey lighting, no cartoon outlines, no UI HUD overlays, no text, no watermark",
  },
  {
    id: "90s-hand-painted-anime",
    name: "90s Hand-Painted OVA Anime",
    checkpoint: "animagine-xl-4.0-opt.safetensors",
    finish_id: "35mm-kodak-halation",
    drawing_treatment:
      "Classic 1990s hand-inked cel anime film still, crisp expressive character linework, detailed gouache architectural backgrounds, subtle celluloid glow",
    palette_lighting:
      "Deep twilight indigo shadows balanced against warm tungsten interior lamps and glowing CRT cyan screens",
    camera_grammar:
      "Dramatic 35mm anime film framing, expressive close-ups, slow atmospheric camera pushes",
    exclusions:
      "no 3D CGI plastic sheen, no modern generic airbrushed look, no text, no subtitles, no watermark",
  },
  {
    id: "pixar-craft-3d",
    name: "Stylized 3D Feature Animation",
    checkpoint: "sd_xl_base_1.0.safetensors",
    finish_id: "35mm-kodak-halation",
    drawing_treatment:
      "High-craft stylized 3D animated cinema film still, tactile cloth and brushed metal shaders, soft subsurface skin scattering, charming expressive character proportions",
    palette_lighting:
      "Warm storybook key light with crisp cool rim bounce and floating atmospheric dust motes",
    camera_grammar:
      "50mm cinematic animated feature depth-of-field, clean 3-point staging, expressive character acting",
    exclusions:
      "no uncanny valley realism, no flat clay viewport blocks, no text, no watermark",
  },
  {
    id: "a24-35mm-doc",
    name: "A24 35mm Live-Action Cinema",
    checkpoint: "sd_xl_base_1.0.safetensors",
    finish_id: "35mm-kodak-halation",
    drawing_treatment:
      "Authentic live-action 35mm cinema still, real human skin pores, matte tailored fabrics, genuine tungsten practical lamps, natural imperfect lens character",
    palette_lighting:
      "Rich dark walnut shadows, warm practical tungsten key light, subtle cool window fill, Kodak Portra 400 tonal roll-off",
    camera_grammar:
      "Handheld eye-level documentary framing, 35mm wide masters cut into intimate 85mm close-ups",
    exclusions:
      "no plastic AI skin, no oversaturated HDR, no cartoon style, no CGI sheen, no text, no watermark",
  },
];;

const EMPIRE_CAMPAIGN_PRESETS = [
  {
    id: "rtx-multi-studio-launch",
    name: "Sovereign RTX Multi-Studio Showcase Launch",
    description:
      "Auto-stitches your top local RTX renders (Sitcom + Game Trailer + Music Video), extracts 9:16 Viral Shorts, dubs into 3 global languages, generates 3 High-CTR Thumbnails, and publishes a verified Multilingual Premiere Portal.",
    default_title: "FRAYMUS Sovereign RTX Studio Launch",
    channel_name: "FRAYMUS Sovereign Studio",
    client_name: "Global Premiere Audience",
    source_mode: "auto-stitch",
    resolution: "1080p",
    transition: "crossfade",
    finish_grade: "de-ai-cinema-lut",
    clip_count: 2,
    reframe_mode: "blurred-pillars",
    target_languages: ["es", "fr", "ja"],
    campaign_script:
      "Stop paying monthly cloud bills to rent your own creative studio. With FRAYMUS running locally on your RTX GPU, you stitch multi-studio cinema, cut viral ninety-sixteen shorts, dub into seven languages, and publish Ed25519 verified premieres in one click.",
  },
  {
    id: "global-commercial-drop",
    name: "Global Commercial & Brand Launch Drop",
    description:
      "Packages a commercial master with full-bleed 9:16 center-crop scroll-stoppers, European + LATAM auto-dubbing, high-CTR A/B thumbnails, and a client-ready Screening Room.",
    default_title: "ZESTA Sovereign Global Ad Launch",
    channel_name: "ZESTA Creative Lab",
    client_name: "ZESTA Brand Team",
    source_mode: "existing-video",
    resolution: "1080p",
    transition: "hard-cut",
    finish_grade: "de-ai-cinema-lut",
    clip_count: 2,
    reframe_mode: "center-crop",
    target_languages: ["es", "fr", "de"],
    campaign_script:
      "Crafted in cold-pressed citrus and filmed entirely on local GPU hardware. Zero cloud subscriptions, zero studio overhead, and broadcast-grade color and sound delivered globally in seconds.",
  },
  {
    id: "animated-series-premiere",
    name: "Animated Series Global Premiere Pack",
    description:
      "Launches a 5-Skill Cartoon Show Bible episode globally with 9:16 teaser shorts, Spanish & Japanese dubs, animated CTR thumbnails, and an Ed25519-sealed screening room.",
    default_title: "Cold Storage — Episode 1 Global Premiere",
    channel_name: "Cold Storage Animated",
    client_name: "Cold Storage Distribution",
    source_mode: "existing-video",
    resolution: "1080p",
    transition: "dip-black",
    finish_grade: "tv-broadcast-finish",
    clip_count: 2,
    reframe_mode: "blurred-pillars",
    target_languages: ["es", "ja"],
    campaign_script:
      "Where is the 2010 laptop from that cardboard box? Check behind the toaster, or maybe it is busy turning twenty-dollar bills into slightly warmer cardboard right inside our suburban attic.",
  },
];;

const LOUDNESS_PRESETS = [
  { id: "youtube-14lufs", name: "YouTube / Reels (-14 LUFS)", target_lufs: -14, tp: -1.5, lra: 9 },
  { id: "podcast-16lufs", name: "Podcast / Apple (-16 LUFS)", target_lufs: -16, tp: -1.5, lra: 8 },
  { id: "broadcast-23lufs", name: "EBU R128 TV Broadcast (-23 LUFS)", target_lufs: -23, tp: -1.5, lra: 7 },
  { id: "trailer-10lufs", name: "Punchy Launch Trailer (-10 LUFS)", target_lufs: -10, tp: -1.0, lra: 10 },
];;

const DUCKING_PROFILES = [
  { id: "light", name: "Light Duck (-4 dB)", threshold: 0.08, ratio: 3, attack: 35, release: 260 },
  { id: "broadcast", name: "Broadcast Duck (-9 dB)", threshold: 0.04, ratio: 6, attack: 20, release: 320 },
  { id: "cinema", name: "Heavy Cinema Duck (-14 dB)", threshold: 0.02, ratio: 10, attack: 12, release: 420 },
];;

const TWIN_STYLE_PRESETS = [
  {
    id: "executive-studio",
    name: "Executive Studio Keylight",
    checkpoint: "sd_xl_base_1.0.safetensors",
    denoise: 0.34,
    prompt:
      "photorealistic luxury broadcast studio portrait of the exact same man, preserving his exact face, hat, glasses, beard and expression, warm tungsten key light, subtle cyan edge rim light, shallow depth of field dark modern broadcast studio backdrop, 85mm cinema lens, sharp focus",
    description: "Preserves ~95% of your real face while upgrading lighting & dark studio backdrop.",
  },
  {
    id: "cyber-host",
    name: "Cyberpunk Broadcast Host",
    checkpoint: "sd_xl_base_1.0.safetensors",
    denoise: 0.44,
    prompt:
      "cinematic neo-noir cyberpunk broadcast host portrait of the exact same man, keeping his real face, signature fedora hat, glasses and beard, crisp neon cyan and warm amber studio rim lighting, sleek dark futuristic control room bokeh, ultra detailed 35mm cinema still",
    description: "Converts your real face into a neon cyan/amber FRAYMUS Studio host.",
  },
  {
    id: "anime-twin",
    name: "Editorial Anime Twin (Animagine XL)",
    checkpoint: "animagine-xl-4.0-opt.safetensors",
    denoise: 0.50,
    prompt:
      "masterpiece, best quality, editorial cinematic anime portrait of the exact same bearded man wearing his fedora hat and glasses, clean cel shading, expressive warm eyes, glowing studio rim light, Makoto Shinkai cinematic color grade, dark modern studio bokeh",
    description: "Transforms your real face into a crisp Animagine XL 4.0 anime digital twin.",
  },
  {
    id: "3d-character",
    name: "Stylized 3D Broadcast Twin",
    checkpoint: "sd_xl_base_1.0.safetensors",
    denoise: 0.46,
    prompt:
      "stylized high-craft 3D animated cinema character portrait of the exact same man, preserving his exact facial structure, fedora hat, eyewear and salt-and-pepper beard, warm subsurface skin scattering, soft rim lighting, clean studio portrait, Pixar and Unreal Engine 5 cinematic render",
    description: "Converts your real face into a stylized 3D animated character twin.",
  },
];;

const REFRAME_MODES = [
  {
    id: "blurred-pillars",
    label: "Cinema-Safe Blurred Pillars (9:16)",
    description: "Preserves 100% of widescreen framing + Digital Twin PiP over a cinematic Gaussian-blurred vertical backdrop.",
  },
  {
    id: "center-crop",
    label: "Smart Center-Crop (9:16)",
    description: "Full-bleed edge-to-edge 9:16 vertical fill for high-impact TikTok, Reels, and YouTube Shorts.",
  },
];;

const SWITCHER_LAYOUTS = [
  {
    id: "program-full",
    name: "Full Program (CAM A)",
    badge: "FULL",
    summary: "Full-bleed 1280x720 broadcast feed of the active Program camera.",
  },
  {
    id: "host-pip",
    name: "Host PiP Inset (CAM A + CAM B)",
    badge: "PiP",
    summary: "Main stage program feed with Camera B framed in a glowing lower-right broadcast PiP box.",
  },
  {
    id: "side-by-side",
    name: "50/50 Dual Split Screen (CAM A | CAM B)",
    badge: "SPLIT",
    summary: "Side-by-side broadcast split comparing Camera A (left) and Camera B (right) with center divider.",
  },
  {
    id: "quad-multiview",
    name: "2x2 Control-Room Quad (ALL 4 CAMS)",
    badge: "QUAD",
    summary: "All 4 camera feeds live simultaneously in a 2x2 television broadcast multiview grid.",
  },
  {
    id: "over-shoulder-box",
    name: "Keynote OTS Graphic Box (CAM A + CAM B)",
    badge: "OTS",
    summary: "Main host/scene feed paired with an upper-right broadcast news/keynote Over-the-Shoulder inset box.",
  },
];;

const DEFAULT_SWITCHER_CUES = [
  { id: "cue_1", layout: "program-full", cam_a: 1, cam_b: 2, duration_sec: 3, label: "Opening Hero Full Shot" },
  { id: "cue_2", layout: "host-pip", cam_a: 1, cam_b: 2, duration_sec: 3, label: "Host Commentary PiP" },
  { id: "cue_3", layout: "side-by-side", cam_a: 1, cam_b: 3, duration_sec: 3, label: "Dual-Angle Split Comparison" },
  { id: "cue_4", layout: "quad-multiview", cam_a: 1, cam_b: 2, duration_sec: 3, label: "All-Camera Studio Multiview" },
];;

const DISTRIBUTION_PLATFORMS = [
  { id: "youtube", name: "YouTube 16:9 Master", max_chars: 5000, format: "16:9 MP4 + Chapters + 1280x720 Thumb" },
  { id: "shorts_reels", name: "Shorts / TikTok / Reels", max_chars: 2200, format: "9:16 Vertical MP4 + Hook Banner" },
  { id: "x_thread", name: "X / Twitter Launch Thread", max_chars: 280, format: "3-Part Thread + Premiere Link" },
  { id: "linkedin", name: "LinkedIn Executive Post", max_chars: 3000, format: "B2B Authority Post + Ed25519 Proof" },
  { id: "client_dispatch", name: "Client Premiere Handoff", max_chars: 4000, format: "HTML Email + Screening Room Link" },
];;


// ———————————————————————————— the lattice surfaces ————————————————————————————
const TABLES: Record<string, unknown> = {
  "finish-filters": BROADCAST_FINISH_FILTERS,
  "style-dna": STYLE_DNA_PRESETS,
  "empire-campaigns": EMPIRE_CAMPAIGN_PRESETS,
  "loudness": LOUDNESS_PRESETS,
  "ducking": DUCKING_PROFILES,
  "twin-styles": TWIN_STYLE_PRESETS,
  "reframe-modes": REFRAME_MODES,
  "switcher-layouts": SWITCHER_LAYOUTS,
  "switcher-cues": DEFAULT_SWITCHER_CUES,
  "distribution-platforms": DISTRIBUTION_PLATFORMS,
};
export function presetTable(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const name = String(o?.table ?? (typeof opts === "string" ? opts : ""));
  const table = TABLES[name];
  if (!table) return { ok: false, error: `unknown table '${name}' — have: ${Object.keys(TABLES).join(", ")}` };
  return { ok: true, entries: table, count: (table as any[]).length };
}
export function presetLookup(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const table = TABLES[String(o?.table ?? "")] as any[];
  if (!table) return { ok: false, error: "unknown table" };
  const entry = table.find((e: any) => e.id === o?.id);
  return entry ? { ok: true, entry } : { ok: false, error: `no entry '${o?.id}'` };
}
export function presetComposeStyle(opts: unknown): unknown {
  // the deterministic half of synthesizeStyleDnaCore: base preset composition,
  // inspiration tailoring. no invented ids, no clocks — the lattice composes,
  // the caller names.
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const base = STYLE_DNA_PRESETS.find((p: any) => p.id === (o?.base_preset_id ?? "broadcast-2d-sitcom")) ?? STYLE_DNA_PRESETS[0];
  return {
    ok: true,
    style: {
      name: String(o?.name ?? "Custom Show Style").trim(),
      custom: true,
      checkpoint: (base as any).checkpoint,
      finish_id: String(o?.finish_id ?? "") || (base as any).finish_id,
      drawing_treatment: `${(base as any).drawing_treatment}; tailored for: ${String(o?.inspiration_notes ?? "").trim()}`,
      palette_lighting: (base as any).palette_lighting,
      camera_grammar: (base as any).camera_grammar,
      exclusions: (base as any).exclusions,
    },
  };
}
