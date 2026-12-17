// THE MESH LIVE-FIRE — entities talking to each other, proven in the running
// system with the real model, never simulated. the arc:
//
//   act 1  the person composes two colleagues — a scout and a lead
//   act 2  the scout works a real task whose contract requires mesh mail —
//          the model genuinely decides, genuinely sends. sender identity is
//          system-side: if the mail carries the scout's name, spoofing was
//          inexpressible in production, not just in law
//   act 3  the person observes ALL traffic at the mesh surface; the scout's
//          outbox chain verifies end-to-end
//   act 4  the lead works its own task — the scout's mail rides the brief
//          and delivery marks it read system-side (read_at flips in the
//          traffic the person sees)
//
// the stochastic element (the model choosing mesh.send) is made near-certain
// by an explicit contract; everything else is deterministic machinery.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PORT = 7797;
const BASE = `http://127.0.0.1:${PORT}`;
const WORK = mkdtempSync(join(tmpdir(), "a0-mesh-live-"));
const HOME = mkdtempSync(join(tmpdir(), "a0-mesh-home-"));
const SRC = new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

const daemon = spawn(process.execPath, [join(SRC, "server.ts")], {
  env: { ...process.env, A0_PORT: String(PORT), A0_RUNNER_TICK_MS: "4000", A0_AGENT_HOME: HOME },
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
  return res.json().catch(() => ({}));
}

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
}

let answeredCount = 0;
async function answerOperator() {
  // the operator ANSWERS � a worker that asks is doctrine working, and an
  // operator who never replies is the failure, never the asking
  try {
    const qs = await api("/factory/questions");
    for (const q of (qs.questions || []).slice(0, 3)) {
      const answer = "Follow the contract literally � every tool it names exists in your means. mesh.send takes 'to' and 'body'; the system knows who you are. Do the steps in order and submit; do not ask what the brief already says.";
      const r = await api("/factory/questions/" + q.id + "/answer", "POST", { answer });
      if (r && r.ok !== false) answeredCount++;
    }
  } catch {}
}

async function poll(fn, timeoutMs, everyMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await answerOperator();
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, everyMs));
  }
  return null;
}

try {
  console.log("the mesh live-fire — two colleagues, real mail, the person watching\n");

  let up = false;
  for (let i = 0; i < 40; i++) {
    try {
      const s = await api("/status");
      if (s.ok) { up = true; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  check("daemon up", up);

  // ——— act 1: compose the colleagues ———
  console.log("act 1 — the person composes a scout and a lead");
  const scout = await api("/factory/entities", "POST", {
    name: "mesh-scout",
    role: "worker",
    roster: ["cap.fs-write", "cap.fs-read"],
    covers: ["scan", "report"],
  });
  const lead = await api("/factory/entities", "POST", {
    name: "mesh-lead",
    role: "lead",
    roster: ["cap.fs-write", "cap.fs-read"],
    covers: ["verdict", "report"],
  });
  check("scout composed", scout.ok === true);
  check("lead composed", lead.ok === true);

  // the directory already answers — before any mail, presence derives from truth
  const dir0 = await api("/factory/mesh/directory");
  check("the directory carries both", (dir0.directory || []).some((d) => d.name === "mesh-scout") && (dir0.directory || []).some((d) => d.name === "mesh-lead"));

  // ——— act 2: the scout works a contract that requires mesh mail ———
  console.log("act 2 — the scout's contract requires mesh mail to the lead");
  const mission = await api("/factory/tasks", "POST", {
    title: "scan the floor and report by mesh",
    acceptance: "scan your means for mesh.send, then use mesh.send to report to mesh-lead a one-line note containing the phrase ENTROPY-SHAPE-NOMINAL, then write transmit.txt containing the word sent, then submit",
    createdBy: "person",
    taskClass: "scan",
  });
  check("mission posted", mission.ok === true, mission.error || "");

  // wait for the mail to exist — the working proof, sender system-side
  console.log("  waiting for the scout's transmission (real model, real inference)…");
  const mailSeen = await poll(async () => {
    const t = await api("/factory/mesh");
    const hit = (t.traffic || []).find((m) => m.sender === "mesh-scout" && m.receiver === "mesh-lead" && m.body.includes("ENTROPY-SHAPE-NOMINAL"));
    return hit || null;
  }, 8 * 60 * 1000);
  check("the scout transmitted — sender identity system-side in production", !!mailSeen, mailSeen ? `signed ${mailSeen.sender}, chained ${String(mailSeen.hash).slice(0, 12)}…` : "no mail within 8 minutes");

  // ——— act 3: the person's observability + chain verification ———
  console.log("act 3 — the person sees all traffic; the chain verifies");
  const traffic = await api("/factory/mesh");
  check("traffic visible at the surface", (traffic.traffic || []).length >= 1);
  const chain = await api("/factory/mesh/outbox/mesh-scout/verify");
  check("the scout's outbox chain verifies", chain.ok === true && chain.checked >= 1, `${chain.checked ?? 0} transmissions chained`);

  if (mailSeen) {
    check("the lead's unread count speaks", await (async () => {
      const d = await api("/factory/mesh/directory");
      const l = (d.directory || []).find((x) => x.name === "mesh-lead");
      return l && l.unread >= 1;
    })(), "directory-derived, not asserted");
  }

  // ——— act 4: delivery — the mail rides the lead's next brief ———
  console.log("act 4 — the lead works; delivery marks the mail read system-side");
  if (answeredCount) console.log(`    operator answered ${answeredCount} question(s) � asking is doctrine working, answering is the operator's half`);
  const mission2 = await api("/factory/tasks", "POST", {
    title: "the lead verdict on the scan report",
    acceptance: "write verdict.txt containing the word noted � if mail arrived about the scan, mention its sender in the file � then submit",
    createdBy: "person",
    taskClass: "verdict",
  });
  check("lead mission posted", mission2.ok === true, mission2.error || "");

  console.log("  waiting for the lead's turn to deliver the mail…");
  const delivered = await poll(async () => {
    const t = await api("/factory/mesh");
    if (!mailSeen) return null;
    const m = (t.traffic || []).find((x) => x.id === mailSeen.id);
    return m && m.readAt ? m : null;
  }, 8 * 60 * 1000);
  check("delivery marked the mail read — the brief IS the delivery", !!delivered, delivered ? `read at ${delivered.readAt}` : "still unread after 8 minutes");

  // terminal honesty — the missions themselves converge or fail honestly
  const final1 = await api(`/factory/tasks/${mission.task?.id || mission.taskId || ""}`);
  const stateLine = final1.task ? `${final1.task.state}` : "unreadable";
  console.log(`\nmission endstates: scout mission ${stateLine} (informational — the mesh assertions stand independent)`);
} finally {
  daemon.kill();
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} — ${passed === results.length ? "THE MESH HOLDS LIVE" : "gaps remain"}`);
process.exit(passed === results.length ? 0 : 1);
