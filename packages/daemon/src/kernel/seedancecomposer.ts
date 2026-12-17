// ————————————————————————————————————————————————————————————————
// seedancecomposer.ts — the seedance 2.5 multi-shot prompt grammar,
// implemented from the user's own skill (seedance-2-5-prompter) as a
// deterministic compiler. spec-derived: the skill IS the authoritative
// specification — a compilation grammar, not a runtime. the laws:
//
//   1. NINE SECTIONS, FIXED ORDER — goal, references, continuity,
//      shot blocks, visual style, camera+performance, audio,
//      exclusions, maintain consistency
//   2. SHOT BLOCKS REPEAT PER CUT — the other eight appear exactly once
//   3. RELATIVE TIMES INSIDE EACH GENERATION — adjacent cuts share an
//      endpoint: shot N's end is shot N+1's start, verified arithmetically
//   4. DIEGETIC CUES IN ANGLE BRACKETS, spoken words in braces, the
//      instruction "No music" in scene audio
//   5. SPOKEN WORDS BELONG TO THE NAMED SPEAKER ONLY — the listener's
//      mouth stays at rest
//
// the compiler emits the canonical prompt text AND validates the
// temporal algebra — a shot sequence whose endpoints do not chain is
// refused with the arithmetic shown.
// ————————————————————————————————————————————————————————————————

export interface SeedanceShot {
  index: number;
  start_s: number;
  end_s: number;
  cut: string; // "HARD CUT" etc
  framing_action_endpose: string;
}

export interface SeedanceScene {
  goal: string;
  references: string[];
  continuity: string;
  shots: SeedanceShot[];
  visual_style: string;
  camera_performance: string;
  audio_cues: string[]; // diegetic cues, emitted in angle brackets
  speaker_lines: { speaker: string; ref: string; line: string }[];
  exclusions: string[];
  consistency_constants: string;
}

function fmtTime(sec: number): string {
  return `${Number(sec)}s`;
}

export function validateShotChain(shots: SeedanceShot[]): { ok: boolean; violations: string[]; total_s: number } {
  const violations: string[] = [];
  const sorted = [...shots].sort((a, b) => a.start_s - b.start_s);
  for (let i = 0; i < sorted.length; i++) {
    const sh = sorted[i];
    if (!(sh.end_s > sh.start_s)) violations.push(`shot ${sh.index}: end ${sh.end_s}s must exceed start ${sh.start_s}s — a shot is duration or it is nothing`);
    if (i > 0) {
      const prev = sorted[i - 1];
      if (prev.end_s !== sh.start_s) {
        violations.push(`adjacent cuts share an endpoint — shot ${prev.index} ends ${prev.end_s}s but shot ${sh.index} starts ${sh.start_s}s (gap ${sh.start_s - prev.end_s}s)`);
      }
    }
  }
  const total = sorted.length ? sorted[sorted.length - 1].end_s - sorted[0].start_s : 0;
  return { ok: violations.length === 0, violations, total_s: total };
}

export function compileSeedancePrompt(scene: SeedanceScene): { ok: boolean; prompt?: string; violations?: string[]; shot_count?: number; total_s?: number } {
  const shots = Array.isArray(scene?.shots) ? scene.shots : [];
  if (!shots.length) return { ok: false, violations: ["a generation without shots compiles nothing"] };
  const chain = validateShotChain(shots);
  if (!chain.ok) return { ok: false, violations: chain.violations };

  const sections: string[] = [];
  sections.push(`[GOAL]
${scene.goal}`);
  sections.push(`[REFERENCES]
${(scene.references || []).join("\n")}`);
  sections.push(`[CONTINUITY]
${scene.continuity}`);
  const sorted = [...shots].sort((a, b) => a.start_s - b.start_s);
  for (const sh of sorted) {
    sections.push(`[SHOT ${sh.index} | ${fmtTime(sh.start_s)}-${fmtTime(sh.end_s)} | ${sh.cut || "HARD CUT"}]
${sh.framing_action_endpose}`);
  }
  sections.push(`[VISUAL STYLE]
${scene.visual_style}`);
  sections.push(`[CAMERA AND PERFORMANCE]
${scene.camera_performance}`);
  // the audio law: No music first, then diegetic cues in angle brackets,
  // then spoken lines — speaker-attributed, words in braces
  const audioLines = ["No music"];
  for (const cue of scene.audio_cues || []) audioLines.push(`<${cue}>`);
  for (const line of scene.speaker_lines || []) audioLines.push(`${line.speaker} ${line.ref}: {${line.line}}`);
  sections.push(`[AUDIO]
${audioLines.join("\n")}`);
  sections.push(`[EXCLUSIONS]
${(scene.exclusions || []).join("\n")}`);
  sections.push(`[MAINTAIN CONSISTENCY]
${scene.consistency_constants}`);
  return { ok: true, prompt: sections.join("\n\n"), shot_count: sorted.length, total_s: chain.total_s };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function seedanceCompile(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return compileSeedancePrompt({
    goal: String(o?.goal ?? ""),
    references: Array.isArray(o?.references) ? o.references.map(String) : [],
    continuity: String(o?.continuity ?? ""),
    shots: Array.isArray(o?.shots) ? o.shots : [],
    visual_style: String(o?.visual_style ?? ""),
    camera_performance: String(o?.camera_performance ?? ""),
    audio_cues: Array.isArray(o?.audio_cues) ? o.audio_cues.map(String) : [],
    speaker_lines: Array.isArray(o?.speaker_lines) ? o.speaker_lines : [],
    exclusions: Array.isArray(o?.exclusions) ? o.exclusions.map(String) : [],
    consistency_constants: String(o?.consistency_constants ?? ""),
  });
}
export function seedanceValidate(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return validateShotChain(Array.isArray(o?.shots) ? o.shots : []);
}
