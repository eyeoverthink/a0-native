// fit route integration laws — entity nature must be composable through the
// person-facing API, dry-run scoring must be visible, and correction must teach.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-fit-routes-home-"));

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createDaemon } from "../src/server.ts";
import { seedCapabilities } from "../src/kernel/capabilities.ts";

let daemon: Server;
let port: number;

const api = async (path: string, method = "GET", body?: unknown) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

before(async () => {
  seedCapabilities();
  daemon = createDaemon();
  await new Promise<void>((resolve) => {
    daemon.listen(0, "127.0.0.1", () => resolve());
  });
  port = (daemon.address() as AddressInfo).port;
});

after(() => {
  daemon.close();
});

test("ENTITY COMPOSITION THROUGH THE API CARRIES NATURE — covers and avoids persist", async () => {
  const r = await api("/factory/entities", "POST", {
    name: "route-memo-clerk",
    role: "worker",
    roster: ["cap.fs-write"],
    covers: [" memo ", "MEMO"],
    avoids: [" typescript "],
  });
  assert.equal(r.status, 200, `composition accepted: ${JSON.stringify(r.body).slice(0, 160)}`);
  assert.deepEqual(r.body.entity.covers, ["memo"], "the declared routing nature is not dropped at the boundary");
  assert.deepEqual(r.body.entity.avoids, ["typescript"]);

  const org = await api("/factory/entities");
  const entity = org.body.entities.find((e: any) => e.name === "route-memo-clerk");
  assert.ok(entity, "the org answers from data");
  assert.deepEqual(entity.covers, ["memo"], "the org map shows what the entity covers");
});

test("DRY-RUN FIT IS VISIBLE WITHOUT COMMITMENT — the pick explains itself", async () => {
  const r = await api("/factory/fit", "POST", { text: "write the weekly memo for the board", taskClass: "memo-writing" });
  assert.equal(r.status, 200);
  assert.equal(r.body.entity, "route-memo-clerk", "the memo shape routes to the memo specialist");
  assert.equal(r.body.basis, "fit");
  assert.ok(r.body.reasons.some((reason: string) => reason.includes("covers 'memo'")), "the basis is in the open");
});

test("THE PERSON'S CORRECTION TEACHES THROUGH THE API — forward-only", async () => {
  const bad = await api("/factory/fit-correct", "POST", { text: "write the memo", entity: "nobody" });
  assert.equal(bad.status, 409, "a correction pointing nowhere refuses honestly");
  const good = await api("/factory/fit-correct", "POST", { text: "write the quarterly memo packet", entity: "route-memo-clerk" });
  assert.equal(good.status, 200);
  assert.equal(good.body.learned, true);
});
