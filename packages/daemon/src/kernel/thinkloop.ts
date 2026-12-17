// ————————————————————————————————————————————————————————————————
// thinkloop.ts — the regression-gated self-repair loop, extracted
// VERBATIM in logic from fraymus intelligenceLoopEngine.js (itself
// unified from fraymus-os-one). the operator algebra: regex rewrite
// rules applied in order, invalid candidates never crash the table.
// goal evaluation: expect_includes AND expect_not_includes must both
// hold. the loop law: compile+run baseline, propose a rewrite, REPLAY
// EVERY PRIOR VERIFIED GOAL against the candidate table — commit only
// when all priors pass AND the target passes, else ROLLED_BACK.
// memory that cannot regress is memory that can be trusted. the db
// persistence is restructured away: the lattice computes the verdict
// and the would-be-committed state — applying it is the runtime's.
// ————————————————————————————————————————————————————————————————

const DEFAULT_OPERATORS = [
  { id: "op_strip_stego", name: "Strip Zero-Width Stego", pattern: "\u200B", replacement: "", enabled: true },
  { id: "op_lufs_lock", name: "Normalize Loudness Token", pattern: "-14lufs", replacement: "-14 LUFS", enabled: true },
  { id: "op_trim_ws", name: "Collapse Multi-Space", pattern: "  +", replacement: " ", enabled: true },
];

const VERIFIED_GOAL_SUITE = [
  { id: "G1", name: "Zero-Width Stego Stripped", input: "hello​world", expect_includes: "helloworld", expect_not_includes: "​" },
  { id: "G2", name: "Broadcast Loudness Canonicalized", input: "master at -14lufs", expect_includes: "-14 LUFS", expect_not_includes: "-14lufs" },
  { id: "G3", name: "Whitespace Normalized", input: "sovereign   studio", expect_includes: "sovereign studio", expect_not_includes: "   " },
];

function applyOperatorTable(text, operators = []) {
  let out = String(text || "");
  for (const op of operators) {
    if (!op.enabled) continue;
    try {
      const re = new RegExp(op.pattern, "gi");
      out = out.replace(re, String(op.replacement ?? ""));
    } catch { /* ignore invalid candidate regex */ }
  }
  return out;
}

function evaluateGoal(goal, operators) {
  const output = applyOperatorTable(goal.input, operators);
  const okInc = !goal.expect_includes || output.includes(goal.expect_includes);
  const okNot = !goal.expect_not_includes || !output.includes(goal.expect_not_includes);
  return { id: goal.id, name: goal.name, passed: Boolean(okInc && okNot), output };
}

function runThinkLoop({
  operators = DEFAULT_OPERATORS,
  goals = VERIFIED_GOAL_SUITE,
  target_goal_name = "Redact Legacy API Key Prefix",
  target_input = "token=sk-legacy-12345 ready",
  expect_includes = "[REDACTED]",
  expect_not_includes = "sk-legacy-12345",
  candidate_pattern = "sk-legacy-[0-9]+",
  candidate_replacement = "[REDACTED]",
  candidate_id = "op_candidate",
} = {}) {
  const trace = [];
  const targetGoal = {
    id: `G${goals.length + 1}`,
    name: String(target_goal_name || "New Verification Goal").trim(),
    input: String(target_input || "").trim(),
    expect_includes: String(expect_includes || ""),
    expect_not_includes: String(expect_not_includes || ""),
  };

  const baselineTarget = evaluateGoal(targetGoal, operators);
  trace.push({
    phase: "1. COMPILE & RUN",
    status: baselineTarget.passed ? "ALREADY_PASSING" : "MISS",
    detail: `Target "${targetGoal.name}" -> "${baselineTarget.output}"`,
  });

  let committed = false;
  let finalOps = operators;
  let replayResults = null;

  if (!baselineTarget.passed) {
    const candidateOp = {
      id: candidate_id, // lattice doctrine: deterministic id — the original invents random bytes
      name: `Auto-Rule: ${targetGoal.name}`,
      pattern: String(candidate_pattern || ""),
      replacement: String(candidate_replacement ?? ""),
      enabled: true,
    };
    const candidateOps = [...operators, candidateOp];
    trace.push({
      phase: "2. REWRITE",
      status: "PROPOSED",
      detail: `Added operator /${candidateOp.pattern}/gi -> "${candidateOp.replacement}"`,
    });

    const priorReplay = goals.map((g) => evaluateGoal(g, candidateOps));
    const newTargetCheck = evaluateGoal(targetGoal, candidateOps);
    const allPriorPass = priorReplay.every((r) => r.passed);
    replayResults = [...priorReplay, newTargetCheck];

    trace.push({
      phase: "3. REPLAY",
      status: allPriorPass && newTargetCheck.passed ? "ALL_PASS" : "REGRESSION_OR_MISS",
      detail: `Prior goals: ${priorReplay.filter((r) => r.passed).length}/${priorReplay.length} · Target: ${newTargetCheck.passed ? "PASS" : "MISS"}`,
    });

    if (allPriorPass && newTargetCheck.passed) {
      committed = true;
      finalOps = candidateOps;
      trace.push({
        phase: "4. COMMIT",
        status: "COMMITTED",
        detail: `Operator table (${finalOps.length} rules) accepted — zero regression.`,
      });
    } else {
      trace.push({
        phase: "4. COMMIT",
        status: "ROLLED_BACK",
        detail: "Candidate rewrite rejected to preserve zero-regression invariant on verified goals.",
      });
    }
  } else {
    trace.push({ phase: "2. COMMIT", status: "NO_CHANGE_NEEDED", detail: "Existing operator table already satisfies target goal." });
  }

  return {
    committed,
    verified_epoch: committed || baselineTarget.passed,
    operator_count: finalOps.length,
    trace,
    replay_results: replayResults,
    operators: finalOps,
  };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function thinkApplyOperators(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, output: applyOperatorTable(String(o?.text ?? ""), Array.isArray(o?.operators) ? o.operators : DEFAULT_OPERATORS) };
}
export function thinkEvaluateGoal(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return evaluateGoal(o?.goal ?? {}, Array.isArray(o?.operators) ? o.operators : DEFAULT_OPERATORS);
}
export function thinkRunLoop(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return runThinkLoop(o ?? {});
}
export function thinkDefaults(opts: unknown): unknown {
  return { ok: true, operators: DEFAULT_OPERATORS, goals: VERIFIED_GOAL_SUITE };
}
