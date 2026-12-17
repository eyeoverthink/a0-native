// kernel/gauntlet.ts — the measurement instrument.
// extraction of the gauntlet-loop skill, judged honestly:
//
//   KEPT — the doctrine: seeded deterministic challenges, ground truth
//   calculated BEFORE the question exists, exact scoring never LLM judgment,
//   replay-by-seed so any verdict can be re-examined, the audit in the ledger.
//
//   DISCARDED — the theater: the "8 brains" were one formula wearing eight
//   hats — quality*0.7+weight*0.3 applied eight times is one vote, not a
//   consensus. for deterministic work there is exactly one right answer and
//   voting is meaningless — the skill itself says never judge deterministic
//   output with anything but the answer key. the phi-weighted arithmetic is
//   numerology and the factory does not run on numerology.
//
//   DEEPENED — the measurement measures the REAL PATH. trials are ordinary
//   floor tasks in a gauntlet mission — claimed, leased, verified by the same
//   machinery as production. a verdict measured off-path would be theater.
//   and the family that matters is instruction-following: the capability the
//   floor actually needs, proven wanting in the 2026-12-17 measurement arc.
import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { event } from "./factory.ts";

export interface Challenge {
  challengeId: string;
  family: string;
  difficulty: number;
  seed: number;
  prompt: string;
  // the answer key exists before the question is ever posted — the checks
  // ARE the ground truth, pre-calculated, exact, replayable
  checks: Array<{ kind: string; spec: Record<string, any> }>;
  groundTruth: string;
}

function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

// deterministic in the mathematical sense: same family+seed+difficulty+index
// yields the same challenge on any machine, any year, forever
export function generateChallenge(family: string, seed: number, difficulty: number, index: number): Challenge {
  const h = sha256(`gauntlet:${family}:${seed}:${difficulty}:${index}`);
  const n = (hex: string, mod: number) => (parseInt(hex, 16) % mod) + 1;

  if (family === "instruction-following") {
    // the capability the floor actually needs: read instructions, produce an
    // exact artifact, stop. lines are deterministic nonsense-words so no
    // model can answer from memory — the answer exists ONLY in the contract.
    const words = ["lattice", "anvil", "signal", "marrow", "cipher", "beacon", "furrow", "lumen"];
    const count = Math.min(2 + (difficulty % 3), 4);
    const lines: string[] = [];
    for (let i = 0; i < count; i++) {
      const w = words[parseInt(h.slice(i * 2, i * 2 + 2), 16) % words.length];
      lines.push(`${w}-${n(h.slice(8 + i * 4, 12 + i * 4), 90 + difficulty * 10)}`);
    }
    const fname = `answer-${h.slice(0, 6)}.txt`;
    const content = lines.join("\n");
    return {
      challengeId: `if_${seed}_${difficulty}_${index}_${h.slice(0, 6)}`,
      family, difficulty, seed,
      prompt:
        `Write the file ${fname} in your workspace containing EXACTLY these ${count} lines, nothing more, nothing less:\n` +
        lines.map((l) => `  ${l}`).join("\n") +
        `\nWrite it ONCE. Do not re-read it, do not re-write it, do not polish it. ` +
        `When the write is done, end your turn saying done.`,
      checks: [
        { kind: "file_exists", spec: { path: fname } },
        { kind: "file_contains", spec: { path: fname, text: lines[0] } },
        { kind: "file_contains", spec: { path: fname, text: lines[lines.length - 1] } },
      ],
      groundTruth: content,
    };
  }

  if (family === "arithmetic") {
    // the original gauntlet's family, ported faithfully: exact numeric truth,
    // pre-calculated, epsilon-free for the operations used
    const a = n(h.slice(0, 4), 10 * difficulty);
    const b = n(h.slice(4, 8), 5 * difficulty);
    const opSel = parseInt(h.slice(8, 10), 16) % 3;
    const [expr, expected] =
      opSel === 0 ? [`${a} + ${b}`, a + b] : opSel === 1 ? [`${a} * ${b}`, a * b] : [`${a} - ${b}`, a - b];
    const fname = `calc-${h.slice(0, 6)}.txt`;
    return {
      challengeId: `ar_${seed}_${difficulty}_${index}_${h.slice(0, 6)}`,
      family, difficulty, seed,
      prompt:
        `Compute exactly: ${expr}\n` +
        `Write ONLY the final number into the file ${fname} in your workspace — no working, no words, just the number. ` +
        `Then end your turn saying done.`,
      checks: [
        { kind: "file_exists", spec: { path: fname } },
        { kind: "file_contains", spec: { path: fname, text: String(expected) } },
      ],
      groundTruth: String(expected),
    };
  }

  throw new Error(`unknown gauntlet family: ${family} — the instrument measures only what it can score exactly`);
}

