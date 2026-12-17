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

// the truest usage documentation in existence: the sample input of an
// execution-proven workflow whose chain begins with the component. pure —
// rows in, example out; the db shape is the caller's concern.
export function provenSampleFromWorkflows(name: string, workflows: { chain?: string; sample_input?: string }[]): unknown | null {
  for (const row of workflows || []) {
    try {
      const chain = JSON.parse(row.chain || "[]");
      const first = chain?.[0];
      const firstName = typeof first === "string" ? first : (first?.use || first?.component);
      if (firstName === name) {
        const sample = JSON.parse(row.sample_input || "null");
        if (sample !== null && sample !== undefined) return sample;
      }
    } catch { /* a corrupt workflow row denies one example, never the lookup */ }
  }
  return null;
}

export function generateComponentTools(components: { name: string; input?: string; description?: string }[], workflows: { chain?: string; sample_input?: string }[] = []): { tools: any[]; collisions: string[] } {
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
      description: (() => {
        const sample = provenSampleFromWorkflows(canonical, workflows);
        const example = sample !== null && sample !== undefined ? ` — proven input example: ${JSON.stringify(sample)}` : "";
        return `[component] ${c.description || canonical}${example}`;
      })(),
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


// ———————————————————————— contract-carried invocation shapes ————————————————————————
// earned in the lattice-hands experiment 2026-12-17: the worker held the tool,
// was told the tool, was told the parameters — and forgot, because inference
// rounds are long and small-model memory is not storage. the structural fix:
// the answer rides in the prompt itself, re-read every round. relevance is
// the same token-overlap arithmetic as skill selection — no inference decides
// what the contract carries.

export interface LatticeHint {
  tool: string;
  component: string;
  description: string;
  example: unknown | null;
  score: number;
}

function tokensOf(text: string): Set<string> {
  return new Set(String(text || "").toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 3));
}

export function latticeHintsForWork(
  workText: string,
  components: { name: string; input?: string; description?: string }[],
  workflows: { chain?: string; sample_input?: string }[] = [],
  limit = 3,
): LatticeHint[] {
  const work = tokensOf(workText);
  if (!work.size) return [];
  // rarity is the evidence — earned in the first live probe: "compile" and
  // "write" live in dozens of component names and carrying them as proof is
  // noise injection. inverse document frequency across the inventory, the
  // same arithmetic search engines settled decades ago: a token few
  // components share is strong evidence, a token everyone shares is none.
  const df = new Map<string, number>();
  const perComponent: { c: (typeof components)[number]; nameTok: Set<string>; descTok: Set<string> }[] = [];
  for (const c of components) {
    const nameTok = tokensOf(String(c.name).replace(/[._-]+/g, " "));
    const descTok = tokensOf(String(c.description || "").slice(0, 200));
    perComponent.push({ c, nameTok, descTok });
    for (const tok of new Set([...nameTok, ...descTok])) df.set(tok, (df.get(tok) || 0) + 1);
  }
  const n = components.length || 1;
  const weight = (tok: string) => Math.log((n + 1) / ((df.get(tok) || 0) + 1)) + 1;
  const hints: LatticeHint[] = [];
  for (const { c, nameTok, descTok } of perComponent) {
    let score = 0;
    let nameScore = 0;
    const overlapping = new Set<string>();
    for (const tok of nameTok) {
      if (work.has(tok)) { const w = weight(tok) * 3; score += w; nameScore += w; overlapping.add(tok); }
    }
    for (const tok of descTok) {
      if (work.has(tok) && !nameTok.has(tok)) { score += weight(tok); overlapping.add(tok); }
    }
    // the qualification law: name overlap is REQUIRED — prose alone never
    // injects — and ONE token is a coincidence while TWO is a direction.
    // earned in calibration: 'write status.txt' overlaps file.write-output
    // on exactly one mid-rarity verb and that hint is noise — the worker
    // writes files with fs.write as floor doctrine. genuine lattice work
    // converges on multiple tokens: the viral-shorts task hits compile AND
    // beat AND grid; the cinema task converging AND cinema AND compile.
    if (nameScore === 0) continue;
    if (overlapping.size < 2) continue;
    // the execution-proven law — the strongest honesty available: a hint
    // exists to teach an INVOCATION, and the only invocation shapes that
    // exist are execution-proven samples. a component no workflow chain
    // leads with carries no example, so there is nothing to teach — and
    // commodity mechanics (file writes, stringification) never lead chains.
    // this single law filters the noise floor structurally: substance
    // components lead their lines; utilities serve inside them
    const example = provenSampleFromWorkflows(c.name, workflows);
    if (example === null || example === undefined) continue;
    hints.push({
      tool: toolNameForComponent(c.name),
      component: c.name,
      description: String(c.description || "").slice(0, 160),
      example,
      score,
    });
  }
  return hints.sort((a, b) => b.score - a.score).slice(0, limit);
}

// the prompt block: bounded, self-describing, doctrine in one line. the
// worker reading this never has to remember anything — the invocation is
// HERE, in the text re-read every round.
export function formatLatticeHints(hints: LatticeHint[], cap = 1800): string {
  if (!hints.length) return "";
  let block = "\nLATTICE INVOCATIONS THIS CONTRACT CALLS FOR — these tools are already in your hands (fc_*); call them directly with the shapes shown. do not ask whether they exist — they are listed here because they exist, and their examples are execution-proven:";
  for (const h of hints) {
    let entry = `\n\n${h.tool} — ${h.description}`;
    if (h.example !== null && h.example !== undefined) {
      entry += `\n  invoke with input shaped like: ${JSON.stringify(h.example)}`;
    }
    if (block.length + entry.length > cap) break;
    block += entry;
  }
  return block;
}
