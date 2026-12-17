// ————————————————————————————————————————————————————————————————
// lipsyncframes.ts — the viseme lip-sync engine (avatarEngine.js) and
// the hyperframes composition compiler with its validate/repair loop
// (hyperframes.js), extracted VERBATIM. visemes are mouth geometry —
// open/wide/round per phoneme with duration-proportional sampling and
// emphasis detection. the repair loop is the video_director 1x rule:
// validate, and if invalid rebuild deterministically — once, never
// looping. io (file writes, rendering) stays exogenous.
// ————————————————————————————————————————————————————————————————

const VISEME_SHAPES = {
  SIL: { open: 0.0, wide: 0.5, round: 0.0 },
  PP: { open: 0.06, wide: 0.45, round: 0.0 },
  FF: { open: 0.24, wide: 0.72, round: 0.0 },
  TH: { open: 0.32, wide: 0.65, round: 0.0 },
  AA: { open: 0.92, wide: 0.78, round: 0.15 },
  EE: { open: 0.48, wide: 1.0, round: 0.0 },
  OO: { open: 0.62, wide: 0.28, round: 0.95 },
  OH: { open: 0.78, wide: 0.35, round: 0.85 },
};

function charPairToViseme(word, idx) {
  const pair = word.slice(idx, idx + 2);
  const ch = word[idx];
  if (pair === "th") return "TH";
  if (pair === "oo" || pair === "ou" || pair === "ow") return "OO";
  if (pair === "ee" || pair === "ea" || pair === "ie") return "EE";
  if ("mbp".includes(ch)) return "PP";
  if ("fv".includes(ch)) return "FF";
  if ("a".includes(ch)) return "AA";
  if ("ei".includes(ch)) return "EE";
  if ("o".includes(ch)) return "OH";
  if ("uw".includes(ch)) return "OO";
  if ("tdnlrskgzcj".includes(ch)) return "TH";
  return "AA";
}

/**
 * Compiles word-level speech timings ([{ word, start, end }]) into frame-accurate
 * 7-shape Viseme keyframes with co-articulation and word-stress emphasis markers.
 */
function buildVisemeTimeline(timings = []) {
  const visemes = [];
  for (const item of timings) {
    const clean = String(item?.word || "")
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    const start = Math.max(0, Number(item?.start) || 0);
    const end = Math.max(start + 0.06, Number(item?.end) || start + 0.22);
    const dur = end - start;
    if (!clean) continue;

    // Extract 2-4 salient phoneme anchors across the word
    const rawSeq = [];
    for (let i = 0; i < clean.length; i++) {
      const shape = charPairToViseme(clean, i);
      if (rawSeq[rawSeq.length - 1] !== shape) rawSeq.push(shape);
      if (clean.slice(i, i + 2) === "th" || clean.slice(i, i + 2) === "oo" || clean.slice(i, i + 2) === "ee") {
        i++;
      }
    }
    const seq = rawSeq.slice(0, Math.min(5, Math.max(1, Math.round(dur / 0.065))));
    const step = dur / seq.length;
    const isEmphatic = clean.length >= 6 || /[!A-Z]/.test(String(item?.word || ""));

    for (let k = 0; k < seq.length; k++) {
      const shape = seq[k];
      const spec = VISEME_SHAPES[shape] || VISEME_SHAPES.AA;
      visemes.push({
        word: item.word,
        shape,
        start: Number((start + k * step).toFixed(3)),
        end: Number((start + (k + 1) * step).toFixed(3)),
        open: spec.open,
        wide: spec.wide,
        round: spec.round,
        emphasis: isEmphatic && k === 0,
      });
    }
  }
  return visemes;
}

// (the synthesizeAvatarSpeech docstring fragment — io-bound surface not extracted ——
//  closed here: the extraction boundary is exactly above)

