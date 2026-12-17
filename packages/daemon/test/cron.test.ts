// cron law tests — unattended does not mean ungoverned, and what the
// daemon did while nobody watched is files on disk.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-cron-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadJobs, saveJobs, isDue, dueJobs, recordRun, listRuns, tick, validateCronExpr, type CronJob } from "../src/kernel/cron.ts";

const HOME = process.env.A0_AGENT_HOME!;

function job(over: Partial<CronJob>): CronJob {
  return { id: "j1", task: "do the thing", intervalMinutes: 10, enabled: true, ...over };
}

test("jobs load from the operator's file; corrupt files fail closed to none", () => {
  writeFileSync(join(HOME, "cron.json"), "not json at all");
  assert.deepEqual(loadJobs(), [], "corrupt = no jobs, never a crash");
  saveJobs([job({})]);
  assert.equal(loadJobs().length, 1);
});

test("malformed entries are filtered — only well-shaped jobs exist", () => {
  writeFileSync(join(HOME, "cron.json"), JSON.stringify([
    job({}),
    { id: "no-task" },
    { task: "no-id" },
    { id: "bad-interval", task: "x", intervalMinutes: "soon" },
  ]));
  const jobs = loadJobs();
  assert.equal(jobs.length, 1, "only the well-shaped job survives");
});

test("due logic: never-ran is due, fresh is not, stale is", () => {
  const now = Date.now();
  assert.equal(isDue(job({}), now), true, "never ran — due");
  assert.equal(isDue(job({ lastRunAt: new Date(now - 60_000).toISOString() }), now), false, "ran 1m ago on a 10m interval — not due");
  assert.equal(isDue(job({ lastRunAt: new Date(now - 11 * 60_000).toISOString() }), now), true, "ran 11m ago — due");
  assert.equal(isDue(job({ enabled: false }), now), false, "disabled is never due");
});

test("THE EVIDENCE LAW: a fired job leaves its full result as a file", async () => {
  saveJobs([job({ id: "evidence-job" })]);
  const result = await tick(async (j) => ({ reply: "did the thing", steps: 2 }));
  assert.deepEqual(result.fired, ["evidence-job"]);
  const runs = listRuns("evidence-job");
  assert.equal(runs.length, 1, "one evidence file");
  const evidence = JSON.parse(readFileSync(join(HOME, "cron-runs", "evidence-job", runs[0]), "utf8"));
  assert.equal(evidence.result.reply, "did the thing", "the full result is on disk");
  assert.equal(evidence.task, "do the thing");
});

test("lastRunAt persists into the jobs file — the file is the state", async () => {
  saveJobs([job({ id: "persist-job" })]);
  await tick(async () => ({ ok: true }));
  const reloaded = loadJobs().find((j) => j.id === "persist-job");
  assert.ok(reloaded?.lastRunAt, "lastRunAt survived the reload");
  // and so it is no longer due
  assert.equal(dueJobs().some((j) => j.id === "persist-job"), false);
});

test("executor failure is evidence too — errors record honestly, never silently", async () => {
  saveJobs([job({ id: "doomed-job" })]);
  const result = await tick(async () => {
    throw new Error("the model endpoint died");
  });
  assert.deepEqual(result.fired, [], "nothing fired successfully");
  assert.equal(result.errors.length, 1);
  const runs = listRuns("doomed-job");
  const evidence = JSON.parse(readFileSync(join(HOME, "cron-runs", "doomed-job", runs[0]), "utf8"));
  assert.match(evidence.result.error, /model endpoint died/, "the failure is witnessed on disk");
});

test("a full loop through the mock model: cron fires real agent work", async (t) => {
  const { createServer } = await import("node:http");
  const { runLoop } = await import("../src/kernel/loop.ts");
  const mock = createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: { role: "assistant", content: "autonomous work complete" } }));
  });
  await new Promise<void>((r) => mock.listen(0, "127.0.0.1", r));
  const port = (mock.address() as { port: number }).port;
  t.after(() => mock.close());

  saveJobs([job({ id: "loop-job" })]);
  const result = await tick(async (j) =>
    runLoop(j.task, [], {
      mainModel: { provider: "ollama", model: "mock", endpoint: `http://127.0.0.1:${port}` },
      systemPrompt: "test",
      tier: "ask",
      projectRoot: "/tmp",
      requestApproval: async () => false,
    }),
  );
  assert.deepEqual(result.fired, ["loop-job"]);
  const runs = listRuns("loop-job");
  const evidence = JSON.parse(readFileSync(join(HOME, "cron-runs", "loop-job", runs[0]), "utf8"));
  assert.equal(evidence.result.reply, "autonomous work complete", "the loop's real reply is witnessed");
});


