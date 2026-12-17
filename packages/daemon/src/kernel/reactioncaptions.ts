// ————————————————————————————————————————————————————————————————
// reactioncaptions.ts — the split-screen reaction caption compiler,
// extracted VERBATIM from fraymus media/splitScreenReactionStudio.js.
// the reaction variant of the ass craft: 3 words per cue — punchier
// than dubbing's 5-6 — layout-dependent style selection, the top-tag
// title card uppercased at 54 chars, and the fallback path's even-
// distribution timing when word timings never arrive. deterministic.
// ————————————————————————————————————————————————————————————————

function fmtAssTime(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function sanitizeAssText(txt) {
  return String(txt || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .trim();
}

function buildReactionAss({ title, timings, fallbackText, durationSec, layoutId }) {
  const dur = Math.max(3, Number(durationSec) || 8);
  const events = [
    `Dialogue: 1,${fmtAssTime(0)},${fmtAssTime(dur)},TopTag,,0,0,0,,${sanitizeAssText(title).toUpperCase().slice(0, 54)}`,
  ];

  const isRightCaption = layoutId === "wireframe-tutorial";
  const capStyle = isRightCaption ? "RightCap" : "BottomCap";

  if (Array.isArray(timings) && timings.length > 0) {
    for (let i = 0; i < timings.length; i += 3) {
      const slice = timings.slice(i, i + 3);
      const st = Number(slice[0]?.start) || 0;
      const en = Math.min(dur, Math.max(st + 0.35, Number(slice[slice.length - 1]?.end) || st + 0.9));
      const txt = sanitizeAssText(slice.map((w) => w.word).join(" ")).toUpperCase();
      if (txt) events.push(`Dialogue: 2,${fmtAssTime(st)},${fmtAssTime(en)},${capStyle},,0,0,0,,${txt}`);
    }
  } else {
    const words = sanitizeAssText(fallbackText).split(/\s+/).filter(Boolean);
    const chunks = [];
    for (let i = 0; i < words.length; i += 3) chunks.push(words.slice(i, i + 3).join(" ").toUpperCase());
    const step = dur / Math.max(1, chunks.length);
    chunks.forEach((c, idx) => {
      events.push(`Dialogue: 2,${fmtAssTime(idx * step)},${fmtAssTime(Math.min(dur, (idx + 1) * step))},${capStyle},,0,0,0,,${c}`);
    });
  }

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
    "Style: TopTag,Segoe UI,28,&H0000D4FF,&H00FFFFFF,&H00050814,&HC0050814,-1,0,0,0,100,100,2,0,3,6,0,9,40,42,26,1",
    "Style: RightCap,Segoe UI,52,&H00FFFFFF,&H0000D4FF,&H00050814,&H90050814,-1,0,0,0,100,100,1,0,1,5,2,2,460,50,62,1",
    "Style: BottomCap,Segoe UI,46,&H00FFFFFF,&H0000D4FF,&H00050814,&H90050814,-1,0,0,0,100,100,1,0,1,4,2,2,60,60,44,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...events,
    "",
  ].join("\n");
}

const REACTION_LAYOUTS = [
  {
    id: "wireframe-tutorial",
    name: "Tutorial Wireframe (Demo Left · Twin Right)",
    description: "9:16 vertical demo framed on the left over an animated dark wireframe grid, with your Speech-Reactive Neural Twin + bold all-caps commentary on the right.",
  },
  {
    id: "duet-50-50",
    name: "50/50 Split-Screen Reaction Duet",
    description: "Balanced side-by-side split with the featured clip on the left half and your Neural Twin broadcast studio on the right half.",
  },
  {
    id: "center-spotlight",
    name: "Center Phone Spotlight + Corner Twin",
    description: "Centers the vertical 9:16 demo over the dark geometric wireframe stage with your Neural Twin reacting in the bottom-right corner.",
  },
];


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function reactionAss(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return {
    ok: true,
    ass: buildReactionAss({
      title: String(o?.title ?? ""),
      timings: Array.isArray(o?.timings) ? o.timings : [],
      fallbackText: String(o?.fallbackText ?? ""),
      durationSec: Number(o?.durationSec ?? 8),
      layoutId: String(o?.layoutId ?? ""),
    }),
  };
}
export function reactionLayouts(opts: unknown): unknown {
  return { ok: true, layouts: (REACTION_LAYOUTS as any[]).map((l) => l.id) };
}