const HYPERFRAMES_PRESETS = {
  landscape: { width: 1920, height: 1080, label: "16:9 Landscape (1080p)" },
  portrait: { width: 1080, height: 1920, label: "9:16 Portrait (1080x1920)" },
  square: { width: 1080, height: 1080, label: "1:1 Square (1080x1080)" },
  "4k-landscape": { width: 3840, height: 2160, label: "16:9 4K UHD" },
  "4k-portrait": { width: 2160, height: 3840, label: "9:16 4K Vertical" },
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates a single-file, frame-accurate HyperFrames HTML composition with
 * declarative data-* attributes, clip tracks, and window.__timelines["main"].
 * Also runs interactively in any browser iframe for instant studio preview.
 */
function generateHyperFramesHtml({
  title = "FRAYMUS Launch Reel",
  subtitle = "Deterministic HTML + Timeline Video Composition",
  beats = [
    { heading: "01 · Problem", body: "Cloud lock-in & unpredictable video drift" },
    { heading: "02 · Architecture", body: "Free-first local studio + Ed25519 receipts" },
    { heading: "03 · Ship", body: "Frame-accurate MP4/WebM straight from HTML" },
  ],
  palette = ["#0b1020", "#4f46e5", "#f59e0b"],
  preset = "landscape",
  fps = 30,
  durationSec = 12,
}) {
  const dims = HYPERFRAMES_PRESETS[preset] || HYPERFRAMES_PRESETS.landscape;
  const safeBeats = Array.isArray(beats) && beats.length > 0 ? beats : [{ heading: title, body: subtitle }];
  const segDur = Number((durationSec / safeBeats.length).toFixed(2));
  const [c1 = "#0b1020", c2 = "#4f46e5", c3 = "#f59e0b"] = palette;

  const clipMarkup = safeBeats
    .map((beat, i) => {
      const start = Number((i * segDur).toFixed(2));
      return `    <div class="clip" data-start="${start}" data-duration="${segDur}" data-track-index="0" data-beat-index="${i}">
      <div class="kicker">${escapeHtml(beat.heading || `Beat ${i + 1}`)}</div>
      <h1>${escapeHtml(i === 0 ? title : beat.heading || title)}</h1>
      <p>${escapeHtml(beat.body || subtitle)}</p>
    </div>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} · HyperFrames</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: ${c1}; color: #fff; font-family: system-ui, -apple-system, sans-serif; }
    #stage {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      background: radial-gradient(circle at 75% 25%, ${c3}44, transparent 55%), linear-gradient(135deg, ${c1}, ${c2}aa 65%, #070b14);
    }
    .clip {
      position: absolute;
      inset: 8%;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 14px;
      padding: 40px;
      border-radius: 24px;
      border: 1px solid rgba(255,255,255,0.16);
      background: rgba(11,16,32,0.55);
      backdrop-filter: blur(12px);
      opacity: 0;
      transform: translateY(18px) scale(0.98);
      transition: opacity 0.35s ease, transform 0.35s ease;
    }
    .clip.active { opacity: 1; transform: translateY(0) scale(1); }
    .kicker { font-family: monospace; font-size: 14px; letter-spacing: 0.16em; text-transform: uppercase; color: ${c3}; }
    h1 { font-size: clamp(26px, 4.5vw, 58px); line-height: 1.08; letter-spacing: -0.02em; }
    p { font-size: clamp(14px, 2vw, 24px); color: rgba(255,255,255,0.82); max-width: 44ch; line-height: 1.45; }
    #hud {
      position: absolute;
      left: 24px; right: 24px; bottom: 20px;
      display: flex; align-items: center; gap: 12px;
      font-family: monospace; font-size: 12px; color: rgba(255,255,255,0.75);
    }
    #bar-wrap { flex: 1; height: 5px; background: rgba(255,255,255,0.18); border-radius: 99px; overflow: hidden; }
    #bar { height: 100%; width: 0%; background: ${c3}; }
  </style>
</head>
<body>
  <div id="stage" data-composition-id="main" data-start="0" data-duration="${durationSec}" data-width="${dims.width}" data-height="${dims.height}" data-fps="${fps}">
${clipMarkup}
    <div id="hud">
      <span>HYPERFRAMES · ${dims.width}x${dims.height} @ ${fps}fps</span>
      <div id="bar-wrap"><div id="bar"></div></div>
      <span id="tc">0.0s / ${durationSec}s</span>
    </div>
  </div>
  <script>
    (function () {
      const stage = document.getElementById("stage");
      const total = Number(stage.dataset.duration) || ${durationSec};
      const clips = Array.from(document.querySelectorAll(".clip"));
      const bar = document.getElementById("bar");
      const tc = document.getElementById("tc");
      let currentTime = 0;

      function seek(t) {
        currentTime = Math.max(0, Math.min(total, Number(t) || 0));
        clips.forEach((el) => {
          const s = Number(el.dataset.start) || 0;
          const d = Number(el.dataset.duration) || total;
          const on = currentTime >= s && (currentTime < s + d || (currentTime >= total && s + d >= total));
          el.classList.toggle("active", on);
        });
        bar.style.width = ((currentTime / total) * 100).toFixed(2) + "%";
        tc.textContent = currentTime.toFixed(1) + "s / " + total + "s";
      }

      // Paused deterministic timeline hook expected by HyperFrames renderer
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = {
        paused: true,
        duration: () => total,
        time: (t) => (t === undefined ? currentTime : (seek(t), window.__timelines["main"])),
        seek,
      };

      seek(0);
      // Lightweight live preview loop when opened interactively in studio iframe
      if (!navigator.webdriver) {
        let last = performance.now();
        function tick(now) {
          const dt = (now - last) / 1000;
          last = now;
          seek((currentTime + dt) % total);
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      }
    })();
  </script>
</body>
</html>`;
}

function validateHyperFramesHtml(html) {
  const src = String(html || "");
  const errors = [];
  if (!src.includes('data-composition-id="main"')) errors.push('Missing data-composition-id="main"');
  if (!src.includes("data-duration=")) errors.push("Missing data-duration attribute");
  if (!src.includes("data-width=") || !src.includes("data-height=")) errors.push("Missing data-width/data-height");
  if (!src.includes('class="clip"') && !src.includes("data-track-index=")) errors.push("Missing .clip timeline tracks");
  if (!src.includes('window.__timelines["main"]')) errors.push('Missing window.__timelines["main"] controller');
  return { valid: errors.length === 0, errors };
}

/**
 * Single deterministic self-repair pass (mirrors video_director.md 1x repair rule).
 */
function repairHyperFramesHtml(html, fallbackOpts = {}) {
  const check = validateHyperFramesHtml(html);
  if (check.valid) return { html, repaired: false, validation: check };
  const rebuilt = generateHyperFramesHtml(fallbackOpts);
  return {
    html: rebuilt,
    repaired: true,
    original_errors: check.errors,
    validation: validateHyperFramesHtml(rebuilt),
  };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function visemeTimeline(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, visemes: buildVisemeTimeline(Array.isArray(o.timings) ? o.timings : []) };
}
export function hyperframesGenerate(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, html: generateHyperFramesHtml(o) };
}
export function hyperframesValidate(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return validateHyperFramesHtml(String(typeof opts === "string" ? opts : o?.html ?? ""));
}
export function hyperframesRepair(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return repairHyperFramesHtml(String(o?.html ?? ""), (o?.fallback ?? {}) as any);
}
