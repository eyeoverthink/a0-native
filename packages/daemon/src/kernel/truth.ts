// truth.ts — the truth ledger. provenance-aware memory with information-flow
// control: outside text TAINTS the turn that read it, and what a tainted turn
// produces is labeled until the person accepts it. the laws (kwant §21):
//
// 1. facts carry trust (person/bot/outside) and status (proposed/accepted/
//    disputed/superseded) — enforced by database triggers, not policy
// 2. TAINT: a turn that ingests outside text (shell output, out-of-scope
//    file reads) is contaminated. facts written in tainted turns are
//    trust=outside, status=proposed — visible but labeled unconfirmed
// 3. the hierarchy is structural: person > evidence > bot. outside facts
//    become accepted ONLY by the person, never by evidence, never by time
// 4. contradictions dispute deterministically — word overlap + number
//    mismatch, no model judgment. both sides mark disputed; the person sees
// 5. fact_events is append-only — belief revision is history too
// 6. the workforce reads what its provenance entitles: outside-proposed
//    facts are labeled, never silent
//
// honest limits (kwant-documented, inherited): per-turn granularity is
// coarse — one outside word taints everything after it in that turn;
// paraphrase laundering is possible; that is why acceptance is the PERSON's.

import { factoryDb } from "./factory.ts";
import { randomUUID } from "node:crypto";

// the schema lives in factory.ts — one floor, one schema, initialized once.
function db() {
  return factoryDb();
}

export interface Fact {
  id: string;
  subject: string;
  content: string;
  trust: string;
  status: string;
  created_by: string;
  created_at: string;
}

function factEvent(factId: string, kind: string, actor: string, detail: object = {}) {
  db().prepare("INSERT INTO fact_events (fact_id, kind, actor, detail, created_at) VALUES (?,?,?,?,datetime('now'))").run(factId, kind, actor, JSON.stringify(detail));
}

// ———————————————————————————— writing ————————————————————————————

// the taint law applied at write time. taintedBy is SYSTEM-decided (the loop
// injects it) — the model cannot untaint itself, and any model-supplied
// taint value is overwritten before this is ever called.
export function writeFact(input: {
  subject: string;
  content: string;
  createdBy: string;
  tainted: boolean;
  sourceNote?: string;
  sourceUrl?: string;
  quote?: string;
}): { id: string; trust: string; status: string } {
  const d = db();
  const id = randomUUID();
  // trust derivation — mechanical, never declared by the writer:
  // person writes person-truth (born accepted); bot in clean turn writes
  // bot-truth (proposed); ANY writer in a tainted turn writes outside-truth
  const isPerson = input.createdBy === "person";
  const trust = isPerson ? "person" : input.tainted ? "outside" : "bot";
  const status = isPerson ? "accepted" : "proposed";
  d.prepare(
    "INSERT INTO facts (id, subject, content, trust, status, created_by, source_note, decided_by, decided_at, source_url, quote, quote_status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
  ).run(
    id,
    input.subject.slice(0, 200),
    input.content.slice(0, 2000),
    trust,
    status,
    input.createdBy,
    String(input.sourceNote || "").slice(0, 300),
    isPerson ? "person" : null,
    isPerson ? new Date().toISOString() : null,
    input.sourceUrl ? String(input.sourceUrl).slice(0, 500) : null,
    input.quote ? String(input.quote).slice(0, 1000) : null,
    input.quote && input.sourceUrl ? "unverified" : "none",
  );
  factEvent(id, "written", input.createdBy, { trust, tainted: input.tainted });
  // contradiction scan — deterministic, immediate
  scanContradictions(id);
  return { id, trust, status };
}

// ———————————————————————————— quote verification ————————————————————————————
// the epistemic upgrade: a fact quoting a source can be checked against the
// page ITSELF. three honest verdicts — verified is evidence-grade provenance,
// refuted is a fabrication signal, unverifiable is bounded honesty. the person
// still decides acceptance: a true quote doesn't make a true claim. but a
// REFUTED quote is never hidden — it is recorded where the person will see it.

export async function verifyFactQuote(factId: string): Promise<{ verdict: string; reason: string }> {
  const d = db();
  const fact = d.prepare("SELECT * FROM facts WHERE id = ?").get(factId) as any;
  if (!fact) return { verdict: "unverifiable", reason: "no such fact" };
  if (!fact.source_url || !fact.quote) return { verdict: "unverifiable", reason: "no citation on this fact — nothing to verify against" };
  const { verifyQuoteFromUrl } = await import("./citefetch.ts");
  const result = await verifyQuoteFromUrl(fact.source_url, fact.quote);
  d.prepare("UPDATE facts SET quote_status = ?, quote_link = ? WHERE id = ?").run(
    result.verdict === "verified" ? "verified" : result.verdict === "refuted" ? "refuted" : "unverifiable",
    result.citation?.link || null,
    factId,
  );
  factEvent(factId, `quote_${result.verdict}`, "kwant", {
    reason: result.reason.slice(0, 400),
    link: result.citation?.link || null,
  });
  if (result.verdict === "refuted") {
    // the fabrication signal surfaces where it cannot be missed: a refuted
    // quote disputes the fact's evidence, visibly, until the person judges.
    // the claim itself may still be true — but THESE words were not on THAT
    // page, and the record now says so permanently
    factEvent(factId, "fabrication_signal", "kwant", {
      note: "the quoted words are not on the cited page — evidence of fabrication or misquoting. the person judges the fact; the signal never hides",
    });
  }
  return { verdict: result.verdict, reason: result.reason };
}

