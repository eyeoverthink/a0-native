// ————————————————————————————————————————————————————————————————
// subcraft.ts — the subtitle and overlay craft layer, extracted
// VERBATIM: thumbnailCtrLab.js (ass document compilation — v4+ styles,
// hero/pill typography — fallback titles), viralClipExtractor.js
// (clock/ass time formatting, fallback hooks, clip overlays),
// hyperframesRenderer.js (the cinematic composition variant),
// creatorVaultImporter.js (youtube id extraction). the overlay text
// layer of the studio — typography as compilation.
// ————————————————————————————————————————————————————————————————

function sanitizeAssText(txt) {
  return String(txt || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .trim();
}

async function detectLocalOllamaSeo() {
  const baseUrl = (process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/+$/, "");
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(1800) });
    if (!res.ok) return { online: false, model: "", baseUrl };
    const data = await res.json();
    const names = (data?.models || []).map((m) => String(m.name || "")).filter(Boolean);
    const preferred =
      names.find((n) => /^llama3\.1:8b/i.test(n)) ||
      names.find((n) => /^hermes3/i.test(n)) ||
      names.find((n) => /^qwen3:8b/i.test(n)) ||
      names.find((n) => !/embed|nomic|bge|minilm/i.test(n)) ||
      "";
    return { online: Boolean(preferred), model: preferred, baseUrl };
  } catch {
    return { online: false, model: "", baseUrl };
  }
}

function buildFallbackTitles(topic) {
  const clean = String(topic || "Local AI Video Studio").trim();
  const shortTopic = clean.length > 34 ? clean.slice(0, 34).trim() : clean;
  const raw = [
    {
      title: `I Built a $0 ${shortTopic} on My Own GPU (No Cloud!)`,
      angle: "Zero-Cost Authority",
      ctr_score: 97,
      curiosity_gap: 95,
      clarity: 96,
      thumb_line_a: "$0 LOCAL STUDIO",
      thumb_line_b: "NO CLOUD FEES!",
      thumb_line_c: "BUILT IN 40 SEC",
    },
    {
      title: `Stop Renting Cloud AI — Run ${shortTopic} 100% Locally`,
      angle: "Contrarian Myth-Bust",
      ctr_score: 94,
      curiosity_gap: 91,
      clarity: 97,
      thumb_line_a: "STOP PAYING RENT",
      thumb_line_b: "CLOUD VS RTX",
      thumb_line_c: "100% SOVEREIGN",
    },
    {
      title: `The Secret ${shortTopic} Workflow Everyone Is Ignoring`,
      angle: "Curiosity Gap",
      ctr_score: 93,
      curiosity_gap: 98,
      clarity: 89,
      thumb_line_a: "HIDDEN AI NICHE",
      thumb_line_b: "SECRET WORKFLOW",
      thumb_line_c: "TRY THIS NOW",
    },
    {
      title: `From 1 Prompt to Global Release in 40 Seconds (${shortTopic})`,
      angle: "Time Compression",
      ctr_score: 91,
      curiosity_gap: 90,
      clarity: 93,
      thumb_line_a: "1 PROMPT -> FILM",
      thumb_line_b: "40s LOCAL RENDER",
      thumb_line_c: "7 LANGUAGES!",
    },
    {
      title: `Full Tutorial: ${shortTopic} With Ed25519 Provenance`,
      angle: "How-To Blueprint",
      ctr_score: 88,
      curiosity_gap: 84,
      clarity: 98,
      thumb_line_a: "FULL BLUEPRINT",
      thumb_line_b: "STEP BY STEP",
      thumb_line_c: "ED25519 SEALED",
    },
  ];
  return raw.map((item, idx) => ({
    rank: idx + 1,
    ...item,
    char_count: item.title.length,
    mobile_safe: item.title.length <= 62,
    analyzer: "sovereign-ctr-scorer",
  }));
}

