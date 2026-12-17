// ————————————————————————————————————————————————————————————————
// visionmask.ts — the background-extraction vision arithmetic,
// extracted VERBATIM from fraymus media/backgroundExtractor.js.
// border palette estimation with cluster-distance rejection, the
// sobel edge magnitude field (3x3 convolution over BT.601 luma —
// 0.299/0.587/0.114), and the flood-fill alpha mask: seed from the
// borders, reject the background, feather the edge. deterministic
// pixel arithmetic — same rgba in, same mask out.
// ————————————————————————————————————————————————————————————————

function clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function estimateBorderPalette(rgba, w, h, explicitRgb = null) {
  if (explicitRgb) {
    return { clusters: [explicitRgb], borderVariance: 0 };
  }
  const samples = [];
  const rim = Math.max(1, Math.min(3, Math.floor(Math.min(w, h) * 0.015)));
  const strideX = Math.max(1, Math.floor(w / 120));
  const strideY = Math.max(1, Math.floor(h / 120));

  for (let y = 0; y < rim; y += 1) {
    for (let x = 0; x < w; x += strideX) {
      const i = (y * w + x) * 4;
      if (rgba[i + 3] > 20) samples.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
      const ib = ((h - 1 - y) * w + x) * 4;
      if (rgba[ib + 3] > 20) samples.push([rgba[ib], rgba[ib + 1], rgba[ib + 2]]);
    }
  }
  for (let x = 0; x < rim; x += 1) {
    for (let y = rim; y < h - rim; y += strideY) {
      const i = (y * w + x) * 4;
      if (rgba[i + 3] > 20) samples.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
      const ir = (y * w + (w - 1 - x)) * 4;
      if (rgba[ir + 3] > 20) samples.push([rgba[ir], rgba[ir + 1], rgba[ir + 2]]);
    }
  }
  if (!samples.length) {
    return { clusters: [[128, 128, 128]], borderVariance: 0 };
  }

  // Greedy quantized palette clustering (up to 4 dominant border colors)
  const buckets = new Map();
  for (const [r, g, b] of samples) {
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    let cur = buckets.get(key);
    if (!cur) {
      cur = { r: 0, g: 0, b: 0, count: 0 };
      buckets.set(key, cur);
    }
    cur.r += r;
    cur.g += g;
    cur.b += b;
    cur.count += 1;
  }

  const sorted = [...buckets.values()].sort((a, b) => b.count - a.count);
  const clusters = [];
  for (const b of sorted) {
    const c = [b.r / b.count, b.g / b.count, b.b / b.count];
    if (clusters.length === 0) {
      clusters.push(c);
      continue;
    }
    const minDist = Math.min(
      ...clusters.map((ex) => Math.hypot(c[0] - ex[0], c[1] - ex[1], c[2] - ex[2]))
    );
    if (minDist > 26 && b.count >= Math.max(3, samples.length * 0.04)) {
      clusters.push(c);
      if (clusters.length >= 4) break;
    }
  }

  // Compute average color dispersion from closest cluster
  let sumDist = 0;
  for (const [r, g, b] of samples) {
    let best = 1e9;
    for (const c of clusters) {
      const d = Math.hypot(r - c[0], g - c[1], b - c[2]);
      if (d < best) best = d;
    }
    sumDist += best;
  }
  return { clusters, borderVariance: sumDist / samples.length };
}

function minClusterDist(r, g, b, clusters) {
  let best = 1e9;
  for (let i = 0; i < clusters.length; i += 1) {
    const dr = r - clusters[i][0];
    const dg = g - clusters[i][1];
    const db = b - clusters[i][2];
    const d = Math.sqrt(dr * dr + dg * dg + db * db);
    if (d < best) best = d;
  }
  return best;
}

function computeSobelMagnitude(rgba, w, h) {
  const n = w * h;
  const luma = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const o = i * 4;
    luma[i] = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
  }
  const grad = new Float32Array(n);
  for (let y = 1; y < h - 1; y += 1) {
    const row = y * w;
    for (let x = 1; x < w - 1; x += 1) {
      const tl = luma[row - w + x - 1];
      const tc = luma[row - w + x];
      const tr = luma[row - w + x + 1];
      const ml = luma[row + x - 1];
      const mr = luma[row + x + 1];
      const bl = luma[row + w + x - 1];
      const bc = luma[row + w + x];
      const br = luma[row + w + x + 1];
      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      grad[row + x] = Math.sqrt(gx * gx + gy * gy) * 0.25;
    }
  }
  return grad;
}

