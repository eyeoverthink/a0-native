// ————————————————————————————————————————————————————————————————
// dubcaptions.ts — the dubbing caption compilers, extracted VERBATIM
// from fraymus media/globalDubbingStudio.js. srt assembly — 6 words
// per cue, 0.35s minimum duration, 0.12s tail padding — and the ass
// variant with dimension-derived typography: font size 4.8% of the
// smaller dimension, vertical margin 6.5% of height, karaoke-unsafe
// braces stripped from every word. centisecond-exact, deterministic.
// ————————————————————————————————————————————————————————————————

function fmtSrtTime(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function fmtAssTime(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function escapeFfmpegSubPath(p) {
  return path
    .resolve(p)
    .replace(/\\/g, "/")
    .replace(/^([A-Za-z]):/, "$1\\:")
    .replace(/'/g, "\\'");
}

function buildSrtFromTimings(timings = [], fallbackText = "", durationSec = 6) {
  const clean = Array.isArray(timings) && timings.length > 0 ? timings : [];
  if (clean.length === 0) {
    return `1\n${fmtSrtTime(0.1)} --> ${fmtSrtTime(Math.max(1, durationSec - 0.2))}\n${fallbackText}\n`;
  }
  const blocks = [];
  const perCue = 6;
  let idx = 1;
  for (let i = 0; i < clean.length; i += perCue) {
    const slice = clean.slice(i, i + perCue);
    const start = slice[0].start;
    const end = Math.max(start + 0.35, slice[slice.length - 1].end + 0.12);
    const text = slice.map((w) => w.word).join(" ").trim();
    if (!text) continue;
    blocks.push(`${idx++}\n${fmtSrtTime(start)} --> ${fmtSrtTime(end)}\n${text}\n`);
  }
  return blocks.join("\n");
}

function buildLocalizedAssCaptions(
  timings = [],
  { width = 1280, height = 720, fontName = "Segoe UI", fallbackText = "", durationSec = 6 } = {}
) {
  const isWide = width > height;
  const fontSize = Math.round((isWide ? height : width) * 0.048);
  const marginV = Math.round(height * 0.065);
  const header = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    "WrapStyle: 2",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: DubSub,${fontName},${fontSize},&H00FFFFFF,&H0000D4FF,&H00090D18,&HB0060A14,-1,0,0,0,100,100,0,0,1,3,1.5,2,48,48,${marginV},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];

  const clean = Array.isArray(timings) && timings.length > 0 ? timings : [];
  if (clean.length === 0) {
    const safe = String(fallbackText || "").replace(/[{}]/g, "").replace(/\r?\n/g, " ");
    header.push(`Dialogue: 0,${fmtAssTime(0.1)},${fmtAssTime(Math.max(1, durationSec - 0.2))},DubSub,,0,0,0,,${safe}`);
    return header.join("\n");
  }

  const perCue = 5;
  for (let i = 0; i < clean.length; i += perCue) {
    const slice = clean.slice(i, i + perCue);
    const start = slice[0].start;
    const end = Math.max(start + 0.35, slice[slice.length - 1].end + 0.12);
    const text = slice
      .map((w) => String(w.word || "").replace(/[{}]/g, ""))
      .join(" ")
      .trim();
    if (!text) continue;
    header.push(`Dialogue: 0,${fmtAssTime(start)},${fmtAssTime(end)},DubSub,,0,0,0,,${text}`);
  }
  return header.join("\n");
}


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function dubSrt(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, srt: buildSrtFromTimings(Array.isArray(o?.timings) ? o.timings : [], String(o?.fallbackText ?? ""), Number(o?.durationSec ?? 6)) };
}
export function dubAss(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, ass: buildLocalizedAssCaptions(Array.isArray(o?.timings) ? o.timings : [], {
    width: Number(o?.width ?? 1280), height: Number(o?.height ?? 720),
    fontName: String(o?.fontName ?? "Segoe UI"), fallbackText: String(o?.fallbackText ?? ""),
    durationSec: Number(o?.durationSec ?? 6),
  }) };
}
export function dubSrtTime(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, formatted: fmtSrtTime(Number(o?.seconds ?? (typeof opts === "number" ? opts : 0))) };
}
