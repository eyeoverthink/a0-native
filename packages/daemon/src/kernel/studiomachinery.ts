// ————————————————————————————————————————————————————————————————
// studiomachinery.ts — the studio production machinery, extracted
// VERBATIM from fraymus media/studioProjects.js, nleTimelineStitcher.js,
// showCartridges.js, and videoProducer.js. the geometry tables —
// output/sdxl/wan/ken-burns dimensions per aspect — the cinema look
// presets as palette+suffix data, the beat-splitting arithmetic
// (3-8 beats clamped, remainder-first distribution), the nle
// transition/finish-grade tables, the show cartridge specifications,
// and the ebur128 summary parsing. data and arithmetic, no IO.
// ————————————————————————————————————————————————————————————————

const ASPECT_GEOMETRY = {
  "9:16": {
    outW: 720,
    outH: 1280,
    sdxlW: 768,
    sdxlH: 1344,
    wanW: 480,
    wanH: 832,
    kbScaleW: 1440,
    kbScaleH: 2560,
    label: "9:16 Vertical (Reels / TikTok / Shorts)",
  },
  "16:9": {
    outW: 1280,
    outH: 720,
    sdxlW: 1344,
    sdxlH: 768,
    wanW: 832,
    wanH: 480,
    kbScaleW: 2560,
    kbScaleH: 1440,
    label: "16:9 Widescreen (YouTube / Cinema)",
  },
  "1:1": {
    outW: 960,
    outH: 960,
    sdxlW: 1024,
    sdxlH: 1024,
    wanW: 640,
    wanH: 640,
    kbScaleW: 1920,
    kbScaleH: 1920,
    label: "1:1 Square (LinkedIn / Feed)",
  },
};

const CINEMA_LOOK_PRESETS = [
  {
    id: "a24-warm-35mm",
    name: "A24 Warm Tungsten 35mm",
    checkpoint: "sd_xl_base_1.0.safetensors",
    palette: ["#24140d", "#d97706", "#f59e0b"],
    style_suffix:
      "35mm anamorphic cinema still, warm tungsten practical desk light, Kodak Portra 400 film grain, shallow depth of field, rich dark shadows, ultra detailed photorealistic photography, no text, no watermark",
    negative_prompt:
      "text, watermark, logo, blurry, cartoon, plastic skin, flat lighting, low quality, deformed hands, ugly",
    ffmpeg_grade: "eq=contrast=1.05:saturation=1.09:gamma_r=1.03,vignette=PI/6",
    music_tags:
      "warm cinematic indie documentary underscore, analog felt piano and warm synth pads, subtle deep pulse, emotional and crisp, instrumental, no vocals",
    default_caption_style: "gold-karaoke",
  },
  {
    id: "neon-rain-anamorphic",
    name: "Neon Rain Anamorphic",
    checkpoint: "sd_xl_base_1.0.safetensors",
    palette: ["#090d1f", "#6366f1", "#f59e0b"],
    style_suffix:
      "cinematic cyberpunk neo-noir anamorphic film still, rain-slicked reflections, warm amber key light against deep indigo neon bokeh, atmospheric mist, 35mm cinema lens, photorealistic, no text, no watermark",
    negative_prompt:
      "text, watermark, logo, daytime flat sun, cartoon, blurry, noisy artifacts, deformed, low quality",
    ffmpeg_grade: "eq=contrast=1.08:saturation=1.14,vignette=PI/5.5",
    music_tags:
      "sleek nocturnal electronic synthwave underscore, lush atmospheric pads, crisp rhythmic sub bass, modern sci-fi cinema, instrumental, no vocals",
    default_caption_style: "bold-box",
  },
  {
    id: "editorial-anime",
    name: "Editorial Anime Cinema (Animagine XL 4.0)",
    checkpoint: "animagine-xl-4.0-opt.safetensors",
    palette: ["#1e1b4b", "#ec4899", "#fbbf24"],
    style_suffix:
      "masterpiece, best quality, cinematic anime film still, Makoto Shinkai golden hour volumetric lighting, ultra detailed architectural background, expressive framing, clean cel shading, dramatic depth of field, no text, no watermark",
    negative_prompt:
      "lowres, bad anatomy, bad hands, text, error, missing fingers, cropped, worst quality, low quality, watermark, signature, blurry",
    ffmpeg_grade: "eq=contrast=1.06:saturation=1.16,vignette=PI/7",
    music_tags:
      "uplifting cinematic anime orchestral electronic score, sparkling piano arpeggios, warm strings, crisp modern drums, inspiring, instrumental, no vocals",
    default_caption_style: "gold-karaoke",
  },
  {
    id: "luxury-product-macro",
    name: "Luxury Product Macro",
    checkpoint: "sd_xl_base_1.0.safetensors",
    palette: ["#111827", "#374151", "#fbbf24"],
    style_suffix:
      "ultra luxury commercial studio product photography, dramatic chiaroscuro rim lighting on matte obsidian and brushed metal, warm golden specular highlights, 100mm macro cinema lens, razor sharp focus, dark minimalist set, no text, no watermark",
    negative_prompt:
      "text, logo, watermark, cluttered background, flat lighting, low quality, cheap plastic, blurry",
    ffmpeg_grade: "eq=contrast=1.09:saturation=1.05,vignette=PI/5.5",
    music_tags:
      "minimalist luxury tech commercial soundtrack, deep resonant sub bass, crisp percussive clicks, sleek modern elegance, instrumental, no vocals",
    default_caption_style: "minimal-editorial",
  },
  {
    id: "documentary-natural",
    name: "Documentary Natural Film",
    checkpoint: "sd_xl_base_1.0.safetensors",
    palette: ["#1c1917", "#78716c", "#f59e0b"],
    style_suffix:
      "authentic high-craft documentary cinematography, soft natural directional window light, warm earthy tones, 50mm prime cinema lens, realistic skin textures, subtle organic grain, no text, no watermark",
    negative_prompt:
      "text, watermark, cgi, over-saturated, neon, plastic, distorted face, blurry, low quality",
    ffmpeg_grade: "eq=contrast=1.03:saturation=1.04,vignette=PI/7",
    music_tags:
      "modern tech documentary ambient underscore, warm acoustic harmonics blended with subtle pulsing synth, focused and intelligent, instrumental, no vocals",
    default_caption_style: "minimal-editorial",
  },
];

