// THE UNPUMPED LIVE-FIRE: the definitive proof the factory lives.
// a task is created through the API and then NOBODY TOUCHES ANYTHING.
// the runner must pick it up, the real model must work it, the floor must
// verify it — with zero human cranking. if any piece requires a hand on
// the crank, this test fails and the factory is a tool, not a factory.
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PORT = 7797;
const BASE = `http://127.0.0.1:${PORT}`;
const WORK = mkdtempSync(join(tmpdir(), "a0-unpumped-live-"));
const SRC = new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

console.log(`workspace: ${WORK}`);
// the daemon runs with the mission folder as its root — the doctrine:
// the daemon's project root IS the execution context for unpumped work
const daemon = spawn(process.execPath, [join(SRC, "server.ts")], {
  env: { ...process.env, A0_PORT: String(PORT), A0_RUNNER_TICK_MS: "4000", A0_AGENT_HOME: mkdtempSync(join(tmpdir(), "a0-unpumped-home-")) },
  cwd: WORK,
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

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "✓" : "✗ FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

try {
  // wait for the daemon
  let up = false;
  for (let i = 0; i < 40; i++) {
    try {
      const s = await api("/status");
      if (s.ok) {
        up = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  check("daemon up", up);

  // create the work — and then NOBODY TOUCHES ANYTHING
  const created = await api("/factory/tasks", "POST", {
    title: "Write unpumped.txt containing the sentence: the factory moved itself",
    acceptance: "unpumped.txt exists in the workspace containing the phrase 'the factory moved itself'",
    checks: [{ kind: "file_contains", spec: { path: "unpumped.txt", text: "the factory moved itself" } }],
    taskClass: "unpumped-proof",
  });
  check("task created", !!(created.task && created.task.id), created.task?.id || JSON.stringify(created).slice(0, 120));
  const taskId = created.task.id;
  // checks created through the person's API are born approved and the task
  // promoted — the person's hand needs no second approval. no cranking here:
  // creation IS the complete instruction
  console.log("  work posted. hands off. the factory is on its own.\n");

  // now the organism must move unpumped — the only force allowed is time
  const deadline = Date.now() + 300_000; // cards can cost 2min unattended — patience is honest
  let final = null;
  let sawWorking = false;
  while (Date.now() < deadline) {
    const t = await api(`/factory/tasks/${taskId}`);
    const state = t.task?.state || t.state;
    if (state === "working" || state === "review") sawWorking = true;
    if (state === "verified" || state === "failed") {
      final = t.task || t;
      break;
    }
    await new Promise((r) => setTimeout(r, 3000));
  }

  check("THE BOARD MOVED UNPUMPED — the runner picked up the work", sawWorking || !!final, final ? `terminal state: ${final.state}` : "nothing moved");
  check("the work VERIFIED — claimed, worked, reviewed, execution-checked, unpumped", final?.state === "verified", final ? `state: ${final.state}` : "no terminal state");
  check("the artifact is REAL in the mission folder", existsSync(join(WORK, "unpumped.txt")), existsSync(join(WORK, "unpumped.txt")) ? readFileSync(join(WORK, "unpumped.txt"), "utf8").slice(0, 80) : "missing");
  check("the content carries the required sentence", existsSync(join(WORK, "unpumped.txt")) && readFileSync(join(WORK, "unpumped.txt"), "utf8").includes("the factory moved itself"));
  check("cost was measured even with nobody watching", (final?.spent_tokens || 0) > 0, `${final?.spent_tokens} tokens`);

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} — ${passed === results.length ? "THE FACTORY LIVES: unpumped, real model, verified end to end" : "the organism has gaps — see failures"}`);
  if (passed !== results.length) {
    console.log("\ndaemon tail:\n" + daemonOut.slice(-1500));
    process.exitCode = 1;
  }
} finally {
  daemon.kill();
}
