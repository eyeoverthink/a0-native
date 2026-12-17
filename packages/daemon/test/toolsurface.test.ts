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
