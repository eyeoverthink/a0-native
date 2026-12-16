// devmode.ts — dev mode v1: the landed-cards core, ported from kwant's
// dev-mode doctrine, scoped honestly:
//
//   "Dev mode reads every repo with git... one card per commit that reaches
//    the watched branch, saying what changed and how risky it is."
//
//   "Everything in Dev mode belongs to the person. Every route is refused
//    for a bot's turn token, reads included, because the cards hold the
//    repo's diffs."
//
// v1 scope, stated plainly:
//   IN:  local git repos watched by polling, one landed card per commit,
//        DETERMINISTIC risk — sized/pathed/typed truth, no model needed
//   IN:  release notes synthesized from landed cards since the last tag
//   OUT: PR review machinery, GitHub posting, CI checks, backups, the
//        production floor, model-written summaries — each needs machinery
//        this layer honestly doesn't have yet. the boundary is documented,
//        not hidden
//
// the laws:
//   1. PERSON-OWNED, READS INCLUDED — cards hold the repo's diffs. a bot
//      reading dev cards is reading code it wasn't given — refused
//   2. DETERMINISTIC TRUTH — what changed and how risky is COMPUTED, not
//      narrated. the risk reasons are stated so the person can disagree
//   3. ANNOUNCED ONCE — last_seen_sha is the cursor; a commit becomes a
//      card exactly once, and polls are idempotent
//   4. ERRORS ARE HONEST AND LOCAL — a repo that fails records its own
//      poll_error; the next repo is still read. a failing watch is a
//      watched failure, never a silent one
//   5. NOTHING IS EVER WRITTEN TO THE REPO — polling is read-only git.
//      dev mode watches; it never touches

import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { factoryDb } from "./factory.ts";

// the risk vocabulary: what makes a commit worth a second look. deterministic
// signals with the reasons stated — the person can disagree because the
// reasoning is visible, which a model's vibe would never allow
const SENSITIVE_PATHS = /(^|\/)(\.env|\.env\.|secrets?|credentials?|\.ssh|id_rsa|\.pem|\.key|deploy|infra|terraform|\.github\/workflows)/i;
const TEST_PATHS = /(^|\/)(test|tests|__tests__|spec|e2e)\//i;
const AUTH_PATHS = /(^|\/)(auth|login|session|permission|security)/i;

export interface RiskAssessment {
  level: "low" | "medium" | "high";
  reasons: string[];
}

export function assessRisk(files: { path: string; insertions: number; deletions: number }[], insertions: number, deletions: number): RiskAssessment {
  const reasons: string[] = [];
  let score = 0;
  const total = insertions + deletions;
  if (total > 500) {
    score += 2;
    reasons.push(`large change: ${total} lines touched`);
  } else if (total > 100) {
    score += 1;
    reasons.push(`moderate change: ${total} lines`);
  }
  const sensitive = files.filter((f) => SENSITIVE_PATHS.test(f.path));
  if (sensitive.length) {
    score += 3;
    reasons.push(`touches sensitive paths: ${sensitive.map((f) => f.path).slice(0, 3).join(", ")}`);
  }
  const auth = files.filter((f) => AUTH_PATHS.test(f.path));
  if (auth.length) {
    score += 2;
    reasons.push(`touches auth/security-adjacent code: ${auth.map((f) => f.path).slice(0, 2).join(", ")}`);
  }
  const tests = files.filter((f) => TEST_PATHS.test(f.path));
  const nonTests = files.filter((f) => !TEST_PATHS.test(f.path));
  if (nonTests.length >= 3 && !tests.length) {
    score += 1;
    reasons.push("changes several files with no test alongside");
  }
  if (!reasons.length) reasons.push("small, contained, nothing sensitive — honest low");
  const level = score >= 3 ? "high" : score >= 1 ? "medium" : "low";
  return { level, reasons };
}

