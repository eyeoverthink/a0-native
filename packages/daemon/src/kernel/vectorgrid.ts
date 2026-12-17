// ————————————————————————————————————————————————————————————————
// vectorgrid.ts — the vector-tracing geometry engine, extracted VERBATIM
// from fraymus-logic-agent/server/media/frayScrapeEngine.js. marching-
// squares edge chains + Ramer-Douglas-Peucker simplification — raster
// to real scalable vector SVG. the 1-9 layer grid placement arithmetic,
// the source-over alpha compositing. genuine computational geometry —
// the scrape engine's deterministic heart. image io and background
// extraction stay product-side; the geometry is pure.
// ————————————————————————————————————————————————————————————————

export const GRID_POSITIONS = {
  1: { slot: 1, label: "top-left", col: 0, row: 0, normX: 0.2, normY: 0.2, displayCoord: [25, 25] },
  2: { slot: 2, label: "top-center", col: 1, row: 0, normX: 0.5, normY: 0.2, displayCoord: [50, 25] },
  3: { slot: 3, label: "top-right", col: 2, row: 0, normX: 0.8, normY: 0.2, displayCoord: [75, 25] },
  4: { slot: 4, label: "middle-left", col: 0, row: 1, normX: 0.2, normY: 0.5, displayCoord: [25, 0] },
  5: { slot: 5, label: "center", col: 1, row: 1, normX: 0.5, normY: 0.5, displayCoord: [50, 0] },
  6: { slot: 6, label: "middle-right", col: 2, row: 1, normX: 0.8, normY: 0.5, displayCoord: [75, 0] },
  7: { slot: 7, label: "bottom-left", col: 0, row: 2, normX: 0.2, normY: 0.8, displayCoord: [25, -25] },
  8: { slot: 8, label: "bottom-center", col: 1, row: 2, normX: 0.5, normY: 0.8, displayCoord: [50, -25] },
  9: { slot: 9, label: "bottom-right", col: 2, row: 2, normX: 0.8, normY: 0.8, displayCoord: [75, -25] },
};

function renderAsciiGrid(occupiedSlots = [], activeSlot = null) {
  const occSet = new Set((Array.isArray(occupiedSlots) ? occupiedSlots : [occupiedSlots]).map((n) => Number(n)));
  const cell = (n) => {
    if (activeSlot !== null && Number(activeSlot) === n) return "X";
    if (occSet.has(n)) return "X";
    return String(n);
  };
  return [
    `|${cell(1)}, ${cell(2)}, ${cell(3)}|`,
    `|${cell(4)}, ${cell(5)}, ${cell(6)}|`,
    `|${cell(7)}, ${cell(8)}, ${cell(9)}|`,
  ].join("\n");
}

function computeGridPlacement({ slot = 5, canvasWidth = 1280, canvasHeight = 720, layerWidth = 320, layerHeight = 240, offsetX = 0, offsetY = 0 } = {}) {
  const s = Number(slot);
  const spec = GRID_POSITIONS[s];
  if (!spec) {
    throw new Error(`Invalid grid position "${slot}". Choose an integer 1..9.`);
  }
  const centerX = Math.round(canvasWidth * spec.normX + Number(offsetX || 0));
  const centerY = Math.round(canvasHeight * spec.normY + Number(offsetY || 0));
  const xPx = Math.max(0, Math.min(Math.max(0, canvasWidth - layerWidth), Math.round(centerX - layerWidth / 2)));
  const yPx = Math.max(0, Math.min(Math.max(0, canvasHeight - layerHeight), Math.round(centerY - layerHeight / 2)));
  return {
    slot: spec.slot,
    label: spec.label,
    display_coord: spec.displayCoord,
    display_coord_str: `(${spec.displayCoord[0]}, ${spec.displayCoord[1]})`,
    center_px: [centerX, centerY],
    top_left_px: [xPx, yPx],
    ascii_grid: renderAsciiGrid([spec.slot], spec.slot),
    summary_line: `Save at position : ${spec.slot} : (${spec.displayCoord[0]}, ${spec.displayCoord[1]})`,
  };
}

