// approval-live.mjs — end-to-end integration evidence for the approval gate.
// requires a live daemon on 127.0.0.1:7777 and ollama serving the main model.
// the whole flow runs in one process: fire a chat that must request shell.exec,
// poll the broker, approve the card, verify the loop proceeded under operator
// authority and the command actually executed.

const DAEMON = "http://127.0.0.1:7777";

async function api(path, method = "GET", body) {
  const res = await fetch(`${DAEMON}${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

const marker = `approved-${Date.now()}`;

async function main() {
  console.log("1. firing chat that must request shell.exec (irreversible)...");
  const chatPromise = api("/chat", "POST", {
    message: `Run this exact shell command: echo ${marker}. Use shell.exec. Do not ask questions, just call the tool.`,
    tier: "project_auto",
    projectRoot: process.cwd(),
    sessionId: `approval-live-${Date.now()}`,
  });

  console.log("2. polling the broker for the card...");
  let cardId = null;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline && !cardId) {
    const data = await api("/approvals").catch(() => null);
    const pending = data?.pending || [];
    if (pending.length) {
      cardId = pending[0].id;
      console.log(`   card ${cardId}: ${pending[0].question.slice(0, 120)}`);
    } else {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  if (!cardId) {
    console.log("FAIL: no approval card appeared within 60s — the gate is not interactive");
    process.exit(1);
  }

  console.log("3. operator approves the card...");
  const answer = await api(`/approvals/${cardId}`, "POST", { approved: true });
  if (!answer.ok) {
    console.log("FAIL: approval delivery refused:", JSON.stringify(answer));
    process.exit(1);
  }

  console.log("4. awaiting the loop's completion...");
  const result = await chatPromise;
  const execs = result.toolExecutions || [];
  const shellExec = execs.find((t) => t.tool === "shell.exec");
  console.log(`   reply: ${(result.reply || "").slice(0, 200)}`);
  console.log(`   steps: ${result.steps} | executions: ${JSON.stringify(execs)}`);

  if (!shellExec) {
    console.log("FAIL: shell.exec never executed");
    process.exit(1);
  }
  if (!shellExec.ok) {
    console.log("FAIL: shell.exec was denied or errored despite operator approval — the gate does not honor yes");
    process.exit(1);
  }
  console.log("PASS: the gate is interactive — irreversible action executed under explicit operator authority");
  process.exit(0);
}

main().catch((e) => {
  console.log("FAIL: harness error:", String(e.message || e).slice(0, 200));
  process.exit(1);
});
