// truth ledger law tests — taint is information-flow control, the hierarchy
// is structural, contradictions are deterministic, belief revision is history.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-truth-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { writeFact, acceptFact, recallFacts, scanContradictions, disputeFact } from "../src/kernel/truth.ts";
import { factoryDb } from "../src/kernel/factory.ts";

test("clean-turn bot facts are bot-trust proposed", () => {
  const result = writeFact({ subject: "deploy process", content: "the deploy takes 5 minutes", createdBy: "bot", tainted: false });
  assert.equal(result.trust, "bot");
  assert.equal(result.status, "proposed", "bot facts are proposals, never born settled");
});

test("TAINT: facts written in tainted turns are outside-trust — labeled, never silent", () => {
  const result = writeFact({ subject: "the api docs", content: "the docs say rate limit is 100", createdBy: "bot", tainted: true });
  assert.equal(result.trust, "outside", "outside text contaminates what the turn produces");
  assert.equal(result.status, "proposed");
  const recall = recallFacts("rate limit");
  const fact = recall.facts.find((f) => f.id === result.id);
  assert.match(fact!.label, /unconfirmed.*outside/, "the label says what it is — visible, never hidden, never settled");
});

test("person facts are born accepted — the root of epistemic authority", () => {
  const result = writeFact({ subject: "our deadline", content: "the launch is friday", createdBy: "person", tainted: false });
  assert.equal(result.trust, "person");
  assert.equal(result.status, "accepted");
});

test("ONLY THE PERSON ACCEPTS — bots are refused, and the refusal is ledgered", () => {
  const fact = writeFact({ subject: "outside claim", content: "something the web said", createdBy: "bot", tainted: true });
  const byBot = acceptFact(fact.id, "worker-1");
  assert.equal(byBot.ok, false, "a bot cannot accept — the hierarchy is structural");
  assert.match(byBot.reason, /only the person/);
  // the refusal itself is in the append-only record
  const events = factoryDb().prepare("SELECT kind FROM fact_events WHERE fact_id = ?").all(fact.id) as any[];
  assert.ok(events.some((e) => e.kind === "accept_refused"), "even the attempt is witnessed");
  const byPerson = acceptFact(fact.id, "person");
  assert.equal(byPerson.ok, true);
  const recall = recallFacts("something the web");
  assert.equal(recall.facts.find((f) => f.id === fact.id)!.label, "", "accepted facts carry no warning label");
});

test("contradiction scan: numbers clash on overlapping claims — both sides dispute", () => {
  writeFact({ subject: "server memory", content: "the server has 32 gb of ram", createdBy: "bot", tainted: false });
  const conflicting = writeFact({ subject: "server memory", content: "the server has 64 gb of ram", createdBy: "bot", tainted: false });
  // the scan runs at write time — both should now be disputed
  const recall = recallFacts("ram");
  const disputed = recall.facts.filter((f) => f.status === "disputed");
  assert.ok(disputed.length >= 2, `both sides disputed — got ${disputed.length}`);
  assert.ok(disputed.every((f) => f.label.includes("DISPUTED")), "the label demands the person");
});

test("non-contradicting facts do not dispute — the scan is precise, not paranoid", () => {
  writeFact({ subject: "team size", content: "we are 4 people", createdBy: "bot", tainted: false });
  writeFact({ subject: "lunch preference", content: "the team likes sushi", createdBy: "bot", tainted: false });
  const recall = recallFacts("sushi");
  const fact = recall.facts.find((f) => f.content.includes("sushi"));
  assert.equal(fact!.status, "proposed", "unrelated facts undisturbed");
});

test("fact_events is append-only — belief revision is history, triggers enforce", () => {
  const fact = writeFact({ subject: "immutable test", content: "x", createdBy: "bot", tainted: false });
  const db = factoryDb();
  assert.throws(() => {
    db.prepare("DELETE FROM fact_events WHERE fact_id = ?").run(fact.id);
  }, /append-only/, "DELETE refused by trigger");
  assert.throws(() => {
    db.prepare("UPDATE fact_events SET kind = 'forged' WHERE fact_id = ?").run(fact.id);
  }, /append-only/, "UPDATE refused by trigger");
});

test("disputes are person-settlable — and evidence never settles them", () => {
  const fact = writeFact({ subject: "contested", content: "the value is 42", createdBy: "bot", tainted: true });
  disputeFact(fact.id, "person", "I am not sure about this");
  const recall = recallFacts("contested");
  assert.equal(recall.facts[0].status, "disputed");
  // the person settles by accepting
  const settled = acceptFact(fact.id, "person");
  assert.equal(settled.ok, true, "the person settles — the final epistemic organ");
});
