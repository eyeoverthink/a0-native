// THE COMPANY LIVE-FIRE — the canonical measure of the factory system:
// compose a company (entities from capability rosters), post real work,
// watch fit assign it to the right specialist, watch the real model work it,
// watch repetition crystallize and the economy close at zero inference.
// the whole cascade, unpumped: composition → assignment → measurement → crystal.
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PORT = 7799;
const BASE = `http://127.0.0.1:${PORT}`;
const WORK = mkdtempSync(join(tmpdir(), "a0-company-live-"));
const HOME = mkdtempSync(join(tmpdir(), "a0-company-home-"));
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

try {
  console.log("the company live-fire — compose it, then watch it run\n");

  let up = false;
  for (let i = 0; i < 40; i++) {
    try {
      const s = await api("/status");
      if (s.ok) { up = true; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  check("daemon up", up);

  // ——— act 1: the person composes the company ———
  console.log("act 1 — the person composes two specialists from capability rosters");
  const clerk = await api("/factory/entities", "POST", {
    name: "memo-clerk",
    role: "worker",
    roster: ["cap.fs-write", "cap.fs-read"],
    covers: ["memo", "letter", "note"],
  });
  const wright = await api("/factory/entities", "POST", {
    name: "sys-wright",
    role: "worker",
    roster: ["cap.shell", "cap.fs-read"],
    covers: ["shell", "script"],
    avoids: ["memo"],
  });
  check("the company composes through the person's routes", !!(clerk.ok && wright.ok), `clerk=${clerk.ok} wright=${wright.ok}`);
  const org = await api("/factory/entities");
  check("the org map answers", org.ok && org.totals?.entities >= 2, `${org.totals?.entities} entities, ${org.totals?.capabilities} capabilities`);
  console.log("");

  // ——— act 2: memo work arrives; fit must assign it to the memo specialist ———
  console.log("act 2 — memo work arrives unpumped; the runner is live, fit decides");
  const memoTask = await api("/factory/tasks", "POST", {
    title: "Write a file named memo.txt containing the single word COMPANY-FIT-PROOF",
    acceptance: "memo.txt exists containing COMPANY-FIT-PROOF",
    checks: [{ kind: "file_contains", spec: { path: "memo.txt", text: "COMPANY-FIT-PROOF" } }],
    taskClass: "memo-writing",
  });
  check("memo task created", !!memoTask.task?.id);
  const taskId = memoTask.task.id;

  // watch the organism work — real model inference takes minutes, honestly
  const deadline = Date.now() + 420_000;
  let final = null;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));
    const t = await api(`/factory/tasks/${taskId}`);
    final = t.task;
    if (final && ["verified", "needs_you", "failed"].includes(final.state)) break;
  }
  const detail = await api(`/factory/tasks/${taskId}`);
  const fitEvent = (detail.events || []).find((e) => e.kind === "fit_assigned");
  const fitDetail = fitEvent ? JSON.parse(fitEvent.detail) : null;
  check("fit assigned the memo shape to the memo specialist", fitDetail?.entity === "memo-clerk", fitDetail ? `entity=${fitDetail.entity} fit=${fitDetail.fit}` : "no fit event in the trail");
  check("the assignment explains itself", !!fitDetail?.reasons?.length, fitDetail?.reasons?.[0] || "");
  check("the real model worked the memo to verification", final?.state === "verified", `state=${final?.state} owner=${final?.owner}`);
  console.log("");

  // ——— act 3: repetition accumulates measured rent, then the crystal ends it ———
  console.log("act 3 — the crystal: compose the memo-machine, cover the class");
  // the deterministic memo-machine: trim the input and write it out.
  // cover_input carries the content — the crystal's chain is the transform
  const wf = await api("/factory/workflows", "POST", {
    name: "memo-machine",
    chain: [{ use: "text.trim" }, { use: "file.write-output" }],
    sampleInput: "  memo  ",
    workspace: WORK,
  });
  check("the workflow composes — execution-verified at registration", !!wf.ok, wf.ok ? "the lattice grew" : JSON.stringify(wf).slice(0, 120));
  const cover = await api("/factory/crystal/cover-class", "POST", {
    taskClass: "memo-writing",
    workflow: "memo-machine",
    evidence: ["the live verified run above"],
  });
  check("the person covers the class — the standing decision witnessed", !!cover.ok, cover.ok ? "" : JSON.stringify(cover).slice(0, 120));

  // the proof phrase lives ONLY in the cover input and the check spec — never
  // in the title. the chain's fallback input is the title, so a title carrying
  // the phrase would let this act pass without cover_input ever flowing. the
  // canonical measure is honest only when the cover input is the sole path.
  const crystalTask = await api("/factory/tasks", "POST", {
    title: "Produce output.txt carrying the crystal proof phrase the person supplied with the work",
    acceptance: "output.txt carries the supplied proof phrase",
    checks: [{ kind: "file_contains", spec: { path: "output.txt", text: "COMPANY-CRYSTAL-PROOF" } }],
    taskClass: "memo-writing",
    coverInput: "COMPANY-CRYSTAL-PROOF",
  });
  check("new memo-class work arrives", !!crystalTask.task?.id);
  const crystalId = crystalTask.task.id;
  // persistence is database truth, not response shape: the POST response is
  // materialized before the cover_input update lands, so read the row back
  const crystalReadback = await api(`/factory/tasks/${crystalId}`);
  const storedCover = crystalReadback.task?.cover_input;
  check("the cover input persists as data — read back from the floor", typeof storedCover === "string" && storedCover.includes("COMPANY-CRYSTAL-PROOF"), typeof storedCover === "string" ? "" : `cover_input=${storedCover} — the chain would fall back to the title`);

  const sheetBefore = await api("/factory/crystal");
  const runsBefore = sheetBefore.sheet?.deterministicRuns || 0;

  // the crystal path is fast — deterministic chains run in milliseconds.
  // a REAL-model run takes minutes. the verification arriving fast IS the
  // zero-inference evidence, and the balance sheet confirms it in numbers
  const crystalDeadline = Date.now() + 90_000;
  let crystalFinal = null;
  const started = Date.now();
  while (Date.now() < crystalDeadline) {
    await new Promise((r) => setTimeout(r, 2000));
    const t = await api(`/factory/tasks/${crystalId}`);
    crystalFinal = t.task;
    if (crystalFinal && ["verified", "failed"].includes(crystalFinal.state)) break;
  }
  const elapsed = (Date.now() - started) / 1000;
  const sheetAfter = await api("/factory/crystal");
  const runsAfter = sheetAfter.sheet?.deterministicRuns || 0;
  check("the covered task verified", crystalFinal?.state === "verified", `state=${crystalFinal?.state} in ${elapsed.toFixed(0)}s`);
  check("the balance sheet counts a deterministic run — the zero-inference witness", runsAfter > runsBefore, `runs ${runsBefore} → ${runsAfter}`);
  check("zero inference tokens burned — the task row is the witness", crystalFinal?.spent_tokens === 0, `spent=${crystalFinal?.spent_tokens}`);
  // the content itself is the final witness: exactly the phrase, nothing else.
  // the chain is text.trim → write, so the file IS the cover input, trimmed
  const written = existsSync(join(WORK, "output.txt")) ? readFileSync(join(WORK, "output.txt"), "utf8") : "";
  check("output.txt IS the cover input — exact content, not a substring accident", written.trim() === "COMPANY-CRYSTAL-PROOF", written.trim() === "COMPANY-CRYSTAL-PROOF" ? "" : `got '${written.slice(0, 80)}'`);
  console.log("");

  // ——— act 4: the economy measured ———
  const sheet = sheetAfter.sheet;
  console.log("act 4 — the economy, in the open:");
  console.log(`  deterministic runs:     ${sheet.deterministicRuns}`);
  console.log(`  estimated tokens saved: ${sheet.estimatedTokensSaved.toLocaleString()}`);
  console.log(`  deterministic share:    ${sheet.deterministicShare !== null ? Math.round(sheet.deterministicShare * 100) + "%" : "unmeasured"}`);
  check("the economy counts honestly", sheet.deterministicRuns >= 1);
  console.log("");

  const passed = results.filter((r) => r.ok).length;
  console.log(`${passed}/${results.length} — ${passed === results.length ? "THE COMPANY RUNS: composed, fit-assigned, measured, crystallized — the canonical measure holds" : "gaps — see above"}`);
  process.exitCode = passed === results.length ? 0 : 1;
} catch (err) {
  console.log("live-fire error:", String(err).slice(0, 300));
  process.exitCode = 1;
} finally {
  daemon.kill();
  if (process.exitCode) {
    console.log("\ndaemon tail:", daemonOut.slice(-600));
  }
}
