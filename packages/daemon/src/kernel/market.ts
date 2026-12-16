// market.ts — the performance market, report-only. workers are observed by
// class with Wilson-interval honesty about small samples. the laws
// (kwant §17, absorbed):
//
// 1. NOTHING ROUTES ON IT. assignment stays the lead's judgment and the
//    person's decision. the market is a mirror, not a manager — the moment
//    numbers route work, workers optimize for numbers instead of truth
// 2. bots cannot read it. it exists for the person's oversight only
// 3. Wilson score intervals, not bare rates: 3/3 is not the same as 30/30,
//    and the interval says so honestly. n=0 is no interval at all, never
//    a fake number
// 4. low_confidence below MIN_N — small samples are flagged, not hidden
// 5. re-derived fresh from the floor on every read — never stored as
//    editable truth, consistent with the scorecard doctrine

import { listTasks } from "./factory.ts";

export const MIN_N = 5;

// Wilson score interval (z = 1.96) of k successes in n; null when n is 0.
export function wilson(k: number, n: number): [number, number] | null {
  if (n === 0) return null;
  const z = 1.96;
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const margin = (z / denom) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

export interface MarketRow {
  worker: string;
  taskClass: string;
  settled: number;
  verified: number;
  failed: number;
  verifiedRate: number;
  wilsonLo: number | null;
  wilsonHi: number | null;
  lowConfidence: boolean;
}

export interface MarketReport {
  rows: MarketRow[];
  reportOnly: true;
  disclaimer: string;
  generatedAt: string;
}

// the report: grouped by worker × class, honest about sample sizes
export function performanceReport(): MarketReport {
  const tasks = listTasks({ limit: 1000 }).filter((t) => t.owner && ["verified", "failed"].includes(t.state));
  const groups = new Map<string, { verified: number; failed: number }>();
  for (const t of tasks) {
    const key = `${t.owner}::${t.task_class}`;
    if (!groups.has(key)) groups.set(key, { verified: 0, failed: 0 });
    const g = groups.get(key)!;
    if (t.state === "verified") g.verified++;
    else g.failed++;
  }
  const rows: MarketRow[] = [];
  for (const [key, g] of groups) {
    const [worker, taskClass] = key.split("::");
    const settled = g.verified + g.failed;
    const interval = wilson(g.verified, settled);
    rows.push({
      worker,
      taskClass,
      settled,
      verified: g.verified,
      failed: g.failed,
      verifiedRate: settled ? g.verified / settled : 0,
      wilsonLo: interval ? Math.round(interval[0] * 1000) / 1000 : null,
      wilsonHi: interval ? Math.round(interval[1] * 1000) / 1000 : null,
      lowConfidence: settled < MIN_N,
    });
  }
  // most-evidenced first — but ordering is presentation, never ranking-as-truth
  rows.sort((a, b) => b.settled - a.settled);
  return {
    rows,
    reportOnly: true,
    disclaimer:
      "observations for the person's oversight. nothing routes on these numbers; assignment stays judgment. " +
      "intervals are Wilson z=1.96 — wide intervals are small samples telling the truth about themselves.",
    generatedAt: new Date().toISOString(),
  };
}
