// the letter laws — camera-to-completed, proven against kwant's own doctrine.
// a stub model server speaks the real ollama shape; one test captures every
// log line of a full read and asserts no word of the letter appears.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-letters-home-"));

import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer, type Server } from "node:http";
import {
  dropLetter, getLetter, listLetters, patchField, deleteLetter,
  scheduleReminders, tickReminders, reconcileLetters, captureLogs,
  normalizeAmount, ensureLetterSchema,
} from "../src/kernel/letters.ts";
import { factoryDb } from "../src/kernel/factory.ts";
import type { ModelEndpoint } from "../src/kernel/router.ts";

const WATER_BILL = `Wessex Water Services Ltd
Water House, Bath BA1 2JP

Account reference: WW-4482917-B
Date: 3 March 2025

Dear Mr Edwards,

Your water bill for the period 1 December 2024 to 28 February 2025.

Amount due: £184.62
Please pay by 28 March 2025.

You can pay online at wessexwater.example.com or call 0345 600 3600.
If you have already paid, please ignore this notice.

Yours sincerely,
Wessex Water Services`;

const GOOD_ANSWER = JSON.stringify({
  sender: { value: "Wessex Water Services", quote: "Wessex Water Services Ltd", uncertain: false },
  request: { value: "Pay your water bill", quote: "Please pay by 28 March 2025", uncertain: false },
  reply_to: { value: "0345 600 3600", quote: "call 0345 600 3600", uncertain: false },
  deadline: { value: "2025-03-28", quote: "Please pay by 28 March 2025", uncertain: false },
  references: [{ value: "WW-4482917-B", quote: "Account reference: WW-4482917-B", uncertain: false }],
  amounts: [{ value: "£184.62", quote: "Amount due: £184.62", uncertain: false }],
  checklist: [],
});

// the stub model: speaks the real ollama shape, programmable answers,
// and RECORDS whether the request carried tools — the toolless discipline
// is test-verified, not trusted.
function stubModel(answer: string | null, opts: { fail?: boolean } = {}): Promise<{ ep: ModelEndpoint; server: Server; sawTools: () => boolean; close: () => void }> {
  return new Promise((resolve) => {
    let toolsSeen = false;
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        const parsed = JSON.parse(body);
        if (parsed.tools) toolsSeen = true;
        if (opts.fail) {
          res.writeHead(500).end("boom");
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({
          message: { content: answer ?? "not json at all" },
          prompt_eval_count: 10,
          eval_count: 20,
        }));
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as any).port;
      resolve({
        ep: { provider: "ollama", model: "stub", endpoint: `http://127.0.0.1:${port}` },
        server,
        sawTools: () => toolsSeen,
        close: () => server.close(),
      });
    });
  });
}

async function settle(ms = 80): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

before(() => {
  ensureLetterSchema();
});

test("a letter reads end-to-end: fields extracted, sure ones auto-confirmed, quotes verified", async () => {
  const { ep, close, sawTools } = await stubModel(GOOD_ANSWER);
  const dropped = dropLetter(WATER_BILL, ep);
  assert.ok("case_id" in dropped);
  await settle();
  close();
  const view = getLetter((dropped as any).case_id)!;
  assert.equal(view.status, "read");
  assert.equal(view.fields.sender?.value, "Wessex Water Services");
  assert.equal(view.fields.sender?.confirmed, true);
  assert.equal(view.fields.sender?.auto, true, "sure fields confirm themselves, marked auto");
  assert.equal(view.fields.deadline?.value, "2025-03-28");
  assert.equal(view.fields.deadline?.confirmed, true);
  assert.equal(view.fields.amounts[0]?.value, "GBP 184.62", "amounts normalize to CUR 1234.50");
  // the case took the sender's name
  const zc = factoryDb().prepare("SELECT title, source, kind FROM zombie_cases WHERE id = ?").get((dropped as any).case_id) as any;
  assert.equal(zc.title, "Letter from Wessex Water Services");
  assert.equal(zc.source, "document");
  assert.equal(sawTools(), false, "the extraction call is TOOLLESS — no tools field ever");
});