async function generateScoredTitles(topic, { ollamaModel = "", baseUrl = "", offlineOnly = false } = {}) {
  const fallback = buildFallbackTitles(topic);
  if (offlineOnly || !ollamaModel || process.env.NODE_ENV === "test") return fallback;

  try {
    const prompt = [
      `You are a top YouTube CTR strategist. For the video topic "${topic}", return ONLY valid JSON with key "titles" containing an array of 5 objects.`,
      `Each object MUST have: "title" (under 60 chars, punchy high-CTR), "angle" (2-3 words), "ctr_score" (integer 85-98), "curiosity_gap" (integer 80-99), "clarity" (integer 85-99), "thumb_line_a" (max 3 uppercase words), "thumb_line_b" (max 3 uppercase words), "thumb_line_c" (max 3 uppercase words).`,
    ].join("\n");

    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: ollamaModel,
        prompt,
        format: "json",
        stream: false,
        options: { temperature: 0.45, num_predict: 650 },
      }),
      signal: AbortSignal.timeout(22_000),
    });

    if (res.ok) {
      const data = await res.json();
      const raw = String(data?.response || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed?.titles) ? parsed.titles : [];
      if (list.length >= 3) {
        return fallback.map((base, idx) => {
          const ai = list[idx] || {};
          const title = String(ai.title || base.title).trim().slice(0, 88);
          return {
            rank: idx + 1,
            title,
            angle: String(ai.angle || base.angle).slice(0, 32),
            ctr_score: Math.max(80, Math.min(99, Math.round(Number(ai.ctr_score) || base.ctr_score))),
            curiosity_gap: Math.max(75, Math.min(99, Math.round(Number(ai.curiosity_gap) || base.curiosity_gap))),
            clarity: Math.max(75, Math.min(99, Math.round(Number(ai.clarity) || base.clarity))),
            thumb_line_a: String(ai.thumb_line_a || base.thumb_line_a).toUpperCase().slice(0, 22),
            thumb_line_b: String(ai.thumb_line_b || base.thumb_line_b).toUpperCase().slice(0, 22),
            thumb_line_c: String(ai.thumb_line_c || base.thumb_line_c).toUpperCase().slice(0, 22),
            char_count: title.length,
            mobile_safe: title.length <= 62,
            analyzer: `ollama:${ollamaModel}`,
          };
        });
      }
    }
  } catch {
    // Graceful fallback
  }
  return fallback;
}

function buildThumbnailAss({ headline, subPill, primaryColor, pillColor }) {
  const h = sanitizeAssText(headline).toUpperCase().slice(0, 24);
  const p = sanitizeAssText(subPill).toUpperCase().slice(0, 26);
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 1280",
    "PlayResY: 720",
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Pill,Segoe UI,40,${pillColor},&H00FFFFFF,&H00050814,&HD0050814,-1,0,0,0,100,100,2,0,3,8,0,7,54,54,48,1`,
    `Style: Hero,Segoe UI,104,${primaryColor},&H00FFFFFF,&H00050814,&H90050814,-1,0,0,0,100,100,0,0,1,9,4,1,52,440,82,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    `Dialogue: 1,0:00:00.00,0:00:05.00,Pill,,0,0,0,,${p}`,
    `Dialogue: 2,0:00:00.00,0:00:05.00,Hero,,0,0,0,,${h}`,
    "",
  ].join("\n");
}

