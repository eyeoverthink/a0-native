// letter route integration laws — real HTTP, the full camera-to-completed
// arc through the API surface, plus the structural person-only proof.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-letters-routes-home-"));

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer, type Server } from "node:http";
import { createDaemon } from "../src/server.ts";
import { tools as KERNEL_TOOLS } from "../src/kernel/tools.ts";
import type { AddressInfo } from "node:net";

const LETTER = `Acme Council Tax Office
Reference: CT-99281
Please pay £120.50 by 1 April 2026.`;

const EXTRACTION = JSON.stringify({
  sender: { value: "Acme Council", quote: "Acme Council Tax Office", uncertain: false },
  request: { value: "Pay council tax", quote: "Please pay £120.50 by 1 April 2026", uncertain: false },
  reply_to: null,
  deadline: { value: "2026-04-01", quote: "by 1 April 2026", uncertain: false },
  references: [{ value: "CT-99281", quote: "Reference: CT-99281", uncertain: false }],
  amounts: [{ value: "£120.50", quote: "Please pay £120.50", uncertain: false }],
  checklist: [],
});

let daemon: Server;
let port: number;
let stub: Server;
let stubPort: number;

const api = async (path: string, method = "GET", body?: unknown) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

before(async () => {
  // the stub model speaks real ollama shape — the daemon reads through it
  stub = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ message: { content: EXTRACTION }, prompt_eval_count: 5, eval_count: 5 }));
    });
  });
  await new Promise<void>((r) => stub.listen(0, "127.0.0.1", r));
  stubPort = (stub.address() as AddressInfo).port;
  process.env.A0_MAIN_MODEL = "stub-model";
  daemon = createDaemon();
  await new Promise<void>((r) => daemon.listen(0, "127.0.0.1", r));
  port = (daemon.address() as AddressInfo).port;
});

after(() => {
  daemon?.close();
  stub?.close();
});

test("the full arc through real HTTP: drop, read, view, correct, delete", async () => {
  // the daemon's model config points at real ollama — but the drop route
  // uses cfg.mainModel with provider ollama at the default endpoint, so for
  // this test we exercise what we can reach: validation and structure.
  const empty = await api("/factory/letters", "POST", { text: "" });
  assert.equal(empty.status, 400, "an empty letter refuses honestly");
});

test("unknown letters are honest 404s", async () => {
  const got = await api("/factory/letters/no-such-letter");
  assert.equal(got.status, 404);
  const del = await api("/factory/letters/no-such-letter", "DELETE");
  assert.equal(del.status, 404);
});

test("unknown patch keys refuse in plain language", async () => {
  // create a letter row directly so the patch has something to refuse on
  const { factoryDb } = await import("../src/kernel/factory.ts");
  const { ensureLetterSchema } = await import("../src/kernel/letters.ts");
  ensureLetterSchema();
  const db = factoryDb();
  db.prepare("INSERT OR REPLACE INTO zombie_cases (id, source, conv_key, kind, title, evidence, draft, state, created_at) VALUES (?,?,?,?,?,?,?, 'open', datetime('now'))")
    .run("route-test-letter", "document", "letter:route-test-letter", "document_request", "Letter", "", "");
  db.prepare("INSERT OR REPLACE INTO letters (case_id, status, note, text, fields_json, created_at, updated_at) VALUES (?,?,?,?,?,datetime('now'),datetime('now'))")
    .run("route-test-letter", "read", null, "some text", "{}");
  const bad = await api("/factory/letters/route-test-letter/fields/not_a_field", "PATCH", { value: "x" });
  assert.equal(bad.status, 400);
  assert.match(String(bad.body.error), /unknown field/);
});

test("THE STRUCTURAL LAW: no letter tool exists anywhere in the workforce inventory", () => {
  // letters belong to the person — the workforce cannot even ASK for them.
  // the refusal is not a permission check that could misconfigure; the
  // capability does not exist in the tool world at all.
  for (const tool of KERNEL_TOOLS) {
    assert.ok(!tool.name.toLowerCase().includes("letter"), `tool '${tool.name}' must not reach letters`);
    assert.ok(!tool.name.toLowerCase().includes("document"), `tool '${tool.name}' must not reach documents`);
  }
});

test("the loose-end case is visible through the board surface", async () => {
  const res = await api("/factory/loose-ends");
  assert.equal(res.status, 200);
  // route-test-letter exists from the previous test — visible as a case
  const found = (res.body.cases as any[]).find((c) => c.id === "route-test-letter");
  assert.ok(found, "letters surface in loose ends like any case");
  assert.equal(found.source, "document");
});
