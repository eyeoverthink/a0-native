// entities.ts — employees are COMPOSITIONS. the user's entity-component
// doctrine: a worker is not a string id with vibes — it is a roster of
// capabilities, composed, verifiable, accountable. bare metal at the bottom,
// C-level at the top, every employee the same shape:
//
//   entity = identity + roster of capabilities + role + model + folder
//
// the laws:
//
// 1. THE ROSTER DERIVES THE POWER — an entity's tools are the union of its
//    capabilities' provides. a capability not on the roster is a tool the
//    entity does not have. composition is not documentation — it is the
//    mechanism of power itself
// 2. PHANTOM ROSTER ENTRIES REFUSE — composing an entity from capabilities
//    that do not exist (or are merely planned) is refused at composition
//    time, never discovered mid-work
// 3. HIRING IS PERSON-OWNED — entities are created by the person. the
//    workforce can no more hire than it can verify itself. executives may
//    PROPOSE composition (that is what executives are for); the person
//    commits
// 4. THE ORG IS QUERYABLE — who exists, what they are made of, what they
//    cost, what they verified. the company answers from data, never
//    narration
// 5. NO ENTITY, NO RESTRICTION — work for an owner with no composed entity
//    runs as before (unrestricted). entities are OPT-IN precision, not a
//    migration that breaks the floor. honesty: the default worker is the
//    unrestricted one until the person composes otherwise

import { factoryDb } from "./factory.ts";
import { getCapability, ensureCapabilitySchema, type Capability } from "./capabilities.ts";
import { randomUUID } from "node:crypto";

function db() {
  return factoryDb();
}