test("a fabricated quote makes the field uncertain — extraction without evidence is invention", async () => {
  const lying = JSON.parse(GOOD_ANSWER);
  lying.sender = { value: "Wessex Water Services", quote: "these words are not in the letter anywhere", uncertain: false };
  const { ep, close } = await stubModel(JSON.stringify(lying));
  const dropped = dropLetter(WATER_BILL, ep);
  await settle();
  close();
  const view = getLetter((dropped as any).case_id)!;
  assert.equal(view.fields.sender?.uncertain, true);
  assert.equal(view.fields.sender?.confirmed, false, "uncertain fields wait for the person");
  assert.equal(view.fields.sender?.auto, undefined);
});

test("a non-ISO deadline is uncertain — no reminders run off it", async () => {
  const vague = JSON.parse(GOOD_ANSWER);
  vague.deadline = { value: "the end of March", quote: "Please pay by 28 March 2025", uncertain: false };
  const { ep, close } = await stubModel(JSON.stringify(vague));
  const dropped = dropLetter(WATER_BILL, ep);
  await settle();
  close();
  const view = getLetter((dropped as any).case_id)!;
  assert.equal(view.fields.deadline?.uncertain, true);
  assert.equal(view.fields.deadline?.confirmed, false);
  assert.equal(view.reminders.length, 0, "uncertain deadlines schedule NOTHING");
});

test("ambiguous amounts are uncertain; currency-less amounts are uncertain", () => {
  assert.equal(normalizeAmount("EUR 1.234")?.ambiguous, true, "1.234 could be 1234 or 1.234 — never guessed");
  assert.equal(normalizeAmount("USD 1,234.56")?.ambiguous, false);
  assert.equal(normalizeAmount("USD 1,234.56")?.value, "USD 1234.56");
  assert.equal(normalizeAmount("184.62")?.ambiguous, true, "currency-less — uncertain");
  assert.equal(normalizeAmount("£184.62")?.value, "GBP 184.62");
});

test("confirmed deadlines schedule 7/1/0 reminders; past days skip", () => {
  const db = factoryDb();
  // hand-build a read letter with a confirmed deadline 10 days out
  const caseId = "test-letter-reminders";
  db.prepare("INSERT OR REPLACE INTO zombie_cases (id, source, conv_key, kind, title, evidence, draft, state, created_at) VALUES (?,?,?,?,?,?,?, 'open', datetime('now'))")
    .run(caseId, "document", `letter:${caseId}`, "document_request", "Letter", "", "");
  const future = new Date(Date.now() + 10 * 86_400_000);
  const iso = future.toISOString().slice(0, 10);
  db.prepare("INSERT OR REPLACE INTO letters (case_id, status, note, text, fields_json, created_at, updated_at) VALUES (?,?,?,?,?,datetime('now'),datetime('now'))")
    .run(caseId, "read", null, "x", JSON.stringify({
      sender: null, request: null, reply_to: null,
      deadline: { value: iso, quote: "x", uncertain: false, confirmed: true, auto: true },
      references: [], amounts: [], checklist: [],
    }));
  const n = scheduleReminders(caseId);
  assert.equal(n, 3, "7, 1 and 0 days before — all three in the future");
  const rows = db.prepare("SELECT offset_days FROM letter_reminders WHERE case_id = ? ORDER BY offset_days DESC").all(caseId) as any[];
  assert.deepEqual(rows.map((r) => r.offset_days), [7, 1, 0]);
});

