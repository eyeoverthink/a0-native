// factory live-fire: the complete cycle through the real daemon with the
// real model as the worker. no mocks — the loop, the gate, the floor, all live.
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PORT = 7792;
const BASE = `http://127.0.0.1:${PORT}`;
const WORK = mkdtempSync(join(tmpdir(), "a0-factory-live-"));
console.log(`workspace: ${WORK}`);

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
  return ok;
}

try {
  await waitForDaemon();
  console.log("daemon live. the factory live-fire:\n");
  let pass = true;

  // 1. the person puts work on the board — with an executable acceptance check
  const created = await api("/factory/tasks", "POST", {
    title: "Write a file called status.txt containing the word 'operational'",
    acceptance: "status.txt exists in the workspace and contains the word operational",
    checks: [{ kind: "file_contains", spec: { path: "status.txt", text: "operational" } }],
  });
  pass &= verdict("task created on the board", created.ok && created.task.state === "backlog" || created.task.state === "ready", `state=${created.task?.state}`);

  // 2. the worker runs it — the REAL model, the REAL loop, project_auto tier
  //    so fs writes don't card (they're reversible); the floor watches
  console.log("  … the real model is working (this takes a minute)…");
  const cycle = await api(`/factory/tasks/${created.task.id}/run`, "POST", {
    workspace: WORK,
    worker: "worker-live",
    tier: "project_auto",
  });
  pass &= verdict("the cycle completed without floor error", cycle.ok === true);
  console.log(`  worker said: ${(cycle.workReply || "").slice(0, 200)}`);
  console.log(`  verdict: ${cycle.verdict} — ${cycle.reason}`);
  console.log(`  checks: ${JSON.stringify(cycle.checkResults)}`);

  // 3. ground truth: did the file actually get written?
  const fileExists = existsSync(join(WORK, "status.txt"));
  pass &= verdict("the file really exists on disk", fileExists);
  if (fileExists) {
    const content = readFileSync(join(WORK, "status.txt"), "utf8");
    console.log(`  content: ${content.slice(0, 100)}`);
  }

  // 4. the floor's judgment: verified only if the check really passed
  const detail = await api(`/factory/tasks/${created.task.id}`);
  pass &= verdict("task reached verified through execution", detail.task?.state === "verified", `state=${detail.task?.state}`);

  // 5. the audit trail is complete
  const kinds = (detail.events || []).map((e) => e.kind);
  pass &= verdict(
    "complete audit trail",
    ["created", "promote_ready", "claim", "submit_review", "verify"].every((k) => kinds.includes(k)),
    kinds.join(" → "),
  );

  console.log(`\n${pass ? "PASS: the factory runs live — done means checked, end to end" : "FAIL: see above"}`);
  process.exitCode = pass ? 0 : 1;
} catch (e) {
  console.error("HARNESS ERROR:", e.message);
  console.error("daemon output:", daemonOut.slice(-800));
  process.exitCode = 1;
} finally {
  daemon.kill();
}