function fmtClock(sec) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function fmtAssTime(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function buildFallbackHooks(scriptText, clipCount, srcDur) {
  const sentences = String(scriptText || "")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const defaults = [
    {
      hook_title: "STOP PAYING CLOUD RENT",
      chapter_title: "The Cloud Tax Problem",
      caption_line: sentences[0] || "Stop paying monthly cloud bills to rent your own creative studio.",
      retention_reason: "High-contrast pattern-interrupt opening hook that calls out recurring SaaS subscription pain in the first 3 seconds.",
      hook_score: 96,
      hashtags: ["#AISovereignty", "#LocalAI", "#Filmmaking", "#Shorts"],
    },
    {
      hook_title: "RTX LOCAL DIGITAL TWIN",
      chapter_title: "Local RTX GPU Production Pipeline",
      caption_line: sentences[1] || "Animate your stylized digital twin and master broadcast audio directly on your local GPU.",
      retention_reason: "Visual proof payoff demonstrating zero-cost local RTX animation, lip-sync, and -14 LUFS broadcast mastering.",
      hook_score: 93,
      hashtags: ["#RTXGPU", "#DigitalTwin", "#ComfyUI", "#Reels"],
    },
    {
      hook_title: "ED25519 VERIFIED CINEMA",
      chapter_title: "Cryptographic Provenance & Global Release",
      caption_line: sentences[2] || sentences[sentences.length - 1] || "Ship Ed25519 verified cinema worldwide straight from your own machine.",
      retention_reason: "Strong authority closer combining cryptographic proof-of-origin with a crisp creator CTA.",
      hook_score: 91,
      hashtags: ["#Ed25519", "#CreatorEconomy", "#FRAYMUS", "#TikTok"],
    },
  ];

  const count = Math.max(1, Math.min(3, Number(clipCount) || 3));
  const segLen = Math.max(3.0, Math.min(18.0, srcDur / count));
  const hooks = [];

  for (let i = 0; i < count; i++) {
    const startSec = Number(Math.max(0, Math.min(Math.max(0, srcDur - 2.5), i * (srcDur / count))).toFixed(2));
    const endSec = Number(Math.min(srcDur, startSec + Math.max(2.5, segLen)).toFixed(2));
    const tpl = defaults[i % defaults.length];
    hooks.push({
      index: i + 1,
      start_sec: startSec,
      end_sec: Math.max(startSec + 2.0, endSec),
      ...tpl,
      analyzer: "sovereign-retention-scorer",
    });
  }
  return hooks;
}

async function analyzeViralHooks(scriptText, clipCount, srcDur, { ollamaModel = "", offlineOnly = false } = {}) {
  const fallback = buildFallbackHooks(scriptText, clipCount, srcDur);
  if (offlineOnly || !ollamaModel || process.env.NODE_ENV === "test") {
    return fallback;
  }

  const baseUrl = (process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/+$/, "");
  const count = Math.max(1, Math.min(3, Number(clipCount) || 3));
  try {
    const prompt = [
      `You are a viral short-form video editor. Analyze this narration script for a ${srcDur.toFixed(1)}-second video and return ONLY valid JSON (no markdown, no explanation) with an array "clips" of exactly ${count} objects.`,
      `Each object MUST have: "hook_title" (max 5 uppercase words), "chapter_title" (max 6 words), "caption_line" (1 punchy sentence under 120 chars), "retention_reason" (1 short sentence), "hook_score" (integer 85-99), "hashtags" (array of 4 short hashtags).`,
      `Script: ${scriptText}`,
    ].join("\n");

    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: ollamaModel,
        prompt,
        format: "json",
        stream: false,
        options: { temperature: 0.35, num_predict: 520 },
      }),
      signal: AbortSignal.timeout(25_000),
    });

    if (res.ok) {
      const data = await res.json();
      const raw = String(data?.response || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed?.clips) ? parsed.clips : Array.isArray(parsed) ? parsed : [];
      if (arr.length >= count) {
        return fallback.map((base, idx) => {
          const ai = arr[idx] || {};
          return {
            ...base,
            hook_title: String(ai.hook_title || base.hook_title).toUpperCase().slice(0, 44),
            chapter_title: String(ai.chapter_title || base.chapter_title).slice(0, 64),
            caption_line: String(ai.caption_line || base.caption_line).slice(0, 140),
            retention_reason: String(ai.retention_reason || base.retention_reason).slice(0, 180),
            hook_score: Math.max(80, Math.min(99, Math.round(Number(ai.hook_score) || base.hook_score))),
            hashtags:
              Array.isArray(ai.hashtags) && ai.hashtags.length > 0
                ? ai.hashtags.slice(0, 5).map((h) => (String(h).startsWith("#") ? String(h) : `#${h}`))
                : base.hashtags,
            analyzer: `ollama:${ollamaModel}`,
          };
        });
      }
    }
  } catch {
    // Graceful fallback to deterministic retention scorer
  }
  return fallback;
}

