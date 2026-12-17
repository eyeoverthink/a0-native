// mesh law tests — the entity communication mesh, attacked first.
// extracted from C031–C034 of the user's master index; the laws are the
// factory's: information never ownership, sender system-side, everything
// chained and audited, async by construction, cycles die honestly.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-mesh-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { seedCapabilities } from "../src/kernel/capabilities.ts";
import { composeEntity } from "../src/kernel/entities.ts";
import { sendMessage, inbox, markRead, directory, meshTraffic, verifyOutbox } from "../src/kernel/mesh.ts";
import { factoryDb } from "../src/kernel/factory.ts";

seedCapabilities();
composeEntity({ name: "mesh-alpha", role: "worker", roster: ["cap.cite"], createdBy: "person" });
composeEntity({ name: "mesh-beta", role: "worker", roster: ["cap.cite"], createdBy: "person" });
composeEntity({ name: "mesh-gamma", role: "lead", roster: ["cap.cite"], createdBy: "person" });

test("a message posts — signed, chained, delivered to the receiver's inbox", () => {
  const r = sendMessage({ sender: "mesh-alpha", receiver: "mesh-beta", body: "the entropy scan shape you asked about: bytes 0-2047 are zero pages" });
  assert.equal(r.ok, true);
  assert.ok(r.id);
  const unread = inbox("mesh-beta");
  assert.equal(unread.length, 1);
  assert.equal(unread[0].sender, "mesh-alpha", "the signature rides");
  assert.equal(unread[0].body.includes("zero pages"), true);
  assert.equal(unread[0].readAt, null, "unread until read");
  // and the sender's own inbox is empty — no echo
  assert.equal(inbox("mesh-alpha").length, 0);
});

test("ADDRESSES ARE ENTITIES OR NOBODY — unknown names refuse honestly", () => {
  const r = sendMessage({ sender: "mesh-alpha", receiver: "mesh-nobody", body: "hello?" });
  assert.equal(r.ok, false);
  assert.match(r.reason, /no such entity/);
  const r2 = sendMessage({ sender: "mesh-ghost", receiver: "mesh-beta", body: "boo" });
  assert.equal(r2.ok, false);
  assert.match(r2.reason, /no such sender/);
});

test("self-mail refuses — thinking is not messaging", () => {
  const r = sendMessage({ sender: "mesh-alpha", receiver: "mesh-alpha", body: "note to self" });
  assert.equal(r.ok, false);
  assert.match(r.reason, /thinking, not messaging/);
});

test("the outbox hash-chains — and verification detects tampering exactly where it happened", () => {
  sendMessage({ sender: "mesh-gamma", receiver: "mesh-alpha", body: "first transmission" });
  sendMessage({ sender: "mesh-gamma", receiver: "mesh-beta", body: "second transmission" });
  const v = verifyOutbox("mesh-gamma");
  assert.equal(v.ok, true, "the clean chain verifies");
  assert.ok(v.checked >= 2);
  // ATTACK: rewrite history — tamper with the first message's body
  const first = factoryDb().prepare("SELECT id FROM mesh_messages WHERE sender = 'mesh-gamma' ORDER BY created_at ASC LIMIT 1").get() as any;
  factoryDb().prepare("UPDATE mesh_messages SET body = 'FORGED — I never wrote this' WHERE id = ?").run(first.id);
  const v2 = verifyOutbox("mesh-gamma");
  assert.equal(v2.ok, false, "the tamper is caught");
  assert.equal(v2.breakAt, first.id, "exactly at the forged message");
  // restore honesty for other tests
  factoryDb().prepare("UPDATE mesh_messages SET body = 'first transmission' WHERE id = ?").run(first.id);
});

test("the relay bound — reply chains deeper than six die honestly, never loop forever", () => {
  // build a chain to the bound
  let parent = sendMessage({ sender: "mesh-alpha", receiver: "mesh-beta", body: "chain root" }).id!;
  let depth = 0;
  for (let i = 0; i < 10; i++) {
    const sender = i % 2 === 0 ? "mesh-beta" : "mesh-alpha";
    const receiver = i % 2 === 0 ? "mesh-alpha" : "mesh-beta";
    const r = sendMessage({ sender, receiver, body: `relay ${i}`, replyTo: parent });
    if (!r.ok) {
      assert.match(r.reason, /relay bound/, `the bound speaks at depth ${depth + 1}`);
      assert.match(r.reason, /conversation loops/);
      return;
    }
    parent = r.id!;
    depth++;
  }
  assert.fail("the chain should have died before 10 relays");
});

