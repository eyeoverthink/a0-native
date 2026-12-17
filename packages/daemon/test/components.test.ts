// component law tests — the L2 contract: typed units, sockets checked at
// compose time, execution-verified registration, confinement, evidence.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-comp-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  registerComponent,
  getComponent,
  validateChain,
  executeChain,
  registerWorkflow,
  runWorkflow,
  listComponentRuns,
  seedComponents,
  validateComponentManifest,
} from "../src/kernel/components.ts";
import { factoryDb } from "../src/kernel/factory.ts";

const WORK = mkdtempSync(join(tmpdir(), "a0-comp-work-"));
seedComponents();

test("THE CLOSED ENUM: unknown operations are refused — components never launder code", () => {
  assert.throws(() => {
    validateComponentManifest({ schema: "factory.component/1", input: "string", output: "string", operation: "eval-javascript" });
  }, /unknown component operation/, "eval is not a component operation — the enum is closed");
  assert.throws(() => {
    validateComponentManifest({ schema: "factory.component/1", input: "string", output: "string", operation: "shell" });
  }, /unknown component operation/, "shell is not a component operation — the gate cannot be bypassed through composition");
});

test("SOCKETS TYPE-CHECK AT COMPOSE TIME — mismatch refuses before execution", () => {
  // number.double expects number input; text.uppercase produces string
  assert.throws(() => {
    validateChain([{ use: "text.uppercase" }, { use: "number.double" }]);
  }, /socket mismatch at step 2.*string cannot feed number/, "refused at compose time — never mid-run");
  // a valid chain composes cleanly
  const typed = validateChain([{ use: "text.trim" }, { use: "text.uppercase" }]);
  assert.equal(typed.inputType, "string");
  assert.equal(typed.outputType, "string");
});

test("execution: chained transforms are deterministic and traced", () => {
  const result = executeChain([{ use: "text.trim" }, { use: "text.uppercase" }], "  hello  ");
  assert.equal(result.output, "HELLO");
  assert.equal(result.trace.length, 2, "every step traced");
  assert.ok(result.trace[0].hash, "traces carry the component hash — evidence");
});

test("EXECUTION-VERIFIED REGISTRATION: a workflow proves itself before it persists", () => {
  const wf = registerWorkflow({
    name: "shout-maker",
    chain: [{ use: "text.trim" }, { use: "text.uppercase" }],
    sampleInput: "  prove me  ",
    createdBy: "person",
  });
  assert.ok(wf.id);
  const stored = factoryDb().prepare("SELECT proof FROM workflows WHERE id = ?").get(wf.id) as any;
  const proof = JSON.parse(stored.proof);
  assert.equal(proof.output, "PROVE ME", "the proof output is stored with the registration");
  // and a workflow whose chain CANNOT run refuses registration entirely
  registerComponent("badparse", { schema: "factory.component/1", input: "string", output: "number", operation: "parse-number" });
  assert.throws(() => {
    registerWorkflow({
      name: "broken-flow",
      chain: [{ use: "badparse" }],
      sampleInput: "this is not a number",
      createdBy: "person",
    });
  }, /does not parse/, "unprovable composition is refused, not registered");
  const count = (factoryDb().prepare("SELECT COUNT(*) c FROM workflows WHERE name = 'broken-flow'").get() as any).c;
  assert.equal(count, 0, "nothing persisted — refusal means refusal");
});

test("TAMPERED REGISTRY: a modified manifest does not execute", () => {
  registerComponent("tamper-target", { schema: "factory.component/1", input: "string", output: "string", operation: "uppercase" });
  // the attacker rewrites the stored manifest directly in the database
  const evil = JSON.stringify({ schema: "factory.component/1", input: "string", output: "string", operation: "lowercase" });
  factoryDb().prepare("UPDATE components SET manifest = ? WHERE name = 'tamper-target'").run(evil);
  assert.throws(() => {
    getComponent("tamper-target");
  }, /failed registry verification/, "the hash catches the tampering — refused, not executed");
});

test("CONFINEMENT: file operations cannot escape the workspace", () => {
  assert.throws(() => {
    validateComponentManifest({ schema: "factory.component/1", input: "string", output: "object", operation: "write-file", parameter: "C:/Windows/system32/evil.dll" });
  }, /confinement|relative/, "absolute paths refused in definitions");
  assert.throws(() => {
    validateComponentManifest({ schema: "factory.component/1", input: "string", output: "object", operation: "write-file", parameter: "../../escape.txt" });
  }, /confinement|traversal/, "parent traversal refused in definitions");
  // runtime confinement too: input-driven paths
  registerComponent("reader", { schema: "factory.component/1", input: "string", output: "string", operation: "read-file" });
  assert.throws(() => {
    executeChain([{ use: "reader" }], "../../../etc/passwd", WORK);
  }, /confinement/, "runtime escapes refused");
});

