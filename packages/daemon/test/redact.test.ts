// redaction law tests — secrets die before storage, readability survives.
// attack-first: every shape a secret leaks in must be caught.
import { test } from "node:test";
import assert from "node:assert/strict";
import { redact } from "../src/kernel/redact.ts";

test("labelled values die however short they are — the label is the confession", () => {
  assert.equal(redact("password=x"), "password=[redacted]");
  assert.equal(redact("api_key: ab"), "api_key: [redacted]");
  assert.equal(redact("token = 'short'"), "token = '[redacted]'", "quotes survive — the shape of the hole is honest");
  assert.equal(redact("SECRET=hunter2"), "SECRET=[redacted]");
});

test("flag forms die — the --flag shape is a label too", () => {
  assert.equal(redact("mysql --password=secret123 db"), "mysql --password=[redacted] db");
  assert.equal(redact("cmd --api-token abc123"), "cmd --api-token [redacted]");
});

test("JSON forms die — stored configs leak through failure output", () => {
  const out = redact('{"api_key": "sk-live-abc123", "other": "fine"}');
  assert.match(out, /"api_key": "\[redacted\]"/);
  assert.match(out, /"other": "fine"/, "non-secret keys survive — readability is a feature");
});

test("Authorization headers keep the scheme, lose the value", () => {
  const out = redact("Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig");
  assert.match(out, /Authorization: Bearer \[redacted\]/, "the scheme survives — the reader knows what shape the hole is");
});

test("URL passwords die, hosts survive", () => {
  const out = redact("postgres://admin:hunter2secret@db.example.com/mydb");
  assert.match(out, /postgres:\/\/admin:\[redacted\]@db\.example\.com\/mydb/);
});

test("known prefixes die bare — the prefix is the confession", () => {
  assert.match(redact("use sk-proj-abc123xyz456 for openai"), /\[redacted\]/);
  assert.match(redact("token ghp_abcdefghijklmnop"), /\[redacted\]/);
  assert.ok(!redact("use sk-proj-abc123xyz456 for openai").includes("sk-proj"), "the prefix itself is gone — even the shape is masked");
});

test("generated-looking 20+ char runs die; plain english survives", () => {
  const generated = "aK3f9Xm2Pq7Lv4Bn8Rt5Yu1";
  assert.equal(redact(`the value ${generated} appeared`), "the value [redacted] appeared");
  assert.equal(redact("the authentication failed because of reasons"), "the authentication failed because of reasons", "plain words are never eaten");
});

test("UUIDs stay readable — they're identifiers, not secrets", () => {
  const uuid = "550e8400-e29b-41d4-a716-446655440000";
  assert.ok(redact(`task ${uuid} failed`).includes(uuid));
});

test("idempotence: twice-masked text equals once-masked text", () => {
  const secret = "password=sk-live-abc123xyz789 and ghp_abcdefghijklmnop";
  const once = redact(secret);
  const twice = redact(once);
  assert.equal(twice, once, "[redacted] is final — never reprocessed");
});

test("honesty about the mask: the hole has a readable shape", () => {
  const out = redact("password=hunter2");
  assert.ok(out.includes("[redacted]"), "not ***, not silence — the reader knows exactly what shape the hole is");
});