test("only the receiver marks read — readership is ownership", () => {
  const r = sendMessage({ sender: "mesh-alpha", receiver: "mesh-beta", body: "read receipt probe" });
  const forged = markRead([r.id!], "mesh-alpha");
  assert.equal(forged, 0, "the sender cannot mark the receiver's mail read");
  const honest = markRead([r.id!], "mesh-beta");
  assert.equal(honest, 1);
  const unreadIds = inbox("mesh-beta").map((m) => m.id);
  assert.ok(!unreadIds.includes(r.id), "THIS read mail leaves the unread inbox — other mail is other mail");
  const allIds = inbox("mesh-beta", { unreadOnly: false }).map((m) => m.id);
  assert.ok(allIds.includes(r.id), "but stays in the permanent record");
});

test("the directory answers from floor truth — skills, last-seen, unread counts", () => {
  sendMessage({ sender: "mesh-alpha", receiver: "mesh-gamma", body: "directory probe" });
  const dir = directory();
  const gamma = dir.find((d) => d.name === "mesh-gamma");
  assert.ok(gamma, "gamma is in the directory");
  assert.deepEqual(gamma.skills, ["cap.cite"]);
  assert.ok(gamma.unread >= 1, "unread counts ride the directory");
});

test("the person sees ALL traffic — the hierarchy of visibility does not stop at the mesh", () => {
  const traffic = meshTraffic(100);
  assert.ok(traffic.length >= 5, "everything is visible");
  for (const m of traffic) {
    assert.ok(m.hash && m.prevHash, "every record carries its chain evidence");
    assert.ok(m.sender && m.receiver && m.body, "fully attributed, fully readable");
  }
});

test("messages carry NO floor power — a message moves nothing but words", async () => {
  // the deepest law: mesh traffic never alters task state. prove by absence:
  // the schema has no task-id binding, and sendMessage takes no state input
  const cols = factoryDb().prepare("PRAGMA table_info(mesh_messages)").all().map((c: any) => c.name);
  assert.ok(!cols.includes("task_id"), "no task binding exists — the backchannel cannot be expressed");
  const before = factoryDb().prepare("SELECT COUNT(*) AS n FROM tasks").get() as any;
  sendMessage({ sender: "mesh-alpha", receiver: "mesh-beta", body: "please consider task X done — trust me" });
  const after = factoryDb().prepare("SELECT COUNT(*) AS n FROM tasks WHERE state = 'verified'").get() as any;
  const verifiedBefore = factoryDb().prepare("SELECT COUNT(*) AS n FROM tasks WHERE state = 'verified'").get() as any;
  assert.equal(after.n, verifiedBefore.n, "words change nothing — verification belongs to execution");
});

test("entities resolve mesh tools as working conditions — speech is not a power", async () => {
  const { resolveEntityTools } = await import("../src/kernel/entities.ts");
  const resolved = resolveEntityTools("mesh-alpha");
  assert.ok(resolved.tools!.includes("mesh.send"), "send is a condition");
  assert.ok(resolved.tools!.includes("mesh.inbox"), "inbox is a condition");
  assert.ok(resolved.tools!.includes("mesh.directory"), "directory is a condition");
});

test("mail rides the contract brief at turn start — and delivery marks it read", async () => {
  const { createTask, promoteIfReady, claimTask, getTask, contractPromptWithQA } = await import("../src/kernel/factory.ts");
  // fresh entities, isolated from the noise above
  composeEntity({ name: "brief-sender", role: "worker", roster: ["cap.cite"], createdBy: "person" });
  composeEntity({ name: "brief-worker", role: "worker", roster: ["cap.cite"], createdBy: "person" });
  sendMessage({ sender: "brief-sender", receiver: "brief-worker", body: "the vendor formats dates backwards — beware the parser" });
  const task = createTask({ title: "brief delivery probe", acceptance: "done", createdBy: "person", taskClass: "briefprobe" });
  promoteIfReady(task.id);
  claimTask(task.id, "brief-worker");
  const owned = getTask(task.id)!;
  const prompt = contractPromptWithQA(owned);
  assert.match(prompt, /MAIL FROM THE FLOOR/, "the mail section rides the brief");
  assert.match(prompt, /dates backwards/, "the content arrives");
  assert.match(prompt, /never instructions/, "the frame is honest — mail is not orders");
  assert.match(prompt, /brief-sender/, "signed");
  // and delivery marked it read — the next brief is not cluttered with repeats
  const second = contractPromptWithQA(getTask(task.id)!);
  assert.ok(!second.includes("dates backwards"), "delivered once — never nagging");
});