test("the composition: cron expressions fire through the extracted algebra", () => {
  // 2026-12-18 is a friday — 14:30 UTC
  const matchMs = new Date("2026-12-18T14:30:30Z").getTime();
  const j = job({ cronExpr: "30 14 * * *", cronTimezone: "UTC", intervalMinutes: 999999 });
  assert.equal(isDue(j, matchMs), true, "the expression governs when cronExpr is present, not the interval");
  assert.equal(isDue(j, matchMs + 60_000), false, "one minute later the expression no longer matches");
  assert.equal(isDue(job({ cronExpr: "30 14 * * 5", cronTimezone: "UTC" }), matchMs), true, "friday matches the dow field");
  assert.equal(isDue(job({ cronExpr: "30 14 * * 1", cronTimezone: "UTC" }), matchMs), false, "monday does not — the algebra decides, not the scheduler");
});

test("the composition: a cron job never double-fires within its minute", () => {
  const matchMs = new Date("2026-12-18T14:30:30Z").getTime();
  const j = job({ cronExpr: "30 14 * * *", cronTimezone: "UTC" });
  j.lastRunAt = new Date(matchMs - 10_000).toISOString();
  assert.equal(isDue(j, matchMs), false, "fired ten seconds ago — same minute, no refire");
  const nextExpr = job({ cronExpr: "31 14 * * *", cronTimezone: "UTC" });
  nextExpr.lastRunAt = new Date(matchMs - 10_000).toISOString();
  assert.equal(isDue(nextExpr, matchMs + 60_000), true, "the next minute fires fresh");
});

test("the composition: invalid expressions refuse at validation, never fire", () => {
  assert.equal(validateCronExpr("bogus").ok, false, "garbage refuses");
  assert.equal(validateCronExpr("0 9 * * 1-5").ok, true, "weekday mornings validate");
  assert.ok(validateCronExpr("bogus").error, "the refusal carries the algebra's own reason");
  const matchMs = new Date("2026-12-18T14:30:30Z").getTime();
  assert.equal(isDue(job({ cronExpr: "not a cron at all", cronTimezone: "UTC" }), matchMs), false, "an unparseable expression never fires — fail closed");
});

test("the composition: the dom/dow or-semantics law holds in the scheduler", () => {
  // the 18th is friday — dom 18 matches, dow 5 (friday) matches. the subtle case:
  // dom 19 (wrong) but dow 5 (right) — classic cron says EITHER restricted match suffices
  const matchMs = new Date("2026-12-18T14:30:30Z").getTime();
  assert.equal(isDue(job({ cronExpr: "30 14 19 * 5", cronTimezone: "UTC" }), matchMs), true, "dow alone suffices when both are restricted — the or-semantics law");
  assert.equal(isDue(job({ cronExpr: "30 14 19 * 1", cronTimezone: "UTC" }), matchMs), false, "neither matching means no fire");
});

test("the systemOp law — a closed vocabulary of maintenance ops, never arbitrary dispatch", async () => {
  const { SYSTEM_OPS, isSystemJob } = await import("../src/kernel/cron.ts");
  // the vocabulary is closed and small: maintenance of the floor is arithmetic,
  // not inference work — a model asked to 'please scan drift' is a doctrine violation
  assert.ok(SYSTEM_OPS.includes("dream.cycle"), "the dream is a system op");
  assert.ok(SYSTEM_OPS.includes("drift.scan"), "drift scanning is a system op");
  assert.ok(SYSTEM_OPS.includes("goals.monitor"), "goal monitoring is a system op");
  assert.ok(SYSTEM_OPS.includes("crystal.balance"), "the balance sheet is a system op");
  // the whitelist is finite — it cannot grow by accident
  assert.ok(SYSTEM_OPS.length <= 8, "the vocabulary stays closed and small");
  // recognition is exact: inference jobs never accidentally become system jobs
  assert.equal(isSystemJob(job({ systemOp: "drift.scan" })), true);
  assert.equal(isSystemJob(job({})), false, "a plain job is inference work as before");
  assert.equal(isSystemJob(job({ systemOp: "shell.exec --evil" as any })), false, "an op outside the vocabulary is not a system job — the membrane fails closed");
});
