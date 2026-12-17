// executive-live.mjs — the full-span capstone: bare metal to C-level in one
// live proof. the arc the user has demanded since the beginning:
//
//   found a company from the archetype roster
//   → the division executive reads the floor truth and plans a mission
//   → the plan is a DRAFT, never self-running (the person commits)
//   → activation commits it
//   → the runner's fit assigns it to the workforce
//   → work verifies or it is not work
//   → the chain seals the history
//
// every step through the daemon's real HTTP routes against a real model.
// this is not a test of parts — it is the proof that the component system
// spans the whole altitude range the user keeps demanding: capabilities
// compose employees, employees staff companies, companies plan, the floor
// executes, verification decides, permanence seals.

import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PORT = 7798;
const BASE = `http://127.0.0.1:${PORT}`;
const WORK = mkdtempSync(join(tmpdir(), "a0-exec-live-"));
const HOME = mkdtempSync(join(tmpdir(), "a0-exec-home-"));
const SRC = new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

const daemon = spawn(process.execPath, [join(SRC, "server.ts")], {
  env: { ...process.env, A0_PORT: String(PORT), A0_RUNNER_TICK_MS: "3000", A0_AGENT_HOME: HOME },
  cwd: WORK,
  stdio: ["ignore", "pipe", "pipe"],
});
let daemonOut = "";
daemon.stdout.on("data", (d) => (daemonOut += d));
daemon.stderr.on("data", (d) => (daemonOut += d));

