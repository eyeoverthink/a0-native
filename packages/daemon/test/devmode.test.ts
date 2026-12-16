// dev-mode law tests — repos watched read-only, commits become cards once,
// risk is deterministic truth, everything belongs to the person.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-devmode-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { watchRepo, unwatchRepo, listDevRepos, pollRepo, pollAllRepos, listCards, releaseNotes, assessRisk } from "../src/kernel/devmode.ts";

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "a0-devrepo-"));
  execFileSync("git", ["init", "-b", "main"], { cwd: dir, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "test@test"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "Test"], { cwd: dir });
  writeFileSync(join(dir, "app.ts"), "export const v = 1;\n");
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["commit", "-m", "initial commit"], { cwd: dir, stdio: "ignore" });
  return dir;
}

function commit(dir: string, file: string, content: string, message: string) {
  writeFileSync(join(dir, file), content);
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["commit", "-m", message], { cwd: dir, stdio: "ignore" });
}

test("the person watches a repo — bots can neither watch nor read", () => {
  const dir = makeRepo();
  const bot = watchRepo(dir, "main", "curious-bot");
  assert.equal(bot.ok, false, "bots never watch");
  const botRead = listDevRepos("curious-bot");
  assert.equal(botRead.ok, false);
  assert.match(botRead.reason!, /reads included/, "kwant: reads included, because the cards hold the repo's diffs");
  const botCards = listCards("curious-bot");
  assert.equal(botCards.ok, false);
});

test("watching validates honestly — not a repo, bad branch, already watched", () => {
  const notRepo = mkdtempSync(join(tmpdir(), "a0-notrepo-"));
  assert.match(watchRepo(notRepo, "main", "person").reason!, /not a git repository/);
  const dir = makeRepo();
  assert.match(watchRepo(dir, "nonexistent-branch", "person").reason!, /bad_branch/);
  const first = watchRepo(dir, "main", "person");
  assert.equal(first.ok, true);
  assert.match(watchRepo(dir, "main", "person").reason!, /watched once/);
});

test("THE CORE LAW: new commits become landed cards — exactly once, idempotent polls", () => {
  const dir = makeRepo();
  const key = watchRepo(dir, "main", "person").key!;
  const first = pollRepo(key);
  assert.equal(first.cards, 1, "the initial commit becomes the first card");
  const again = pollRepo(key);
  assert.equal(again.cards, 0, "the same history never cards twice — announced once is law");
  commit(dir, "feature.ts", "export const f = 42;\n", "add the feature");
  const second = pollRepo(key);
  assert.equal(second.cards, 1, "the new commit lands as a card");
  const cards = listCards("person", key).cards!;
  assert.equal(cards.length, 2);
  assert.equal(cards[0].subject, "add the feature", "the card carries the truth of the commit");
});

test("risk is DETERMINISTIC truth — sensitive paths are high, reasons stated", () => {
  const dir = makeRepo();
  const key = watchRepo(dir, "main", "person").key!;
  pollRepo(key);
  mkdirSync(join(dir, "deploy"), { recursive: true });
  commit(dir, "deploy/production.yaml", "replicas: 3\n", "change the deployment");
  commit(dir, ".env", "SECRET_KEY=abc123\n", "update environment config");
  pollRepo(key);
  const cards = listCards("person", key).cards!;
  const deployCard = cards.find((c) => c.subject === "change the deployment")!;
  assert.equal(deployCard.risk, "high", "deploy paths are high-risk by deterministic law");
  const reasons = JSON.parse(deployCard.risk_reasons);
  assert.ok(reasons.some((r: string) => r.includes("sensitive")), "the reason is stated — the person can disagree because the reasoning is visible");
  const envCard = cards.find((c) => c.subject === "update environment config")!;
  assert.equal(envCard.risk, "high", ".env is sensitive always");
});

test("the risk assessor is pure — small contained changes are honestly low", () => {
  const low = assessRisk([{ path: "src/util.ts", insertions: 5, deletions: 2 }], 5, 2);
  assert.equal(low.level, "low");
  assert.match(low.reasons[0], /honest low/);
  const noTests = assessRisk(
    [{ path: "a.ts", insertions: 30, deletions: 0 }, { path: "b.ts", insertions: 30, deletions: 0 }, { path: "c.ts", insertions: 30, deletions: 0 }],
    90, 0,
  );
  assert.ok(["medium", "high"].includes(noTests.level), "several files, no tests — worth attention");
  assert.ok(noTests.reasons.some((r) => r.includes("no test")), "the reason names the missing tests");
});

test("poll errors are honest and local — a broken repo records, others still read", () => {
  const good = makeRepo();
  const goodKey = watchRepo(good, "main", "person").key!;
  const broken = makeRepo();
  const brokenKey = watchRepo(broken, "main", "person").key!;
  // break the repo honestly: delete its git dir
  execFileSync("git", ["init"], { cwd: mkdtempSync(join(tmpdir(), "x-")) , stdio: "ignore" }); // noise — real break below
  
  rmSync(join(broken, ".git"), { recursive: true, force: true });
  const result = pollAllRepos();
  assert.equal(result.errors, 1, "exactly one repo failed");
  const repos = listDevRepos("person").repos!;
  const brokenRow = repos.find((r) => r.key === brokenKey)!;
  assert.ok(brokenRow.poll_error, "the failure is recorded on the repo — a failing watch is a watched failure");
  const cards = listCards("person", goodKey).cards!;
  assert.ok(cards.length >= 1, "the healthy repo still read — errors never spread");
});

test("release notes synthesize from landed cards — grouped, honest about what they are", () => {
  const dir = makeRepo();
  const key = watchRepo(dir, "main", "person").key!;
  pollRepo(key);
  mkdirSync(join(dir, "deploy"), { recursive: true });
  commit(dir, "deploy/production.yaml", "x\n".repeat(20), "the big risky rewrite");
  commit(dir, "small.ts", "y\n", "a tiny fix");
  pollRepo(key);
  const notes = releaseNotes(key, "person");
  assert.equal(notes.ok, true);
  assert.match(notes.notes!, /RELEASE NOTES/);
  assert.match(notes.notes!, /WORTH A SECOND LOOK/, "high-risk changes are grouped where the person looks first");
  assert.match(notes.notes!, /big risky rewrite/);
  assert.match(notes.notes!, /insertions/, "the scale is measured, never implied");
});

test("unwatching stops the watching, keeps the cards — the person's data is theirs", () => {
  const dir = makeRepo();
  const key = watchRepo(dir, "main", "person").key!;
  pollRepo(key);
  const before = listCards("person", key).cards!.length;
  unwatchRepo(key, "person");
  assert.equal(listDevRepos("person").repos!.find((r) => r.key === key), undefined, "unwatched");
  assert.equal(listCards("person", key).cards!.length, before, "the cards stay — history is not deleted with attention");
});

test("folder paths never leave the API — the key is the handle", () => {
  const dir = makeRepo();
  watchRepo(dir, "main", "person");
  const repos = listDevRepos("person").repos!;
  for (const r of repos) {
    assert.equal(r.path, undefined, "kwant's doctrine: folder paths are never returned");
  }
});
