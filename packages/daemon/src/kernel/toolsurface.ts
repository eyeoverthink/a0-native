// toolsurface.ts — the pure conversion machinery of the component tool
// surface: how lattice components become mcp tools, mechanically. separated
// from the adapter because purity must import without side effects — the
// adapter's stdin protocol loop is exactly that. the laws live here so the
// tests can pin them with no server at all.

// mcp clients constrain tool names to [A-Za-z0-9_-]. the canonical names carry
// lineage dots — the conversion is mechanical, and collisions (a.b vs a_b)
// are detected by the generator, never silently merged
export function toolNameForComponent(componentName: string): string {
  return "fc_" + componentName.replace(/[^A-Za-z0-9_-]+/g, "_");
}

export function inputSchemaForComponent(inputType: string): object {
  const inputSchema: Record<string, object> = {
    string: { type: "string" },
    number: { type: "number" },
    object: { type: "object" },
    array: { type: "array" },
    boolean: { type: "boolean" },
  };
  return {
    type: "object",
    properties: {
      input: inputSchema[inputType] || {},
    },
    required: ["input"],
  };
}

export function generateComponentTools(components: { name: string; input?: string; description?: string }[]): { tools: any[]; collisions: string[] } {
  const seen = new Map<string, string>();
  const collisions: string[] = [];
  const tools: any[] = [];
  for (const c of components) {
    const toolName = toolNameForComponent(c.name);
    if (seen.has(toolName)) {
      collisions.push(`${toolName}: ${seen.get(toolName)} vs ${c.name}`);
      continue; // the collision is named in the generator's report — never a silent merge
    }
    seen.set(toolName, c.name);
    const canonical = c.name;
    tools.push({
      name: toolName,
      description: `[component] ${c.description || canonical}`,
      inputSchema: inputSchemaForComponent(String(c.input || "any")),
      annotations: { readOnlyHint: true, destructiveHint: false, title: `Execute ${canonical}` },
      route: (input: any) => ({
        path: `/factory/components/${encodeURIComponent(canonical)}/execute`,
        method: "POST",
        body: { input: input.input ?? null },
      }),
    });
  }
  return { tools, collisions };
}
