// performance market law tests — wilson honesty, report-only, no fake numbers
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-market-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { wilson, performanceReport, MIN_N } from "../src/kernel/market.ts";
import { createTask, claimTask, submitReview, addCheck, runCheck, evaluateVerification, promoteIfReady, factoryDb } from "../src/kernel/factory.ts";

test("wilson: n=0 is no interval — never a fake number", () => {
  assert.equal(wilson(0, 0), null, "no observations, no interval, no pretending");
});

test("wilson: known reference values (z=1.96) — matching kwant's own test battery", () => {
  const close = (a: number, b: number) => Math.abs(a - b) < 0.001;
  const [lo1, hi1] = wilson(9, 12)!;
  assert.ok(close(lo1, 0.4677) && close(hi1, 0.9111), `9/12: ${lo1} ${hi1}`);
  const [lo2, hi2] = wilson(0, 10)!;
  assert.ok(close(lo2, 0.0) && close(hi2, 0.2775), `0/10: ${lo2} ${hi2}`);
  const [lo3, hi3] = wilson(10, 10)!;
  assert.ok(close(lo3, 0.7225) && close(hi3, 1.0), `10/10: ${lo3} ${hi3}`);
  const [lo4, hi4] = wilson(1, 2)!;
  assert.ok(close(lo4, 0.0945) && close(hi4, 0.9055), `1/2: ${lo4} ${hi4}`);
});

test("wilson: small samples tell the truth about themselves — 3/3 is wide, 30/30 is tight", () => {
  const small = wilson(3, 3)!;
  const large = wilson(30, 30)!;
  const smallWidth = small[1] - small[0];
  const largeWidth = large[1] - large[0];
  assert.ok(smallWidth > 0.4, `3/3 interval is honestly wide: ${smallWidth.toFixed(2)}`);
  assert.ok(largeWidth < 0.15, `30/30 interval is tight with evidence: ${largeWidth.toFixed(2)}`);
});

test("the report groups by worker × class, re-derived fresh, flags low confidence", () => {
  const WORK = mkdtempSync(join(tmpdir(), "a0-market-work-"));
  // two verified tasks for worker-alpha in welding
  for (let i = 0; i < 2; i++) {
    writeFileSync(join(WORK, `m-${i}.out`), "x");
    const t = createTask({ title: `market weld ${i}`, acceptance: "done", createdBy: "person", taskClass: "welding" });
    addCheck(t.id, { kind: "file_exists", spec: { path: `m-${i}.out` }, requestedBy: "person" });
    promoteIfReady(t.id);
    claimTask(t.id, "worker-alpha");
    submitReview(t.id, "worker-alpha");
    const check = factoryDb().prepare("SELECT id FROM outcome_checks WHERE task_id = ?").get(t.id) as any;
    runCheck(check.id, WORK);
    evaluateVerification(t.id);
  }
  const report = performanceReport();
  assert.equal(report.reportOnly, true, "the report declares what it is");
  assert.match(report.disclaimer, /nothing routes/i, "the disclaimer is on every read");
  const row = report.rows.find((r) => r.worker === "worker-alpha" && r.taskClass === "welding");
  assert.ok(row, "the row exists");
  assert.equal(row!.verified, 2);
  assert.equal(row!.lowConfidence, true, "2 observations is below MIN_N — flagged, not hidden");
  assert.ok(row!.wilsonLo! < row!.verifiedRate, "interval brackets the rate");
});

test("the market is a mirror, not a manager: no routing primitives exist", async () => {
  // structural proof: the module exports no function that assigns, ranks-for-
  // assignment, or recommends a worker for a task. if it did, this import
  // surface would show it.
  const market = await import("../src/kernel/market.ts");
  const exports = Object.keys(market);
  assert.deepEqual(exports.sort(), ["MIN_N", "performanceReport", "wilson"].sort(), "exactly two functions — observation and math. nothing else can exist");
});