test("write-file executes for real inside the workspace — and the evidence is inspectable", () => {
  const result = executeChain([{ use: "file.write-output" }], "component output", WORK);
  assert.ok(existsSync(join(WORK, "output.txt")), "the file really exists");
  assert.equal(readFileSync(join(WORK, "output.txt"), "utf8"), "component output");
  assert.equal((result.output as any).written, "output.txt");
});

test("workflow runs are append-only evidence — triggers enforce", () => {
  const result = runWorkflow("shout-maker", "  evidence  ", "worker-1");
  assert.equal(result.output, "EVIDENCE");
  const runs = listComponentRuns(result.workflowId);
  assert.equal(runs.length, 1, "the run is ledgered");
  assert.throws(() => {
    factoryDb().prepare("DELETE FROM component_runs WHERE workflow_id = ?").run(result.workflowId);
  }, /append-only/, "execution evidence cannot be erased");
  assert.throws(() => {
    factoryDb().prepare("UPDATE component_runs SET output_hash = 'forged' WHERE workflow_id = ?").run(result.workflowId);
  }, /append-only/, "execution evidence cannot be rewritten");
});

test("secrets never enter component or workflow definitions", () => {
  assert.throws(() => {
    registerComponent("leaky", { schema: "factory.component/1", input: "string", output: "string", operation: "concat", parameter: "api_key: sk-12345678abcd" });
  }, /secret/, "secrets in definitions refused");
  assert.throws(() => {
    registerWorkflow({
      name: "leaky-flow",
      chain: [{ use: "text.identity" }],
      sampleInput: "password: hunter2hunter2",
      createdBy: "person",
    });
  }, /secret/, "secrets in samples refused");
});

test("input type mismatch refuses at the chain boundary", () => {
  assert.throws(() => {
    executeChain([{ use: "text.uppercase" }], 42);
  }, /workflow input type mismatch/, "the chain's input contract is enforced");
});

test("determinism: same input, same output, same hash — components are pure", () => {
  const a = executeChain([{ use: "text.trim" }, { use: "text.uppercase" }], "  same  ");
  const b = executeChain([{ use: "text.trim" }, { use: "text.uppercase" }], "  same  ");
  assert.equal(a.output, b.output);
  assert.equal(a.trace[0].hash, b.trace[0].hash, "same component, same hash — identity is content");
});


test("the cartridge compiler — bpm-locked beat arithmetic exact, unknown ids refused honestly", async () => {
  const { cartridgeCompile } = await import("../src/kernel/studiomachinery.ts");
  // 124bpm is exactly 62 beats per 30 seconds — the grid must be exact, no drift
  const r = cartridgeCompile({ cartridgeId: "neon-noir-trailer", durationSec: 30 });
  assert.equal(r.ok, true);
  assert.equal(r.beatGrid.beats.length, 62, "124bpm across 30s is exactly 62 beats");
  assert.equal(r.beatGrid.beats[0].start, 0);
  assert.equal(r.beatGrid.beats[61].end, 30, "the grid lands exactly on the duration");
  assert.equal(r.beatGrid.beats.every((b) => !b.partial), true, "exact division carries no partial");
  // odd durations carry the remainder honestly in a marked partial beat
  const odd = cartridgeCompile({ cartridgeId: "neon-noir-trailer", durationSec: 31 });
  const last = odd.beatGrid.beats[odd.beatGrid.beats.length - 1];
  assert.equal(last.partial, true, "the remainder is a marked partial beat, never silent drift");
  assert.equal(last.end, 31);
  // the cartridge's tables resolve — geometry, look, pipeline travel with the package
  assert.ok(r.geometry, "aspect geometry resolves");
  assert.ok(r.look, "the cinema look resolves");
  assert.deepEqual(r.pipeline, ["trailer-architect", "audio-master", "nle-stitcher", "director-agent"]);
  // unknown cartridges refuse with the catalog named — never a guess
  const bad = cartridgeCompile({ cartridgeId: "invented-cartridge" });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /neon-noir-trailer/, "the refusal names the real catalog");
});