function rdpSimplify(points, epsilon = 1.4) {
  if (points.length <= 3) return points;
  let maxDist = 0;
  let index = 0;
  const [x1, y1] = points[0];
  const [x2, y2] = points[points.length - 1];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const denom = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [px, py] = points[i];
    const dist = Math.abs(dy * px - dx * py + x2 * y1 - y2 * x1) / denom;
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, index + 1), epsilon);
    const right = rdpSimplify(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [points[0], points[points.length - 1]];
}

/**
 * Trace foreground RGBA image into a real scalable Vector SVG (Marching-Squares edge chains + RDP simplification).
 */
function traceRgbaToVectorSvg(rgba, width, height, { maxDim = 256, epsilon = 1.35 } = {}) {
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const sw = Math.max(16, Math.round(width * scale));
  const sh = Math.max(16, Math.round(height * scale));
  const invX = width / sw;
  const invY = height / sh;

  // Build binary mask & average foreground color
  const mask = new Uint8Array(sw * sh);
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let fgCount = 0;
  for (let y = 0; y < sh; y += 1) {
    const sy = Math.min(height - 1, Math.floor((y / sh) * height));
    for (let x = 0; x < sw; x += 1) {
      const sx = Math.min(width - 1, Math.floor((x / sw) * width));
      const o = (sy * width + sx) * 4;
      if (rgba[o + 3] >= 128) {
        mask[y * sw + x] = 1;
        rSum += rgba[o];
        gSum += rgba[o + 1];
        bSum += rgba[o + 2];
        fgCount += 1;
      }
    }
  }

  const fillHex =
    fgCount > 0
      ? `#${[rSum / fgCount, gSum / fgCount, bSum / fgCount]
          .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
          .join("")}`
      : "#111827";

  // Extract directed boundary segments around filled cells (clockwise outer, counter-clockwise holes)
  const edgeMap = new Map();
  const addEdge = (x0, y0, x1, y1) => {
    const k = `${x0},${y0}`;
    let list = edgeMap.get(k);
    if (!list) {
      list = [];
      edgeMap.set(k, list);
    }
    list.push([x1, y1]);
  };

  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      if (!mask[y * sw + x]) continue;
      if (y === 0 || !mask[(y - 1) * sw + x]) addEdge(x, y, x + 1, y);
      if (x === sw - 1 || !mask[y * sw + x + 1]) addEdge(x + 1, y, x + 1, y + 1);
      if (y === sh - 1 || !mask[(y + 1) * sw + x]) addEdge(x + 1, y + 1, x, y + 1);
      if (x === 0 || !mask[y * sw + x - 1]) addEdge(x, y + 1, x, y);
    }
  }

  const paths = [];
  for (const [startKey, nextList] of edgeMap.entries()) {
    while (nextList.length > 0) {
      const [sx, sy] = startKey.split(",").map(Number);
      const loop = [[sx, sy]];
      let cur = nextList.pop();
      let guard = 0;
      while (cur && guard < sw * sh * 4) {
        guard += 1;
        loop.push(cur);
        if (cur[0] === sx && cur[1] === sy) break;
        const k = `${cur[0]},${cur[1]}`;
        const list = edgeMap.get(k);
        if (!list || list.length === 0) break;
        cur = list.pop();
      }
      if (loop.length >= 4) {
        // Split closed loop into two open halves before RDP so start===end never collapses the contour
        const mid = Math.floor(loop.length / 2);
        const halfA = rdpSimplify(loop.slice(0, mid + 1), epsilon);
        const halfB = rdpSimplify(loop.slice(mid), epsilon);
        const simplified = halfA.slice(0, -1).concat(halfB.slice(0, -1));
        if (simplified.length >= 3) {
          const d =
            simplified
              .map(([px, py], idx) => `${idx === 0 ? "M" : "L"}${(px * invX).toFixed(1)},${(py * invY).toFixed(1)}`)
              .join(" ") + " Z";
          paths.push(d);
        }
      }
    }
  }

  const combinedD = paths.join(" ");
  const svg = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    `  <!-- Generated by FRAYMUS fray-scrape v9.9.0 (zero-dependency contour vector tracer) -->`,
    combinedD
      ? `  <path d="${combinedD}" fill="${fillHex}" fill-rule="evenodd" stroke="none"/>`
      : `  <!-- Empty foreground mask -->`,
    `</svg>`,
    "",
  ].join("\n");

  return { svg, path_count: paths.length, fill_hex: fillHex };
}