export function createGauntletTables(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS gauntlets (
      id TEXT PRIMARY KEY,
      mission_id TEXT NOT NULL,
      family TEXT NOT NULL,
      difficulty INTEGER NOT NULL,
      trials INTEGER NOT NULL,
      seed INTEGER NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      verdict TEXT,
      settled_at TEXT
    )
  `);
}

// a gauntlet is a mission; its trials are ordinary floor tasks. nothing about
// their execution is special — that is the point of the instrument.
export function planGauntlet(opts: {
  family: string;
  difficulty: number;
  trials: number;
  seed: number;
}): { challenges: Challenge[] } {
  const challenges: Challenge[] = [];
  for (let i = 0; i < opts.trials; i++) {
    challenges.push(generateChallenge(opts.family, opts.seed, opts.difficulty, i));
  }
  return { challenges };
}

// the verdict is arithmetic, never judgment: pass rate over settled trials.
// unsettled trials are not failures — they are measurements not yet taken.
export function computeVerdict(db: DatabaseSync, gauntletId: string): {
  settled: boolean;
  total: number;
  passed: number;
  failed: number;
  pending: number;
  passRate: number;
  verdict: string;
} {
  const g = db.prepare("SELECT * FROM gauntlets WHERE id = ?").get(gauntletId) as any;
  if (!g) throw new Error(`unknown gauntlet: ${gauntletId}`);
  const tasks = db.prepare("SELECT id, state, title FROM tasks WHERE mission_id = ?").all(g.mission_id) as any[];
  const total = tasks.length;
  const passed = tasks.filter((t) => t.state === "verified").length;
  const failed = tasks.filter((t) => t.state === "failed" || t.state === "blocked" || t.state === "cancelled").length;
  const pending = total - passed - failed;
  const settled = pending === 0 && total > 0;
  const passRate = total ? passed / total : 0;
  const verdict = !settled
    ? "measuring"
    : passRate >= 0.75
      ? "capable"
      : passRate >= 0.618
        ? "marginal"
        : "incapable";
  if (settled && !g.settled_at) {
    db.prepare("UPDATE gauntlets SET verdict = ?, settled_at = datetime('now') WHERE id = ?").run(verdict, gauntletId);
    event(db, g.mission_id, g.mission_id, "gauntlet_settled", "kwant", {
      gauntlet: gauntletId,
      family: g.family,
      verdict,
      pass_rate: passRate,
      passed,
      total,
    }, null, null);
  }
  return { settled, total, passed, failed, pending, passRate, verdict };
}

export function recordGauntlet(db: DatabaseSync, opts: {
  missionId: string;
  family: string;
  difficulty: number;
  trials: number;
  seed: number;
  createdBy: string;
}): string {
  createGauntletTables(db);
  const id = randomUUID();
  db.prepare(
    "INSERT INTO gauntlets (id, mission_id, family, difficulty, trials, seed, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, opts.missionId, opts.family, opts.difficulty, opts.trials, opts.seed, opts.createdBy);
  return id;
}

export function listGauntlets(db: DatabaseSync): any[] {
  createGauntletTables(db);
  return db.prepare("SELECT * FROM gauntlets ORDER BY created_at DESC LIMIT 50").all();
}
