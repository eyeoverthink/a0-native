// recomposition sovereignty laws — the company is a living composition.
// extracted from the first production arc: measurement taught that the
// entity's model was beneath the work, and NO governed path existed to
// re-form the composition — only compose-once and retire-forever, nothing
// between birth and death. an org that cannot learn is not an org.
// the dream's organizational proposals (extend-covers, add-avoids) were
// already pointing at this missing mutation path.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-recompose-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { composeEntity, recomposeEntity, getEntity } from "../src/kernel/entities.ts";
import { seedCapabilities } from "../src/kernel/capabilities.ts";
import { factoryDb } from "../src/kernel/factory.ts";

function fixtureEntity(name: string) {
  seedCapabilities();
  const caps = factoryDb().prepare("SELECT id FROM capabilities WHERE status = 'available' LIMIT 2").all() as any[];
  return composeEntity({ name, role: "worker", roster: caps.map((c) => c.id), covers: ["testing"], createdBy: "person" });
}

test("the person recomposes — model changes land and are witnessed with before AND after", () => {
  const e = fixtureEntity("recompose-me-" + Date.now());
  const r = recomposeEntity(e.name, { model: "gpt-oss:20b" }, "person");
  assert.equal(r.ok, true);
  assert.equal(getEntity(e.name)!.model, "gpt-oss:20b", "the mutation landed");
  const ev = factoryDb().prepare("SELECT kind, detail, actor FROM entity_events WHERE entity_id = ? AND kind = 'recomposed'").get(e.id) as any;
  assert.ok(ev, "witnessed in org history");
  assert.equal(ev.actor, "person");
  const detail = JSON.parse(ev.detail);
  assert.deepEqual(detail.changed, ["model"]);
  assert.equal(detail.before.model, null, "the BEFORE is in the record — what the entity was when it worked is always auditable");
  assert.equal(detail.after.model, "gpt-oss:20b");
});

test("THE WORKFORCE NEVER RE-FORMS ITSELF — recomposition is the person's alone", () => {
  const e = fixtureEntity("no-self-reform-" + Date.now());
  for (const actor of ["worker-a0", "evil-bot", "kwant", e.name]) {
    const r = recomposeEntity(e.name, { model: "hacked-model" }, actor);
    assert.equal(r.ok, false, `${actor} must never recompose`);
  }
  assert.notEqual(getEntity(e.name)!.model, "hacked-model", "the attacks changed nothing");
});

test("phantom roster entries refuse — re-composition is composition, the law does not age", () => {
  const e = fixtureEntity("phantom-attack-" + Date.now());
  const r = recomposeEntity(e.name, { roster: ["no-such-capability-anywhere"] }, "person");
  assert.equal(r.ok, false);
  assert.match(r.reason, /does not exist/);
  assert.notDeepEqual(getEntity(e.name)!.roster, ["no-such-capability-anywhere"], "the roster is untouched");
});

test("surgical mutation — unnamed fields stay exactly as they are", () => {
  const e = fixtureEntity("surgical-" + Date.now());
  const originalRoster = getEntity(e.name)!.roster;
  recomposeEntity(e.name, { covers: ["grown", "measured"] }, "person");
  const after = getEntity(e.name)!;
  assert.deepEqual(after.roster, originalRoster, "roster untouched");
  assert.deepEqual(after.covers, ["grown", "measured"], "covers landed");
});

test("a no-op patch is honest — no false witness in org history", () => {
  const e = fixtureEntity("noop-" + Date.now());
  recomposeEntity(e.name, { model: "m1" }, "person");
  const before = factoryDb().prepare("SELECT COUNT(*) as n FROM entity_events WHERE entity_id = ? AND kind = 'recomposed'").get(e.id) as any;
  const r = recomposeEntity(e.name, { model: "m1" }, "person");
  assert.equal(r.ok, true);
  assert.match(r.reason, /nothing changed/);
  const after = factoryDb().prepare("SELECT COUNT(*) as n FROM entity_events WHERE entity_id = ? AND kind = 'recomposed'").get(e.id) as any;
  assert.equal(after.n, before.n, "no recomposed event for a change that changed nothing — the record never cries wolf");
});
