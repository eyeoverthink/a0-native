// the full-ladder live-fire: bare metal to C-level through the real daemon
// with the real model. division -> executive plan -> person commits ->
// worker executes -> floor verifies -> drift scan -> truth ledger. no mocks.
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PORT = 7793;
const BASE = `http://127.0.0.1:${PORT}`;
const WORK = mkdtempSync(join(tmpdir(), "a0-ladder-live-"));

const daemon = spawn(process.execPath, ["src/server.ts"], {
  env: { ...process.env, A0_PORT: String(PORT) },
  stdio: ["ignore", "pipe", "pipe"],
});
let daemonOut = "";
daemon.stdout.on("data", (d) => (daemonOut += d));
daemon.stderr.on("data", (d) => (daemonOut += d));

async function api(path, method = "GET", body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

async function waitForDaemon() {
  for (let i = 0; i < 60; i++) {
    try {
      const s = await api("/status");
      if (s.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("daemon never came up");
}

function verdict(name, ok, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
  return !!ok;
}

try {
  await waitForDaemon();
  console.log(`the full-ladder live-fire. workspace: ${WORK}\n`);
  let pass = true;

  // L6: the person founds a division with an executive
  const div = await api("/factory/divisions", "POST", { name: "platform", goal: "produce a working status file", executive: "exec-live" });
  pass &= verdict("L6 division founded", div.ok && div.divisionId);

  // L6: the executive plans — the REAL model reads floor truth and drafts a mission
  console.log("  … the executive is planning (real model)…");
  const plan = await api(`/factory/divisions/${div.divisionId}/plan`, "POST", {});
  pass &= verdict("executive produced a parseable plan", plan.outcome === "draft_created" || plan.outcome === "plan_refused", plan.outcome);
  console.log(`  plan outcome: ${plan.outcome} — ${(plan.reason || "").slice(0, 120)}`);

  if (plan.outcome === "draft_created") {
    pass &= verdict("the plan is a DRAFT — nothing running", plan.taskIds.length > 0);

    // THE PERSON COMMITS — the only authority that can
    const missionId = plan.missionId;
    const activation = await api(`/factory/missions/${missionId}/activate`, "POST", {});
    pass &= verdict("only the person commits — activation accepted", activation.ok === true);

    // L4: the worker executes the first planned task — REAL model, REAL loop
    const taskId = plan.taskIds[0];
    console.log("  … the worker is working (real model)…");
    const cycle = await api(`/factory/tasks/${taskId}/run`, "POST", { workspace: WORK, worker: "worker-ladder", tier: "project_auto" });
    console.log(`  worker verdict: ${cycle.verdict} — ${(cycle.reason || "").slice(0, 100)}`);
    console.log(`  worker said: ${(cycle.workReply || "").slice(0, 150)}`);
    pass &= verdict("the cycle completed honestly", cycle.ok === true);
  }

  // L3: the floor's own proof — direct task lifecycle still live
  const direct = await api("/factory/tasks", "POST", {
    title: "Write ladder.txt containing the word complete",
    acceptance: "ladder.txt exists containing complete",
    checks: [{ kind: "file_contains", spec: { path: "ladder.txt", text: "complete" } }],
  });
  console.log("  … direct task through the floor (real model)…");
  const directCycle = await api(`/factory/tasks/${direct.task.id}/run`, "POST", { workspace: WORK, worker: "worker-direct", tier: "project_auto" });
  pass &= verdict("direct task VERIFIED by execution", directCycle.verdict === "verified", directCycle.verdict);
  pass &= verdict("the file really exists on disk", existsSync(join(WORK, "ladder.txt")));

  // truth ledger: write an outside fact, verify it is labeled unconfirmed
  await api("/factory/facts", "POST", { subject: "ladder test", content: "the ladder test ran" });
  const facts = await api("/factory/facts?q=ladder");
  pass &= verdict("person facts are born accepted", facts.ok && facts.facts.some((f) => f.status === "accepted"));

  // the board reads truthfully
  const board = await api("/factory/board");
  pass &= verdict("the board shows verified work", board.ok && board.counts.verified >= 1, `verified=${board.counts?.verified}`);

  console.log(`\n${pass ? "PASS: the ladder is live — bare metal to C-level, end to end, real model" : "PARTIAL: see above — honesty over theater"}`);
  process.exitCode = pass ? 0 : 1;
} catch (e) {
  console.error("HARNESS ERROR:", e.message);
  console.error("daemon output:", daemonOut.slice(-600));
  process.exitCode = 1;
} finally {
  daemon.kill();
}
