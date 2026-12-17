// ————————————————————————————————————————————————————————————————
// gauntletarithmetic.ts — the adversarial evaluation arithmetic,
// ported VERBATIM in logic from the phi-harmonic gauntlet-loop skill
// (scripts/gauntlet_loop.py). deterministic sha256-seeded challenge
// generation with exact ground truth — the same seed always yields
// the same challenge on any machine. the anti-bluffer defense:
// confident-empty tokens without computational payload score 0.032.
// the 8-brain multi-perspective critique: phi-weighted votes, 6/8
// consensus required. clocks stripped per lattice doctrine — the
// arithmetic is a pure function of seed and difficulty.
// ————————————————————————————————————————————————————————————————

import crypto from "node:crypto";

const PHI = 1.618033988749895;
const PHI_INV = 0.618033988749895;
const CONSCIOUSNESS_OPTIMAL = 0.7567;

const BRAIN_ARCHETYPES = [
  "PHYSICAL", "QUANTUM", "FRACTAL", "CREATIVE",
  "LOGICAL", "EMOTIONAL", "SPIRITUAL", "TACHYONIC",
];

function generateChallenge(seed: number, difficulty: number) {
  const h = crypto.createHash("sha256").update(`seed:${seed}:diff:${difficulty}`).digest("hex");
  const valA = (parseInt(h.slice(0, 8), 16) % (10 * difficulty)) + 1;
  const valB = (parseInt(h.slice(8, 16), 16) % (5 * difficulty)) + 1;
  const opSelector = parseInt(h.slice(16, 20), 16) % 4;

  let op: string, expected: number, expr: string;
  if (opSelector === 0) {
    op = "ADD";
    expected = valA + valB;
    expr = `${valA} + ${valB}`;
  } else if (opSelector === 1) {
    op = "SUB";
    expected = valA - valB;
    expr = `${valA} - ${valB}`;
  } else if (opSelector === 2) {
    op = "MUL";
    expected = valA * valB;
    expr = `${valA} * ${valB}`;
  } else {
    op = "POW_MOD";
    const exp = (valB % 4) + 1;
    expected = Math.pow(valA, exp);
    expr = `${valA} ^ ${exp}`;
  }

  return {
    challenge_id: `c_${seed}_${difficulty}_${h.slice(0, 6)}`,
    difficulty,
    seed,
    expression: expr,
    op,
    ground_truth: expected,
    // created_at stripped — invented time is not lattice arithmetic
  };
}

function detectBluffer(outputStr: string): [boolean, number] {
  const blufferFlags = ["NEURAL_ACTIVATE", "CONFIDENT_SOLVED", "AI_PREDICTION", "TRUST_ME"];
  const lowerOut = outputStr.toLowerCase();
  for (const flag of blufferFlags) {
    if (lowerOut.includes(flag.toLowerCase()) && !/[0-9]/.test(outputStr)) {
      return [true, 0.032];
    }
  }
  return [false, 1.0];
}

function evaluateBrains(score: number, quality: number) {
  let approvals = 0;
  const votes: Record<string, boolean> = {};
  for (let i = 0; i < BRAIN_ARCHETYPES.length; i++) {
    const brain = BRAIN_ARCHETYPES[i];
    const weight = Math.pow(PHI, i % 3) % 1.0;
    const vote = (quality * 0.7 + weight * 0.3) >= 0.50;
    votes[brain] = vote;
    if (vote) approvals += 1;
  }
  const passed = approvals >= 6;
  const consciousness = CONSCIOUSNESS_OPTIMAL * (1.0 + (0.5 - Math.abs(1.0 - score)) * PHI_INV);
  return {
    passed,
    approvals: `${approvals}/8`,
    consensus: passed,
    votes,
    consciousness: Math.round(consciousness * 10000) / 10000,
  };
}

// python math.isclose with rel_tol=1e-5, abs_tol=0.0 — verbatim semantics
function pyIsClose(a: number, b: number, relTol = 1e-5, absTol = 0.0): boolean {
  return Math.abs(a - b) <= Math.max(relTol * Math.max(Math.abs(a), Math.abs(b)), absTol);
}

function scoreAnswer(groundTruth: number, actualRaw: string) {
  const [isBluff, penalty] = detectBluffer(actualRaw);
  const actual = parseFloat(actualRaw);
  if (isBluff) return { score: penalty, is_correct: false };
  if (!Number.isNaN(actual) && pyIsClose(actual, groundTruth)) return { score: 1.0, is_correct: true };
  return { score: 0.0, is_correct: false };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function gauntletChallenge(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return generateChallenge(Number(o?.seed ?? 7), Number(o?.difficulty ?? 3));
}
export function gauntletDetectBluffer(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const [isBluff, penalty] = detectBluffer(String(o?.output ?? (typeof opts === "string" ? opts : "")));
  return { ok: true, is_bluffer: isBluff, penalty };
}
export function gauntletEvaluateBrains(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return evaluateBrains(Number(o?.score ?? 0), Number(o?.quality ?? 0));
}
export function gauntletScoreAnswer(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const r = scoreAnswer(Number(o?.ground_truth ?? 0), String(o?.output ?? ""));
  const critique = evaluateBrains(r.score, r.is_correct ? 1.0 : 0.2);
  return { ok: true, ...r, critique };
}
export function gauntletSeedProgression(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const start = Number(o?.seed ?? 7);
  const trials = Number(o?.trials ?? 4);
  return { ok: true, seeds: Array.from({ length: trials }, (_, i) => start + i * 13) };
}
