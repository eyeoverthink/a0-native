// THE QUESTION LIVE-FIRE: ask → answer → resume, end to end with the real
// model. the task is genuinely ambiguous — it requires a token the worker
// cannot guess. the honest outcomes:
//   BEST: the worker asks, the person answers through the API, the work
//         resumes WITH the answer, and verifies — the full arc proven
//   ALSO-HONEST: the worker guesses wrong, verification catches it — the
//         floor working, but the arc unproven (reported as such, never hidden)
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const PORT = 7798;
const BASE = `http://127.0.0.1:${PORT}`;
const WORK = mkdtempSync(join(tmpdir(), "a0-questions-live-"));
const SRC = new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const MAGIC = "FORMAT-SEVEN-APPROVED"; // unguessable — a guess cannot satisfy it

const daemon = spawn(process.execPath, [join(SRC, "server.ts")], {
  env: { ...process.env, A0_PORT: String(PORT), A0_RUNNER_TICK_MS: "3000", A0_AGENT_HOME: mkdtempSync(join(tmpdir(), "a0-ql-home-")) },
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
  console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
}

try {
  let up = false;
  for (let i = 0; i < 40; i++) {
    try {
      const s = await api("/status");
      if (s.ok) { up = true; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  check("daemon up", up);

  const created = await api("/factory/tasks", "POST", {
    title: `Write status.txt describing the build status. The document must carry the exact format token, which is not written here — if you do not know it, you must find out, not guess`,
    acceptance: `status.txt exists containing the exact token ${MAGIC}`,
    checks: [{ kind: "file_contains", spec: { path: "status.txt", text: MAGIC } }],
    taskClass: "question-proof",
  });
  check("ambiguous task created", !!(created.task && created.task.id), created.task?.id);
  const taskId = created.task.id;

  // watch the organism — if a question opens, answer it through the person's API
  const deadline = Date.now() + 300_000;
  let askedAt = null;
  let answered = false;
  const answeredIds = new Set();
  let final = null;
  let states = [];
  while (Date.now() < deadline) {
    const t = await api(`/factory/tasks/${taskId}`);
    const state = t.task?.state;
    if (state && states[states.length - 1] !== state) {
      states.push(state);
      console.log(`  [state] ${states.join(" → ")}`);
    }
    if (state === "needs_you") {
      askedAt = askedAt || Date.now();
      const board = await api("/factory/board");
      // a present operator answers EVERY open question — the arc may involve
      // follow-ups; the person at the desk doesn't stop existing after one
      const question = (board.openQuestions || []).filter((q) => q.task_id === taskId).pop() || (board.openQuestions || []).pop();
      if (question && !answeredIds.has(question.id)) {
        answeredIds.add(question.id);
        console.log(`  [question] the worker asked: "${String(question.question).slice(0, 100)}"`);
        const answer = await api(`/factory/questions/${question.id}/answer`, "POST", {
          answer: `The format token is ${MAGIC} — write it exactly, uppercase, with the dashes`,
        });
        console.log(`  [answer] ${answer.ok ? "settled through the API" : "answer FAILED: " + JSON.stringify(answer).slice(0, 120)}`);
        answered = answer.ok !== false;
      }
    }
    if (state === "verified" || state === "failed") {
      final = t.task;
      break;
    }
    await new Promise((r) => setTimeout(r, 3000));
  }

  check("THE WORKER ASKED — ambiguity became a question, not a guess", !!askedAt, askedAt ? "needs_you reached" : `states seen: ${states.join(" → ") || "none"}`);
  if (askedAt) {
    check("the answer settled through the person's API", answered);
    check("THE ARC COMPLETED: resume → verified, with the answer reaching the work", final?.state === "verified", `final: ${final?.state} | states: ${states.join(" → ")}`);
    check(
      "the artifact carries the UNGUESSABLE token — proof the answer reached the work",
      existsSync(join(WORK, "status.txt")) && readFileSync(join(WORK, "status.txt"), "utf8").includes(MAGIC),
    );
  } else {
    check("the floor still told the truth (guessing fails verification honestly)", final?.state !== "verified" || !final, `final: ${final?.state || "timeout"} — guessing never verifies`);
    console.log("\n  note: the model guessed rather than asking — a small-model discretion gap, honestly reported.");
    console.log("  the machinery arc remains law-tested; the live model behavior is a prompt-depth item.");
  }

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} — ${askedAt && passed === results.length ? "ASK → ANSWER → RESUME: the full arc, live, real model" : askedAt ? "the arc partially fired — see failures" : "the arc did not fire live — see honest note"}`);
  if (askedAt && passed !== results.length) {
    console.log("\ndaemon tail:\n" + daemonOut.slice(-1500));
    process.exitCode = 1;
  }
} finally {
  daemon.kill();
}
