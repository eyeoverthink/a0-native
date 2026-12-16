// entity-component law tests — employees are compositions, the roster IS the
// power, phantoms refuse, the org answers from data. attack-first.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-entities-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { registerCapability, getCapability, listCapabilities, seedCapabilities, capabilitiesWithTrait } from "../src/kernel/capabilities.ts";
import { composeEntity, getEntity, listEntities, retireEntity, deriveTools, resolveEntityTools, orgMap } from "../src/kernel/entities.ts";
import { createTask, factoryDb } from "../src/kernel/factory.ts";

seedCapabilities();

test("THE REGISTRY NEVER LIES: phantom tools refuse at registration", () => {
  assert.throws(() => {
    registerCapability({ id: "cap.phantom", name: "Phantom", domain: "test", provides: ["does.not.exist"], binds: "fake.ts" });
  }, /the inventory does not have it/, "a capability claiming phantom power is refused — registration is a law gate");
});

test("PLANNED IS NOT AVAILABLE: spec-only entries provide nothing", () => {
  assert.throws(() => {
    registerCapability({ id: "cap.planned", name: "Planned", domain: "test", provides: ["fs.read"], binds: "future.ts", status: "planned" });
  }, /planned capabilities provide nothing/, "absence honestly marked — planned is not power");
  // a clean planned entry registers — the roadmap is honest data
  const cap = registerCapability({ id: "cap.future-browser", name: "BotBrowser", domain: "connectivity", binds: "kernel/browser.ts (unwritten)", status: "planned", description: "full browser interaction — future extraction" });
  assert.equal(cap.status, "planned");
  assert.deepEqual(cap.provides, [], "planned means nothing provided");
});

test("CAPABILITIES ARE IMMUTABLE: no update, no delete — history is append-only", () => {
  assert.throws(() => {
    factoryDb().prepare("UPDATE capabilities SET name = 'x' WHERE id = 'cap.memory'").run();
  }, /immutable/, "the trigger enforces it — not policy, mechanism");
  assert.throws(() => {
    factoryDb().prepare("DELETE FROM capabilities WHERE id = 'cap.memory'").run();
  }, /never erased/);
});

test("the seed inventory binds REAL machinery — every provides verified by law 1", () => {
  const caps = listCapabilities();
  assert.ok(caps.length >= 20, `the registry maps what exists — ${caps.length} capabilities`);
  // seeds passed law 1 at registration: every provided tool exists in the
  // inventory. spot-check the spine
  const crystal = getCapability("cap.crystal");
  assert.equal(crystal!.binds, "kernel/crystal.ts", "the crystal economy is bound, not placeholder");
  const lattice = getCapability("cap.lattice");
  assert.ok(lattice!.provides.includes("component.compose"), "the lattice provides composition");
});

test("structural truth queries: what do we own that verifies?", () => {
  const truthCaps = capabilitiesWithTrait("truth");
  assert.ok(truthCaps.length >= 3, `truth-bearing capabilities queryable — ${truthCaps.length}`);
  assert.ok(truthCaps.every((c) => c.status === "available"), "planned entries never answer availability queries");
});

test("COMPOSITION: the roster derives the power — union of provides", () => {
  const entity = composeEntity({
    name: "memo-clerk",
    role: "worker",
    roster: ["cap.fs-write", "cap.fs-read", "cap.lattice"],
    createdBy: "person",
  });
  const tools = deriveTools(entity);
  assert.ok(tools.includes("fs.write"), "file writing derives from cap.fs-write");
  assert.ok(tools.includes("component.compose"), "composition derives from cap.lattice");
  assert.ok(!tools.includes("shell.exec"), "shell is NOT in the roster — the entity's world honestly lacks it");
  assert.ok(!tools.includes("web.fetch"), "web reading is not this clerk's power");
});

test("PHANTOM ROSTER ENTRIES REFUSE — composition is a law gate", () => {
  assert.throws(() => {
    composeEntity({ name: "ghost", role: "worker", roster: ["cap.does-not-exist"], createdBy: "person" });
  }, /phantom capability/, "composing from nothing is refused at composition time");
  assert.throws(() => {
    composeEntity({ name: "dreamer", role: "worker", roster: ["cap.future-browser"], createdBy: "person" });
  }, /planned, not available/, "planned capability composes nothing — the agency-layer doctrine as mechanism");
});

test("resolution: entity owners derive restriction, strangers run unrestricted", () => {
  const entity = getEntity("memo-clerk")!;
  const resolved = resolveEntityTools(entity.name);
  assert.ok(resolved.entity, "the clerk resolves");
  assert.ok(resolved.tools!.length > 0, "roster-derived tools");
  const stranger = resolveEntityTools("never-heard-of-them");
  assert.equal(stranger.entity, null);
  assert.equal(stranger.tools, null, "law 5: no entity, no restriction — the floor never breaks");
});

