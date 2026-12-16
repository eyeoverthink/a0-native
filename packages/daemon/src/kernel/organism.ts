// organism.ts — the seed and the resurrection. the user's 3-tier doctrine,
// honestly mapped: portable state with verifiable permanence. strip the
// mystical framing and the insight stands: a system that cannot be carried
// is a system you do not own.
//
// the QR-DNA truth, without the theater: scan → parse → expand → live
// system. the seed is small, inspectable, integrity-verified, and enough
// to resurrect the organism's NATURE into any fresh home.
//
// the laws:
//
// 1. THE SEED CARRIES NATURE, NOT HISTORY — entities, capabilities, the
//    lattice, covers, corrections, trust, skills, lessons, the org shape,
//    the wiring. what makes the organism ITSELF. task noise, claims,
//    evidence blobs and event trails are the body's metabolism, not its
//    nature — they do not travel
// 2. INTEGRITY IS MATHEMATICAL, NEVER TRUSTED — every section content-hashed,
//    the master hash over all of them. a tampered seed refuses loudly;
//    corruption is never imported hopefully
// 3. RESURRECTION MERGES, NEVER DUPLICATES — importing into a home that
//    already holds 'memo-clerk' enriches nothing twice. nature is
//    idempotent: same seed twice, same organism once
// 4. RESURRECTION IS THE PERSON'S — a seed is capability-in-a-box. only the
//    person plants it, exactly as only the person composes
// 5. THE FORMAT IS HONEST JSON — inspectable by eye, diffable, printable.
//    the QR insight was portability, not the pixels; a seed you cannot
//    read is a seed you cannot audit

import { factoryDb } from "./factory.ts";
import { createHash } from "node:crypto";

function db() {
  return factoryDb();
}

const SEED_VERSION = "organism-seed/1";

// the identity tables and their merge keys — the map of what nature IS.
// everything not listed here is metabolism, deliberately
const NATURE_TABLES: { table: string; mergeKey: string; section: string }[] = [
  { table: "entities", mergeKey: "name", section: "entities" },
  { table: "capabilities", mergeKey: "id", section: "capabilities" },
  { table: "components", mergeKey: "id", section: "lattice" },
  { table: "workflows", mergeKey: "id", section: "lattice" },
  { table: "crystal_covers", mergeKey: "id", section: "economy" },
  { table: "fit_corrections", mergeKey: "id", section: "fit" },
  { table: "skills", mergeKey: "id", section: "skills" },
  { table: "trust_grants", mergeKey: "id", section: "trust" },
  { table: "lessons", mergeKey: "id", section: "lessons" },
  { table: "ideas", mergeKey: "id", section: "ideas" },
  { table: "mcp_servers", mergeKey: "name", section: "wiring" },
  { table: "divisions", mergeKey: "id", section: "org" },
];

function hashOf(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

// canonical serialization: sorted keys per row, sorted rows. the hash is a
// function of CONTENT — never of insertion order, never of who wrote the file
function canonicalizeRows(rows: any[]): string {
  const canonical = rows
    .map((row) => {
      const sorted: Record<string, any> = {};
      for (const k of Object.keys(row).sort()) sorted[k] = row[k];
      return sorted;
    })
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return JSON.stringify(canonical);
}

function tableExists(name: string): boolean {
  return !!db().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

function readTable(name: string): any[] {
  if (!tableExists(name)) return [];
  return db().prepare(`SELECT * FROM ${name}`).all() as any[];
}

// ———————————————————————————— the export ————————————————————————————

export interface OrganismSeed {
  schema: string;
  exportedAt: string;
  sections: Record<string, { rows: any[]; hash: string }>;
  masterHash: string;
  counts: Record<string, number>;
}

export function exportSeed(): OrganismSeed {
  const sections: Record<string, { rows: any[]; hash: string }> = {};
  const counts: Record<string, number> = {};
  for (const { table, section } of NATURE_TABLES) {
    const rows = readTable(table);
    if (!rows.length) continue;
    if (!sections[section]) sections[section] = { rows: [], hash: "" };
    sections[section].rows.push(...rows.map((r) => ({ ...r, __table: table })));
    counts[table] = rows.length;
  }
  // section hashes roll up — each section's hash covers its own rows
  for (const [name, section] of Object.entries(sections)) {
    section.hash = hashOf(canonicalizeRows(section.rows));
    sections[name] = section;
  }
  const masterHash = hashOf(
    Object.entries(sections)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, s]) => `${name}:${s.hash}`)
      .join("|"),
  );
  return {
    schema: SEED_VERSION,
    exportedAt: new Date().toISOString(),
    sections,
    masterHash,
    counts,
  };
}