// ———————————————————————————— acceptance ————————————————————————————

// ONLY THE PERSON ACCEPTS. evidence can support, never decide. the trigger
// layer of the law: outside facts never become decided_by anything but person.
export function acceptFact(factId: string, actor: string): { ok: boolean; reason: string } {
  const d = db();
  const fact = d.prepare("SELECT * FROM facts WHERE id = ?").get(factId) as any;
  if (!fact) return { ok: false, reason: "no such fact" };
  if (actor !== "person") {
    factEvent(factId, "accept_refused", actor, { reason: "acceptance is the person's alone" });
    return { ok: false, reason: "only the person accepts facts — the hierarchy is structural, not policy" };
  }
  if (fact.status === "accepted") return { ok: true, reason: "already accepted" };
  d.prepare("UPDATE facts SET status = 'accepted', decided_by = 'person', decided_at = datetime('now') WHERE id = ?").run(factId);
  factEvent(factId, "accepted", "person", { was_trust: fact.trust, was_status: fact.status });
  return { ok: true, reason: "accepted by the person" };
}

// disputes the person opens or closes — evidence never closes them.
export function disputeFact(factId: string, actor: string, note = ""): boolean {
  const d = db();
  const fact = d.prepare("SELECT id FROM facts WHERE id = ?").get(factId) as any;
  if (!fact) return false;
  d.prepare("UPDATE facts SET status = 'disputed' WHERE id = ?").run(factId);
  factEvent(factId, "disputed", actor, { note: note.slice(0, 300) });
  return true;
}

// ———————————————————————————— contradiction scan ————————————————————————————
// deterministic, not a model: same subject or heavy word overlap, plus a
// number that differs — both sides mark disputed. paraphrases are missed;
// that documented limit is why the person remains the final epistemic organ.

function words(text: string): Set<string> {
  return new Set(text.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
}

function numbers(text: string): string[] {
  return text.match(/\d+(\.\d+)?/g) || [];
}

export function scanContradictions(newFactId: string): string[] {
  const d = db();
  const fact = d.prepare("SELECT * FROM facts WHERE id = ?").get(newFactId) as any;
  if (!fact) return [];
  const others = d.prepare("SELECT * FROM facts WHERE id != ? AND status IN ('proposed','accepted')").all(newFactId) as any[];
  const disputed: string[] = [];
  const newWords = words(fact.subject + " " + fact.content);
  const newNumbers = numbers(fact.content);
  for (const other of others) {
    const otherWords = words(other.subject + " " + other.content);
    const overlap = [...newWords].filter((w) => otherWords.has(w)).length;
    const overlapRatio = overlap / Math.max(1, Math.min(newWords.size, otherWords.size));
    const sameSubject = fact.subject.toLowerCase() === other.subject.toLowerCase();
    if (!sameSubject && overlapRatio < 0.6) continue;
    // contradiction signature: numbers differ on overlapping claims
    const otherNumbers = numbers(other.content);
    const numbersClash = newNumbers.length && otherNumbers.length && newNumbers.some((n) => !otherNumbers.includes(n)) && otherNumbers.some((n) => !newNumbers.includes(n));
    // already-disputed pairs never re-raise
    const priorDispute = d
      .prepare("SELECT id FROM fact_events WHERE fact_id = ? AND kind = 'disputed' AND detail LIKE ?")
      .get(other.id, `%${newFactId.slice(0, 8)}%`);
    if (numbersClash && !priorDispute) {
      d.prepare("UPDATE facts SET status = 'disputed' WHERE id IN (?,?)").run(newFactId, other.id);
      factEvent(newFactId, "disputed", "kwant", { against: other.id.slice(0, 8), reason: "numbers clash on overlapping claims" });
      factEvent(other.id, "disputed", "kwant", { against: newFactId.slice(0, 8), reason: "numbers clash on overlapping claims" });
      disputed.push(other.id);
    }
  }
  return disputed;
}

// ———————————————————————————— reading ————————————————————————————

// the workforce reads what provenance entitles: outside-proposed facts are
// LABELED, never silent, never hidden — and never presented as settled truth.
export function recallFacts(query?: string, limit = 10): { facts: (Fact & { label: string })[] } {
  const d = db();
  const rows = (
    query
      ? d.prepare("SELECT * FROM facts WHERE (subject LIKE ? OR content LIKE ?) AND status != 'superseded' ORDER BY created_at DESC LIMIT ?").all(`%${query}%`, `%${query}%`, limit)
      : d.prepare("SELECT * FROM facts WHERE status != 'superseded' ORDER BY created_at DESC LIMIT ?").all(limit)
  ) as Fact[];
  return {
    facts: rows.map((f) => ({
      ...f,
      label:
        f.status === "disputed"
          ? "(DISPUTED — the person must settle this)"
          : f.trust === "outside" && f.status === "proposed"
            ? "(unconfirmed: from outside text — awaiting the person)"
            : f.status === "proposed"
              ? "(proposed — not yet accepted)"
              : "",
    })),
  };
}
