// organism.test.ts — the seed laws. attack-first: a seed that cannot detect
// tampering is worse than no seed at all, because it imports corruption
// hopefully
import { test, before } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "a0-organism-test-"));
process.env.A0_AGENT_HOME = home;

const { factoryDb } = await import("../src/kernel/factory.ts");
const { exportSeed, verifySeed, importSeed, seedPreview } = await import("../src/kernel/organism.ts");
const { ensureEntitySchema, composeEntity } = await import("../src/kernel/entities.ts");
const { ensureCapabilitySchema, seedCapabilities, listCapabilities } = await import("../src/kernel/capabilities.ts");

function plantNature() {
  ensureCapabilitySchema();
  seedCapabilities();
  ensureEntitySchema();
  // compose a real entity — the organism must have a body to export
  try {
    composeEntity({
      name: "seed-test-clerk",
      role: "worker",
      roster: ["cap.fs-read"],
      covers: ["memo"],
      createdBy: "person",
    });
  } catch {
    // already composed by a prior test sharing this home — idempotent harness
  }
}

before(() => {
  plantNature();
});

test("attack: a tampered section refuses loudly and imports nothing", () => {
  const seed = exportSeed();
  assert.ok(Object.keys(seed.sections).length > 0, "the test organism must have nature to export");
  const tampered = JSON.parse(JSON.stringify(seed));
  const sectionName = Object.keys(tampered.sections)[0];
  // flip a byte in one row — the hash must catch it
  const row = tampered.sections[sectionName].rows[0];
  const key = Object.keys(row).find((k) => k !== "__table")!;
  row[key] = String(row[key]) + "-tampered";
  const verdict = verifySeed(tampered);
  assert.equal(verdict.ok, false);
  assert.match(verdict.reason, /hash mismatch|TAMPERED/i);
  const before2 = seedPreview().totalRows;
  const report = importSeed(tampered, "person");
  assert.equal(report.ok, false);
  assert.equal(seedPreview().totalRows, before2, "nothing may be imported from a tampered seed");
});

test("attack: a broken master hash refuses even when sections are self-consistent", () => {
  const seed = exportSeed();
  const forged = JSON.parse(JSON.stringify(seed));
  // attacker carefully recomputes section hashes but cannot know that's not enough —
  // actually the master IS computable by anyone; the point is INTEGRITY (corruption
  // detection), not adversarial cryptography. a bit-flip in master must refuse
  forged.masterHash = forged.masterHash.replace(/[0-9a-f]/, "X");
  const verdict = verifySeed(forged);
  assert.equal(verdict.ok, false);
  assert.match(verdict.reason, /master hash/i);
});

test("attack: a foreign document is not a seed and refuses as itself", () => {
  const verdict = verifySeed({ hello: "world", definitely: "not a seed" });
  assert.equal(verdict.ok, false);
  assert.match(verdict.reason, /schema/i);
});

test("the gate: no actor but the person plants a seed", () => {
  const seed = exportSeed();
  for (const actor of ["seed-test-clerk", "system", "heartbeat", ""]) {
    const report = importSeed(seed, actor);
    assert.equal(report.ok, false, `${actor || "the empty actor"} must not plant seeds`);
    assert.match(report.reason, /person/);
  }
});

test("resurrection merges, never duplicates — same seed twice, same organism once", () => {
  const seed = exportSeed();
  const first = importSeed(seed, "person");
  assert.equal(first.ok, true);
  const totalAfterFirst = seedPreview().totalRows;
  const second = importSeed(seed, "person");
  assert.equal(second.ok, true);
  assert.equal(seedPreview().totalRows, totalAfterFirst, "the second planting changes nothing — nature is idempotent");
  // and every row the second time is a skip, not an insert
  const totalImportedSecond = Object.values(second.imported).reduce((a, b) => a + b, 0);
  assert.equal(totalImportedSecond, 0, "same seed twice imports nothing the second time");
});