function splitScriptIntoBeats(script, count) {
  const words = String(script || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const n = Math.max(3, Math.min(8, Number(count) || 6));
  const base = Math.floor(words.length / n);
  const rem = words.length % n;
  const beats = [];
  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const len = base + (i < rem ? 1 : 0);
    beats.push(words.slice(cursor, cursor + len).join(" "));
    cursor += len;
  }
  return beats;
}

function getAspectGeometry(aspect) {
  return ASPECT_GEOMETRY[aspect] || ASPECT_GEOMETRY["9:16"];
}

function getLookPreset(lookId) {
  return CINEMA_LOOK_PRESETS.find((p) => p.id === lookId) || CINEMA_LOOK_PRESETS[0];
}

const NLE_TRANSITIONS = [
  { id: "hard-cut", name: "Hard Cut (Instant)", fade_sec: 0 },
  { id: "crossfade", name: "Smooth Crossfade (0.5s)", fade_sec: 0.5 },
  { id: "dip-black", name: "Dip to Black (0.4s)", fade_sec: 0.4 },
];

const NLE_FINISH_GRADES = [
  { id: "clean-broadcast", name: "Clean Broadcast (-14 LUFS)", vf: "" },
  {
    id: "de-ai-cinema-lut",
    name: "De-AI Optical Depth + Warm/Teal Cinema LUT",
    vf: "gblur=sigma=0.32,colorbalance=rs=0.03:gs=-0.01:bs=0.04:rm=0.02:bm=0.03,noise=alls=3:allf=t,vignette=PI/5",
  },
  {
    id: "tv-broadcast-finish",
    name: "TV Broadcast FINISH (Softness + Luma Grain + Lifted Blacks)",
    vf: "gblur=sigma=0.35,noise=alls=4:allf=t,eq=brightness=0.02:contrast=0.96",
  },
];

