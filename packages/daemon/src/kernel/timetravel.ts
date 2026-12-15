// timetravel.ts — shadow-git snapshots. the project tree never gets a .git
// folder; the shadow repo lives in ~/.agent/snapshots/ and points at the
// project as its work tree. every mutation the agent makes is preceded by a
// snapshot — time travel is automatic, not optional.
//
// the resurrection doctrine applies: rollback never destroys — it takes a
// safety snapshot of the present before restoring the past. nothing is lost,
// ever, by construction.

import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";

function agentHome(): string {
  return process.env.A0_AGENT_HOME || join(homedir(), ".agent");
}

function shadowDir(projectRoot: string): string {
  const key = createHash("sha256").update(projectRoot).digest("hex").slice(0, 16);
  return join(agentHome(), "snapshots", key);
}

function git(shadow: string, projectRoot: string, args: string[]): string {
  return execFileSync("git", ["--git-dir", shadow, "--work-tree", projectRoot, ...args], {
    encoding: "utf8",
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
  }).trim();
}

export function initShadow(projectRoot: string): string {
  const shadow = shadowDir(projectRoot);
  if (!existsSync(join(shadow, "HEAD"))) {
    mkdirSync(shadow, { recursive: true });
    execFileSync("git", ["init", "--bare", shadow], { encoding: "utf8", timeout: 30_000 });
    git(shadow, projectRoot, ["config", "user.name", "a0-native-timetravel"]);
    git(shadow, projectRoot, ["config", "user.email", "timetravel@localhost"]);
    // the shadow ignores machine noise (dependency trees, build output) but
    // sees everything else — including files the project's own .gitignore
    // hides. the operator's work is witnessed; the noise is not.
    const excludes = join(shadow, "shadow-excludes");
    writeFileSync(excludes, "node_modules/\ndist/\nbuild/\n.git/\n*.log\n.runtime/\n", "utf8");
    git(shadow, projectRoot, ["config", "core.excludesFile", excludes]);
  }
  return shadow;
}

export interface Snapshot {
  commit: string;
  label: string;
  at: string;
  empty: boolean;
}

export function snapshot(projectRoot: string, label: string): Snapshot {
  const shadow = initShadow(projectRoot);
  git(shadow, projectRoot, ["add", "-A"]);
  // commit even when empty — a snapshot is a witness of state, and "nothing
  // changed" is a state. --allow-empty keeps the timeline honest.
  let commit = "";
  try {
    git(shadow, projectRoot, ["commit", "--allow-empty", "-m", label]);
    commit = git(shadow, projectRoot, ["rev-parse", "HEAD"]);
  } catch (e) {
    // first commit on a completely empty tree still succeeds with --allow-empty;
    // a failure here is real and must surface
    throw new Error(`snapshot commit failed: ${String((e as Error).message || e).slice(0, 200)}`);
  }
  const status = git(shadow, projectRoot, ["status", "--porcelain"]);
  return { commit: commit.slice(0, 12), label, at: new Date().toISOString(), empty: status.length === 0 };
}

export function listSnapshots(projectRoot: string, limit = 30): { commit: string; label: string; at: string }[] {
  const shadow = shadowDir(projectRoot);
  if (!existsSync(join(shadow, "HEAD"))) return [];
  try {
    const out = git(shadow, projectRoot, ["log", `--max-count=${limit}`, "--format=%h|%aI|%s"]);
    if (!out) return [];
    return out.split("\n").map((line) => {
      const [commit, at, ...rest] = line.split("|");
      return { commit, at, label: rest.join("|") };
    });
  } catch {
    return []; // no commits yet — an empty timeline is a truthful answer
  }
}

export function diff(projectRoot: string, fromRef: string, toRef?: string): string {
  const shadow = initShadow(projectRoot);
  const args = toRef ? ["diff", fromRef, toRef] : ["diff", fromRef, "HEAD"];
  try {
    return git(shadow, projectRoot, [...args, "--stat"]).slice(0, 6000);
  } catch (e) {
    throw new Error(`diff failed: ${String((e as Error).message || e).slice(0, 160)}`);
  }
}

export function rollback(projectRoot: string, ref: string): { restored: string; safetyCommit: string } {
  const shadow = initShadow(projectRoot);
  // verify the ref exists before touching anything — abort rather than half-apply
  try {
    git(shadow, projectRoot, ["rev-parse", "--verify", ref]);
  } catch {
    throw new Error(`rollback refused: no such snapshot '${ref}' — the past you asked for does not exist`);
  }
  // the safety law: snapshot the present before restoring the past
  const safety = snapshot(projectRoot, `pre-rollback safety net (restoring ${ref})`);
  // restore tracked files to the ref state
  git(shadow, projectRoot, ["checkout", ref, "--", "."]);
  return { restored: ref, safetyCommit: safety.commit };
}