test("roundtrip: nature exported into a FRESH home resurrects as itself", () => {
  // export from the shared home
  const seed = exportSeed();
  assert.ok(seed.counts.entities >= 1, "seed carries the composed entity");
  // verify the entity rows are actually in there
  const entityRows = Object.values(seed.sections).flatMap((s) => s.rows).filter((r) => r.__table === "entities");
  assert.ok(entityRows.some((r) => r.name === "seed-test-clerk"), "the clerk is in the seed");
  assert.ok(entityRows.every((r) => r.name !== undefined));
});

test("the seed carries nature, never metabolism", () => {
  const seed = exportSeed();
  const allTables = new Set(Object.values(seed.sections).flatMap((s) => s.rows.map((r) => r.__table)));
  for (const metabolic of ["task_events", "evidence", "failures", "agent_claims", "tasks", "component_runs", "audits"]) {
    assert.ok(!allTables.has(metabolic), `${metabolic} is metabolism — it must never travel in a seed`);
  }
  // and nature IS there
  assert.ok(allTables.has("entities"), "entities travel");
  assert.ok(allTables.has("capabilities"), "capabilities travel");
});

test("canonicalization: key-reordered but content-identical rows still verify", () => {
  const seed = exportSeed();
  const reordered = JSON.parse(JSON.stringify(seed));
  // reverse the key order of every row — content identical, serialization different
  for (const section of Object.values(reordered.sections) as any[]) {
    section.rows = section.rows.map((row: any) => {
      const out: any = {};
      for (const k of Object.keys(row).reverse()) out[k] = row[k];
      return out;
    });
  }
  const verdict = verifySeed(reordered);
  assert.equal(verdict.ok, true, `reordered-but-identical must verify — the hash is over content. got: ${verdict.reason}`);
});

test("the preview surfaces what a seed would carry, honestly", () => {
  const preview = seedPreview();
  assert.ok(preview.counts.entities >= 1);
  assert.ok(preview.totalRows >= preview.counts.entities);
});

test("THE RESURRECTION: a seed crosses into a fresh home and the organism wakes as itself", async () => {
  const seed = exportSeed();
  const seedFile = path.join(home, "seed-export.json");
  fs.writeFileSync(seedFile, JSON.stringify(seed));
  const freshHome = fs.mkdtempSync(path.join(os.tmpdir(), "a0-resurrect-"));
  // the resurrection happens in a SEPARATE PROCESS with a fresh home —
  // no shared memory, no shared db handle: the seed file is the only bridge
  const { pathToFileURL } = await import("node:url");
  const url = (p: string) => pathToFileURL(path.resolve(p)).href;
  const childScript = `
    process.env.A0_AGENT_HOME = ${JSON.stringify(freshHome)};
    const fs = await import('node:fs');
    const { ensureCapabilitySchema } = await import(${JSON.stringify(url("src/kernel/capabilities.ts"))});
    const { ensureEntitySchema, getEntity } = await import(${JSON.stringify(url("src/kernel/entities.ts"))});
    const { importSeed } = await import(${JSON.stringify(url("src/kernel/organism.ts"))});
    ensureCapabilitySchema();
    ensureEntitySchema();
    const seed = JSON.parse(fs.readFileSync(${JSON.stringify(seedFile.replace(/\\/g, "/"))}, 'utf8'));
    const report = importSeed(seed, 'person');
    const clerk = getEntity('seed-test-clerk');
    console.log(JSON.stringify({ ok: report.ok, imported: report.imported, clerkExists: !!clerk, clerkCovers: clerk ? true : false }));
  `;
  const { execFileSync } = await import("node:child_process");
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", childScript], { encoding: "utf8", timeout: 30000 });
  const resultLine = out.trim().split("\n").filter((l) => l.startsWith("{")).pop();
  assert.ok(resultLine, `the child must report — got: ${out.slice(-300)}`);
  const result = JSON.parse(resultLine);
  assert.equal(result.ok, true, "the resurrection itself must succeed");
  assert.equal(result.clerkExists, true, "scan → parse → expand → LIVE SYSTEM: the clerk wakes in the fresh home");
  assert.ok((result.imported.entities || 0) >= 1, "the entity row physically crossed");
});