const PRESET_SHOW_CARTRIDGES = [
  {
    id: "neon-noir-trailer",
    schema: "FRAYMUS-SHOW-CARTRIDGE/1",
    title: "Neon Noir Game Trailer",
    studio_tab: "trailer-architect",
    aspect: "16:9",
    look_id: "neon-rain-anamorphic",
    target_lufs: -14,
    bpm: 124,
    caption_style: "bold-box",
    languages: ["en", "ja"],
    pipeline: ["trailer-architect", "audio-master", "nle-stitcher", "director-agent"],
    tags: ["trailer", "ue5", "anamorphic", "cinema"],
    summary: "8-block BPM-locked game trailer cartridge with 18% gray prop continuity and sidechain sub-bass.",
  },
  {
    id: "founder-docu-launch",
    schema: "FRAYMUS-SHOW-CARTRIDGE/1",
    title: "Sovereign Founder Documentary Launch",
    studio_tab: "launch-empire",
    aspect: "16:9",
    look_id: "a24-warm-35mm",
    target_lufs: -14,
    bpm: 102,
    caption_style: "minimal-editorial",
    languages: ["en", "es", "fr"],
    pipeline: ["director-agent", "nle-stitcher", "viral-clips", "ctr-lab", "launch-empire"],
    tags: ["launch", "documentary", "saas", "agency"],
    summary: "Warm 35mm launch documentary cartridge spanning NLE master, 9:16 cuts, multilingual dubs & Premiere portal.",
  },
  {
    id: "viral-shorts-blitz",
    schema: "FRAYMUS-SHOW-CARTRIDGE/1",
    title: "7-Day Viral 9:16 Hook Blitz",
    studio_tab: "viral-clips",
    aspect: "9:16",
    look_id: "documentary-natural",
    target_lufs: -13,
    bpm: 128,
    caption_style: "gold-karaoke",
    languages: ["en"],
    pipeline: ["shorts", "viral-clips", "ctr-lab", "channel-batch"],
    tags: ["shorts", "reels", "tiktok", "hooks"],
    summary: "High-retention 9:16 vertical cartridge enforcing 18-rule Story Shorts pacing and gold-karaoke captions.",
  },
  {
    id: "retro-8bit-explainer",
    schema: "FRAYMUS-SHOW-CARTRIDGE/1",
    title: "8-Bit Chiptune Technical Explainer",
    studio_tab: "pixel-explainer",
    aspect: "16:9",
    look_id: "editorial-anime",
    target_lufs: -14,
    bpm: 136,
    caption_style: "bold-box",
    languages: ["en"],
    pipeline: ["pixel-explainer", "cantor", "audio-master"],
    tags: ["8bit", "chiptune", "education", "tech"],
    summary: "Retro NES visual explainer cartridge with chiptune stem cues and last-frame sprite continuity.",
  },
  {
    id: "global-multilang-premiere",
    schema: "FRAYMUS-SHOW-CARTRIDGE/1",
    title: "Global 5-Language Premiere Drop",
    studio_tab: "creator-vault",
    aspect: "16:9",
    look_id: "luxury-product-macro",
    target_lufs: -14,
    bpm: 110,
    caption_style: "minimal-editorial",
    languages: ["en", "es", "fr", "de", "ja"],
    pipeline: ["global-dubbing", "audio-master", "creator-vault"],
    tags: ["dubbing", "multilingual", "premiere", "localization"],
    summary: "Multilingual Premiere screening room cartridge with localized SRT captions and SHA-256 verification.",
  },
  {
    id: "merch-vinyl-drop",
    schema: "FRAYMUS-SHOW-CARTRIDGE/1",
    title: "3D Relief STL + Vinyl Merch Drop",
    studio_tab: "creative-forge",
    aspect: "1:1",
    look_id: "luxury-product-macro",
    target_lufs: -14,
    bpm: 118,
    caption_style: "gold-karaoke",
    languages: ["en"],
    pipeline: ["creative-forge", "parts3d", "ad-multiplier"],
    tags: ["merch", "stl", "vinyl", "svg", "3d"],
    summary: "Physical + digital drop cartridge combining watertight relief STL, run-merged HTV vinyl SVG, and promo square.",
  },
];