async function decodeImageRgba(imgPath) {
  const probe = await ffprobeVideoAsync(imgPath);
  const vStream = (probe?.streams || []).find((s) => s.width && s.height) || probe?.streams?.[0];
  const width = Number(vStream?.width || 0);
  const height = Number(vStream?.height || 0);
  if (!width || !height) throw new Error(`Unable to read image dimensions: ${path.basename(imgPath)}`);
  const dec = await runFfmpegBinaryAsync(
    ["-v", "error", "-i", imgPath, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
    { captureStdout: true, timeoutMs: 30_000, label: "scrape-decode" }
  );
  return { width, height, rgba: dec.stdoutBuffer.subarray(0, width * height * 4) };
}

async function decodeScaledRgba(imgPath, targetW, targetH) {
  const dec = await runFfmpegBinaryAsync(
    [
      "-v", "error",
      "-i", imgPath,
      "-vf", `scale=${targetW}:${targetH}:flags=lanczos`,
      "-frames:v", "1",
      "-f", "rawvideo",
      "-pix_fmt", "rgba",
      "-",
    ],
    { captureStdout: true, timeoutMs: 30_000, label: "scrape-scale" }
  );
  return dec.stdoutBuffer.subarray(0, targetW * targetH * 4);
}

async function encodeRgbaToPng(rgba, width, height, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await runFfmpegBinaryAsync(
    [
      "-y", "-v", "error",
      "-f", "rawvideo", "-pix_fmt", "rgba",
      "-s", `${width}x${height}`,
      "-i", "-",
      "-frames:v", "1",
      outPath,
    ],
    { stdinBuffer: rgba, timeoutMs: 30_000, label: "scrape-encode" }
  );
}

function alphaCompositeOver(canvasRgba, canvasW, canvasH, fgRgba, fgW, fgH, offsetX, offsetY) {
  for (let y = 0; y < fgH; y += 1) {
    const cy = offsetY + y;
    if (cy < 0 || cy >= canvasH) continue;
    for (let x = 0; x < fgW; x += 1) {
      const cx = offsetX + x;
      if (cx < 0 || cx >= canvasW) continue;
      const fo = (y * fgW + x) * 4;
      const sa = fgRgba[fo + 3] / 255;
      if (sa <= 0) continue;
      const co = (cy * canvasW + cx) * 4;
      const da = canvasRgba[co + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0) continue;
      canvasRgba[co] = Math.round((fgRgba[fo] * sa + canvasRgba[co] * da * (1 - sa)) / outA);
      canvasRgba[co + 1] = Math.round((fgRgba[fo + 1] * sa + canvasRgba[co + 1] * da * (1 - sa)) / outA);
      canvasRgba[co + 2] = Math.round((fgRgba[fo + 2] * sa + canvasRgba[co + 2] * da * (1 - sa)) / outA);
      canvasRgba[co + 3] = Math.round(outA * 255);
    }
  }
}


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function vectorTrace(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  if (!Array.isArray(o.rgba)) throw new Error("vector-trace requires rgba as a number array");
  return traceRgbaToVectorSvg(Uint8Array.from(o.rgba), Number(o.width || 0), Number(o.height || 0), { maxDim: o.maxDim, epsilon: o.epsilon });
}
export function gridPlacement(opts: unknown): unknown {
  return computeGridPlacement((opts && typeof opts === "object" ? opts : {}) as any);
}
export function scrapeAsciiGrid(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return renderAsciiGrid(o.occupied ?? [], o.active ?? null);
}
export function rdpSimplifySurface(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  if (!Array.isArray(o.points)) throw new Error("rdp-simplify requires points");
  return rdpSimplify(o.points, o.epsilon ?? 1.4);
}
export function alphaComposite(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const canvas = Uint8Array.from(o.canvas ?? []);
  alphaCompositeOver(canvas, Number(o.canvasW || 0), Number(o.canvasH || 0), Uint8Array.from(o.fg ?? []), Number(o.fgW || 0), Number(o.fgH || 0), Number(o.offsetX || 0), Number(o.offsetY || 0));
  return { ok: true, canvas: Array.from(canvas) };
}
