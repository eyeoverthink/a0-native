import test from "node:test";
import assert from "node:assert/strict";

test("the tool-name conversion is mechanical and mcp-safe", async () => {
  const { toolNameForComponent } = await import("../src/kernel/toolsurface.ts");
  assert.equal(toolNameForComponent("pixel.chiptune"), "fc_pixel_chiptune");
  assert.equal(toolNameForComponent("file.write-output"), "fc_file_write-output");
  assert.equal(toolNameForComponent("crypto.sha256"), "fc_crypto_sha256");
  // the mcp client constraint: letters, digits, underscore, hyphen only
  for (const name of ["pixel.chiptune", "studio.camera-brief-compile", "json.stringify"]) {
    assert.match(toolNameForComponent(name), /^fc_[A-Za-z0-9_-]+$/, `${name} converts mcp-safe`);
  }
});

test("the input schema maps the component's declared type, any is unconstrained", async () => {
  const { inputSchemaForComponent } = await import("../src/kernel/toolsurface.ts");
  assert.deepEqual((inputSchemaForComponent("string") as any).properties.input, { type: "string" });
  assert.deepEqual((inputSchemaForComponent("object") as any).properties.input, { type: "object" });
  assert.deepEqual((inputSchemaForComponent("array") as any).properties.input, { type: "array" });
  assert.deepEqual((inputSchemaForComponent("any") as any).properties.input, {}, "any carries no constraint — the component's own validation decides");
  assert.deepEqual((inputSchemaForComponent("string") as any).required, ["input"]);
});

test("collisions are named, never silently merged", async () => {
  const { generateComponentTools } = await import("../src/kernel/toolsurface.ts");
  const { tools, collisions } = generateComponentTools([
    { name: "a.b", input: "string" },
    { name: "a_b", input: "string" },
  ]);
  assert.equal(tools.length, 1, "the first conversion stands");
  assert.equal(collisions.length, 1, "the collision is named in the report");
  assert.match(collisions[0], /a\.b vs a_b|a_b vs a\.b/, "both names appear in the collision report");
});

test("generated tools route mechanically to the canonical component", async () => {
  const { generateComponentTools } = await import("../src/kernel/toolsurface.ts");
  const { tools } = generateComponentTools([{ name: "studio.look", input: "object", description: "d" }]);
  const route = tools[0].route({ input: { id: "neon-rain-anamorphic" } });
  assert.equal(route.method, "POST");
  assert.match(route.path, /\/factory\/components\/studio\.look\/execute|\/factory\/components\/studio%2Elook\/execute/, "the canonical name travels in the path, dotted or encoded");
  assert.deepEqual(route.body, { input: { id: "neon-rain-anamorphic" } });
});

test("proven input examples enrich descriptions — a worker never asks what shape to pass", async () => {
  const { generateComponentTools, provenSampleFromWorkflows } = await import("../src/kernel/toolsurface.ts");
  const workflows = [
    { chain: JSON.stringify([{ use: "studio.cartridge-compile" }, "json.stringify"]), sample_input: JSON.stringify({ cartridgeId: "neon-noir-trailer", durationSec: 30 }) },
    { chain: JSON.stringify(["film.parse", "film.direct"]), sample_input: JSON.stringify({ script: "a scene" }) },
  ];
  // derivation is mechanical: both chain shapes resolve, first step only
  assert.deepEqual(provenSampleFromWorkflows("studio.cartridge-compile", workflows), { cartridgeId: "neon-noir-trailer", durationSec: 30 });
  assert.deepEqual(provenSampleFromWorkflows("film.parse", workflows), { script: "a scene" });
  // a component no workflow leads with carries no example — honest absence
  assert.equal(provenSampleFromWorkflows("json.stringify", workflows), null);
  // corrupt rows deny one example, never the lookup
  assert.equal(provenSampleFromWorkflows("studio.cartridge-compile", [{ chain: "not json", sample_input: "{}" }, ...workflows]) !== null, true);
  // the example lands in the generated description
  const { tools } = generateComponentTools([{ name: "studio.cartridge-compile", input: "object", description: "compiles" }], workflows);
  assert.match(tools[0].description, /proven input example: \{"cartridgeId":"neon-noir-trailer"/, "the execution-proven shape is in the worker's face");
  // without workflows the description stands bare — enrichment is never a gate
  const bare = generateComponentTools([{ name: "studio.cartridge-compile", input: "object", description: "compiles" }]);
  assert.ok(!bare.tools[0].description.includes("proven input example"));
});

test("CONTRACT-CARRIED SHAPES: work naming a lattice operation surfaces its exact invocation", async () => {
  const { latticeHintsForWork } = await import("../src/kernel/toolsurface.ts");
  const components = [
    { name: "studio.cartridge-compile", input: "object", description: "compile a cartridge production package: spec, geometry, look, beat grid" },
    { name: "crypto.sha256", input: "string", description: "hash a string" },
  ];
  const workflows = [
    { chain: JSON.stringify(["studio.cartridge-compile", "json.stringify"]), sample_input: JSON.stringify({ cartridgeId: "neon-noir-trailer", durationSec: 30 }) },
  ];
  const hints = latticeHintsForWork("compile the viral-shorts beat grid with the lattice compiler", components, workflows);
  assert.ok(hints.length >= 1, "the cartridge task surfaces at least one hint");
  assert.equal(hints[0].tool, "fc_studio_cartridge-compile", "the exact tool name rides the contract");
  assert.ok(JSON.stringify(hints[0].example).includes("neon-noir-trailer"), "the execution-proven input shape rides with it");
});

test("CONTRACT-CARRIED SHAPES: generic work surfaces NOTHING — no noise in the prompt", async () => {
  const { latticeHintsForWork } = await import("../src/kernel/toolsurface.ts");
  const components = [
    { name: "studio.cartridge-compile", input: "object", description: "compile a cartridge production package" },
    { name: "crypto.sha256", input: "string", description: "hash a string" },
  ];
  const hints = latticeHintsForWork("write status.txt containing the word operational", components, []);
  assert.equal(hints.length, 0, "a file task has no lattice surface — silence is honest");
});

test("CONTRACT-CARRIED SHAPES: name overlap is required — description-only matches stay silent", async () => {
  const { latticeHintsForWork } = await import("../src/kernel/toolsurface.ts");
  const components = [
    { name: "zz.nothing-shared", input: "object", description: "compile the beat grid cartridge lattice viral shorts" },
  ];
  // every description word matches the work, but the NAME shares nothing —
  // description is prose, name is identity; weak evidence never injects
  const hints = latticeHintsForWork("compile the viral-shorts beat grid with the lattice compiler", components, []);
  assert.equal(hints.length, 0, "prose overlap alone is not evidence");
});

test("CONTRACT-CARRIED SHAPES: the block is bounded and self-describing", async () => {
  const { latticeHintsForWork, formatLatticeHints } = await import("../src/kernel/toolsurface.ts");
  const components = [
    { name: "studio.cartridge-compile", input: "object", description: "compile a cartridge production package" },
  ];
  const workflows = [
    { chain: JSON.stringify(["studio.cartridge-compile"]), sample_input: JSON.stringify({ cartridgeId: "x", durationSec: 30 }) },
  ];
  const hints = latticeHintsForWork("compile the cartridge", components, workflows);
  const block = formatLatticeHints(hints);
  assert.ok(block.length < 2000, "the block is bounded — prompts are finite");
  assert.match(block, /fc_studio_cartridge-compile/, "the invocation is in the block");
  assert.match(block, /already in your hands|use it directly/i, "the block teaches the doctrine, briefly");
});