function buildBuiltinAlphaMask(rgba, w, h, { tolerance = 28, featherPx = 2, explicitRgb = null } = {}) {
  const n = w * h;
  const { clusters } = estimateBorderPalette(rgba, w, h, explicitRgb);
  const grad = computeSobelMagnitude(rgba, w, h);

  const visited = new Uint8Array(n);
  const isBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;

  const seedTol = tolerance * 1.18;
  const edgeBarrier = Math.max(26, tolerance * 1.45);
  const stepTol = Math.max(14, tolerance * 0.85);

  const trySeed = (idx) => {
    if (visited[idx]) return;
    const o = idx * 4;
    if (rgba[o + 3] < 16 || minClusterDist(rgba[o], rgba[o + 1], rgba[o + 2], clusters) <= seedTol) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x += 1) {
    trySeed(x);
    trySeed((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y += 1) {
    trySeed(y * w);
    trySeed(y * w + (w - 1));
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const co = cur * 4;
    const cr = rgba[co];
    const cg = rgba[co + 1];
    const cb = rgba[co + 2];

    const checkNeighbor = (nx, ny) => {
      const ni = ny * w + nx;
      if (visited[ni]) return;
      const no = ni * 4;
      if (rgba[no + 3] < 16) {
        visited[ni] = 1;
        isBg[ni] = 1;
        queue[tail++] = ni;
        return;
      }
      const nr = rgba[no];
      const ng = rgba[no + 1];
      const nb = rgba[no + 2];
      const dCluster = minClusterDist(nr, ng, nb, clusters);
      const dStep = Math.hypot(nr - cr, ng - cg, nb - cb);
      const matchesBg =
        (dCluster <= tolerance && grad[ni] <= edgeBarrier && dStep <= stepTol) ||
        (dCluster <= tolerance * 0.58 && dStep <= stepTol * 1.15);
      if (matchesBg) {
        visited[ni] = 1;
        isBg[ni] = 1;
        queue[tail++] = ni;
      }
    };

    if (cx > 0) checkNeighbor(cx - 1, cy);
    if (cx + 1 < w) checkNeighbor(cx + 1, cy);
    if (cy > 0) checkNeighbor(cx, cy - 1);
    if (cy + 1 < h) checkNeighbor(cx, cy + 1);
  }

  // Raw foreground alpha (255 = fg, 0 = bg)
  let alpha = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    const origA = rgba[i * 4 + 3];
    alpha[i] = isBg[i] ? 0 : origA;
  }

  // Single-pass morphological despeckle (remove isolated 1px noise)
  const cleaned = new Uint8Array(alpha);
  for (let y = 1; y < h - 1; y += 1) {
    const row = y * w;
    for (let x = 1; x < w - 1; x += 1) {
      const idx = row + x;
      let fgNeighbors = 0;
      if (alpha[idx - w - 1] > 127) fgNeighbors += 1;
      if (alpha[idx - w] > 127) fgNeighbors += 1;
      if (alpha[idx - w + 1] > 127) fgNeighbors += 1;
      if (alpha[idx - 1] > 127) fgNeighbors += 1;
      if (alpha[idx + 1] > 127) fgNeighbors += 1;
      if (alpha[idx + w - 1] > 127) fgNeighbors += 1;
      if (alpha[idx + w] > 127) fgNeighbors += 1;
      if (alpha[idx + w + 1] > 127) fgNeighbors += 1;
      if (alpha[idx] === 0 && fgNeighbors >= 6) cleaned[idx] = 255;
      else if (alpha[idx] > 127 && fgNeighbors <= 1) cleaned[idx] = 0;
    }
  }
  alpha = cleaned;

  // Separable boundary-only feathering for smooth anti-aliased cutout edges
  const radius = clampInt(featherPx, 0, 8, 2);
  if (radius > 0) {
    const temp = new Float32Array(n);
    const blurred = new Uint8Array(n);
    const inv = 1 / (2 * radius + 1);
    for (let y = 0; y < h; y += 1) {
      const row = y * w;
      for (let x = 0; x < w; x += 1) {
        let sum = 0;
        for (let k = -radius; k <= radius; k += 1) {
          const sx = x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k;
          sum += alpha[row + sx];
        }
        temp[row + x] = sum * inv;
      }
    }
    for (let y = 0; y < h; y += 1) {
      const row = y * w;
      for (let x = 0; x < w; x += 1) {
        let sum = 0;
        for (let k = -radius; k <= radius; k += 1) {
          const sy = y + k < 0 ? 0 : y + k >= h ? h - 1 : y + k;
          sum += temp[sy * w + x];
        }
        blurred[row + x] = Math.round(sum * inv);
      }
    }
    alpha = blurred;
  }

  return { alpha, primaryBgRgb: clusters[0] || [128, 128, 128] };
}


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function visionSobel(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const rgba = new Uint8Array(o?.rgba ?? []);
  const w = Number(o?.w ?? 0), h = Number(o?.h ?? 0);
  if (!w || !h || rgba.length < w * h * 4) return { ok: false, error: "rgba must be w*h*4 bytes" };
  const grad = computeSobelMagnitude(rgba, w, h);
  return { ok: true, gradient: Array.from(grad), w, h };
}
export function visionPalette(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const rgba = new Uint8Array(o?.rgba ?? []);
  const w = Number(o?.w ?? 0), h = Number(o?.h ?? 0);
  if (!w || !h || rgba.length < w * h * 4) return { ok: false, error: "rgba must be w*h*4 bytes" };
  return { ok: true, palette: estimateBorderPalette(rgba, w, h, o?.explicitRgb ?? null) };
}
export function visionAlphaMask(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const rgba = new Uint8Array(o?.rgba ?? []);
  const w = Number(o?.w ?? 0), h = Number(o?.h ?? 0);
  if (!w || !h || rgba.length < w * h * 4) return { ok: false, error: "rgba must be w*h*4 bytes" };
  const mask = buildBuiltinAlphaMask(rgba, w, h, { tolerance: o?.tolerance ?? 28, featherPx: o?.featherPx ?? 2, explicitRgb: o?.explicitRgb ?? null });
  return { ok: true, mask: Array.from(mask), w, h };
}