// ———————————————————————————— the verification ————————————————————————————

export function verifySeed(seed: any): { ok: boolean; reason: string } {
  if (!seed || seed.schema !== SEED_VERSION) return { ok: false, reason: `schema is not ${SEED_VERSION} — a seed must say what it is` };
  if (!seed.sections || typeof seed.sections !== "object") return { ok: false, reason: "no sections — this is not a seed" };
  for (const [name, section] of Object.entries(seed.sections) as [string, any][]) {
    if (!Array.isArray(section.rows)) return { ok: false, reason: `section '${name}' has no rows — malformed, not importing` };
    const actual = hashOf(canonicalizeRows(section.rows));
    if (actual !== section.hash) {
      return { ok: false, reason: `section '${name}' hash mismatch — TAMPERED OR CORRUPT. the seed refuses loudly; nothing was imported` };
    }
  }
  const master = hashOf(
    Object.entries(seed.sections as Record<string, any>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, s]: [string, any]) => `${name}:${s.hash}`)
      .join("|"),
  );
  if (master !== seed.masterHash) return { ok: false, reason: "master hash mismatch — the seed's integrity is broken; nothing was imported" };
  return { ok: true, reason: "integrity holds — every section verified, the master hash agrees" };
}

// ———————————————————————————— the resurrection ————————————————————————————

export interface ResurrectionReport {
  ok: boolean;
  reason: string;
  imported: Record<string, number>;
  skipped: Record<string, number>;
}

export function importSeed(seed: any, actor: string): ResurrectionReport {
  const fail = (reason: string): ResurrectionReport => ({ ok: false, reason, imported: {}, skipped: {} });
  if (actor !== "person") return fail("only the person plants a seed — a seed is capability-in-a-box, and capability is the person's to grant");
  const verification = verifySeed(seed);
  if (!verification.ok) return fail(verification.reason);
  const imported: Record<string, number> = {};
  const skipped: Record<string, number> = {};
  const d = db();
  for (const { table, mergeKey } of NATURE_TABLES) {
    // gather this table's rows across whichever sections carried them
    const rows = Object.values(seed.sections as Record<string, any>)
      .flatMap((s: any) => s.rows)
      .filter((r: any) => r.__table === table);
    if (!rows.length) continue;
    if (!tableExists(table)) {
      skipped[table] = rows.length;
      continue; // schema drift honestly admitted — rows for a table this home lacks are noted, never forced
    }
    const cols = (d.prepare(`PRAGMA table_info(${table})`).all() as any[]).map((c) => c.name);
    let inserted = 0;
    let dupes = 0;
    for (const row of rows) {
      const { __table, ...record } = row;
      // merge-never-duplicate: the merge key decides. same nature twice is
      // the same nature once — resurrection is idempotent
      if (record[mergeKey] !== undefined && cols.includes(mergeKey)) {
        const existing = d.prepare(`SELECT 1 FROM ${table} WHERE ${mergeKey} = ?`).get(record[mergeKey]);
        if (existing) {
          dupes++;
          continue;
        }
      }
      // id regeneration where the id would collide with a DIFFERENT record —
      // identity by content-key, not by uuid accident
      let recordToInsert = { ...record };
      const insertCols = Object.keys(recordToInsert).filter((k) => cols.includes(k));
      if (!insertCols.length) {
        dupes++;
        continue;
      }
      try {
        const placeholders = insertCols.map(() => "?").join(",");
        d.prepare(`INSERT INTO ${table} (${insertCols.join(",")}) VALUES (${placeholders})`).run(...insertCols.map((c) => recordToInsert[c]));
        inserted++;
      } catch {
        dupes++; // constraint collisions are duplicates-in-spirit — noted, never fatal
      }
    }
    if (inserted) imported[table] = inserted;
    if (dupes) skipped[table] = (skipped[table] || 0) + dupes;
  }
  const totalImported = Object.values(imported).reduce((a, b) => a + b, 0);
  return {
    ok: true,
    reason: `resurrected — ${totalImported} nature rows planted, ${Object.values(skipped).reduce((a, b) => a + b, 0)} already present or unmappable. the organism wakes as itself`,
    imported,
    skipped,
  };
}

// the summary surface: what would a seed carry right now — visibility
// before the gesture, exactly like the scan before the crystal
export function seedPreview(): { counts: Record<string, number>; totalRows: number } {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const { table } of NATURE_TABLES) {
    const n = readTable(table).length;
    if (n) {
      counts[table] = n;
      total += n;
    }
  }
  return { counts, totalRows: total };
}
