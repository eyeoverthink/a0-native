// the letter reader — camera-to-completed, honestly scoped to text letters.
// kwant's doctrine, verbatim where it matters:
//
//   the person drops a letter (a bill, a council form, a tax notice). the
//   system reads it, pulls who sent it, what they want, by when, what to
//   quote back — and puts it in loose ends as a case with deadline reminders.
//   NOTHING IS EVER SENT — the draft is words the person copies.
//
// the laws kwant proved and this port keeps:
//
//   1. QUOTE-BACKED FIELDS — every extracted field carries the letter's own
//      words as evidence. a quote that isn't IN the letter makes the field
//      uncertain. this is cite.rs applied to documents: extraction without
//      verbatim evidence is not extraction, it's invention.
//   2. UNCERTAINTY IS LAW — non-ISO deadlines, currency-less or ambiguous
//      amounts, model-flagged doubt: all force uncertain. uncertain fields
//      stay UNCONFIRMED until the person says so — no reminders ever run
//      off a date the model wasn't sure of.
//   3. PRIVACY IS TEST-VERIFIED — logs carry case ids, statuses and counts.
//      the law test scans every log line of a full read and asserts no word
//      of the letter appears. notifications name counts, never senders,
//      never amounts, never one word of the letter.
//   4. HONEST DEGRADATION — no model, model failure, or nonsense answers
//      degrade to text_only or unreadable, with the note saying why in the
//      system's own words — never the letter's, never the model's.
//   5. ONE READ AT A TIME — 409 busy. a restart mid-read marks the letter
//      unreadable: it never stays "running" forever.
//   6. PERSON-ONLY — letters are bills and tax notices. bot tokens are
//      refused on every route, reads included.
//   7. DELETE REMOVES EVERYTHING — the case, the text, the fields, the
//      reminders. the person's data is theirs.
//
// v1 scope honesty: TEXT letters only — the person pastes the letter's
// words. photos and vision extraction are the documented extension,
// needing a vision model a0-native does not yet pin. PDF text-layer
// extraction likewise. what v1 does NOT do is pretend.

import { randomUUID } from "node:crypto";
import { factoryDb } from "./factory.ts";
import { infer, type ModelEndpoint } from "./router.ts";

export type LetterStatus = "running" | "read" | "text_only" | "unreadable";

export interface LetterField {
  value: string;
  quote: string;
  uncertain: boolean;
  confirmed: boolean;
  auto?: boolean;
  done?: boolean;
}

export interface LetterFields {
  sender: LetterField | null;
  request: LetterField | null;
  reply_to: LetterField | null;
  deadline: LetterField | null;
  references: LetterField[];
  amounts: LetterField[];
  checklist: LetterField[];
}

export interface LetterView {
  case_id: string;
  status: LetterStatus;
  note: string | null;
  fields: LetterFields;
  reminders: { offset_days: number; due_at: string; fired_at: string | null }[];
  updated_at: string;
}

// ———————————————————————————— schema ————————————————————————————

export function ensureLetterSchema(): void {
  const db = factoryDb();
  db.exec(`CREATE TABLE IF NOT EXISTS letters (
    case_id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    note TEXT,
    text TEXT NOT NULL,
    fields_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS letter_reminders (
    id TEXT PRIMARY KEY,
    case_id TEXT NOT NULL,
    offset_days INTEGER NOT NULL,
    due_at TEXT NOT NULL,
    fired_at TEXT
  )`);
}

// ———————————————————————————— the privacy discipline ————————————————————————————
// one logging channel for the whole module; the law test captures it and
// scans for letter words. NOTHING but ids, statuses and counts ever passes
// through it.

let logSink: (line: string) => void = () => {};
export function captureLogs(sink: (line: string) => void): void {
  logSink = sink;
}
const log = (line: string) => logSink(line);

// ———————————————————————————— field verification ————————————————————————————

const norm = (s: string) => s.split(/\s+/).filter(Boolean).join(" ").toLowerCase();

