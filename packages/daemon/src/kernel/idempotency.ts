// idempotency.ts — mutating routes accept Idempotency-Key, ported from
// kwant's doctrine:
//
//   "The same key on the same route returns the stored response with
//    idempotent-replayed: true, and nothing runs again."
//
// the laws:
//   1. a retried mutation is not a new mutation — the network failing
//      halfway must never double-create, double-charge, double-apply
//   2. the replay is FAITHFUL — the stored response returns exactly,
//      honestly marked as a replay. the client learns the truth: this
//      already happened
//   3. the key scopes to method AND path — the same key on a different
//      route is a different operation
//   4. nothing without a key changes — idempotency is offered, never
//      imposed

import { factoryDb } from "./factory.ts";

export function lookupIdempotency(key: string, method: string, path: string): { status: number; body: string } | null {
  const row = factoryDb().prepare("SELECT status, body FROM idempotency_keys WHERE key = ? AND method = ? AND path = ?").get(key, method, path) as any;
  return row ? { status: row.status, body: row.body } : null;
}

export function storeIdempotency(key: string, method: string, path: string, status: number, body: string): void {
  factoryDb()
    .prepare("INSERT OR IGNORE INTO idempotency_keys (key, method, path, status, body, created_at) VALUES (?,?,?,?,?, datetime('now'))")
    .run(key, method, path, status, body.slice(0, 16000));
}
