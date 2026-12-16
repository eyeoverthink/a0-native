// the integrated live-fire: not just the ladder — the ORGANISM. one pass
// through the real daemon with the real model that exercises the pillars
// together: auto-audit fires on observe-tier work, checkpoints capture,
// budgets measure honestly, surgical undo reverses, the board reads truth.
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PORT = 7794;
const BASE = `http://127.0.0.1:${PORT}`;
const WORK = mkdtempSync(join(tmpdir(), "a0-integrated-live-"));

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
  console.log(`the integrated live-fire. workspace: ${WORK}\n`);
  let pass = true;

  // ——— the work: a direct task through the floor, real model ———
  const direct = await api("/factory/tasks", "POST", {
    title: "Write integrated.txt containing the word alive",
    acceptance: "integrated.txt exists containing alive",
    checks: [{ kind: "file_contains", spec: { path: "integrated.txt", text: "alive" } }],
  });
  pass &= verdict("task created", direct.ok === true);
  const taskId = direct.task.id;

  console.log("  … the worker is working (real model)…");
  const cycle = await api(`/factory/tasks/${taskId}/run`, "POST", { workspace: WORK, worker: "worker-integrated", tier: "project_auto" });
  console.log(`  verdict: ${cycle.verdict} — ${(cycle.reason || "").slice(0, 110)}`);
  console.log(`  worker said: ${(cycle.workReply || "(nothing)").slice(0, 300)}`);
  if (cycle.audit) console.log(`  audit field: audited=${cycle.audit.audited} — ${(cycle.audit.reason || "").slice(0, 110)}`);
  pass &= verdict("the work verified by execution", cycle.verdict === "verified", cycle.verdict);
  pass &= verdict("the file really exists", existsSync(join(WORK, "integrated.txt")));

  // ——— PILLAR: auto-audit fires on observe-tier work ———
  if (cycle.audit) {
    console.log(`  audit: audited=${cycle.audit.audited} risks=${cycle.audit.risksRaised ?? "?"} — ${(cycle.audit.reason || "").slice(0, 100)}`);
    pass &= verdict("auto-audit fired (observe-tier worker earns scrutiny)", cycle.audit.audited === true);
  } else {
    pass &= verdict("auto-audit fires on observe-tier work", false, "no audit field in cycle result");
  }
  const risks = await api("/factory/risks");
  pass &= verdict("the risks surface answers", risks.ok === true && Array.isArray(risks.risks), `${(risks.risks || []).length} open`);

  // ——— PILLAR: budgets measure honestly ———
  const detail = await api(`/factory/tasks/${taskId}`);
  const spent = detail?.task?.spent_tokens ?? detail?.checks?.spent_tokens;
  const taskRow = detail.task;
  pass &= verdict("measured tokens charged honestly", taskRow && taskRow.spent_tokens > 0, `spent=${taskRow?.spent_tokens}`);

  // ——— PILLAR: checkpoints captured, surgical undo reverses ———
  const workExisted = existsSync(join(WORK, "integrated.txt"));
  pass &= verdict("the work product exists before undo", workExisted);
  const undo = await api(`/factory/tasks/${taskId}/undo`, "POST", {});
  console.log(`  undo: undone=${JSON.stringify(undo.undone || [])} notUndone=${(undo.notUndone || []).length}`);
  pass &= verdict("surgical undo accepted", undo.ok === true);
  pass &= verdict("the task's creation is gone — surgery, not amputation", !existsSync(join(WORK, "integrated.txt")));
  pass &= verdict("undo honestly ledgered what it reversed", (undo.undone || []).some((p) => p.includes("integrated.txt")));

  // ——— the board reads truth ———
  const board = await api("/factory/board");
  pass &= verdict("the board shows verified work", board.ok && board.counts.verified >= 1, `verified=${board.counts?.verified}`);
  pass &= verdict("cost is visible on the board", typeof board.cost?.spentTokens === "number" && board.cost.spentTokens > 0, `spent=${board.cost?.spentTokens}`);
  pass &= verdict("openRisks surface on the board", Array.isArray(board.openRisks));
  pass &= verdict("openQuestions surface on the board", Array.isArray(board.openQuestions));

  console.log(`\n${pass ? "PASS: the organism is alive — every pillar integrated, real model, end to end" : "PARTIAL: see above — honesty over theater"}`);
  process.exitCode = pass ? 0 : 1;
} catch (e) {
  console.error("HARNESS ERROR:", e.message);
  console.error("daemon output:", daemonOut.slice(-600));
  process.exitCode = 1;
} finally {
  daemon.kill();
}