function quoteVerifies(quote: string, letterText: string): boolean {
  if (!norm(quote)) return false;
  return norm(letterText).includes(norm(quote));
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// amount honesty: a currency is mandatory, and a number like "1.234" is
// ambiguous — one thousand two hundred thirty-four, or one point two three
// four? kwant refuses to guess, and so do we. normalized to CUR 1234.50.
export function normalizeAmount(raw: string): { value: string; ambiguous: boolean } | null {
  const m = raw.match(/([A-Z]{3}|[$€£])?\s*([0-9][0-9.,]*)/) ?? raw.match(/([0-9][0-9.,]*)\s*([A-Z]{3}|[$€£])/);
  if (!m) return null;
  const curIsPrefix = /[A-Z]{3}|[$€£]/.test(m[1] ?? "");
  const curRaw = curIsPrefix ? (m[1] || "") : (m[2] || "");
  const numRaw = curIsPrefix ? (m[2] || "") : (m[1] || "");
  const curSym: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP" };
  const cur = curSym[curRaw] ?? (/^[A-Z]{3}$/i.test(curRaw) ? curRaw.toUpperCase() : "");
  if (!cur) return { value: "", ambiguous: true };
  // ambiguity: a lone 3-digit trailing group — "1.234" could be either reading.
  // thousands-separated numbers keep their commas; decimal endings are clear.
  const ambiguous = /^[.,]?\d{1,3}[.,]\d{3}$/.test(numRaw) && numRaw.replace(/[^.,]/g, "").length === 1;
  let canon = numRaw;
  if (/,\d{2}$/.test(canon) && !canon.includes(".")) {
    canon = canon.replace(/\./g, "").replace(",", ".");
  } else {
    canon = canon.replace(/,/g, "");
  }
  const n = Number(canon);
  if (!isFinite(n)) return null;
  return { value: `${cur} ${n.toFixed(2)}`, ambiguous };
}

// ———————————————————————————— the read ————————————————————————————

const EXTRACTION_PROMPT = `You are reading a letter for its owner. Extract these fields and return ONLY JSON, no other words:
{
  "sender": {"value": "...", "quote": "...", "uncertain": false},
  "request": {"value": "...", "quote": "...", "uncertain": false},
  "reply_to": {"value": "...", "quote": "...", "uncertain": false},
  "deadline": {"value": "YYYY-MM-DD", "quote": "...", "uncertain": false},
  "references": [{"value": "...", "quote": "...", "uncertain": false}],
  "amounts": [{"value": "...", "quote": "...", "uncertain": false}],
  "checklist": [{"value": "...", "quote": "...", "uncertain": false}]
}
rules: every quote must be the letter's EXACT words. deadline as ISO date. if unsure, say uncertain: true. if a field is absent, use null for singles and [] for lists. values at most 500 characters, lists at most 20 items.`;

const emptyFields = (): LetterFields => ({
  sender: null, request: null, reply_to: null, deadline: null,
  references: [], amounts: [], checklist: [],
});

interface RawField { value?: unknown; quote?: unknown; uncertain?: unknown }

function verifyField(raw: RawField | null | undefined, letterText: string): LetterField | null {
  if (!raw || typeof raw.value !== "string" || !raw.value.trim()) return null;
  const value = raw.value.slice(0, 500);
  const quote = typeof raw.quote === "string" ? raw.quote : "";
  let uncertain = raw.uncertain === true;
  if (!quoteVerifies(quote, letterText)) uncertain = true; // the cite.rs discipline, applied
  const field: LetterField = { value, quote, uncertain, confirmed: !uncertain };
  if (!uncertain) field.auto = true; // sure fields confirm themselves, marked auto — the person can always override
  return field;
}

function verifyDeadline(raw: RawField | null | undefined, letterText: string): LetterField | null {
  const f = verifyField(raw, letterText);
  if (!f) return null;
  if (!ISO_DATE.test(f.value)) {
    f.uncertain = true; f.confirmed = false; delete f.auto;
  }
  return f;
}

function verifyAmounts(raw: unknown, letterText: string): LetterField[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).map((r): LetterField | null => {
    const f = verifyField(r as RawField, letterText);
    if (!f) return null;
    const amt = normalizeAmount(f.value);
    if (!amt || amt.ambiguous) {
      f.uncertain = true; f.confirmed = false; delete f.auto;
    } else if (amt.value) {
      f.value = amt.value; // normalized CUR 1234.50
    }
    return f;
  }).filter((f): f is LetterField => f !== null);
}