function buildClipAssOverlay({ hookTitle, captionLine, durationSec }) {
  const dur = Math.max(2.0, Number(durationSec) || 6.0);
  const words = sanitizeAssText(captionLine).split(/\s+/).filter(Boolean);
  const chunks = [];
  for (let i = 0; i < words.length; i += 4) {
    chunks.push(words.slice(i, i + 4).join(" "));
  }
  if (chunks.length === 0) chunks.push(sanitizeAssText(hookTitle));
  const step = dur / chunks.length;

  const events = [
    `Dialogue: 1,${fmtAssTime(0)},${fmtAssTime(dur)},HookBanner,,0,0,0,,${sanitizeAssText(hookTitle)}`,
  ];
  chunks.forEach((chunk, idx) => {
    const st = idx * step;
    const en = Math.min(dur, (idx + 1) * step);
    events.push(`Dialogue: 2,${fmtAssTime(st)},${fmtAssTime(en)},KineticCap,,0,0,0,,${chunk}`);
  });

  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: 720",
    "PlayResY: 1280",
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: HookBanner,Segoe UI,40,&H0000D4FF,&H00FFFFFF,&H00090E1C,&HC0090E1C,-1,0,0,0,100,100,1,0,3,6,0,8,44,44,128,1",
    "Style: KineticCap,Segoe UI,44,&H00FFFFFF,&H0000D4FF,&H00050814,&H90050814,-1,0,0,0,100,100,0,0,1,4,2,2,48,48,188,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...events,
    "",
  ].join("\n");
}

function buildCinematicHyperFramesHtml({
  title = "FRAYMUS STUDIO",
  beats = [
    {
      kicker: "01 · LOCAL GPU ENGINE",
      headline: "Zero Cloud Rent.\nFull RTX Power.",
      body: "ComfyUI SDXL + Wan 2.2 TI2V 5B + ACE-Step 1.5 Turbo running 100% on your own machine.",
      metricLabel: "LOCAL RENDER COST",
      metricValue: "$0.00 / CLIP",
      accent: "#f59e0b",
    },
    {
      kicker: "02 · 18-RULE STORY SHORTS",
      headline: "Frame-Accurate.\nWord-Synced.",
      body: "Neural voiceover, exact word-boundary captions, warm-light QC, and -14 LUFS broadcast mastering.",
      metricLabel: "LOUDNESS TARGET",
      metricValue: "-14.0 LUFS",
      accent: "#38bdf8",
    },
    {
      kicker: "03 · CRYPTOGRAPHIC PROOF",
      headline: "Signed & Verified\nOn Local SQLite.",
      body: "Ed25519 SVA-ER/1 receipts, Privacy Membrane sealing, and 1-tap approval gating.",
      metricLabel: "RECEIPT INTEGRITY",
      metricValue: "Ed25519 PASS",
      accent: "#10b981",
    },
  ],
  width = 1280,
  height = 720,
  fps = 30,
  durationSec = 10,
}) {
  const beatsJson = JSON.stringify(beats);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${title} · HyperFrames 30fps</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${width}px; height: ${height}px; overflow: hidden; background: #050816; color: #f8fafc; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
  #stage { position: relative; width: ${width}px; height: ${height}px; overflow: hidden; background: #050816; }
  canvas#bg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .grid-overlay {
    position: absolute; inset: 0;
    background-image: linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
    background-size: 64px 64px;
    mask-image: radial-gradient(circle at 50% 45%, black 35%, transparent 85%);
  }
  .clip {
    position: absolute; inset: 72px 84px 96px 84px;
    display: grid; grid-template-columns: 1.45fr 0.75fr; gap: 36px; align-items: center;
    opacity: 0; pointer-events: none;
  }
  .left { display: flex; flex-direction: column; gap: 18px; }
  .pill {
    display: inline-flex; align-items: center; gap: 10px; width: fit-content;
    padding: 8px 16px; border-radius: 999px;
    font-family: Consolas, monospace; font-size: 15px; font-weight: 700; letter-spacing: 0.16em;
    border: 1px solid rgba(255,255,255,0.2); background: rgba(15,23,42,0.72);
  }
  .dot { width: 9px; height: 9px; border-radius: 50%; }
  h1 { font-size: 66px; line-height: 1.03; font-weight: 800; letter-spacing: -0.03em; white-space: pre-line; text-shadow: 0 12px 40px rgba(0,0,0,0.6); }
  p.body { font-size: 24px; line-height: 1.42; color: rgba(226,232,240,0.88); max-width: 34ch; }
  .metric-card {
    padding: 32px; border-radius: 26px;
    border: 1px solid rgba(255,255,255,0.16);
    background: linear-gradient(155deg, rgba(15,23,42,0.86), rgba(30,41,59,0.52));
    box-shadow: 0 28px 80px rgba(0,0,0,0.55);
    display: flex; flex-direction: column; gap: 14px;
  }
  .m-label { font-family: Consolas, monospace; font-size: 13px; letter-spacing: 0.18em; color: rgba(148,163,184,0.9); }
  .m-val { font-size: 38px; font-weight: 800; font-family: Consolas, monospace; letter-spacing: -0.02em; }
  .bars { display: flex; align-items: flex-end; gap: 7px; height: 74px; padding-top: 10px; }
  .bar-col { flex: 1; border-radius: 6px; min-height: 10px; }
  #hud {
    position: absolute; left: 84px; right: 84px; bottom: 32px;
    display: flex; align-items: center; gap: 16px;
    font-family: Consolas, monospace; font-size: 14px; color: rgba(203,213,225,0.85);
  }
  #track { flex: 1; height: 6px; border-radius: 99px; background: rgba(255,255,255,0.14); overflow: hidden; }
  #fill { height: 100%; width: 0%; border-radius: 99px; background: linear-gradient(90deg, #6366f1, #f59e0b, #10b981); }