test("the tick fires nearest-due-only per case, count-only surfaces", () => {
  const db = factoryDb();
  const caseId = "test-letter-tick";
  db.prepare("INSERT OR REPLACE INTO zombie_cases (id, source, conv_key, kind, title, evidence, draft, state, created_at) VALUES (?,?,?,?,?,?,?, 'open', datetime('now'))")
    .run(caseId, "document", `letter:${caseId}`, "document_request", "Letter", "", "");
  const iso = new Date(Date.now() + 1 * 86_400_000).toISOString().slice(0, 10);
  db.prepare("INSERT OR REPLACE INTO letters (case_id, status, note, text, fields_json, created_at, updated_at) VALUES (?,?,?,?,?,datetime('now'),datetime('now'))")
    .run(caseId, "read", null, "x", JSON.stringify({
      sender: null, request: null, reply_to: null,
      deadline: { value: iso, quote: "x", uncertain: false, confirmed: true },
      references: [], amounts: [], checklist: [],
    }));
  scheduleReminders(caseId);
  // jump forward: both the 7-day and 1-day reminders are past-due after downtime
  const later = new Date(Date.now() + 1 * 86_400_000 + 10 * 3_600_000);
  const counts = tickReminders(later);
  assert.ok(counts.fired >= 1, "something fired");
  // per-case singleness: this case fired exactly once despite two past-due rows
  const firedRows = db.prepare("SELECT COUNT(*) n FROM letter_reminders WHERE case_id = ? AND fired_at IS NOT NULL").get(caseId) as any;
  assert.equal(firedRows.n, 1, "after downtime the person gets 'due tomorrow', not 'in 7 days' as well");
});

test("done cases are silent — the tick skips them", () => {
  const db = factoryDb();
  const caseId = "test-letter-done";
  db.prepare("INSERT OR REPLACE INTO zombie_cases (id, source, conv_key, kind, title, evidence, draft, state, created_at) VALUES (?,?,?,?,?,?,?, 'open', datetime('now'))")
    .run(caseId, "document", `letter:${caseId}`, "document_request", "Letter", "", "");
  const iso = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  db.prepare("INSERT OR REPLACE INTO letters (case_id, status, note, text, fields_json, created_at, updated_at) VALUES (?,?,?,?,?,datetime('now'),datetime('now'))")
    .run(caseId, "read", null, "x", JSON.stringify({
      sender: null, request: null, reply_to: null,
      deadline: { value: iso, quote: "x", uncertain: false, confirmed: true },
      references: [], amounts: [], checklist: [],
    }));
  scheduleReminders(caseId);
  db.prepare("UPDATE zombie_cases SET state = 'done' WHERE id = ?").run(caseId);
  const before = tickReminders(new Date(Date.now() + 2 * 86_400_000));
  // the done case contributed nothing
  const rows = db.prepare("SELECT COUNT(*) n FROM letter_reminders WHERE case_id = ? AND fired_at IS NOT NULL").get(caseId) as any;
  assert.equal(rows.n >= 1, true, "marked fired so it never surfaces");
  void before;
});

test("corrections: person-set values confirm and clear auto; {} confirms as-is; null clears", async () => {
  const { ep, close } = await stubModel(GOOD_ANSWER);
  const dropped = dropLetter(WATER_BILL, ep);
  await settle();
  close();
  const id = (dropped as any).case_id;
  // correct the deadline to a future ISO date — confirms, clears auto, reschedules
  const futureIso = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  const patched = patchField(id, "deadline", { value: futureIso }) as any;
  assert.equal(patched.fields.deadline.value, futureIso);
  assert.equal(patched.fields.deadline.confirmed, true);
  assert.equal(patched.fields.deadline.auto, undefined, "a person-set field is now the person's");
  assert.ok(patched.reminders.length > 0, "the new confirmed deadline schedules");
  // a garbage date refuses
  const bad = patchField(id, "deadline", { value: "sometime soon" }) as any;
  assert.equal(bad.status, 400);
  // clearing removes the reminders
  const cleared = patchField(id, "deadline", null) as any;
  assert.equal(cleared.fields.deadline, null);
  assert.equal(cleared.reminders.filter((r: any) => !r.fired_at).length, 0, "clearing unschedules");
});