function git(repoPath: string, args: string[]): string {
  // read-only git, always: -c color.ui=false keeps output clean, and no
  // mutating subcommand ever reaches this function by construction — the
  // callers pass log/diff/tag rev-parse only
  return execFileSync("git", ["-C", repoPath, "-c", "color.ui=false", ...args], {
    encoding: "utf8",
    timeout: 30_000,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
}

export function watchRepo(path: string, branch: string, actor: string): { ok: boolean; reason: string; key?: string } {
  if (actor !== "person") return { ok: false, reason: "dev mode belongs to the person — bots neither watch nor read" };
  if (!existsSync(path)) return { ok: false, reason: `no such folder: ${path}` };
  try {
    git(path, ["rev-parse", "--git-dir"]);
  } catch {
    return { ok: false, reason: "not a git repository — dev mode watches repos, not folders" };
  }
  try {
    git(path, ["rev-parse", "--verify", branch]);
  } catch {
    return { ok: false, reason: `branch '${branch}' does not resolve — bad_branch` };
  }
  const key = path.replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop()!.toLowerCase() + "-" + Buffer.from(path.toLowerCase()).toString("hex").slice(0, 8);
  const db = factoryDb();
  const existing = db.prepare("SELECT key FROM dev_repos WHERE key = ?").get(key);
  if (existing) return { ok: false, reason: "already watched — a repo is watched once" };
  db.prepare("INSERT INTO dev_repos (key, path, branch, added_by, created_at) VALUES (?,?,?,?, datetime('now'))").run(key, path, branch, actor);
  return { ok: true, reason: `watching ${path} on ${branch} — read-only, forever. new commits become cards`, key };
}

export function unwatchRepo(key: string, actor: string): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "dev mode belongs to the person" };
  const db = factoryDb();
  const row = db.prepare("SELECT key FROM dev_repos WHERE key = ?").get(key);
  if (!row) return { ok: false, reason: "unknown_repo" };
  db.prepare("DELETE FROM dev_repos WHERE key = ?").run(key);
  return { ok: true, reason: "unwatched — the cards stay; the watching stops" };
}

export function listDevRepos(actor: string): { ok: boolean; repos?: any[]; reason?: string } {
  if (actor !== "person") return { ok: false, reason: "dev mode belongs to the person — reads included. the cards hold the repo's diffs" };
  const repos = factoryDb().prepare("SELECT key, branch, last_seen_sha, last_tag, poll_error, polled_at, added_by, created_at FROM dev_repos ORDER BY created_at").all() as any[];
  // folder paths never returned — kwant's doctrine: the key is the handle,
  // the path stays on disk where it belongs
  return { ok: true, repos };
}

// one poll of one repo: new commits on the branch since the cursor become
// landed cards. idempotent by the UNIQUE key — a poll is safe to repeat
export function pollRepo(key: string): { cards: number; error?: string } {
  const db = factoryDb();
  const repo = db.prepare("SELECT * FROM dev_repos WHERE key = ?").get(key) as any;
  if (!repo) return { cards: 0, error: "unknown_repo" };
  try {
    const head = git(repo.path, ["rev-parse", repo.branch]).trim();
    if (repo.last_seen_sha === head) {
      db.prepare("UPDATE dev_repos SET polled_at = datetime('now'), poll_error = NULL WHERE key = ?").run(key);
      return { cards: 0 }; // nothing new — an honest quiet poll
    }
    // commits since the cursor, oldest first — each becomes a card in order
    const range = repo.last_seen_sha ? `${repo.last_seen_sha}..${repo.branch}` : repo.branch;
    const log = git(repo.path, ["log", range, "--format=%H%x00%an%x00%s%x00%ct", "--reverse", "-n", "100"]);
    const commits = log
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [sha, author, subject] = line.split("\0");
        return { sha, author, subject };
      })
      .filter((c) => c.sha && c.sha !== repo.last_seen_sha);
    let made = 0;
    for (const commit of commits) {
      // per-commit diff stats — the deterministic truth of what changed
      const statText = git(repo.path, ["diff-tree", "--no-commit-id", "--numstat", "-r", commit.sha]).trim();
      const files = statText
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const [ins, del, path] = line.split("\t");
          return { path: path || "", insertions: parseInt(ins) || 0, deletions: parseInt(del) || 0 };
        })
        .filter((f) => f.path);
      const insertions = files.reduce((s, f) => s + f.insertions, 0);
      const deletions = files.reduce((s, f) => s + f.deletions, 0);
      const risk = assessRisk(files, insertions, deletions);
      const tags = git(repo.path, ["tag", "--points-at", commit.sha]).trim();
      try {
        db.prepare(
          "INSERT INTO dev_cards (id, repo_key, kind, ref, sha, author, subject, risk, risk_reasons, files_changed, insertions, deletions, detail, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?, datetime('now'))",
        ).run(
          randomUUID(),
          key,
          "landed",
          repo.branch,
          commit.sha,
          commit.author || "",
          (commit.subject || "").slice(0, 200),
          risk.level,
          JSON.stringify(risk.reasons),
          files.length,
          insertions,
          deletions,
          JSON.stringify({ files: files.slice(0, 30), tags: tags ? tags.split("\n") : [] }),
        );
        made++;
      } catch (e: any) {
        if (!String(e.message).includes("UNIQUE")) throw e; // duplicates are the idempotence working — anything else is real
      }
    }
    // no-tags is not an error: a repo without tags has no last_tag, honestly
    let lastTag = "";
    try {
      lastTag = git(repo.path, ["describe", "--tags", "--abbrev=0", repo.branch]).trim();
    } catch {
      lastTag = "";
    }
    db.prepare("UPDATE dev_repos SET last_seen_sha = ?, last_tag = ?, polled_at = datetime('now'), poll_error = NULL WHERE key = ?").run(head, lastTag || null, key);
    return { cards: made };
  } catch (e) {
    // law 4: the failure is recorded on the repo, honestly — and never stops
    // the other repos. a failing watch is a watched failure
    const message = String((e as Error).message).slice(0, 200);
    db.prepare("UPDATE dev_repos SET poll_error = ?, polled_at = datetime('now') WHERE key = ?").run(message, key);
    return { cards: 0, error: message };
  }
}