// the ebur128 loudness parse — stderr arrives as INPUT, never a spawn (videoProducer.js verbatim logic)
export function parseEbuR128Summary(stderr: string): unknown {
  const text = String(stderr || "");
  const summary = text.includes("Summary:") ? text.split("Summary:").pop()! : text;
  const iMatch = summary.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
  const lraMatch = summary.match(/LRA:\s*(-?\d+(?:\.\d+)?)\s*LU/);
  const peakMatch = summary.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/);
  const peakVal = peakMatch ? Number(peakMatch[1]) : null;
  return {
    integrated_lufs: iMatch ? Number(iMatch[1]) : null,
    loudness_range_lu: lraMatch ? Number(lraMatch[1]) : null,
    true_peak_dbfs: peakVal,
  };
}


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function studioAspect(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const key = String(o?.aspect ?? (typeof opts === "string" ? opts : "9:16"));
  return { ok: true, geometry: getAspectGeometry(key), aspect: key };
}
export function studioLook(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const id = String(o?.lookId ?? o?.id ?? (typeof opts === "string" ? opts : ""));
  return { ok: true, look: getLookPreset(id) ?? null };
}
export function studioBeats(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const script = String(o?.script ?? (typeof opts === "string" ? opts : ""));
  return { ok: true, beats: splitScriptIntoBeats(script, Number(o?.count ?? 6)) };
}
export function studioTables(opts: unknown): unknown {
  return {
    ok: true,
    aspects: Object.keys(ASPECT_GEOMETRY),
    looks: CINEMA_LOOK_PRESETS.map((l: any) => l.id),
    transitions: NLE_TRANSITIONS.map((t: any) => t.id),
    finishGrades: NLE_FINISH_GRADES.map((g: any) => g.id),
    cartridges: PRESET_SHOW_CARTRIDGES.map((c: any) => c.id),
  };
}
export function studioEbuParse(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, loudness: parseEbuR128Summary(String(o?.stderr ?? (typeof opts === "string" ? opts : ""))) };
}

// ———————————————————————————— the cartridge compiler ————————————————————————————
// composition, not extraction: the original resolved cartridges inside runtime
// orchestration. the lattice owns every table the resolution touches — so the
// deterministic core of a cartridge production compiles here, as the factory's
// own product machinery. unknown cartridges refuse honestly; the beat grid is
// bpm-locked arithmetic (60/bpm per beat, remainder carried honestly); nothing
// is invented that the tables do not say.
export function cartridgeCompile(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const id = String(o?.cartridgeId ?? o?.id ?? "");
  const cartridge = (PRESET_SHOW_CARTRIDGES as any[]).find((c) => c.id === id) ?? null;
  if (!cartridge) {
    return { ok: false, error: `unknown cartridge "${id}" — the catalog: ${(PRESET_SHOW_CARTRIDGES as any[]).map((c) => c.id).join(", ")}` };
  }
  const geometry = getAspectGeometry(cartridge.aspect);
  const look = getLookPreset(cartridge.look_id) ?? null;
  const durationSec = Number(o?.durationSec ?? 60);
  // the bpm-locked beat grid: one beat per 60/bpm seconds across the runtime —
  // bar positions the nle stitches against. beat count is floor arithmetic,
  // the remainder lands in the final partial beat, honestly marked
  const beatSec = 60 / Number(cartridge.bpm ?? 120);
  const fullBeats = Math.floor(durationSec / beatSec);
  const remainder = durationSec - fullBeats * beatSec;
  const beatGrid = [];
  for (let i = 0; i < fullBeats; i++) {
    beatGrid.push({ beat: i + 1, start: +(i * beatSec).toFixed(3), end: +((i + 1) * beatSec).toFixed(3), partial: false });
  }
  if (remainder > 0.001) {
    beatGrid.push({ beat: fullBeats + 1, start: +(fullBeats * beatSec).toFixed(3), end: +durationSec.toFixed(3), partial: true });
  }
  return {
    ok: true,
    cartridge,
    geometry,
    look,
    beatGrid: { bpm: cartridge.bpm, beatSec: +beatSec.toFixed(4), beats: beatGrid },
    loudness: { target_lufs: cartridge.target_lufs },
    captionStyle: cartridge.caption_style,
    languages: cartridge.languages,
    pipeline: cartridge.pipeline,
    durationSec,
  };
}

export function studioCartridgeCompile(opts: unknown): unknown {
  return cartridgeCompile(opts);
}
