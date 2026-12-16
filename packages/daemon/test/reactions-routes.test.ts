// reaction route laws — real HTTP: validation honesty, feedback wiring,
// and the chat-persistence integration.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-reactions-routes-home-"));

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createDaemon } from "../src/server.ts";
import { recordMessage, ensureMessageSchema } from "../src/kernel/messages.ts";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

let daemon: Server;
let port: number;

const api = async (path: string, method = "GET", body?: unknown) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

before(async () => {
  ensureMessageSchema();
  daemon = createDaemon();
  await new Promise<void>((r) => daemon.listen(0, "127.0.0.1", r));
  port = (daemon.address() as AddressInfo).port;
});

after(() => daemon?.close());

test("unknown messages are honest 404s", async () => {
  const r = await api("/factory/messages/no-such-message/reaction", "PUT", { reaction: "up" });
  assert.equal(r.status, 404);
});

test("bad reaction values are honest 400s", async () => {
  const id = recordMessage("route-test", "assistant", "a statement.");
  const r = await api(`/factory/messages/${id}/reaction`, "PUT", { reaction: "sideways" });
  assert.equal(r.status, 400);
});

test("feedback reactions return answered:false — the turn never fires for non-questions", async () => {
  const id = recordMessage("route-test-2", "assistant", "The deployment finished at nine.");
  const r = await api(`/factory/messages/${id}/reaction`, "PUT", { reaction: "down" });
  assert.equal(r.status, 200);
  assert.equal(r.body.answered, false, "a statement collects feedback — no turn, no theater");
});

test("reacting to the person's own messages refuses through the route", async () => {
  const id = recordMessage("route-test-3", "user", "the person's own words");
  const r = await api(`/factory/messages/${id}/reaction`, "PUT", { reaction: "up" });
  assert.equal(r.status, 400);
  assert.match(String(r.body.error), /assistant/);
});

test("the messages list surfaces reactions — the record is the truth", async () => {
  const id = recordMessage("route-test-4", "assistant", "something reactable.");
  await api(`/factory/messages/${id}/reaction`, "PUT", { reaction: "up" });
  const r = await api("/factory/messages?session=route-test-4");
  assert.equal(r.status, 200);
  const msg = (r.body.messages as any[]).find((m) => m.id === id);
  assert.equal(msg.reaction, "up", "the reaction is in the record — history never reads unreacted for reacted");
});

test("the feedback note mechanics are route-reachable — the honest boundary, stated", async () => {
  // HONEST BOUNDARY: the full /chat integration cannot be law-tested here —
  // the daemon's model config is not injectable in this architecture, so a
  // fired turn hits real model infrastructure and holds the test process.
  // what IS provable at this layer: the reaction through the route produces
  // untold feedback, and feedbackNote — the exact function /chat prepends —
  // surfaces it with kwant's shape. the wiring is two lines, verified by
  // reading; the mechanics are law.
  const id = recordMessage("route-test-5", "assistant", "Here is the plan: ship on Friday.");
  const put = await api(`/factory/messages/${id}/reaction`, "PUT", { reaction: "down" });
  assert.equal(put.status, 200);
  const row = (await import("../src/kernel/factory.ts")).factoryDb()
    .prepare("SELECT reaction, reaction_told, reaction_answered FROM chat_messages WHERE id = ?").get(id) as any;
  assert.equal(row.reaction, "down");
  assert.equal(row.reaction_told, 0, "untold — waiting for the next turn exactly as designed");
  const { feedbackNote } = await import("../src/kernel/messages.ts");
  const note = feedbackNote("route-test-5");
  assert.ok(note, "the note the /chat handler prepends is real");
  assert.match(note!, /ship on Friday/, "the excerpt is the message's own words");
  assert.match(note!, /never approves an approval card/, "kwant's disclaimer rides it");
});