</style>
</head>
<body>
  <div id="stage" data-composition-id="main" data-start="0" data-duration="${durationSec}" data-width="${width}" data-height="${height}" data-fps="${fps}">
    <canvas id="bg" width="${width}" height="${height}"></canvas>
    <div class="grid-overlay"></div>
    <div id="clips-root"></div>
    <div id="hud">
      <span>${title} · ${width}×${height} @ ${fps}FPS</span>
      <div id="track"><div id="fill"></div></div>
      <span id="tc">00.00s / ${durationSec.toFixed(2)}s</span>
    </div>
  </div>
<script>
(function () {
  const W = ${width}, H = ${height}, TOTAL = ${durationSec};
  const BEATS = ${beatsJson};
  const segDur = TOTAL / BEATS.length;
  const root = document.getElementById("clips-root");
  const fill = document.getElementById("fill");
  const tc = document.getElementById("tc");
  const canvas = document.getElementById("bg");
  const ctx = canvas.getContext("2d");

  const clipEls = BEATS.map((b, i) => {
    const el = document.createElement("div");
    el.className = "clip";
    el.dataset.start = (i * segDur).toFixed(2);
    el.dataset.duration = segDur.toFixed(2);
    el.dataset.trackIndex = "0";
    el.innerHTML = \`
      <div class="left">
        <div class="pill"><span class="dot" style="background:\${b.accent};box-shadow:0 0 14px \${b.accent}"></span>\${b.kicker}</div>
        <h1>\${b.headline}</h1>
        <p class="body">\${b.body}</p>
      </div>
      <div class="metric-card" style="border-color:\${b.accent}55">
        <div class="m-label">\${b.metricLabel}</div>
        <div class="m-val" style="color:\${b.accent}">\${b.metricValue}</div>
        <div class="bars">\${Array.from({length: 14}, (_, k) => \`<div class="bar-col" data-k="\${k}" style="background:\${b.accent}"></div>\`).join("")}</div>
      </div>
    \`;
    root.appendChild(el);
    return { el, beat: b, start: i * segDur, dur: segDur };
  });

  function easeOutCubic(x) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3); }

  let currentTime = 0;
  function seek(t) {
    currentTime = Math.max(0, Math.min(TOTAL, Number(t) || 0));
    const p = currentTime / TOTAL;
    fill.style.width = (p * 100).toFixed(2) + "%";
    tc.textContent = currentTime.toFixed(2).padStart(5, "0") + "s / " + TOTAL.toFixed(2) + "s";

    // Active beat accent for glowing canvas background
    const activeIdx = Math.min(BEATS.length - 1, Math.floor(currentTime / segDur));
    const accent = BEATS[activeIdx].accent;

    // Animated kinetic background canvas (orbital glow + moving wave + particles)
    ctx.clearRect(0, 0, W, H);
    const gx = W * (0.25 + 0.5 * Math.sin(currentTime * 0.7));
    const gy = H * (0.28 + 0.18 * Math.cos(currentTime * 0.9));
    const grad = ctx.createRadialGradient(gx, gy, 30, gx, gy, W * 0.65);
    grad.addColorStop(0, accent + "48");
    grad.addColorStop(0.5, "#312e8144");
    grad.addColorStop(1, "#050816");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Sweeping harmonic sine ribbons
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      ctx.strokeStyle = layer === 0 ? accent + "66" : "rgba(129,140,248,0.22)";
      ctx.lineWidth = layer === 0 ? 2.5 : 1.5;
      for (let x = 0; x <= W; x += 16) {
        const y = H * (0.68 + layer * 0.06) + Math.sin(x * 0.008 + currentTime * (2.4 + layer) + layer) * (24 + layer * 10);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Floating deterministic particles
    for (let i = 0; i < 36; i++) {
      const px = ((i * 197.3 + currentTime * (35 + (i % 5) * 14)) % (W + 80)) - 40;
      const py = ((i * 89.7 + Math.sin(currentTime * 1.4 + i) * 32) % H + H) % H;
      const r = 1.6 + (i % 3) * 1.2;
      ctx.fillStyle = i % 3 === 0 ? accent + "bb" : "rgba(255,255,255,0.28)";
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animate each beat clip with crisp spring-in / slide-out + live audio-like equalizer bars
    clipEls.forEach(({ el, start, dur }, idx) => {
      const local = currentTime - start;
      const inWindow = local >= 0 && (local < dur || (idx === clipEls.length - 1 && currentTime >= TOTAL));
      if (!inWindow) {
        el.style.opacity = "0";
        return;
      }
      const enter = easeOutCubic(local / 0.45);
      const exit = idx === clipEls.length - 1 ? 1 : easeOutCubic((dur - local) / 0.35);
      const alpha = Math.min(enter, exit);
      const slideY = (1 - enter) * 36;
      const scale = 0.96 + 0.04 * enter;
      el.style.opacity = alpha.toFixed(3);
      el.style.transform = \`translateY(\${slideY.toFixed(1)}px) scale(\${scale.toFixed(4)})\`;

      el.querySelectorAll(".bar-col").forEach((bar) => {
        const k = Number(bar.dataset.k);
        const hPct = 18 + 78 * Math.abs(Math.sin(currentTime * 5.2 + k * 0.65 + idx));
        bar.style.height = hPct.toFixed(1) + "%";
        bar.style.opacity = (0.45 + 0.55 * (hPct / 100)).toFixed(2);
      });
    });
  }

  window.__timelines = window.__timelines || {};
  window.__timelines["main"] = {
    paused: true,
    duration: () => TOTAL,
    time: (t) => (t === undefined ? currentTime : (seek(t), window.__timelines["main"])),
    seek,
  };
  seek(0);
})();
</script>
</body>
</html>`;
}

/**
 * Renders ANY HyperFrames HTML file into a buttery smooth 30fps H.264 MP4 video
 * by stepping window.__timelines["main"].seek(t) frame-by-frame via Chrome DevTools Protocol.

 */
function extractYouTubeVideoId(input) {
  const s = String(input || "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  return "";
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function thumbnailAss(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, ass: buildThumbnailAss({ headline: o.headline ?? "", subPill: o.sub_pill ?? o.subPill ?? "", primaryColor: o.primary_color ?? "&H00FFFFFF", pillColor: o.pill_color ?? "&H0000D7FF" }) };
}
export function fallbackTitles(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, titles: buildFallbackTitles(String(typeof opts === "string" ? opts : o?.topic ?? "")) };
}
export function fallbackHooks(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, hooks: buildFallbackHooks(String(o?.script ?? o?.text ?? ""), o?.clip_count ?? 3, o?.duration_sec ?? 60) };
}
export function clipAssOverlay(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, ass: buildClipAssOverlay({ hookTitle: o.hook_title ?? "", captionLine: o.caption_line ?? "", durationSec: o.duration_sec ?? 5 }) };
}
export function cinematicHtml(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, html: buildCinematicHyperFramesHtml(o as any) };
}
export function youtubeId(opts: unknown): unknown {
  return { ok: true, video_id: extractYouTubeVideoId(String(typeof opts === "string" ? opts : (opts as any)?.url ?? "")) };
}
export function assTime(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const sec = Number(typeof opts === "number" ? opts : o?.seconds ?? 0);
  return { ok: true, clock: fmtClock(sec), ass: fmtAssTime(sec) };
}
