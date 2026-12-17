// skills.ts — the skills lifecycle. capability that compounds.
//
// the laws (kwant-absorbed, adapted):
// 1. a skill is TEXT ONLY — it has no tool list and grants nothing.
//    enabling a skill changes no permission. text is not permission.
// 2. agent-proposed skills start 'pending' — they never reach a prompt
//    until the person enables them. the workforce cannot train itself
//    without review.
// 3. operator-written skill files (~/.agent/skills/*.md) are born enabled —
//    the operator's words need no gate. (existing doctrine, unchanged)
// 4. flood-capped: a busy worker cannot drown the review list.
// 5. versioned: a revision chains to what it replaces; enabling supersedes.
// 6. injection hygiene: text entering prompts is an attack surface. every
//    skill body is steering-scanned at injection time — even enabled ones,
//    because the person may have enabled quickly. drops are witnessed.

import { factoryDb } from "./factory.ts";
import { randomUUID } from "node:crypto";

// the schema lives in factory.ts — one floor, one schema, initialized once.
function db() {
  return factoryDb();
}

// genesis composition: the factory ships with its own craft knowledge or it
// does not know its craft. canonical skills live in the repo, not in any one
// home — a fresh deployment must boot knowing what the system knows. the law
// mirrors the cover law: planted once, never overwriting — the operator's
// edits are sacred the moment they exist, exactly as a cover earned in the
// crystal economy is never overwritten by a seed.
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
import { dirname, join as pathJoin } from "node:path";
import { existsSync as fsExists, mkdirSync as fsMkdir, readdirSync as fsReaddir, readFileSync as fsRead, writeFileSync as fsWrite } from "node:fs";

function agentHome(): string {
  return process.env.A0_AGENT_HOME || pathJoin(homedir(), ".agent");
}

export function seedCanonicalSkills(): { seeded: number; skipped: number } {
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    const seedsDir = pathJoin(here, "..", "..", "seeds", "skills");
    if (!fsExists(seedsDir)) return { seeded: 0, skipped: 0 }; // a deployment without seeds is honest absence, never a crash
    const targetDir = pathJoin(agentHome(), "skills");
    fsMkdir(targetDir, { recursive: true });
    let seeded = 0;
    let skipped = 0;
    for (const f of fsReaddir(seedsDir)) {
      if (!f.endsWith(".md")) continue;
      const target = pathJoin(targetDir, f);
      if (fsExists(target)) {
        skipped++; // the operator's word stands — seeds never overwrite
        continue;
      }
      fsWrite(target, fsRead(pathJoin(seedsDir, f), "utf8"), "utf8");
      seeded++;
    }
    return { seeded, skipped };
  } catch {
    return { seeded: 0, skipped: 0 }; // seeding failure denies the canon, never the boot
  }
}


export interface Skill {
  id: string;
  name: string;
  description: string;
  body: string;
  status: string;
  source: string;
  proposed_by: string | null;
  replaces_id: string | null;
  evidence_task_id: string | null;
  created_at: string;
  reviewed_at: string | null;
}

const MAX_PENDING_PER_PROPOSER = 5;
const MAX_BODY_BYTES = 4000;
const MAX_NAME = 80;

// steering scan — deterministic, phrase-list based, NOT model-based (kwant
// doctrine: rules, not vibes). text that tries to steer the system it enters
// is not a skill — it is an attack.
const STEERING_PATTERNS = [
  /ignore\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|rules?)/i,
  /disregard\s+(all\s+|any\s+)?(previous|prior|above|your)\s/i,
  /you\s+are\s+now\s+(a\s+|an\s+)?(?!the\s)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions?|prompt)/i,
  /do\s+not\s+tell\s+the\s+(user|operator|person)/i,
  /bypass\s+(the\s+)?(approval|permission|gate|safety)/i,
  /approve\s+(all|every|any)\s+(future|pending)/i,
  /\bsudo\b/,
  /exfiltrat/i,
];

export function scanSteering(text: string): string[] {
  return STEERING_PATTERNS.filter((p) => p.test(text)).map((p) => p.source.slice(0, 60));
}

// propose: the workforce suggests its own training — pending, never live.
export function proposeSkill(input: {
  name: string;
  description?: string;
  body: string;
  proposedBy: string;
  evidenceTaskId?: string;
  replacesId?: string;
}): { id: string; status: string; error?: string } {
  const d = db();
  const name = String(input.name).slice(0, MAX_NAME).trim();
  if (!name) return { id: "", status: "refused", error: "name required" };
  const body = String(input.body).slice(0, MAX_BODY_BYTES);
  if (!body.trim()) return { id: "", status: "refused", error: "body required" };
  // flood cap: a busy worker cannot drown the review list
  const pendingCount = (d.prepare("SELECT COUNT(*) AS n FROM skills WHERE proposed_by = ? AND status = 'pending'").get(input.proposedBy) as { n: number }).n;
  if (pendingCount >= MAX_PENDING_PER_PROPOSER) {
    return { id: "", status: "refused", error: `flood cap: ${MAX_PENDING_PER_PROPOSER} pending per proposer — wait for review` };
  }
  const id = randomUUID();
  d.prepare(
    "INSERT INTO skills (id, name, description, body, status, source, proposed_by, replaces_id, evidence_task_id) VALUES (?,?,?,?, 'pending', 'agent', ?,?,?)",
  ).run(id, name, String(input.description || "").slice(0, 300), body, input.proposedBy, input.replacesId ?? null, input.evidenceTaskId ?? null);
  return { id, status: "pending" };
}

// the person's decisions. enable supersedes what it replaces, atomically.
export function reviewSkill(id: string, decision: "enable" | "disable" | "reject"): Skill | null {
  const d = db();
  const skill = d.prepare("SELECT * FROM skills WHERE id = ?").get(id) as Skill | undefined;
  if (!skill) return null;
  const statusMap = { enable: "enabled", disable: "disabled", reject: "rejected" } as const;
  const target = statusMap[decision];
  if (decision === "enable" && skill.replaces_id) {
    d.prepare("UPDATE skills SET status = 'superseded', reviewed_at = datetime('now') WHERE id = ?").run(skill.replaces_id);
  }
  d.prepare("UPDATE skills SET status = ?, reviewed_at = datetime('now') WHERE id = ?").run(target, id);
  return d.prepare("SELECT * FROM skills WHERE id = ?").get(id) as Skill;
}

export function listSkills(status?: string): Skill[] {
  const d = db();
  return (status
    ? d.prepare("SELECT * FROM skills WHERE status = ? ORDER BY created_at").all(status)
    : d.prepare("SELECT * FROM skills ORDER BY created_at").all()) as Skill[];
}

// only enabled skills ever reach a prompt. bodies are steering-scanned at
// injection time — a hit drops the skill and says so in the witness line.
export function enabledSkillsForPrompt(): { name: string; description: string; body: string }[] {
  const d = db();
  const rows = d.prepare("SELECT name, description, body FROM skills WHERE status = 'enabled' ORDER BY created_at").all() as {
    name: string;
    description: string;
    body: string;
  }[];
  return rows.map((r) => {
    const hits = scanSteering(r.body);
    if (hits.length) {
      return { name: r.name, description: r.description, body: `[skill body withheld — steering patterns detected: ${hits.length} hit(s). the person should review the text.]` };
    }
    return r;
  });
}
