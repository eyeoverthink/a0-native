// ————————————————————————————————————————————————————————————————
// forgegeom.ts — the manufacturing geometry compilers, extracted
// VERBATIM from fraymus-logic-agent/server/media/creativeForgeExpansion.js.
// buildVinylCutSvg: raster grid → closed contour vector paths per tone
// layer, Cricut/Silhouette plotter-ready, zero pixel-rect cheating —
// real contour tracing. buildReliefStlAscii: raster grid → ASCII STL
// heightfield relief mesh, printable geometry. the pack generator
// stays product-side (fs/db); the geometry is pure.
// ————————————————————————————————————————————————————————————————

function buildVinylCutSvg(grid, w, h, { tones = 2, mirrored = false, title = "Stencil" } = {}) {
  const cell = 10;
  const palette = tones === 1 ? ["#111111"] : tones === 2 ? ["#111111", "#64748b"] : ["#0f172a", "#475569", "#94a3b8"];

  // Trace closed continuous contour vector paths per tone layer (Cricut/Silhouette plotter-ready, zero pixel <rect> grid)
  const layers = [];
  for (let toneIdx = 0; toneIdx < palette.length; toneIdx++) {
    const inside = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return false;
      const gx = mirrored ? w - 1 - x : x;
      const lum = grid[y * w + gx] ?? 255;
      const level = Math.floor((lum / 256) * (palette.length + 1));
      return level === toneIdx;
    };

    const nextMap = new Map();
    const addEdge = (x0, y0, x1, y1) => {
      const k = `${x0},${y0}`;
      if (!nextMap.has(k)) nextMap.set(k, []);
      nextMap.get(k).push([x1, y1]);
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!inside(x, y)) continue;
        if (!inside(x, y - 1)) addEdge(x, y, x + 1, y);
        if (!inside(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
        if (!inside(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
        if (!inside(x - 1, y)) addEdge(x, y + 1, x, y);
      }
    }

    const pathParts = [];
    for (const [startKey, targets] of nextMap.entries()) {
      while (targets.length > 0) {
        const [sx, sy] = startKey.split(",").map(Number);
        const loop = [[sx, sy]];
        let [cx, cy] = targets.pop();
        let guard = w * h * 4 + 16;
        while ((cx !== sx || cy !== sy) && guard-- > 0) {
          loop.push([cx, cy]);
          const outs = nextMap.get(`${cx},${cy}`);
          if (!outs || outs.length === 0) break;
          [cx, cy] = outs.pop();
        }
        // Collapse collinear intermediate vertices for clean plotter cut lines
        const simplified = [];
        for (let i = 0; i < loop.length; i++) {
          const prev = loop[(i - 1 + loop.length) % loop.length];
          const curr = loop[i];
          const next = loop[(i + 1) % loop.length];
          const collinearX = prev[0] === curr[0] && curr[0] === next[0];
          const collinearY = prev[1] === curr[1] && curr[1] === next[1];
          if (!collinearX && !collinearY) simplified.push(curr);
        }
        if (simplified.length >= 3) {
          const cmds = simplified.map(([px, py], idx) => `${idx === 0 ? "M" : "L"}${px * cell} ${py * cell}`);
          pathParts.push(`${cmds.join(" ")} Z`);
        }
      }
    }

    if (pathParts.length > 0) {
      layers.push(
        `  <g id="tone-layer-${toneIdx + 1}" data-tone="${toneIdx + 1}">\n    <path d="${pathParts.join(" ")}" fill="${palette[toneIdx]}" fill-rule="evenodd"/>\n  </g>`
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w * cell} ${h * cell}" width="${w * cell}" height="${h * cell}">
  <title>${title}${mirrored ? " (HTV MIRRORED)" : ""}</title>
${layers.join("\n")}
</svg>`;
}

function buildReliefStlAscii(grid, w, h, { widthMm = 120, heightMm = 120, baseMm = 1.6, reliefMm = 2.4 } = {}) {
  const dx = widthMm / w;
  const dy = heightMm / h;
  const facets = [];

  const addTri = (a, b, c) => {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    facets.push(
      `  facet normal ${nx.toFixed(4)} ${ny.toFixed(4)} ${nz.toFixed(4)}`,
      `    outer loop`,
      `      vertex ${a[0].toFixed(3)} ${a[1].toFixed(3)} ${a[2].toFixed(3)}`,
      `      vertex ${b[0].toFixed(3)} ${b[1].toFixed(3)} ${b[2].toFixed(3)}`,
      `      vertex ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`,
      `    endloop`,
      `  endfacet`
    );
  };
  const addQuad = (p0, p1, p2, p3) => {
    addTri(p0, p1, p2);
    addTri(p0, p2, p3);
  };

  // Build continuous (w+1) x (h+1) vertex height lattice (genus-0 closed 2-manifold: V - E + F = 2, zero T-junctions)
  const vTop = Array.from({ length: h + 1 }, (_, vy) =>
    Array.from({ length: w + 1 }, (_, vx) => {
      const px = Number((vx * dx).toFixed(3));
      const py = Number(((h - vy) * dy).toFixed(3));
      // Outer border vertices sit cleanly on baseMm; interior vertices sample surrounding grayscale darkness
      let z = baseMm;
      if (vx > 0 && vx < w && vy > 0 && vy < h) {
        const lum =
          ((grid[(vy - 1) * w + (vx - 1)] ?? 255) +
            (grid[(vy - 1) * w + vx] ?? 255) +
            (grid[vy * w + (vx - 1)] ?? 255) +
            (grid[vy * w + vx] ?? 255)) /
          4;
        const darkness = 1 - lum / 255;
        z = baseMm + (darkness > 0.2 ? darkness * reliefMm : 0);
      }
      return [px, py, Number(z.toFixed(3))];
    })
  );
  const vBot = Array.from({ length: h + 1 }, (_, vy) =>
    Array.from({ length: w + 1 }, (_, vx) => [
      Number((vx * dx).toFixed(3)),
      Number(((h - vy) * dy).toFixed(3)),
      0,
    ])
  );

  // Top (+Z) and Bottom (-Z) manifold surfaces
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      addQuad(vTop[y + 1][x], vTop[y + 1][x + 1], vTop[y][x + 1], vTop[y][x]);
      addQuad(vBot[y + 1][x], vBot[y][x], vBot[y][x + 1], vBot[y + 1][x + 1]);
    }
  }
  // 4 watertight perimeter walls sharing exact top & bottom lattice vertices
  for (let x = 0; x < w; x++) {
    addQuad(vBot[h][x], vBot[h][x + 1], vTop[h][x + 1], vTop[h][x]); // South (-Y)
    addQuad(vBot[0][x + 1], vBot[0][x], vTop[0][x], vTop[0][x + 1]); // North (+Y)
  }
  for (let y = 0; y < h; y++) {
    addQuad(vBot[y][0], vBot[y + 1][0], vTop[y + 1][0], vTop[y][0]); // West (-X)
    addQuad(vBot[y + 1][w], vBot[y][w], vTop[y][w], vTop[y + 1][w]); // East (+X)
  }

  return `solid fraymus_stencil_relief\n${facets.join("\n")}\nendsolid fraymus_stencil_relief\n`;
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function vinylCutSvg(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as any;
  return buildVinylCutSvg(o.grid ?? [], o.w ?? 0, o.h ?? 0, { tones: o.tones, mirrored: o.mirrored, title: o.title });
}
export function reliefStl(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as any;
  return buildReliefStlAscii(o.grid ?? [], o.w ?? 0, o.h ?? 0, { widthMm: o.widthMm, heightMm: o.heightMm, baseMm: o.baseMm, reliefMm: o.reliefMm, title: o.title });
}
