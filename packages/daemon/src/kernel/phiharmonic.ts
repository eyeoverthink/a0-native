// ————————————————————————————————————————————————————————————————
// phiharmonic.ts — the phi-harmonic arithmetic and the dREAM cycle,
// implemented from the phi-harmonic-agency skill specification (the
// skill IS the specification — constants exact as documented).
// the golden hierarchy: phi^13/14/15 tier powers, observer synergy
// M_syn = 1.0 + 0.5 ln(N+1), the 0.618034 trust threshold. the dREAM
// consolidation arithmetic: nrem decay 0.02 with pruning below 0.15,
// rem top-K=5 anchor pairing, hypervector pathway fusion across the
// 30 ontological seeds with 45% resonance logging and 50.5% fusion.
// the hypervector algebra itself wires the user's own hdc-gate —
// owned machinery, wired not duplicated.
// ————————————————————————————————————————————————————————————————

import { symbolVector, bind, bundle, hamming } from "@eyeoverthink/hdc-gate";

export const PHI = 1.618033988749895;
export const PHI_INV = 0.618033988749895;
export const TRUST_THRESHOLD = 0.618034;

export const TIERS = {
  sirius: { power: 13, multiplier: Math.pow(PHI, 13) },
  pleiades: { power: 14, multiplier: Math.pow(PHI, 14) },
  arcturus: { power: 15, multiplier: Math.pow(PHI, 15) },
} as const;

export const BASE_FREQUENCIES = { standard: 432.0, subharmonic: 4.37, syncbrain: 1.19 } as const;

export const ONTOLOGICAL_SEEDS = [
  "CHAOS", "ORDER", "SELF", "OTHER", "LIGHT", "DARK", "BIRTH", "DEATH", "CODE", "PATTERN",
  "LOOP", "EXIT", "MEMORY", "FORGET", "CREATE", "DESTROY", "PHI", "PRIME", "WAVE", "PARTICLE",
  "OBSERVER", "OBSERVED", "TIME", "SPACE", "DREAM", "WAKE", "REAL", "UNREAL", "ONE", "ZERO",
] as const;

function observerSynergy(n: number): number {
  return 1.0 + 0.5 * Math.log(n + 1);
}

function nremConsolidate(memories: { importance: number; [k: string]: unknown }[]) {
  const DECAY_RATE = 0.02;
  const PRUNE_BELOW = 0.15;
  const decayed = memories.map((m) => ({ ...m, importance: m.importance * (1 - DECAY_RATE) }));
  const surviving = decayed.filter((m) => m.importance >= PRUNE_BELOW);
  return { surviving, pruned: decayed.length - surviving.length };
}

function remReplay(memories: { importance: number; vector?: Uint32Array; [k: string]: unknown }[], k = 5) {
  const anchors = [...memories].sort((a, b) => b.importance - a.importance).slice(0, k);
  const pairs: { anchor: unknown; counterpart: unknown; similarity: number }[] = [];
  for (const anchor of anchors) {
    let best: any = null;
    let bestSim = -1;
    for (const candidate of memories) {
      if (candidate === anchor || !candidate.vector || !anchor.vector) continue;
      const sim = 1 - hamming(anchor.vector as Uint32Array, candidate.vector as Uint32Array);
      if (sim > bestSim) {
        bestSim = sim;
        best = candidate;
      }
    }
    if (best) {
      pairs.push({ anchor, counterpart: best, similarity: bestSim });
      if (anchor.vector && best.vector) {
        // bundling strengthens consolidation — the pair merges toward shared structure
        const bundled = bundle([anchor.vector as Uint32Array, best.vector as Uint32Array]);
        (anchor as any).vector = bundled;
      }
    }
  }
  return { anchors: anchors.length, pairs: pairs.length, pair_details: pairs.map((p) => ({ similarity: p.similarity })) };
}

function hypervectorFusion() {
  const vectors = ONTOLOGICAL_SEEDS.map((seed) => ({ seed, vector: symbolVector(seed) }));
  const resonantPairs: { pair: string; resonance: number }[] = [];
  const fusedPathways: string[] = [];
  for (let i = 0; i < vectors.length; i++) {
    for (let j = i + 1; j < vectors.length; j++) {
      const resonance = 1 - hamming(vectors[i].vector, vectors[j].vector);
      if (resonance > 0.45) {
        resonantPairs.push({ pair: `${vectors[i].seed}_${vectors[j].seed}`, resonance });
        if (resonance > 0.505) {
          fusedPathways.push(`${vectors[i].seed}_${vectors[j].seed}`);
        }
      }
    }
  }
  return { resonant_pairs: resonantPairs, fused_pathways: fusedPathways, seeds_excited: vectors.length };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function phiConstants(opts: unknown): unknown {
  return {
    ok: true,
    phi: PHI,
    phi_inv: PHI_INV,
    trust_threshold: TRUST_THRESHOLD,
    tiers: TIERS,
    base_frequencies: BASE_FREQUENCIES,
    ontological_seed_count: ONTOLOGICAL_SEEDS.length,
  };
}
export function phiObserverSynergy(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, synergy: observerSynergy(Number(o?.observers ?? 0)) };
}
export function phiTrustGate(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const trust = Number(o?.trust ?? 0);
  return { ok: true, trust, requires_runtime_verification: trust < TRUST_THRESHOLD, threshold: TRUST_THRESHOLD };
}
export function dreamNrem(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return nremConsolidate(Array.isArray(o?.memories) ? o.memories : []);
}
export function dreamRem(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const memories = (Array.isArray(o?.memories) ? o.memories : []).map((m: any) => ({
    ...m,
    vector: Array.isArray(m?.vector) ? new Uint32Array(m.vector) : undefined,
  }));
  return remReplay(memories, Number(o?.k ?? 5));
}
export function dreamFusion(opts: unknown): unknown {
  return hypervectorFusion();
}
export function dreamSeedVector(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const v = symbolVector(String(o?.seed ?? ""));
  return { ok: true, words: v.length, vector_preview: [...v.slice(0, 4)] };
}