let migrated = false;
export function ensureEntitySchema(): void {
  if (migrated) return;
  ensureCapabilitySchema();
  db().exec(`CREATE TABLE IF NOT EXISTS entities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('worker','lead','executive')),
    roster TEXT NOT NULL DEFAULT '[]',
    profile TEXT,
    model TEXT,
    folder TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    retired_at TEXT
  )`);
  db().exec(`CREATE TABLE IF NOT EXISTS entity_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '{}',
    actor TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db().exec(`CREATE TRIGGER IF NOT EXISTS entity_events_no_update BEFORE UPDATE ON entity_events BEGIN SELECT RAISE(ABORT, 'entity_events is append-only — org history cannot be rewritten'); END`);
  db().exec(`CREATE TRIGGER IF NOT EXISTS entity_events_no_delete BEFORE DELETE ON entity_events BEGIN SELECT RAISE(ABORT, 'entity_events is append-only — org history cannot be erased'); END`);
  // covers/avoids are entity nature — kwant's routing declarations live on
  // the entity itself, migrated here because they belong to composition
  const cols = (db().prepare("PRAGMA table_info(entities)").all() as any[]).map((c) => c.name);
  if (!cols.includes("covers")) db().exec("ALTER TABLE entities ADD COLUMN covers TEXT NOT NULL DEFAULT '[]'");
  if (!cols.includes("avoids")) db().exec("ALTER TABLE entities ADD COLUMN avoids TEXT NOT NULL DEFAULT '[]'");
  migrated = true;
}

export interface Entity {
  id: string;
  name: string;
  role: "worker" | "lead" | "executive";
  roster: string[];
  profile: string | null;
  model: string | null;
  folder: string | null;
  covers?: string[];
  avoids?: string[];
  createdBy: string;
}

// kwant's shape exactly: at most 20 entries of 60 characters, trimmed,
// duplicates dropped ignoring case
export function cleanEntries(entries: unknown): string[] {
  if (!Array.isArray(entries)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of entries) {
    const entry = String(raw).trim().slice(0, 60);
    if (!entry) continue;
    const key = entry.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(entry);
    if (out.length >= 20) break;
  }
  return out;
}

// composition is a LAW GATE: every roster entry is checked against the
// registry before the entity exists
export function composeEntity(input: {
  name: string;
  role: "worker" | "lead" | "executive";
  roster: string[];
  profile?: string;
  model?: string;
  folder?: string;
  covers?: string[];
  avoids?: string[];
  createdBy: string;
}): Entity {
  ensureEntitySchema();
  if (!input.name?.trim()) throw Error("entity name required");
  if (!input.createdBy?.trim()) throw Error("composition is attributable — createdBy required");
  const roster = [...new Set((input.roster || []).map(String))];
  // LAW 2: phantom entries refuse — and PLANNED capabilities are not power
  for (const capId of roster) {
    const cap = getCapability(capId);
    if (!cap) throw Error(`roster entry '${capId}' does not exist — an entity cannot be composed of phantom capability`);
    if (cap.status !== "available") throw Error(`roster entry '${capId}' is planned, not available — planned is absence, honestly, and absence composes nothing`);
  }
  const id = randomUUID();
  const covers = cleanEntries(input.covers);
  const avoids = cleanEntries(input.avoids);
  db().prepare("INSERT INTO entities (id, name, role, roster, profile, model, folder, covers, avoids, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?, datetime('now'))").run(
    id,
    input.name,
    input.role,
    JSON.stringify(roster),
    input.profile || null,
    input.model || null,
    input.folder || null,
    JSON.stringify(covers),
    JSON.stringify(avoids),
    input.createdBy,
  );
  db().prepare("INSERT INTO entity_events (entity_id, kind, detail, actor, created_at) VALUES (?,?,?,?, datetime('now'))").run(
    id,
    "composed",
    JSON.stringify({ roster, role: input.role }),
    input.createdBy,
  );
  return { id, name: input.name, role: input.role, roster, profile: input.profile || null, model: input.model || null, folder: input.folder || null, covers, avoids, createdBy: input.createdBy };
}

export function getEntity(idOrName: string): Entity | null {
  ensureEntitySchema();
  const row = db().prepare("SELECT * FROM entities WHERE (id = ? OR name = ?) AND retired_at IS NULL ORDER BY created_at DESC LIMIT 1").get(idOrName, idOrName) as any;
  if (!row) return null;
  return { id: row.id, name: row.name, role: row.role, roster: JSON.parse(row.roster), profile: row.profile, model: row.model, folder: row.folder, covers: JSON.parse(row.covers || "[]"), avoids: JSON.parse(row.avoids || "[]"), createdBy: row.created_by } as Entity;
}

export function listEntities(role?: string): Entity[] {
  ensureEntitySchema();
  const rows = (role
    ? db().prepare("SELECT * FROM entities WHERE role = ? AND retired_at IS NULL ORDER BY created_at").all(role)
    : db().prepare("SELECT * FROM entities WHERE retired_at IS NULL ORDER BY created_at").all()) as any[];
  return rows.map((row) => ({ id: row.id, name: row.name, role: row.role, roster: JSON.parse(row.roster), profile: row.profile, model: row.model, folder: row.folder, covers: JSON.parse(row.covers || "[]"), avoids: JSON.parse(row.avoids || "[]"), createdBy: row.created_by })) as Entity[];
}

// recomposition: the company is a LIVING composition. the person re-forms
// entities as measurement teaches — a stronger model, a sharper roster,
// covers that match the measured nature. the laws:
//   person-only, always — the workforce never re-forms itself
//   every change is witnessed in entity_events with before AND after —
//     org history is append-only, so a recomposition can always be audited
//     back to what the entity was when it did the work being measured
//   roster changes re-run the phantom law — composition never lies, and
//     re-composition is composition
//   fields not named in the patch stay as they are — mutation is surgical,
//     never a rewrite
export function recomposeEntity(
  idOrName: string,
  patch: { roster?: string[]; model?: string | null; profile?: string | null; folder?: string | null; covers?: string[]; avoids?: string[] },
  actor: string,
): { ok: boolean; reason: string; entity?: Entity } {
  ensureEntitySchema();
  if (actor !== "person") return { ok: false, reason: "only the person recomposes — the workforce never re-forms itself" };
  const entity = getEntity(idOrName);
  if (!entity) return { ok: false, reason: `no such entity: ${idOrName}` };
  if (patch.roster) {
    for (const capId of patch.roster) {
      const cap = getCapability(capId);
      if (!cap) return { ok: false, reason: `roster entry '${capId}' does not exist — composition never lies, and re-composition is composition` };
      if (cap.status !== "available") return { ok: false, reason: `roster entry '${capId}' is planned, not available — planned is absence, honestly` };
    }
  }
  const before = { roster: entity.roster, model: entity.model, profile: entity.profile, folder: entity.folder, covers: entity.covers, avoids: entity.avoids };
  const after = {
    roster: patch.roster ? [...new Set(patch.roster.map(String))] : entity.roster,
    model: patch.model !== undefined ? patch.model : entity.model,
    profile: patch.profile !== undefined ? patch.profile : entity.profile,
    folder: patch.folder !== undefined ? patch.folder : entity.folder,
    covers: patch.covers ? cleanEntries(patch.covers) : entity.covers,
    avoids: patch.avoids ? cleanEntries(patch.avoids) : entity.avoids,
  };
  const changed = Object.keys(after).filter((k) => JSON.stringify((after as any)[k]) !== JSON.stringify((before as any)[k]));
  if (!changed.length) return { ok: true, reason: "nothing changed — the composition already says exactly that", entity };
  db().prepare("UPDATE entities SET roster = ?, model = ?, profile = ?, folder = ?, covers = ?, avoids = ? WHERE id = ?").run(
    JSON.stringify(after.roster),
    after.model,
    after.profile,
    after.folder,
    JSON.stringify(after.covers),
    JSON.stringify(after.avoids),
    entity.id,
  );
  db().prepare("INSERT INTO entity_events (entity_id, kind, detail, actor, created_at) VALUES (?,?,?,?, datetime('now'))").run(
    entity.id,
    "recomposed",
    JSON.stringify({ changed, before: Object.fromEntries(changed.map((k) => [k, (before as any)[k]])), after: Object.fromEntries(changed.map((k) => [k, (after as any)[k]])) }),
    actor,
  );
  return { ok: true, reason: `recomposed: ${changed.join(", ")} — witnessed in org history`, entity: getEntity(entity.id)! };
}

// retirement is honest: the entity stops existing for new work but the
// record — and everything it verified — is history, never erased
export function retireEntity(idOrName: string, actor: string): boolean {
  ensureEntitySchema();
  const entity = getEntity(idOrName);
  if (!entity) return false;
  db().prepare("UPDATE entities SET retired_at = datetime('now') WHERE id = ?").run(entity.id);
  db().prepare("INSERT INTO entity_events (entity_id, kind, detail, actor, created_at) VALUES (?,?,?,?, datetime('now'))").run(entity.id, "retired", "{}", actor);
  return true;
}

// ———————————————————————————— the derivation ————————————————————————————

// THE MECHANISM OF POWER: roster → tool set. the union of every available
// capability's provides. this is what the loop offers the entity — nothing
// more exists in its world, nothing less is taken away
// ————————————————————————————————————————————————————————————————
// the executive tier — the factory's own management, composed the same
// way as every capability: declaratively, idempotently, at boot. the
// user's doctrine made structural: "from bare metal to C-level
// employees, this is a system of components." the extracted machinery
// is never warehouse inventory — it is ROSTERED, and the roster is
// the org. covers are written in the language work actually arrives
// in, because fit matches words honestly and never stems.
// ————————————————————————————————————————————————————————————————
const EXECUTIVE_TIER: Parameters<typeof composeEntity>[0][] = [
  {
    name: "chief-oversight-officer",
    role: "executive",
    roster: ["cap.oversight-engine", "cap.chain-consensus", "cap.auditor", "cap.truth-ledger"],
    model: "gpt-oss:20b",
    covers: ["policy decisions approval review oversight irreversible gating", "consensus jev audit review", "truth ledger facts provenance"],
    createdBy: "system-seed",
  },
  {
    name: "chief-of-operations",
    role: "executive",
    roster: ["cap.cron-engine", "cap.routines", "cap.chain-engine", "cap.forge-compilers"],
    model: "gpt-oss:20b",
    covers: ["schedule cron scheduling backup timezone operations", "slot resolution fallback compile chain stage", "forge blueprint code pack generation"],
    createdBy: "system-seed",
  },
  {
    name: "security-officer",
    role: "executive",
    roster: ["cap.rea-engine", "cap.workspace-law", "cap.serialization-laws", "cap.membrane", "cap.ssrf-shield"],
    model: "gpt-oss:20b",
    covers: ["reverse engineer binary entropy format detection analysis", "path traversal workspace security", "redact secrets scrub injection membrane security scan"],
    createdBy: "system-seed",
  },
  {
    name: "epistemics-lead",
    role: "executive",
    roster: ["cap.binder-induction", "cap.think-loop", "cap.phi-dream", "cap.epistemic-judge", "cap.llm-boundary"],
    model: "gpt-oss:20b",
    covers: ["induce skill binding examples learning induction", "memory repair regression goal operator", "verify anti-lie hallucination judge epistemic"],
    createdBy: "system-seed",
  },
  {
    name: "measurement-lead",
    role: "executive",
    roster: ["cap.gauntlet-measurement", "cap.gauntlet-arithmetic", "cap.flight-school"],
    model: "gpt-oss:20b",
    covers: ["measure capable capability gauntlet seeded trials verdict", "benchmark evaluate candidate measurement", "trust progression flight school"],
    createdBy: "system-seed",
  },
  {
    name: "production-operations-lead",
    role: "executive",
    roster: ["cap.production-presets", "cap.cinema-craft", "cap.production-blueprints", "cap.production-verify", "cap.showbiz-machinery", "cap.seedance-grammar", "cap.vision-mask", "cap.dub-captions", "cap.studio-machinery", "cap.reaction-captions", "cap.pixel-machinery", "cap.showcase-compiler"],
    model: "gpt-oss:20b",
    covers: ["compile finish filter style preset production cinema craft", "loudness ducking broadcast master audio", "verify drift factual production media"],
    createdBy: "system-seed",
  },
  {
    name: "foundations-engineer",
    role: "executive",
    roster: ["cap.baremetal-primitives", "cap.serialization-core", "cap.merkle", "cap.ed25519-verify"],
    model: "gpt-oss:20b",
    covers: ["merkle proof inclusion ed25519 verify crypto hash", "serialize zip archive bytes", "sha256 base64 bare metal primitives"],
    createdBy: "system-seed",
  },
];

export function seedExecutiveTier(): { seeded: number } {
  let count = 0;
  for (const seed of EXECUTIVE_TIER) {
    if (!getEntity(seed.name)) {
      try {
        composeEntity(seed);
        count++;
      } catch {
        // capabilities not yet seeded in this home — the caller orders seeding;
        // a missing roster entry is absence, honestly, and absence composes nothing
      }
    }
  }
  return { seeded: count };
}

// ———————————————————————————— the canonical org chart ————————————————————————————
// executives without divisions are unstaffed talent — labor the fit layer can
// borrow, never management. the divisions complete what an executive IS: the
// domain it directs. the person's sovereignty is untouched — divisions assign
// responsibility, never power, and only the person commits a mission. the chart
// is declarative, idempotent, and honest: a division whose executive is absent
// composes nothing, exactly like the tier itself
const CANONICAL_DIVISIONS: { name: string; goal: string; executive: string }[] = [
  { name: "oversight", goal: "review policy, audit trails, consensus integrity — the factory watches itself honestly", executive: "chief-oversight-officer" },
  { name: "operations", goal: "schedules, routines, the chain machinery, production compilers — the floor moves on time", executive: "chief-of-operations" },
  { name: "security", goal: "the membrane, the vault, injection defense, secret custody — nothing enters untrusted", executive: "security-officer" },
  { name: "epistemics", goal: "drift detection, truth measurement, verification honesty — the factory never lies to itself", executive: "epistemics-lead" },
  { name: "measurement", goal: "gauntlets, fit measurement, trust arithmetic — capability is measured, never declared", executive: "measurement-lead" },
  { name: "production", goal: "the media product lines — film, captions, synthesis, the craft tables — the factory's output", executive: "production-operations-lead" },
  { name: "foundations", goal: "the primitives, serialization laws, workspace confinement — the bare metal stays sound", executive: "foundations-engineer" },
];

export function seedCanonicalDivisions(): { seeded: number } {
  let count = 0;
  let dbMod: any;
  try {
    dbMod = factoryDb();
  } catch {
    return { seeded: 0 };
  }
  for (const div of CANONICAL_DIVISIONS) {
    const exists = dbMod.prepare("SELECT id FROM divisions WHERE name = ? AND executive = ?").get(div.name, div.executive);
    if (!exists && getEntity(div.executive)) {
      try {
        dbMod.prepare("INSERT INTO divisions (id, name, goal, executive) VALUES (?,?,?,?)").run(randomUUID(), div.name, div.goal, div.executive);
        count++;
      } catch {
        // the divisions table may not exist in this home yet — absence is honest
      }
    }
  }
  return { seeded: count };
}

export function deriveTools(entity: Entity): string[] {
  const toolSet = new Set<string>();
  for (const capId of entity.roster) {
    const cap = getCapability(capId);
    if (!cap || cap.status !== "available") continue; // integrity: a vanished capability contributes nothing — and composition already refused phantoms
    for (const tool of cap.provides) toolSet.add(tool);
  }
  return [...toolSet].sort();
}

// resolution for the runner: an owner string MAY name an entity. when it
// does, the entity's roster derives the tool set. when it doesn't, null —
// no restriction, the honest default (law 5)
// WORKING CONDITIONS, never powers — the tools every entity carries
// regardless of roster, because without them it is not a worker at all:
//
//   floor speech — ask, hand back, attach evidence, request checks: an
//     entity that cannot ask cannot refuse honestly, cannot prove
//   confined fs — read/write inside the task's own workspace jail. this
//     one was earned by the live floor: the first FIRMX-02 mission failed
//     every check not because the work was bad but because pure-MCP entities
//     could not produce artifacts AT ALL — and verification on this floor
//     is executable or it is nothing. an entity that cannot produce
//     artifacts is structurally unverifiable, and unverifiable work is not
//     work. the jail (kernel/tools.ts) is what makes this a condition
//     rather than a power: the write never leaves the workspace
// mesh speech unions in too — a worker that cannot talk to the others is a
// script, not a colleague. the mesh carries information, never ownership;
// signing is system-side, so speech here can never be forgery either
export const WORKING_CONDITIONS = ["task.ask", "task.handback", "task.attach_evidence", "task.request_check", "task.list", "fs.read", "fs.write", "mesh.send", "mesh.inbox", "mesh.directory"];

export function resolveEntityTools(ownerId: string): { entity: Entity | null; tools: string[] | null } {
  const entity = getEntity(ownerId);
  if (!entity) return { entity: null, tools: null };
  return { entity, tools: [...new Set([...deriveTools(entity), ...WORKING_CONDITIONS])].sort() };
}

// the org map: the company answers from data. who exists, what they are
// made of — and joined to the floor's own measurement: what they verified,
// what they cost. the org chart is the balance sheet's sibling
export function orgMap(): {
  entities: (Entity & { capabilities: string[]; tools: string[]; verifiedTasks: number; spentTokens: number })[];
  totals: { entities: number; workers: number; leads: number; executives: number };
} {
  ensureEntitySchema();
  const entities = listEntities().map((entity) => {
    const perf = db().prepare("SELECT COUNT(*) AS verified, COALESCE(SUM(spent_tokens),0) AS spent FROM tasks WHERE owner = ? AND state = 'verified'").get(entity.name) as any;
    const capNames = entity.roster.map((id) => getCapability(id)?.name || id);
    return {
      ...entity,
      capabilities: capNames,
      tools: deriveTools(entity),
      verifiedTasks: perf.verified as number,
      spentTokens: perf.spent as number,
    };
  });
  return {
    entities,
    totals: {
      entities: entities.length,
      workers: entities.filter((e) => e.role === "worker").length,
      leads: entities.filter((e) => e.role === "lead").length,
      executives: entities.filter((e) => e.role === "executive").length,
    },
  };
}