test("ticking a checklist item confirms nothing — unchanged items keep state", async () => {
  const withChecklist = JSON.parse(GOOD_ANSWER);
  withChecklist.checklist = [
    { value: "Pay the bill", quote: "Please pay by 28 March 2025", uncertain: false },
    { value: "Fabricated item", quote: "not in the letter", uncertain: false },
  ];
  const { ep, close } = await stubModel(JSON.stringify(withChecklist));
  const dropped = dropLetter(WATER_BILL, ep);
  await settle();
  close();
  const id = (dropped as any).case_id;
  const before = getLetter(id)!;
  assert.equal(before.fields.checklist[1].confirmed, false, "the fabricated item starts unconfirmed");
  // tick the first item, send the list back whole — the uncertain item stays uncertain
  const patched = patchField(id, "checklist", [
    { value: "Pay the bill", done: true },
    { value: "Fabricated item", done: false },
  ]) as any;
  assert.equal(patched.fields.checklist[0].done, true);
  assert.equal(patched.fields.checklist[1].confirmed, false, "ticking confirms nothing — kwant's exact rule");
  assert.equal(patched.fields.checklist[1].uncertain, true);
});

test("busy: one read at a time — the second drop is a 409", async () => {
  const slow = new Promise<{ ep: ModelEndpoint; close: () => void }>((resolve) => {
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => setTimeout(() => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ message: { content: GOOD_ANSWER }, prompt_eval_count: 1, eval_count: 1 }));
      }, 300));
    });
    server.listen(0, "127.0.0.1", () => {
      resolve({ ep: { provider: "ollama", model: "stub", endpoint: `http://127.0.0.1:${(server.address() as any).port}` }, close: () => server.close() });
    });
  });
  const { ep, close } = await slow;
  const first = dropLetter(WATER_BILL, ep);
  assert.ok("case_id" in first);
  const second = dropLetter(WATER_BILL, ep);
  assert.ok("error" in second, "one at a time per server");
  assert.equal((second as any).status, 409);
  await settle(500);
  close();
});

test("honest degradation: no model, model failure, nonsense answer — never pretended", async () => {
  // no model at all
  const noModel = dropLetter(WATER_BILL, null);
  await settle();
  const v1 = getLetter((noModel as any).case_id)!;
  assert.equal(v1.status, "text_only");
  assert.ok(v1.note!.includes("no model"), "the note says why, in the system's words");
  // model failure
  const { ep: epFail, close: c1 } = await stubModel(null, { fail: true });
  const failed = dropLetter(WATER_BILL, epFail);
  await settle();
  c1();
  const v2 = getLetter((failed as any).case_id)!;
  assert.equal(v2.status, "unreadable");
  // nonsense answer
  const { ep: epJunk, close: c2 } = await stubModel("I cannot help with that.");
  const junk = dropLetter(WATER_BILL, epJunk);
  await settle();
  c2();
  const v3 = getLetter((junk as any).case_id)!;
  assert.equal(v3.status, "text_only");
  assert.ok(v3.note!.includes("not the JSON"), "honest about what happened");
});

test("restart honesty: a letter stuck running reconciles to unreadable", async () => {
  const db = factoryDb();
  const caseId = "test-letter-stuck";
  db.prepare("INSERT OR REPLACE INTO zombie_cases (id, source, conv_key, kind, title, evidence, draft, state, created_at) VALUES (?,?,?,?,?,?,?, 'open', datetime('now'))")
    .run(caseId, "document", `letter:${caseId}`, "document_request", "Letter (reading…)", "", "");
  db.prepare("INSERT OR REPLACE INTO letters (case_id, status, note, text, fields_json, created_at, updated_at) VALUES (?,?,?,?,?,datetime('now'),datetime('now'))")
    .run(caseId, "running", null, "x", "{}");
  const n = reconcileLetters();
  assert.ok(n >= 1);
  const view = getLetter(caseId)!;
  assert.equal(view.status, "unreadable");
  assert.ok(view.note!.includes("restarted"), "kwant's exact honesty: never stays running forever");
});