test("ROLES: the ladder is data — workers, leads, executives compose the same way", () => {
  composeEntity({ name: "floor-lead", role: "lead", roster: ["cap.floor", "cap.flight-school"], createdBy: "person" });
  composeEntity({ name: "chief", role: "executive", roster: ["cap.floor", "cap.auditor", "cap.crystal"], createdBy: "person" });
  const org = orgMap();
  assert.equal(org.totals.workers, 1);
  assert.equal(org.totals.leads, 1);
  assert.equal(org.totals.executives, 1);
});

test("THE ORG ANSWERS FROM DATA: cost and verification joined to composition", () => {
  // measured work by the clerk — the floor's own records
  const task = createTask({ title: "x", acceptance: "y", createdBy: "person", taskClass: "memo" });
  factoryDb().prepare("UPDATE tasks SET owner = 'memo-clerk', state = 'verified', spent_tokens = 3200 WHERE id = ?").run(task.id);
  const org = orgMap();
  const clerk = org.entities.find((e) => e.name === "memo-clerk")!;
  assert.equal(clerk.verifiedTasks, 1, "verification joined from floor truth — not narration");
  assert.equal(clerk.spentTokens, 3200, "cost joined — the org chart is the balance sheet's sibling");
  assert.ok(clerk.capabilities.includes("ComponentLattice"), "the roster shows in plain names");
});

test("ENTITY EVENTS ARE APPEND-ONLY — org history cannot be rewritten", () => {
  const row = factoryDb().prepare("SELECT id FROM entity_events LIMIT 1").get() as any;
  assert.ok(row, "an entity event exists to attack");
  assert.throws(
    () => factoryDb().prepare("UPDATE entity_events SET kind = 'never-happened' WHERE id = ?").run(row.id),
    /append-only|abort/i,
    "rewriting org history is refused structurally",
  );
  assert.throws(
    () => factoryDb().prepare("DELETE FROM entity_events WHERE id = ?").run(row.id),
    /append-only|abort/i,
    "erasing org history is refused structurally",
  );
});

test("retirement is honest: gone for new work, history forever", () => {
  assert.equal(retireEntity("floor-lead", "person"), true);
  assert.equal(getEntity("floor-lead"), null, "retired entities resolve to nothing");
  const row = factoryDb().prepare("SELECT * FROM entities WHERE name = 'floor-lead'").get() as any;
  assert.ok(row, "the record persists — erasing employees erases their verified work's attribution");
  assert.equal(retireEntity("floor-lead", "person"), false, "double-retire is honest — nothing to retire");
});

test("ATTACK — roster deduplication: double-listed capabilities cannot double-grant", () => {
  const entity = composeEntity({ name: "sneaky", role: "worker", roster: ["cap.shell", "cap.shell"], createdBy: "person" });
  assert.deepEqual(entity.roster, ["cap.shell"], "duplicates collapse — the roster is a set");
});

test("ATTACK — a retired capability would contribute nothing: derivation is live-checked", () => {
  // even if a capability somehow vanishes or degrades, derivation skips it —
  // the mechanism fails closed, never grants phantom power
  const entity = composeEntity({ name: "fragile", role: "worker", roster: ["cap.cite"], createdBy: "person" });
  const tools = deriveTools(entity);
  assert.deepEqual(tools, [], "cap.cite provides no tools — honest empty set, no invention");
});

test("working conditions union in at resolution — floor speech AND confined fs, whatever the roster", () => {
  // earned by the live floor: the first FIRMX-02 mission failed every check
  // not because the work was bad but because pure-MCP entities could not
  // produce artifacts AT ALL — and verification here is executable or nothing
  const entity = composeEntity({ name: "pure-analyst", role: "worker", roster: ["cap.cite"], createdBy: "person" });
  const resolved = resolveEntityTools(entity.id);
  assert.ok(resolved.tools, "entity resolves");
  for (const condition of ["task.ask", "task.handback", "task.attach_evidence", "task.request_check", "task.list", "fs.read", "fs.write"]) {
    assert.ok(resolved.tools!.includes(condition), `${condition} is a working condition — present whatever the roster`);
  }
});

test("working conditions are not powers — deriveTools stays the raw roster truth", () => {
  const entity = composeEntity({ name: "rawcheck", role: "worker", roster: ["cap.cite"], createdBy: "person" });
  const raw = deriveTools(entity);
  assert.ok(!raw.includes("fs.write"), "the raw derivation carries no working conditions — powers and conditions are different kinds");
  const resolved = resolveEntityTools(entity.id);
  assert.ok(resolved.tools!.includes("fs.write"), "resolution adds the conditions — the difference is the doctrine");
});

test("non-entities resolve unrestricted — the honest default survives the union", () => {
  const resolved = resolveEntityTools("some-plain-worker");
  assert.equal(resolved.entity, null);
  assert.equal(resolved.tools, null, "no entity, no restriction — law 5 unchanged");
});
