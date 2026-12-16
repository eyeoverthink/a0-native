// the inventory law tests — the tool surface is shaped so that epistemic
// authority is UNREACHABLE by agents. not policy: structure. the inventory
// is the enumeration of everything a bot can do; what is not in it cannot
// be done, no matter what the model says.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-inv-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { tools } from "../src/kernel/tools.ts";

const names = tools.map((t) => t.name);

test("THE INVENTORY LAW: no tool grants epistemic authority — the forbidden surface is absent", () => {
  const forbidden = [
    /verify/i.test.bind(/verify/i), // no task.verify — bots never verify
    /grant/i.test.bind(/grant/i), // no trust granting
    /accept/i.test.bind(/accept/i), // no fact acceptance
    /resolve/i.test.bind(/resolve/i), // no drift-flag resolution
    /approve/i.test.bind(/approve/i), // no check approval
    /lesson/i.test.bind(/lesson/i), // no lesson writing AT ALL
    /enable.*skill|skill.*enable/i.test.bind(/enable.*skill|skill.*enable/i), // no skill enabling
  ];
  for (const name of names) {
    for (const probe of forbidden) {
      assert.equal(probe(name), false, `FORBIDDEN SURFACE PRESENT: ${name} — epistemic authority must be unreachable`);
    }
  }
});

test("read tools vastly outnumber world-changing tools — the inventory is shaped for observation", () => {
  const reads = tools.filter((t) => t.effect === "read").length;
  const worldChanging = tools.filter((t) => t.effect !== "read" && !t.internal).length;
  assert.ok(reads > worldChanging * 1.5, `reads (${reads}) should vastly outnumber world-changers (${worldChanging})`);
});

test("every write tool that touches only floor state is internal — the carding doctrine is coherent", () => {
  const floorWrites = ["task.attach_evidence", "task.request_check", "fact.propose", "fact.dispute", "tier.propose", "skill.propose", "memory.remember", "component.compose"];
  for (const name of floorWrites) {
    const tool = tools.find((t) => t.name === name);
    assert.ok(tool, `${name} exists`);
    assert.equal(tool!.internal, true, `${name} is internal — floor-state writes never card, exactly as kwant's self-tool doctrine`);
  }
  // but REAL writes — files, shell — are never internal
  assert.equal(tools.find((t) => t.name === "fs.write")!.internal, undefined, "fs.write touches the world — never internal");
  assert.equal(tools.find((t) => t.name === "shell.exec")!.internal, undefined, "shell touches the world — never internal");
  // and component.run is the honest middle: confined but real file effects
  assert.equal(tools.find((t) => t.name === "component.run")!.internal, undefined, "component.run can write real files — confined, but never pretended-internal");
});

test("taint honesty: fact.propose cannot import outside contamination into clean trust", async () => {
  // the fact.propose tool declares tainted:false always — because the honest
  // contaminated channel is the loop itself annotating tainted turns. a fact
  // the bot writes through the tool is bot-trust — but NEVER born accepted:
  // the label 'proposed' means the person still decides what settles
  const tool = tools.find((t) => t.name === "fact.propose")!;
  const result = (await tool.execute({ subject: "test claim", content: "test content" })) as any;
  assert.equal(result.trust, "bot", "bot-trust — honest about origin");
  assert.equal(result.status, "proposed", "PROPOSED — never born settled, no matter the channel");
});

test("the workforce can SEE the floor but cannot move it illegitimately", async () => {
  const listTool = tools.find((t) => t.name === "task.list")!;
  const result = (await listTool.execute({})) as any;
  assert.ok(Array.isArray(result.tasks), "the board is visible — transparency is the doctrine");
  // and there is no task.claim in the inventory — claiming is the harness's
  // job through the floor's own law, not a casual tool call mid-conversation
  assert.equal(names.includes("task.claim"), false, "claiming is orchestrated, never casual");
  assert.equal(names.includes("task.create"), false, "work enters through missions and the person — bots don't mint their own work");
});

test("CWD COHERENCE: shell commands execute in the mission folder, never the daemon's directory", async () => {
  // regression law for the live-fire catch: the worker wrote integrated.txt
  // truthfully but in the daemon's cwd — the architecture betrayed an honest
  // worker. kwant doctrine: the mission folder is the execution context
  const { tools } = await import("../src/kernel/tools.ts");
  const shell = tools.find((t) => t.name === "shell.exec")!;
  const { mkdtempSync, existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const ws = mkdtempSync(join(tmpdir(), "a0-cwd-law-"));
  await shell.execute({ command: "echo x > cwd-law-probe.txt" }, { projectRoot: ws } as any);
  assert.ok(existsSync(join(ws, "cwd-law-probe.txt")), "the command's effects land in the mission folder");
  assert.ok(!existsSync("cwd-law-probe.txt"), "never in the daemon's own directory");
});