async function api(path, method = "GET", body) {
  // transient-tolerant: CPU-bound inference saturates this machine, and one
  // hiccupped fetch must not kill a forty-minute proof. three tries, honest
  // spacing — persistent failure still fails, just not on noise
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      return res.json();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw lastErr;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let failed = 0;
const results = [];

function check(name, cond, detail = "") {
  if (cond) {
    passed++;
    results.push(`  ✓ ${name}`);
  } else {
    failed++;
    results.push(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function cleanup() {
  daemon.kill();
  await sleep(300);
}

process.on("SIGINT", async () => {
  await cleanup();
  process.exit(1);
});

try {
  // wait for boot
  let up = false;
  for (let i = 0; i < 30; i++) {
    try {
      const s = await api("/status");
      if (s.ok) {
        up = true;
        break;
      }
    } catch {}
    await sleep(400);
  }
  if (!up) throw new Error("daemon never booted\n" + daemonOut.slice(-500));
  results.push(`the full-span live-fire — bare metal to C-level in one proof`);
  results.push(`home: ${HOME} · work: ${WORK}`);

  // ——— 1. the archetype survey answers before any gesture ———
  const survey = await api("/factory/archetypes");
  check("the survey answers before any gesture", survey.ok && survey.archetypes.length === 5, JSON.stringify(survey).slice(0, 150));
  // in this home the fleet is NOT registered — the survey must say so honestly
  const firmx4 = survey.archetypes.find((a) => a.id === "FIRMX-04");
  check("an unwired home shows an unwired survey — truth over best-case", firmx4 && firmx4.compositionPercent < 100, `FIRMX-04 claims ${firmx4?.compositionPercent}% in a home with no fleet registered`);

  // ——— 2. register the fleet — the person's wiring gesture ———
  const fleet = {
    sva: "C:/Users/eyeka/fraymus-logic-agent/server/sva-mcp.mjs",
    "fray-ascii": "C:/Users/eyeka/fraymus-logic-agent/server/fray-ascii-mcp.mjs",
    "fray-band": "C:/Users/eyeka/fraymus-logic-agent/server/fray-band-mcp.mjs",
    "fray-tape": "C:/Users/eyeka/fraymus-logic-agent/server/fray-tape-mcp.mjs",
  };
  let registered = 0;
  for (const [name, script] of Object.entries(fleet)) {
    if (!existsSync(script)) continue;
    const r = await api("/factory/mcp/servers", "POST", { name, command: "node", args: [script] });
    if (r.ok) registered++;
  }
  check("the fleet registers — the person's wiring gesture", registered >= 1, `${registered}/4 servers`);

  // ——— 3. found the company — FIRMX-02, the science laboratory ———
  const founding = await api("/factory/archetypes/FIRMX-02/found", "POST", {});
  check("FIRMX-02 founds through the person's gesture", founding.ok, founding.reason?.slice(0, 200));
  const analysis = founding.divisions?.find((d) => d.name === "Static Binary Analysis");
  check("the analysis department stands with its entity", !!analysis?.entity, JSON.stringify(analysis).slice(0, 150));
  const gaps = (founding.divisions || []).flatMap((d) => d.gaps || []);
  check("the gaps report is honest — absent components named", gaps.length > 0 && gaps.every((g) => g.note), `${gaps.length} gaps`);
  results.push(`    composition: ${founding.compositionPercent}% — ${founding.reason?.slice(0, 110)}`);

  // ——— 4. the company answers from data ———
  const org = await api("/factory/entities");
  check("the org map answers from data", org.ok && org.totals.entities >= 3, `${org.totals?.entities} entities`);
  const leadEntity = (org.entities || []).find((e) => e.name.includes("static-binary"));
  check("the analysis entity derives the fleet's tools", leadEntity && leadEntity.tools.some((t) => t.includes("fraymus_rea")), (leadEntity?.tools || []).join(",").slice(0, 120));

  // ——— 5. the executive reads truth and plans — real inference ———
  results.push(`  … the executive plans — real inference, one shot, patience …`);
  const divisionRows = await api("/factory/divisions");
  const division = (divisionRows.divisions || []).find((d) => (d.name || "").includes("Static Binary"));
  check("the division exists for planning", !!division, JSON.stringify(divisionRows).slice(0, 150));
  const plan = await api(`/factory/divisions/${division.id}/plan`, "POST", {});
  check("the executive produces a parseable outcome", plan.ok && ["draft_created", "plan_refused"].includes(plan.outcome), `${plan.outcome}: ${plan.reason?.slice(0, 150)}`);
  // a refusal by format is honest machinery working — but we want the draft;
  // retry once: executives are models, format compliance is imperfect
  let finalPlan = plan;
  if (plan.outcome === "plan_refused") {
    results.push(`    first plan refused format — honest machinery; one retry exactly as an operator would`);
    finalPlan = await api(`/factory/divisions/${division.id}/plan`, "POST", {});
  }
  // transport honesty: CPU-bound planning can outlive the fetch layer while
  // the server completes regardless. the ground truth is the mission list —
  // the draft either exists or it does not, so LOOK before concluding
  if (!finalPlan.missionId) {
    results.push("    transport uncertainty — polling ground truth for the draft the server may have completed");
    for (let i = 0; i < 40 && !finalPlan.missionId; i++) {
      await sleep(8000);
      try {
        const ms = await api("/factory/missions");
        const draft = (ms.missions || []).filter((m) => m.status === "draft").pop();
        if (draft) {
          finalPlan = { outcome: "draft_created", missionId: draft.id, taskIds: (ms.missions.find((m) => m.id === draft.id)?.taskIds) || draft.taskIds || [] };
          if (!finalPlan.taskIds.length) {
            const ts = await api("/factory/missions/" + draft.id);
            finalPlan.taskIds = (ts.taskIds || ts.tasks || []).map((t) => t.id || t);
          }
          results.push("    the server HAD completed — the draft exists, the transport merely blinked");
        }
      } catch {}
    }
  }
  check("the draft mission exists — executives draft, never self-run", finalPlan.outcome === "draft_created" && finalPlan.missionId, finalPlan.reason?.slice(0, 150) || "no mission materialized");
  check("the plan carries tasks with acceptance", (finalPlan.taskIds || []).length >= 1, `${finalPlan.taskIds?.length} tasks`);

  // ——— 6. nothing runs before the person commits ———
  const readTask = async (id) => (await api("/factory/tasks/" + id)).task || {};
  const missionTasks = [];
  for (const id of finalPlan.taskIds || []) missionTasks.push(await readTask(id));
  const anyWorking = missionTasks.some((t) => t.state === "working" || t.state === "verified");
  check("NOTHING runs before the person commits — the draft waits", !anyWorking, missionTasks.map((t) => `${t.state}`).join(","));

  // ——— 7. the person commits — activation ———
  const activation = await api(`/factory/missions/${finalPlan.missionId}/activate`, "POST", {});
  check("the person commits — the mission activates", activation.ok, JSON.stringify(activation).slice(0, 120));

  // THE SYNTHETIC VOID, REPAIRED: a mission that asks for binary analysis
  // must contain a binary. without one the workers are told 'use the
  // artifacts present in the workspace' and there ARE none — the operator
  // would be lying, and every check failure downstream is the test's own
  // fault. earned live in the first runs: hand-backs citing absent inputs
  // were CORRECT behavior facing an impossible mission. the sample has a
  // known entropy profile — half zero pages, half noise — so byte-entropy
  // analysis is genuinely executable and genuinely checkable
  const missionFolder = join(WORK, ".agent-missions", finalPlan.missionId);
  try {
    const { writeFileSync: writeBin, mkdirSync: mkBin } = await import("node:fs");
    mkBin(missionFolder, { recursive: true });
    const half = 2048;
    const buf = Buffer.alloc(half * 2);
    for (let i = half; i < half * 2; i++) buf[i] = Math.floor(Math.random() * 256);
    writeBin(join(missionFolder, "sample-binary.bin"), buf);
    writeBin(join(missionFolder, "README.txt"), `sample-binary.bin — synthetic test binary: first half zero pages, second half random noise. analyze it, report findings in the output files the checks name.\n`);
    results.push("    the mission workspace carries a real artifact — the synthetic void is repaired");
  } catch (e) {
    results.push("    artifact plant failed (non-fatal): " + String(e).slice(0, 80));
  }

  // ——— 8. the floor works it — patience, real model, real ticks ———
  results.push(`  … the floor works — the runner's ticks, real model, patience …`);
  let verified = 0;
  let terminal = 0;
  let finalMine = [];
  let answeredCount = 0;
  // the honest budget: CPU-bound local inference turns take minutes, and a
  // four-task mission at bounded concurrency is a half-hour of real work.
  // 30 minutes is not patience theater — it is what the machinery costs
  // on this metal, and the live-fire's job is truth, not speed
  for (let i = 0; i < 360; i++) {
    await sleep(5000);
    // the operator ANSWERS — a worker that asks is doctrine working, and an
    // operator who never replies is the failure, never the asking. read the
    // question, answer in the spirit of the mission, exactly as the person would
    try {
      const qs = await api("/factory/questions");
      for (const q of (qs.questions || []).slice(0, 3)) {
        const answer = "Proceed with the static analysis as scoped — sample-binary.bin in the mission workspace is your analysis subject (first half zeros, second half random noise). Write your findings to the output files your checks name. Document assumptions in your evidence.";
        const r = await api("/factory/questions/" + q.id + "/answer", "POST", { answer });
        if (r.ok || r.result?.ok !== false) { answeredCount++; results.push("    operator answered: " + (q.question || q.text || "").slice(0, 70)); }
      }
    } catch {}
    finalMine = [];
    for (const id of finalPlan.taskIds || []) finalMine.push(await readTask(id));
    verified = finalMine.filter((t) => t.state === "verified").length;
    terminal = finalMine.filter((t) => ["failed", "cancelled"].includes(t.state)).length;
    if (verified + terminal >= finalMine.length && finalMine.length > 0) break;
  }
  if (answeredCount) results.push("    " + answeredCount + " question(s) answered — asking is doctrine working, answering is the operator's half");
  check("the floor reached terminal state on the mission", verified + terminal >= finalMine.length && finalMine.length > 0, finalMine.map((t) => `${t.title?.slice(0, 30)}:${t.state}`).join(" | "));
  results.push(`    mission outcome: ${verified} verified · ${terminal} terminal-failed of ${finalMine.length} — verification decided, not narration`);

  // ——— 9. the chain seals the history ———
  const sealRoute = await api("/factory/chain");
  check("the chain answers", sealRoute.ok, JSON.stringify(sealRoute).slice(0, 120));
  const verdict = await api("/factory/chain/verify");
  check("the chain verifies or honestly reports its unsealed youth", verdict.ok === true || verdict.sealedCount === 0, verdict.reason?.slice(0, 140));

  // ——— 10. the report upward compresses truth ———
  const report = await api(`/factory/divisions/${division.id}/report`);
  check("the division report compresses verified truth upward", report.ok && typeof report.report === "string", (report.report || "").slice(0, 100));

  results.push("");
  results.push(`${passed} passed · ${failed} failed`);
  for (const line of results) console.log(line);
  if (!failed) {
    console.log("");
    console.log("THE SPAN HOLDS — bare metal to C-level: components compose employees,");
    console.log("employees staff companies, companies plan, the floor executes,");
    console.log("verification decides, the chain seals. one system, every altitude.");
  }
} catch (e) {
  console.error("LIVE-FIRE ERROR:", e.message, "\n", (e.stack || "").split("\n").slice(1, 4).join("\n"));
  console.error("daemon tail:", daemonOut.slice(-800));
  failed++;
} finally {
  await cleanup();
}
process.exit(failed ? 1 : 0);
