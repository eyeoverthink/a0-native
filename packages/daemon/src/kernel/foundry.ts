// foundry.ts — the skill foundry: the factory manufacturing its own workforce
// capability. when a worker verifies the same class of work repeatedly, the
// system asks it to write the procedure — evidence-clustered, never invented.
// the laws (kwant §19, honestly scoped):
//
// 1. clustering is EVIDENCE: ≥3 verified tasks in a class with ≥70% first-try.
//    nothing clusters from unverified work — the foundry cannot mint skill
//    from failure
// 2. the draft cites its evidence — the tasks it generalized from. a skill
//    written without evidence is memoir, not procedure
// 3. the draft enters the EXISTING skills lifecycle: pending until the person
//    enables. the foundry proposes; only the person ever enables
// 4. cooldowns: a rejected cluster is not re-asked for 30 days — nagging is
//    not capability
// 5. honest scope: dry-run replay in scratch folders (kwant's full machinery)
//    is documented future depth. here the person's review is the gate and
//    the evidence cluster is the evidence — stated, not hidden
//
// what this closes: the factory builds systems; some of those systems are
// the workers; the workers' capability compounds through the foundry.
// the system improves itself using itself — with the person holding the keys.

import { factoryDb, listTasks } from "./factory.ts";
import { scorecard } from "./trust.ts";
import { proposeSkill, listSkills } from "./skills.ts";
import type { LoopExecutor } from "./factory.ts";

// the schema lives in factory.ts — one floor, one schema, initialized once.
function db() {
  return factoryDb();
}

export interface Cluster {
  worker: string;
  taskClass: string;
  verified: number;
  firstTryRate: number | null;
  evidenceTaskIds: string[];
  alreadyHasSkill: boolean;
  inCooldown: boolean;
}

const CLUSTER_MIN_VERIFIED = 3;
const CLUSTER_MIN_FIRST_TRY = 0.7;
const COOLDOWN_DAYS = 30;

