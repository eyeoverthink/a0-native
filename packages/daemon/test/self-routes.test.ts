// /factory/self laws — the factory describes itself machine-readably, derived
// live from the floor's own tables. a description that can go stale is a
// description that can lie — so every field must be the truth at request time.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-self-home-"));

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createDaemon } from "../src/server.ts";
import { seedCapabilities } from "../src/kernel/capabilities.ts";
import { composeEntity } from "../src/kernel/entities.ts";

let daemon: Server;
let port: number;

const api = async (path: string) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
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

test("the factory describes itself — format declared, sections present, live-derived", async () => {
  const r = await api("/factory/self");
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.format, "a0-self/1", "the format version is declared — consumers pin honestly");
  assert.ok(Array.isArray(r.body.workforce), "the workforce enumerates");
  assert.ok(Array.isArray(r.body.capabilities), "the composable inventory enumerates");
  assert.ok(Array.isArray(r.body.lattice), "the deterministic lattice enumerates");
  assert.ok(Array.isArray(r.body.fleet), "the foreign powers enumerate");
  assert.ok(r.body.chain && typeof r.body.chain.sealedCount === "number", "permanence state rides the description");
  assert.ok(r.body.capabilities.length >= 20, "the seeded registry answers");
});

test("the description is LIVE — composition changes it immediately, never a stale catalog", async () => {
  const before1 = await api("/factory/self");
  const count = before1.body.workforce.length;
  composeEntity({ name: "self-described-probe", role: "worker", roster: ["cap.cite"], createdBy: "person" });
  const after1 = await api("/factory/self");
  assert.equal(after1.body.workforce.length, count + 1, "the new entity appears in the very next description — truth at request time");
  const probe = after1.body.workforce.find((w: any) => w.name === "self-described-probe");
  assert.ok(probe, "named in the workforce");
  assert.ok(probe.tools.includes("fs.write"), "the working conditions ride the description — consumers see the whole power");
  assert.ok(probe.tools.includes("task.ask"), "floor speech visible");
});

test("hand-maintained fields CANNOT exist — everything derives or is absent", async () => {
  const r = await api("/factory/self");
  // the honesty test: no field in the payload is a static string written by
  // a maintainer. spot-check the ones that must be derived
  for (const w of r.body.workforce) {
    assert.ok(Array.isArray(w.roster), "rosters are data");
    assert.ok(Array.isArray(w.tools), "tools are derived, never declared");
  }
  assert.deepEqual(r.body.floorSpeech.sort(), ["task.ask", "task.attach_evidence", "task.handback", "task.list", "task.request_check"], "floor speech is the one honest constant — the definition of being a worker");
});