function verifyList(raw: unknown, letterText: string): LetterField[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).map((r) => verifyField(r as RawField, letterText))
    .filter((f): f is LetterField => f !== null);
}

function parseAnswer(answer: string): Record<string, unknown> | null {
  const m = answer.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

let readInFlight = false;

export async function readLetter(caseId: string, ep: ModelEndpoint | null): Promise<void> {
  const db = factoryDb();
  const row = db.prepare("SELECT text FROM letters WHERE case_id = ?").get(caseId) as any;
  if (!row) { readInFlight = false; return; }
  const letterText: string = row.text;

  const setStatus = (status: LetterStatus, note: string | null, fields: LetterFields) => {
    db.prepare("UPDATE letters SET status = ?, note = ?, fields_json = ?, updated_at = datetime('now') WHERE case_id = ?")
      .run(status, note, JSON.stringify(fields), caseId);
    log(`letter ${caseId.slice(0, 8)}: ${status}`);
  };

  try {
    if (!ep) {
      setStatus("text_only", "no model is set up to read letters — the text is kept, the fields are yours to fill in", emptyFields());
      return;
    }
    // ONE toolless call — no tools field, the letter on the wire, never in argv.
    const result = await infer(ep, [
      { role: "system", content: EXTRACTION_PROMPT },
      { role: "user", content: letterText },
    ]);
    const parsed = parseAnswer(result.content ?? "");
    if (!parsed) {
      setStatus("text_only", "the model's answer was not the JSON asked for — the text is kept, the fields are yours", emptyFields());
      return;
    }
    const fields: LetterFields = {
      sender: verifyField(parsed.sender as RawField, letterText),
      request: verifyField(parsed.request as RawField, letterText),
      reply_to: verifyField(parsed.reply_to as RawField, letterText),
      deadline: verifyDeadline(parsed.deadline as RawField, letterText),
      references: verifyList(parsed.references, letterText),
      amounts: verifyAmounts(parsed.amounts, letterText),
      checklist: verifyList(parsed.checklist, letterText),
    };
    setStatus("read", null, fields);
    // the case takes its shape from confirmed fields — sender as title
    const sender = fields.sender?.confirmed ? fields.sender.value : null;
    const title = sender ? `Letter from ${sender}` : "Letter";
    db.prepare("UPDATE zombie_cases SET title = ? WHERE id = ?").run(title.slice(0, 300), caseId);
    scheduleReminders(caseId);
  } catch {
    setStatus("unreadable", "the model failed to answer — the text is kept, the fields are yours to fill in", emptyFields());
  } finally {
    readInFlight = false;
  }
}

// ———————————————————————————— intake ————————————————————————————

export function dropLetter(text: string, ep: ModelEndpoint | null): { case_id: string } | { error: string; status: number } {
  if (!text.trim()) return { error: "the letter is empty — paste its words", status: 400 };
  if (text.length > 100_000) return { error: "letters over 100k characters are refused — one letter at a time", status: 400 };
  if (readInFlight) return { error: "another letter is being read — one at a time", status: 409 };
  ensureLetterSchema();
  const db = factoryDb();
  readInFlight = true;
  const caseId = randomUUID();
  // the loose-end case exists from the first moment — person-visible immediately
  db.prepare(
    "INSERT INTO zombie_cases (id, source, conv_key, kind, title, evidence, draft, state, created_at) VALUES (?,?,?,?,?,?,?, 'open', datetime('now'))",
  ).run(caseId, "document", `letter:${caseId}`, "document_request", "Letter (reading…)", "", "");
  db.prepare("INSERT INTO letters (case_id, status, note, text, fields_json, created_at, updated_at) VALUES (?,?,?,?,?,datetime('now'),datetime('now'))")
    .run(caseId, "running", null, text, "{}");
  log(`letter ${caseId.slice(0, 8)}: intake, reading`);
  void readLetter(caseId, ep);
  return { case_id: caseId };
}

// ———————————————————————————— the view ————————————————————————————

export function getLetter(caseId: string): LetterView | null {
  ensureLetterSchema();
  const db = factoryDb();
  const row = db.prepare("SELECT * FROM letters WHERE case_id = ?").get(caseId) as any;
  if (!row) return null;
  let fields = emptyFields();
  try {
    fields = { ...emptyFields(), ...JSON.parse(row.fields_json) };
  } catch { /* the honest default stands */ }
  const reminders = db.prepare("SELECT offset_days, due_at, fired_at FROM letter_reminders WHERE case_id = ? ORDER BY due_at").all(caseId) as any[];
  return {
    case_id: caseId,
    status: row.status,
    note: row.note,
    fields,
    reminders: reminders.map((r) => ({ offset_days: r.offset_days, due_at: r.due_at, fired_at: r.fired_at })),
    updated_at: row.updated_at,
  };
}

export function listLetters(): { case_id: string; status: LetterStatus; title: string }[] {
  ensureLetterSchema();
  const db = factoryDb();
  const rows = db.prepare(
    "SELECT l.case_id, l.status, z.title FROM letters l JOIN zombie_cases z ON z.id = l.case_id ORDER BY l.created_at DESC",
  ).all() as any[];
  return rows.map((r) => ({ case_id: r.case_id, status: r.status, title: r.title }));
}

// ———————————————————————————— corrections ————————————————————————————

export function patchField(caseId: string, key: string, patch: unknown): LetterView | { error: string; status: number } {
  ensureLetterSchema();
  const db = factoryDb();
  const row = db.prepare("SELECT status, fields_json, text FROM letters WHERE case_id = ?").get(caseId) as any;
  if (!row) return { error: "unknown letter", status: 404 };
  if (row.status === "running") return { error: "the letter is being read", status: 409 };
  const singles = ["sender", "request", "reply_to", "deadline"];
  const lists = ["references", "amounts", "checklist"];
  if (!singles.includes(key) && !lists.includes(key)) return { error: `unknown field '${key}'`, status: 400 };
  const fields: LetterFields = { ...emptyFields(), ...JSON.parse(row.fields_json) };
  const letterText = row.text as string;

  if (singles.includes(key)) {
    if (patch === null) {
      (fields as any)[key] = null; // clearing is a complete statement
    } else if (typeof patch === "object" && patch !== null) {
      const p = patch as Record<string, unknown>;
      const current = (fields as any)[key] as LetterField | null;
      if (p.value === undefined) {
        // {} confirms as-is — the value must still parse
        if (!current) return { error: "nothing to confirm", status: 400 };
        if (key === "deadline" && !ISO_DATE.test(current.value)) return { error: "the deadline is not an ISO date — fix it first", status: 400 };
        current.confirmed = true; current.uncertain = false; delete current.auto;
      } else {
        if (typeof p.value !== "string" || !p.value.trim()) return { error: "the value is empty", status: 400 };
        if (p.value.length > 500) return { error: "values are at most 500 characters", status: 400 };
        if (key === "deadline" && !ISO_DATE.test(p.value)) return { error: "the deadline is not an ISO date (YYYY-MM-DD)", status: 400 };
        // a person-set value confirms itself and clears auto — the field is now the person's
        const quote = quoteVerifies(String(p.value), letterText) ? String(p.value) : "";
        (fields as any)[key] = { value: p.value.slice(0, 500), quote, uncertain: false, confirmed: true };
      }
    } else {
      return { error: "a field patch is null, {} or {value}", status: 400 };
    }
  } else {
    if (!Array.isArray(patch)) return { error: "a list patch is the whole list", status: 400 };
    if (patch.length > 20) return { error: "lists are at most 20 items", status: 400 };
    const old = (fields as any)[key] as LetterField[];
    (fields as any)[key] = patch.map((item: any, i: number) => {
      const value = String(item?.value ?? "").slice(0, 500);
      if (!value) return null;
      const prior = old[i] && old[i].value === value ? old[i] : null;
      // unchanged items keep their quote and state — ticking a box confirms nothing
      const f: LetterField = prior
        ? { ...prior }
        : { value, quote: quoteVerifies(value, letterText) ? value : "", uncertain: false, confirmed: true };
      if (item?.confirmed === true) { f.confirmed = true; f.uncertain = false; delete f.auto; }
      if (key === "checklist" && typeof item?.done === "boolean") f.done = item.done;
      return f;
    }).filter((f: LetterField | null): f is LetterField => f !== null);
  }

  db.prepare("UPDATE letters SET fields_json = ?, updated_at = datetime('now') WHERE case_id = ?")
    .run(JSON.stringify(fields), caseId);
  if (key === "deadline") scheduleReminders(caseId);
  if (key === "sender") {
    const s = fields.sender?.confirmed ? fields.sender.value : null;
    if (s) db.prepare("UPDATE zombie_cases SET title = ? WHERE id = ?").run(`Letter from ${s}`.slice(0, 300), caseId);
  }
  return getLetter(caseId)!;
}

// ———————————————————————————— reminders ————————————————————————————

// a CONFIRMED, not-uncertain deadline schedules 7/1/0 days before, 09:00 local.
// days already past are skipped. changing the deadline replaces the reminders;
// clearing it or unconfirming removes them. notifications name counts only.
export function scheduleReminders(caseId: string, now: Date = new Date()): number {
  ensureLetterSchema();
  const db = factoryDb();
  db.prepare("DELETE FROM letter_reminders WHERE case_id = ? AND fired_at IS NULL").run(caseId);
  const row = db.prepare("SELECT fields_json FROM letters WHERE case_id = ?").get(caseId) as any;
  if (!row) return 0;
  const fields: LetterFields = { ...emptyFields(), ...JSON.parse(row.fields_json) };
  const dl = fields.deadline;
  if (!dl || !dl.confirmed || dl.uncertain || !ISO_DATE.test(dl.value)) return 0;
  const deadlineDate = new Date(`${dl.value}T09:00:00`);
  let count = 0;
  for (const offset of [7, 1, 0]) {
    const due = new Date(deadlineDate.getTime() - offset * 86_400_000);
    const alreadyPast = due.getTime() < now.getTime() - 60_000 && !sameDay(due, now);
    if (alreadyPast) continue; // past days skip; same-day still fires
    db.prepare("INSERT INTO letter_reminders (id, case_id, offset_days, due_at) VALUES (?,?,?,?)")
      .run(randomUUID(), caseId, offset, due.toISOString());
    count++;
  }
  return count;
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

// the tick — nearest-due-only per case: after downtime the person gets
// "due tomorrow", not "in 7 days" as well. returns count-only surfaces.
export function tickReminders(now: Date = new Date()): { due_today: number; due_in_days: Record<number, number>; fired: number } {
  ensureLetterSchema();
  const db = factoryDb();
  const due = db.prepare(
    "SELECT * FROM letter_reminders WHERE fired_at IS NULL AND due_at <= ? ORDER BY due_at",
  ).all(now.toISOString()) as any[];
  // nearest per case — the larger offsets of the same case do not double-notify
  const byCase = new Map<string, any>();
  for (const r of due) {
    if (!byCase.has(r.case_id) || r.offset_days < byCase.get(r.case_id)!.offset_days) byCase.set(r.case_id, r);
  }
  let fired = 0;
  const counts = { due_today: 0, due_in_days: {} as Record<number, number>, fired: 0 };
  for (const r of byCase.values()) {
    // only open cases remind — done or dismissed letters are silent
    const c = db.prepare("SELECT state FROM zombie_cases WHERE id = ?").get(r.case_id) as any;
    db.prepare("UPDATE letter_reminders SET fired_at = datetime('now') WHERE id = ?").run(r.id);
    if (!c || c.state !== "open") continue;
    fired++;
    if (r.offset_days === 0) counts.due_today++;
    else counts.due_in_days[r.offset_days] = (counts.due_in_days[r.offset_days] || 0) + 1;
  }
  counts.fired = fired;
  if (fired) log(`letter reminders: ${fired} fired`); // counts only — never a sender, never a word
  return counts;
}

// the board surface — COUNT-ONLY, forever: never a sender, never an amount,
// never a word of any letter. the count of open letters whose unfired
// reminders fall within the week — the person's eye is what the count is for
export function deadlineCounts(now: Date = new Date()): { due_today: number; due_this_week: number } {
  ensureLetterSchema();
  const db = factoryDb();
  const weekOut = new Date(now.getTime() + 7 * 86_400_000).toISOString();
  const rows = db.prepare(
    `SELECT r.offset_days, r.due_at, r.case_id FROM letter_reminders r
     JOIN zombie_cases z ON z.id = r.case_id
     WHERE r.fired_at IS NULL AND z.state = 'open' AND r.due_at <= ?`,
  ).all(weekOut) as any[];
  // nearest-per-case — the count is of LETTERS, not of reminder rows
  const cases = new Map<string, any>();
  for (const r of rows) {
    if (!cases.has(r.case_id) || r.offset_days < cases.get(r.case_id).offset_days) cases.set(r.case_id, r);
  }
  let dueToday = 0;
  for (const r of cases.values()) if (r.offset_days === 0 || r.due_at <= now.toISOString()) dueToday++;
  return { due_today: dueToday, due_this_week: cases.size };
}

// case lifecycle hooks — done/dismiss/reopen move reminders with the case
export function onCaseStateChange(caseId: string, state: string): void {
  ensureLetterSchema();
  if (state === "open") scheduleReminders(caseId);
  else {
    const db = factoryDb();
    db.prepare("DELETE FROM letter_reminders WHERE case_id = ? AND fired_at IS NULL").run(caseId);
  }
}

// ———————————————————————————— delete and restart honesty ————————————————————————————

export function deleteLetter(caseId: string): boolean {
  ensureLetterSchema();
  const db = factoryDb();
  const row = db.prepare("SELECT status FROM letters WHERE case_id = ?").get(caseId) as any;
  if (!row) return false;
  db.prepare("DELETE FROM letter_reminders WHERE case_id = ?").run(caseId);
  db.prepare("DELETE FROM letters WHERE case_id = ?").run(caseId);
  db.prepare("DELETE FROM zombie_cases WHERE id = ?").run(caseId);
  log(`letter ${caseId.slice(0, 8)}: deleted`);
  return true;
}

// a restart mid-read never leaves a letter "running" — kwant's honesty:
// the system admits what happened in its own words
export function reconcileLetters(): number {
  ensureLetterSchema();
  const db = factoryDb();
  const stuck = db.prepare("SELECT case_id FROM letters WHERE status = 'running'").all() as any[];
  for (const r of stuck) {
    db.prepare("UPDATE letters SET status = 'unreadable', note = ?, updated_at = datetime('now') WHERE case_id = ?")
      .run("the daemon restarted while reading it — the text is kept, the fields are yours to fill in", r.case_id);
    log(`letter ${r.case_id.slice(0, 8)}: restart reconciliation`);
  }
  readInFlight = false;
  return stuck.length;
}