// scan for evidence clusters worth distilling. read-only truth.
export function scanClusters(): Cluster[] {
  const tasks = listTasks({ state: "verified", limit: 500 });
  const byKey = new Map<string, string[]>();
  for (const t of tasks) {
    if (!t.owner) continue;
    const key = `${t.owner}::${t.task_class}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key)!.push(t.id);
  }
  const d = db();
  const clusters: Cluster[] = [];
  for (const [key, taskIds] of byKey) {
    const [worker, taskClass] = key.split("::");
    const sc = scorecard(worker, taskClass);
    if (sc.verified < CLUSTER_MIN_VERIFIED) continue;
    if ((sc.firstTryRate ?? 0) < CLUSTER_MIN_FIRST_TRY) continue;
    const hasSkill = listSkills().some((s) => s.evidence_task_id && taskIds.includes(s.evidence_task_id) && ["pending", "enabled"].includes(s.status))
      || listSkills().some((s) => s.name.includes(taskClass) && s.proposed_by === worker && ["pending", "enabled"].includes(s.status));
    const cooldownRow = d
      .prepare("SELECT created_at FROM foundry_events WHERE worker = ? AND task_class = ? AND kind = 'rejected' AND created_at > datetime('now', ?)")
      .get(worker, taskClass, `-${COOLDOWN_DAYS} days`);
    clusters.push({
      worker,
      taskClass,
      verified: sc.verified,
      firstTryRate: sc.firstTryRate,
      evidenceTaskIds: taskIds.slice(0, 8),
      alreadyHasSkill: hasSkill,
      inCooldown: !!cooldownRow,
    });
  }
  return clusters;
}

export function foundryPrompt(worker: string, taskClass: string, evidence: { title: string; acceptance: string }[]): string {
  const block = evidence.map((e, i) => `task ${i + 1}: "${e.title}" — acceptance: ${e.acceptance || "(none)"}`).join("\n");
  return [
    `You have verifiably completed this kind of work multiple times:`,
    ``,
    block,
    ``,
    `Write the procedure you actually followed as a reusable skill. Rules:`,
    `- it must be what you ACTUALLY did in these tasks, generalized — not best practices you read somewhere`,
    `- short steps, plain language, executable by a worker who has never done this before`,
    `- include the verification step: how you knew it was done`,
    ``,
    `Reply with exactly:`,
    `NAME: <short-skill-name>`,
    `DESCRIPTION: <one line>`,
    `BODY:`,
    `<the procedure>`,
  ].join("\n");
}

export interface FoundryResult {
  drafted: { worker: string; taskClass: string; skillId: string; name: string }[];
  skipped: { worker: string; taskClass: string; reason: string }[];
}

// the foundry pass: scan -> draft -> propose (pending, person-gated)
export async function runFoundry(execute: LoopExecutor): Promise<FoundryResult> {
  const clusters = scanClusters();
  const result: FoundryResult = { drafted: [], skipped: [] };
  for (const cluster of clusters) {
    if (cluster.alreadyHasSkill) {
      result.skipped.push({ worker: cluster.worker, taskClass: cluster.taskClass, reason: "a skill already exists for this cluster" });
      continue;
    }
    if (cluster.inCooldown) {
      result.skipped.push({ worker: cluster.worker, taskClass: cluster.taskClass, reason: `rejected within ${COOLDOWN_DAYS} days — cooldown, not nagging` });
      continue;
    }
    // gather the evidence the draft must cite
    const evidence = cluster.evidenceTaskIds
      .map((id) => {
        const t = listTasks({ limit: 500 }).find((x) => x.id === id);
        return t ? { title: t.title, acceptance: t.acceptance } : null;
      })
      .filter(Boolean) as { title: string; acceptance: string }[];
    let draft: string;
    try {
      const r = await execute(foundryPrompt(cluster.worker, cluster.taskClass, evidence), process.cwd());
      draft = r.reply;
    } catch (e) {
      result.skipped.push({ worker: cluster.worker, taskClass: cluster.taskClass, reason: `drafting failed honestly: ${(e as Error).message.slice(0, 100)}` });
      continue;
    }
    // parse the draft strictly — NAME/DESCRIPTION/BODY or it is not a skill
    const nameMatch = draft.match(/^NAME:\s*(.+)$/m);
    const descMatch = draft.match(/^DESCRIPTION:\s*(.+)$/m);
    const bodyMatch = draft.match(/^BODY:\s*\n([\s\S]+)$/m);
    if (!nameMatch || !bodyMatch) {
      result.skipped.push({ worker: cluster.worker, taskClass: cluster.taskClass, reason: "draft malformed — refused, not guessed" });
      continue;
    }
    const proposal = proposeSkill({
      name: `${cluster.taskClass}-${nameMatch[1].trim().slice(0, 50)}`,
      description: (descMatch?.[1] || "").trim().slice(0, 200),
      body: bodyMatch[1].trim(),
      proposedBy: cluster.worker,
      evidenceTaskId: cluster.evidenceTaskIds[0],
    });
    if (proposal.error) {
      result.skipped.push({ worker: cluster.worker, taskClass: cluster.taskClass, reason: proposal.error });
      continue;
    }
    // the draft carries its evidence — replay tests the procedure against the
    // original tasks' own judgment, and it can only do that if the examples
    // are recorded honestly at draft time
    db().prepare("UPDATE skills SET meta = ? WHERE id = ?").run(
      JSON.stringify({ taskClass: cluster.taskClass, evidenceIds: cluster.evidenceTaskIds }),
      proposal.id,
    );
    db().prepare("INSERT INTO foundry_events (worker, task_class, kind, detail) VALUES (?,?, 'drafted', ?)").run(
      cluster.worker,
      cluster.taskClass,
      JSON.stringify({ skill: proposal.id, evidence: cluster.evidenceTaskIds.length }),
    );
    result.drafted.push({ worker: cluster.worker, taskClass: cluster.taskClass, skillId: proposal.id, name: nameMatch[1].trim() });
  }
  return result;
}

// the person rejecting a foundry skill starts the cooldown — recorded so the
// foundry never nags. called from the skills review path.
export function recordRejection(worker: string, taskClass: string): void {
  db().prepare("INSERT INTO foundry_events (worker, task_class, kind) VALUES (?,?, 'rejected')").run(worker, taskClass);
}