// the heartbeat poll: every repo in turn, errors local
export function pollAllRepos(): { repos: number; cards: number; errors: number } {
  const repos = factoryDb().prepare("SELECT key FROM dev_repos").all() as any[];
  let cards = 0;
  let errors = 0;
  for (const repo of repos) {
    const result = pollRepo(repo.key);
    cards += result.cards;
    if (result.error) errors++;
  }
  return { repos: repos.length, cards, errors };
}

export function listCards(actor: string, repoKey?: string, limit = 50): { ok: boolean; cards?: any[]; reason?: string } {
  if (actor !== "person") return { ok: false, reason: "dev mode belongs to the person — reads included. the cards hold the repo's diffs" };
  const db = factoryDb();
  const cards = repoKey
    ? db.prepare("SELECT * FROM dev_cards WHERE repo_key = ? ORDER BY created_at DESC, rowid DESC LIMIT ?").all(repoKey, limit)
    : db.prepare("SELECT * FROM dev_cards ORDER BY created_at DESC, rowid DESC LIMIT ?").all(limit);
  return { ok: true, cards };
}

// release notes: synthesized deterministically from the landed cards since
// the last tag — grouped by risk, honest about what they are: a summary of
// measured change, not marketing
export function releaseNotes(key: string, actor: string): { ok: boolean; notes?: string; reason?: string } {
  if (actor !== "person") return { ok: false, reason: "dev mode belongs to the person" };
  const db = factoryDb();
  const repo = db.prepare("SELECT * FROM dev_repos WHERE key = ?").get(key) as any;
  if (!repo) return { ok: false, reason: "unknown_repo" };
  // "since the tag" is a git question, answered by git: the commits in
  // tag..branch are the ones that landed after it. no heuristics, no
  // timestamp guessing — ancestry is exact
  let sinceShas: Set<string> | null = null;
  if (repo.last_tag) {
    try {
      const list = git(repo.path, ["rev-list", `${repo.last_tag}..${repo.branch}`]);
      sinceShas = new Set(list.split("\n").filter(Boolean));
    } catch {
      sinceShas = null; // the tag stopped resolving — honestly unfiltered rather than wrong
    }
  }
  const cards = (db.prepare("SELECT * FROM dev_cards WHERE repo_key = ? AND kind = 'landed' ORDER BY created_at ASC").all(key) as any[]).filter((c) =>
    sinceShas ? sinceShas.has(c.sha) : true,
  );
  if (!cards.length) return { ok: true, notes: `nothing landed since ${repo.last_tag || "the beginning"} — honest emptiness, no padding` };
  const high = cards.filter((c) => c.risk === "high");
  const medium = cards.filter((c) => c.risk === "medium");
  const low = cards.filter((c) => c.risk === "low");
  const lines = [
    `RELEASE NOTES — ${key} since ${repo.last_tag || "the start"}`,
    `synthesized from ${cards.length} landed cards — measured change, honestly grouped`,
    ``,
  ];
  if (high.length) {
    lines.push(`WORTH A SECOND LOOK (${high.length}):`);
    for (const c of high) lines.push(`  ${c.sha.slice(0, 8)} ${c.subject} — ${JSON.parse(c.risk_reasons)[0]}`);
    lines.push(``);
  }
  if (medium.length) {
    lines.push(`NOTABLE (${medium.length}):`);
    for (const c of medium) lines.push(`  ${c.sha.slice(0, 8)} ${c.subject}`);
    lines.push(``);
  }
  lines.push(`ALSO LANDED (${low.length}): ${low.length} small, contained change(s)`);
  const allFiles = new Set<string>();
  let totalIns = 0;
  let totalDel = 0;
  for (const c of cards) {
    totalIns += c.insertions;
    totalDel += c.deletions;
    try {
      for (const f of JSON.parse(c.detail || "{}").files || []) allFiles.add(f.path);
    } catch {
      /* a card with unreadable detail still counts its numbers */
    }
  }
  lines.push(``, `${totalIns} insertions, ${totalDel} deletions across ${allFiles.size} files`);
  return { ok: true, notes: lines.join("\n") };
}
