// archetypes.test.ts — the founding laws. attack-first: a company composed
// of phantom power is worse than no company, because it staffs the org chart
// with absence wearing the costume of capability
import { test, before } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "a0-archetype-test-"));
process.env.A0_AGENT_HOME = home;

const { ensureCapabilitySchema, seedCapabilities, getCapability } = await import("../src/kernel/capabilities.ts");
const { ensureEntitySchema } = await import("../src/kernel/entities.ts");
const { registerServer, ensureMcpSchema } = await import("../src/kernel/mcp.ts");
const { foundArchetype, archetypeSurvey, seedComponentCapabilities, resolveComponent, ARCHETYPES } = await import("../src/kernel/archetypes.ts");

before(() => {
  ensureCapabilitySchema();
  seedCapabilities();
  ensureEntitySchema();

  // the fleet fixture: the servers must be REGISTERED for bridge-bound
  // components to wire — the registration law itself under test
  registerServer({ name: "sva", command: "node", args: ["x"], actor: "person" });
  registerServer({ name: "fray-ascii", command: "node", args: ["x"], actor: "person" });
  registerServer({ name: "fray-band", command: "node", args: ["x"], actor: "person" });
  registerServer({ name: "fray-tape", command: "node", args: ["x"], actor: "person" });
});

test("attack: bridged capability binding to an UNREGISTERED server refuses at the law gate", async () => {
  const { registerCapability } = await import("../src/kernel/capabilities.ts");
  assert.throws(
    () =>
      registerCapability({
        id: "cap.phantom-bridge",
        name: "PhantomBridge",
        domain: "security",
        provides: ["mcp__nonexistent-server__some_tool"],
        binds: "test",
      }),
    /not registered/,
    "foreign power claims validate against the wiring — a server that is not registered is a server that does not exist",
  );
});

test("attack: malformed bridged tool names refuse", async () => {
  const { registerCapability } = await import("../src/kernel/capabilities.ts");
  assert.throws(
    () =>
      registerCapability({
        id: "cap.malformed",
        name: "Malformed",
        domain: "security",
        provides: ["mcp__noserver"],
        binds: "test",
      }),
    /malformed/,
  );
});

test("attack: no actor but the person founds a company", () => {
  for (const actor of ["some-entity", "system", "heartbeat", ""]) {
    const report = foundArchetype("FIRMX-02", actor);
    assert.equal(report.ok, false, `${actor || "empty"} must not found companies`);
    assert.match(report.reason, /person/);
  }
});

test("the alignment never lies: absent components are marked absent, never papered", () => {
  // C008 SignerQuorum is honestly absent — no threshold signature machinery exists here
  const resolution = resolveComponent("C008");
  assert.equal(resolution.kind, "absent");
  assert.match(resolution.note, /threshold signature/i);
  // C005 HashChainLedger resolved when the chainseal machinery landed — the
  // alignment tracks reality, and this test keeps it honest in both directions
  const chained = resolveComponent("C005");
  assert.equal(chained.kind, "kernel", "the chain exists now — the alignment must say so");
  // and kernel-aligned components resolve to REAL existing capabilities
  const kernel = resolveComponent("C017");
  assert.equal(kernel.kind, "kernel");
  assert.equal(kernel.capId, "cap.path-jail");
  assert.ok(getCapability("cap.path-jail"), "the aligned capability must actually exist");
});

test("component capability seeding wires the fleet — thin bindings, never duplication", () => {
  const result = seedComponentCapabilities();
  // the fixture fleet is deliberately PARTIAL — sva-gate is not registered
  // here. its three components refuse honestly; everything else wires
  const refusedCnums = result.refused.map((r) => r.cnum);
  assert.ok(refusedCnums.includes("C001"), `C001 must refuse without its server: ${JSON.stringify(result.refused)}`);
  assert.ok(refusedCnums.includes("C004"), "C004 refuses likewise");
  assert.ok(!refusedCnums.includes("C012"), "sva-server components wire fine");
  const seal = getCapability("cap.c012-stream-seal");
  assert.ok(seal, "the component capability exists");
  assert.deepEqual(seal.provides, ["mcp__sva__sva_seal_stream"], "it provides exactly the binding, nothing invented");
  // and the refused ones are ABSENT, never registered-hopefully
  assert.equal(getCapability("cap.c001-ed25519-identity"), null, "no server, no capability — the registry never lies");
  // idempotent
  const again = seedComponentCapabilities();
  assert.equal(again.seeded, 0, "seeding twice plants nothing twice");
});


