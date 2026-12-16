// cowork law tests — the evidence that matters: concurrent edits by
// independent parties converge byte-exact without locks or merges,
// and the document survives process death through its witness log.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-cowork-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as Y from "yjs";
import { openDoc, edit, read, applyRemoteUpdate, encodeStateAsUpdate, encodeStateVector, listDocs, _evictAll } from "../src/kernel/cowork.ts";

const ROOT = "/test/project";

test("cowork: agent edits materialize as markdown", () => {
  edit(ROOT, "plan", [{ kind: "insert", offset: 0, text: "# Plan\n\n" }]);
  const r = read(ROOT, "plan");
  assert.equal(r.content, "# Plan\n\n");
});

test("CONVERGENCE: concurrent offline edits by operator and agent merge byte-exact", () => {
  // setup: shared genesis state both sides possess
  edit(ROOT, "shared", [{ kind: "insert", offset: 0, text: "the middle" }]);
  const genesis = encodeStateAsUpdate(ROOT, "shared");

  // the operator's independent copy — a separate Yjs doc, like a browser peer
  const operatorDoc = new Y.Doc();
  Y.applyUpdate(operatorDoc, genesis);

  // both go offline and edit CONCURRENTLY — no sync between these edits
  edit(ROOT, "shared", [
    { kind: "insert", offset: 0, text: "[agent start] " },
    { kind: "insert", offset: 999, text: " [agent end]" },
  ]);
  const operatorText = operatorDoc.getText("markdown");
  operatorDoc.transact(() => {
    operatorText.insert(0, "[operator start] ");
    operatorText.insert(operatorText.length, " [operator end]");
  });

  // they diverged — proof the edits were truly independent
  const daemonNow = read(ROOT, "shared").content;
  const operatorNow = operatorDoc.getText("markdown").toString();
  assert.notEqual(daemonNow, operatorNow, "diverged while offline — real concurrency");

  // SYNC: exchange updates in both directions
  const daemonUpdateForOperator = encodeStateAsUpdate(ROOT, "shared", Y.encodeStateVector(operatorDoc));
  const operatorUpdateForDaemon = Y.encodeStateAsUpdate(operatorDoc, encodeStateVector(ROOT, "shared"));
  Y.applyUpdate(operatorDoc, daemonUpdateForOperator);
  applyRemoteUpdate(ROOT, "shared", operatorUpdateForDaemon);

  // CONVERGENCE: byte-exact identical documents on both sides — the CRDT law
  const daemonFinal = read(ROOT, "shared").content;
  const operatorFinal = operatorDoc.getText("markdown").toString();
  assert.equal(daemonFinal, operatorFinal, "converged byte-exact");
  assert.ok(daemonFinal.includes("[agent start]"), "agent's prefix survived");
  assert.ok(daemonFinal.includes("[operator start]"), "operator's prefix survived");
  assert.ok(daemonFinal.includes("[agent end]"), "agent's suffix survived");
  assert.ok(daemonFinal.includes("[operator end]"), "operator's suffix survived");
  assert.ok(daemonFinal.includes("the middle"), "genesis content survived");
  operatorDoc.destroy();
});

test("PERSISTENCE: process death loses nothing — replay from the witness log", () => {
  edit(ROOT, "durable", [{ kind: "insert", offset: 0, text: "witnessed before death" }]);
  const before = read(ROOT, "durable").content;

  // simulate process death: every in-memory doc destroyed
  _evictAll();

  // reload — the log replays
  const after = read(ROOT, "durable").content;
  assert.equal(after, before, "the document survives death byte-exact");
});

test("idempotency: re-applying the same update is a no-op", () => {
  edit(ROOT, "idem", [{ kind: "insert", offset: 0, text: "once" }]);
  const state = encodeStateAsUpdate(ROOT, "idem");
  const charsBefore = read(ROOT, "idem").chars;
  applyRemoteUpdate(ROOT, "idem", state); // full state re-applied
  applyRemoteUpdate(ROOT, "idem", state);
  assert.equal(read(ROOT, "idem").chars, charsBefore, "no duplication — idempotent merge");
  assert.equal(read(ROOT, "idem").content, "once");
});

test("inventory: listDocs witnesses what exists on disk", () => {
  const docs = listDocs();
  assert.ok(docs.length >= 3, "plan, shared, durable, idem logs exist");
  assert.ok(docs.every((d) => d.bytes > 0), "every log has witnessed content");
});

test("bounds: edits at impossible offsets clamp instead of corrupting", () => {
  edit(ROOT, "bounds", [{ kind: "insert", offset: 0, text: "abc" }]);
  edit(ROOT, "bounds", [
    { kind: "insert", offset: 9999, text: "Z" },
    { kind: "delete", offset: 0, length: 9999 },
  ]);
  const r = read(ROOT, "bounds");
  assert.ok(r.content.length <= 4, "clamped — no corruption");
});
