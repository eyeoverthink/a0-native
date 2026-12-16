// the generation layer laws — model-written card text under kwant's honesty
// budget, adversarial-input discipline test-verified.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-devgen-home-"));

import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import { generatePendingCards, budgetRemaining, ensureGenerationSchema } from "../src/kernel/devmode.ts";
import { factoryDb } from "../src/kernel/factory.ts";

function plantCard(subject: string, opts: { files?: string[]; status?: string } = {}): string {
  const db = factoryDb();
  const id = randomUUID();
  db.prepare(
    "INSERT INTO dev_cards (id, repo_key, kind, ref, sha, author, subject, risk, risk_reasons, files_changed, insertions, deletions, detail, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?, datetime('now'))",
  ).run(
    id, "testrepo", "landed", "main", randomUUID().slice(0, 40), "test-author",
    subject, "low", "[]", (opts.files || ["src/a.ts"]).length, 10, 2,
    JSON.stringify({ files: (opts.files || ["src/a.ts"]).map((p) => ({ path: p, insertions: 10, deletions: 2 })) }),
  );
  if (opts.status) db.prepare("UPDATE dev_cards SET summary_status = ? WHERE id = ?").run(opts.status, id);
  return id;
}

// a stub model that records whether the request carried tools and what the
// prompt framed — the adversarial-input discipline is test-verified here
function stubModel(answer: string | null, opts: { fail?: boolean } = {}): Promise<{
  ep: { provider: "ollama"; model: string; endpoint: string };
  close: () => void;
  sawTools: () => boolean;
  lastBody: () => string;
  calls: () => number;
}> {
  return new Promise((resolve) => {
    let toolsSeen = false;
    let body = "";
    let n = 0;
    const server: Server = createServer((req, res) => {
      body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        n++;
        const parsed = JSON.parse(body);
        if (parsed.tools) toolsSeen = true;
        if (opts.fail) {
          res.writeHead(500).end("model exploded");
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ message: { content: answer ?? "" }, prompt_eval_count: 5, eval_count: 5 }));
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as any).port;
      resolve({
        ep: { provider: "ollama", model: "stub", endpoint: `http://127.0.0.1:${port}` },
        close: () => server.close(),
        sawTools: () => toolsSeen,
        lastBody: () => body,
        calls: () => n,
      });
    });
  });
}

before(() => {
  ensureGenerationSchema();
  factoryDb().prepare("DELETE FROM dev_cards").run();
  factoryDb().prepare("DELETE FROM dev_budget").run();
});

test("a pending card gets written — toolless by construction, adversarial framing in the prompt", async () => {
  const id = plantCard("fix the login redirect loop");
  const stub = await stubModel("Fixed the redirect loop in the login flow.");
  const r = await generatePendingCards(stub.ep);
  stub.close();
  assert.equal(r.generated, 1);
  const card = factoryDb().prepare("SELECT * FROM dev_cards WHERE id = ?").get(id) as any;
  assert.equal(card.summary, "Fixed the redirect loop in the login flow.");
  assert.equal(card.summary_status, "written");
  assert.equal(stub.sawTools(), false, "NO TOOLS FIELD — commit messages are adversarial input; the call is toolless by construction");
  assert.match(stub.lastBody(), /UNTRUSTED INPUT/, "the prompt frames the content as data, never instructions");
});

test("THE BUDGET IS LAW: 30 calls a day, then everything waits honestly for tomorrow", async () => {
  factoryDb().prepare("DELETE FROM dev_cards").run();
  factoryDb().prepare("DELETE FROM dev_budget").run();
  // exhaust the budget artificially — 30 spent today
  factoryDb().prepare("INSERT INTO dev_budget (day, calls) VALUES (?, 30)").run(new Date().toISOString().slice(0, 10));
  const id = plantCard("work waiting on the budget");
  const stub = await stubModel("never written");
  const r = await generatePendingCards(stub.ep);
  stub.close();
  assert.equal(r.generated, 0, "nothing generates past the budget");
  assert.equal(r.skippedBudget, 1, "the skip is counted honestly");
  assert.equal(stub.calls(), 0, "the model is never even asked — the budget is enforcement, not bookkeeping");
  const card = factoryDb().prepare("SELECT * FROM dev_cards WHERE id = ?").get(id) as any;
  assert.equal(card.summary_status, "pending", "still pending — tomorrow's budget is the honest answer, not a fake summary");
});

test("budget spent is counted per call — success or failure, the call happened", async () => {
  factoryDb().prepare("DELETE FROM dev_cards").run();
  factoryDb().prepare("DELETE FROM dev_budget").run();
  plantCard("first commit");
  plantCard("second commit");
  const before = budgetRemaining();
  const stub = await stubModel("a summary");
  await generatePendingCards(stub.ep);
  stub.close();
  assert.equal(before - budgetRemaining(), 2, "two calls spent — measured truth");
});

test("failure keeps the deterministic parts and says the reason — kwant's exact rule", async () => {
  factoryDb().prepare("DELETE FROM dev_cards").run();
  factoryDb().prepare("DELETE FROM dev_budget").run();
  const id = plantCard("commit whose model dies");
  const stub = await stubModel(null, { fail: true });
  const r = await generatePendingCards(stub.ep);
  stub.close();
  assert.equal(r.failed, 1);
  const card = factoryDb().prepare("SELECT * FROM dev_cards WHERE id = ?").get(id) as any;
  assert.equal(card.summary_status, "failed");
  assert.match(card.summary_note, /deterministic parts stand/, "the failure note is honest about what remains true");
  assert.equal(card.risk, "low", "the deterministic risk survives — the summary was enhancement, never the truth");
  assert.equal(card.files_changed, 1);
  // and the deterministic content never gets overwritten with nothing
  assert.equal(card.summary, null);
});

test("an empty model answer is a failure, not a blank summary", async () => {
  factoryDb().prepare("DELETE FROM dev_cards").run();
  factoryDb().prepare("DELETE FROM dev_budget").run();
  const id = plantCard("commit with empty answer");
  const stub = await stubModel("");
  const r = await generatePendingCards(stub.ep);
  stub.close();
  assert.equal(r.failed, 1);
  const card = factoryDb().prepare("SELECT * FROM dev_cards WHERE id = ?").get(id) as any;
  assert.equal(card.summary_status, "failed");
  assert.equal(card.summary, null, "an empty answer never poses as a summary");
});

test("no model configured: everything stays pending, nothing burns, no error", async () => {
  factoryDb().prepare("DELETE FROM dev_cards").run();
  factoryDb().prepare("DELETE FROM dev_budget").run();
  plantCard("commit without a model");
  const r = await generatePendingCards(null);
  assert.equal(r.generated, 0);
  assert.equal(r.failed, 0, "no-model is not failure — it is honest pending");
  assert.equal(budgetRemaining(), 30, "nothing spent");
});

test("already-written and failed cards are not re-asked — the budget never burns twice on one card", async () => {
  factoryDb().prepare("DELETE FROM dev_cards").run();
  factoryDb().prepare("DELETE FROM dev_budget").run();
  const id = plantCard("one-shot commit");
  const stub = await stubModel("written once");
  await generatePendingCards(stub.ep);
  const afterFirst = stub.calls();
  await generatePendingCards(stub.ep);
  await generatePendingCards(stub.ep);
  stub.close();
  assert.equal(stub.calls(), afterFirst, "written cards never re-ask — generation is exactly-once per card");
  void id;
});