test("THE FOUNDING: FIRMX-02 composes as real divisions and entities with honest gaps", () => {
  const report = foundArchetype("FIRMX-02", "person");
  assert.equal(report.ok, true, report.reason);
  assert.equal(report.archetype, "FIRMX-02");
  // the departments exist
  assert.equal(report.divisions.length, 3);
  const analysis = report.divisions.find((d) => d.name === "Static Binary Analysis")!;
  assert.ok(analysis.entity, "the department has its entity");
  assert.ok(analysis.componentsWired.length >= 3, `C071+C072+C073 wire: ${analysis.componentsWired.join(",")}`);
  // the gaps are honest — C001/C004 ride the unregistered sva-gate 6-tool server
  const defense = report.divisions.find((d) => d.name === "Exploit Defense & Gate")!;
  assert.ok(defense.gaps.some((g) => g.cnum === "C001"), "C001's absence is reported, never hidden");
  assert.ok(defense.componentsWired.includes("cap.c015-l0-filter"), "what CAN wire, wires");
  assert.ok(defense.componentsWired.includes("cap.path-jail"), "kernel-aligned components contribute existing machinery");
  // the percent is truth, not rounding
  assert.ok(report.compositionPercent > 40 && report.compositionPercent < 100, `${report.compositionPercent}% — a partial company, truthfully`);
});

test("founding is idempotent — the same archetype twice is the same company once", () => {
  const second = foundArchetype("FIRMX-02", "person");
  assert.equal(second.alreadyFounded, true);
  assert.match(second.reason, /already stands/);
});

test("the survey answers from the alignment before any gesture", () => {
  const survey = archetypeSurvey();
  assert.equal(survey.archetypes.length, 5, "the five enterprises");
  const cinema = survey.archetypes.find((a) => a.id === "FIRMX-04")!;
  assert.ok(cinema.compositionPercent > 50, `cinema is heavily bridge-bound and the fleet is live: ${cinema.compositionPercent}%`);
  // FIRMX-03 is honestly mostly-absent — iOS domain machinery
  const edge = survey.archetypes.find((a) => a.id === "FIRMX-03")!;
  assert.ok(edge.compositionPercent < 50, `the mobile group is honestly out of reach: ${edge.compositionPercent}%`);
});

test("entities composed by founding derive the fleet's tools — wiring, not costume", async () => {
  const { resolveEntityTools } = await import("../src/kernel/entities.ts");
  const resolved = resolveEntityTools("firmx-02-static-binary-analysis");
  assert.ok(resolved.entity, "the entity resolves");
  const tools = resolved.tools || [];
  assert.ok(tools.includes("mcp__sva__fraymus_rea_byte_entropy"), `the REA entropy tool flows through the roster: ${tools.join(",")}`);
  assert.ok(tools.includes("mcp__sva__fraymus_rea_inspect_artifact"), "the inspector flows");
  // and nothing beyond the roster — power is exactly what composition granted
  assert.ok(!tools.includes("memory.search"), "no kernel memory power without the capability in the roster");
});

test("gaps close when the wiring arrives — registration is the only difference", () => {
  // the person registers sva-gate — now its components must seed
  registerServer({ name: "sva-gate", command: "node", args: ["x"], actor: "person" });
  const result = seedComponentCapabilities();
  assert.equal(result.refused.length, 0, `with the full fleet nothing refuses: ${JSON.stringify(result.refused)}`);
  const identity = getCapability("cap.c001-ed25519-identity");
  assert.ok(identity, "C001 exists once its server is registered");
  assert.deepEqual(identity.provides, ["mcp__sva-gate__sva_mint_receipt"], "the binding is exact");
});

test("honest staleness: re-founding after new wiring names the amendment, never retro-grants silently", async () => {
  // FIRMX-02 was founded BEFORE sva-gate registered — its entities lack the
  // crypto components. re-founding now must SAY the wiring grew, and the
  // entity must NOT silently gain power — composition is a grant moment
  const report = foundArchetype("FIRMX-02", "person");
  assert.equal(report.alreadyFounded, true);
  const defense = report.divisions.find((d) => d.name === "Exploit Defense & Gate")!;
  const staleness = defense.gaps.find((g) => g.cnum === "◌");
  assert.ok(staleness, `the amendment note must appear: ${JSON.stringify(defense.gaps)}`);
  assert.match(staleness.note, /deliberate gesture/);
  // and the entity's roster is UNCHANGED — no silent retro-grant
  const { getEntity } = await import("../src/kernel/entities.ts");
  const entity = getEntity("firmx-02-exploit-defense-gate");
  assert.ok(!(entity.roster || []).includes("cap.c001-ed25519-identity"), "no silent power gain — amending is the person's gesture");
});

test("unknown archetypes refuse with the map of what exists", () => {
  const report = foundArchetype("FIRMX-99", "person");
  assert.equal(report.ok, false);
  assert.match(report.reason, /FIRMX-01/);
});

test("the five archetypes carry the master's roster honestly", () => {
  assert.equal(ARCHETYPES.length, 5);
  for (const a of ARCHETYPES) {
    assert.ok(a.mission.length > 20, `${a.id} has its mission`);
    assert.ok(a.departments.length >= 3, `${a.id} has its departments`);
  }
});