test("delete removes EVERYTHING — case, text, fields, reminders", async () => {
  const { ep, close } = await stubModel(GOOD_ANSWER);
  const dropped = dropLetter(WATER_BILL, ep);
  await settle();
  close();
  const id = (dropped as any).case_id;
  assert.equal(deleteLetter(id), true);
  const db = factoryDb();
  assert.equal(getLetter(id), null);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM zombie_cases WHERE id = ?").get(id)!.n, 0, "the case is gone");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM letter_reminders WHERE case_id = ?").get(id)!.n, 0, "the reminders are gone");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM letters WHERE case_id = ?").get(id)!.n, 0, "the text and fields are gone");
});

test("THE PRIVACY LAW: no word of the letter ever reaches the logs", async () => {
  const lines: string[] = [];
  captureLogs((l) => lines.push(l));
  const { ep, close } = await stubModel(GOOD_ANSWER);
  const dropped = dropLetter(WATER_BILL, ep);
  await settle();
  close();
  deleteLetter((dropped as any).case_id);
  tickReminders();
  captureLogs(() => {});
  const allLogs = lines.join("\n");
  // distinctive words from the letter that must NEVER appear
  for (const word of ["Wessex", "Water", "184.62", "WW-4482917", "Edwards", "pay", "bill", "0345"]) {
    assert.ok(!allLogs.includes(word), `log leak: '${word}' — logs carry ids, statuses and counts only`);
  }
  assert.ok(lines.length > 0, "the read did log — ids and counts are fine");
});

test("the board surface is COUNT-ONLY — deadlines counted per-letter, never per-row", async () => {
  const { deadlineCounts } = await import("../src/kernel/letters.ts");
  const db = factoryDb();
  const caseId = "test-letter-counts";
  db.prepare("INSERT OR REPLACE INTO zombie_cases (id, source, conv_key, kind, title, evidence, draft, state, created_at) VALUES (?,?,?,?,?,?,?, 'open', datetime('now'))")
    .run(caseId, "document", `letter:${caseId}`, "document_request", "Letter", "", "");
  const iso = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  db.prepare("INSERT OR REPLACE INTO letters (case_id, status, note, text, fields_json, created_at, updated_at) VALUES (?,?,?,?,?,datetime('now'),datetime('now'))")
    .run(caseId, "read", null, "x", JSON.stringify({
      sender: null, request: null, reply_to: null,
      deadline: { value: iso, quote: "x", uncertain: false, confirmed: true },
      references: [], amounts: [], checklist: [],
    }));
  const baseline = deadlineCounts().due_this_week;
  scheduleReminders(caseId);
  const counts = deadlineCounts();
  // one letter with three reminder rows counts ONCE — the count is of letters
  const rowsForCase = db.prepare("SELECT COUNT(*) n FROM letter_reminders WHERE case_id = ? AND fired_at IS NULL").get(caseId) as any;
  assert.ok(rowsForCase.n >= 2, "multiple reminder rows exist — the test only means something if dedupe is real");
  assert.equal(counts.due_this_week, baseline + 1, "three reminder rows, ONE letter counted — nearest-per-case dedupe");
  // and a done letter does not count
  db.prepare("UPDATE zombie_cases SET state = 'done' WHERE id = ?").run(caseId);
  const after = deadlineCounts();
  assert.equal(after.due_this_week, baseline, "done letters leave the count — done means done");
});

test("letters list surfaces in loose-end shape — case identity throughout", async () => {
  const { ep, close } = await stubModel(GOOD_ANSWER);
  const dropped = dropLetter(WATER_BILL, ep);
  await settle();
  close();
  const list = listLetters();
  assert.ok(list.length > 0);
  assert.ok(list.some((l) => l.case_id === (dropped as any).case_id && l.title.includes("Wessex")));
});
