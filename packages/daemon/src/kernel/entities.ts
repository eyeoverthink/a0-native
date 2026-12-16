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
  createdBy: string;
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
  db().prepare("INSERT INTO entities (id, name, role, roster, profile, model, folder, created_by, created_at) VALUES (?,?,?,?,?,?,?,?, datetime('now'))").run(
    id,
    input.name,
    input.role,
    JSON.stringify(roster),
    input.profile || null,
    input.model || null,
    input.folder || null,
    input.createdBy,
  );
  db().prepare("INSERT INTO entity_events (entity_id, kind, detail, actor, created_at) VALUES (?,?,?,?, datetime('now'))").run(
    id,
    "composed",
    JSON.stringify({ roster, role: input.role }),
    input.createdBy,
  );
  return { id, name: input.name, role: input.role, roster, profile: input.profile || null, model: input.model || null, folder: input.folder || null, createdBy: input.createdBy };
}

export function getEntity(idOrName: string): Entity | null {
  ensureEntitySchema();
  const row = db().prepare("SELECT * FROM entities WHERE (id = ? OR name = ?) AND retired_at IS NULL ORDER BY created_at DESC LIMIT 1").get(idOrName, idOrName) as any;
  if (!row) return null;
  return { id: row.id, name: row.name, role: row.role, roster: JSON.parse(row.roster), profile: row.profile, model: row.model, folder: row.folder, createdBy: row.created_by };
}

export function listEntities(role?: string): Entity[] {
  ensureEntitySchema();
  const rows = (role
    ? db().prepare("SELECT * FROM entities WHERE role = ? AND retired_at IS NULL ORDER BY created_at").all(role)
    : db().prepare("SELECT * FROM entities WHERE retired_at IS NULL ORDER BY created_at").all()) as any[];
  return rows.map((row) => ({ id: row.id, name: row.name, role: row.role, roster: JSON.parse(row.roster), profile: row.profile, model: row.model, folder: row.folder, createdBy: row.created_by }));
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
export function resolveEntityTools(ownerId: string): { entity: Entity | null; tools: string[] | null } {
  const entity = getEntity(ownerId);
  if (!entity) return { entity: null, tools: null };
  return { entity, tools: deriveTools(entity) };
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
