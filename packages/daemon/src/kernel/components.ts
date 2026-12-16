// components.ts — L2 of the factory: typed units with contracts, composed by
// sockets, verified by execution. everything in the factory is the same shape;
// this is the shape. the laws (agentic-os-proven, kwant-deepened):
//
// 1. CLOSED OPERATIONS — no eval, no arbitrary code. a component is a
//    deterministic transform from the enum or it is not a component. the
//    moment components can execute arbitrary code they become a laundering
//    surface for the shell gate
// 2. SOCKETS TYPE-CHECK AT COMPOSE TIME — a mismatched chain refuses before
//    execution, never mid-run
// 3. EXECUTION-VERIFIED REGISTRATION — a workflow proves itself on a sample
//    input before it persists. unverified composition is rumor
// 4. COMPONENTS HASH-VERIFY AT USE — a tampered registry entry does not run
// 5. SECRETS NEVER ENTER DEFINITIONS — scanned at registration, refused
// 6. EVERY RUN IS EVIDENCE — traces in the append-only floor ledger
// 7. DETERMINISTIC TASKS NEED NO MODEL — a task whose work is a component
//    chain executes without inference. the floor's outcome checks still
//    verify: the chain's say-so is not the verification
//
// honest scope: the WASM capsule graft and HDC classify operations live in
// agentic-os-v1 and are NOT ported here yet — they need their own evidence
// bundle migration. what is here is the complete contract machinery.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, normalize, dirname } from "node:path";
import { factoryDb } from "./factory.ts";
import { classifyShell } from "./shellrisk.ts";
import { execFileSync } from "node:child_process";

function db() {
  return factoryDb();
}

// ———————————————————————————— types and validation ————————————————————————————

const TYPES = new Set(["any", "string", "number", "boolean", "object", "array", "null"]);

const OPERATIONS = new Set([
  "identity",
  "uppercase",
  "lowercase",
  "trim",
  "parse-number",
  "number-add",
  "number-multiply",
  "number-divide",
  "boolean-not",
  "json-stringify",
  "json-parse",
  "template",
  "concat",
  "write-file", // see below: the ONE world-touching operation, heavily lawed
  "read-file",
  "pinned-shell", // process capability as a component: the command is pinned in
  // the manifest and hash-verified — NEVER input-interpolated. admission is
  // the shell-risk classifier: irreversible-class commands cannot pin at all
]);

export function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

export function typeCompatible(actual: string, expected: string): boolean {
  return expected === "any" || actual === expected;
}

export interface ComponentManifest {
  schema: string;
  input: string;
  output: string;
  operation: string;
  parameter?: number | string | boolean;
  description: string;
}

export function validateComponentManifest(manifest: unknown): ComponentManifest {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) throw Error("component manifest object required");
  const m = manifest as Record<string, unknown>;
  if (m.schema !== "factory.component/1") throw Error("component schema must be factory.component/1");
  if (!TYPES.has(String(m.input))) throw Error(`unknown component input type ${m.input}`);
  if (!TYPES.has(String(m.output))) throw Error(`unknown component output type ${m.output}`);
  if (!OPERATIONS.has(String(m.operation))) throw Error(`unknown component operation ${m.operation}`);
  if ("parameter" in m && typeof m.parameter !== "number" && typeof m.parameter !== "string" && typeof m.parameter !== "boolean")
    throw Error("component parameter must be a scalar");
  // world-touching operations carry extra law: their parameters are paths,
  // and paths confine. relative paths only — a component must never reach
  // outside the workspace it runs in
  if ((m.operation === "write-file" || m.operation === "read-file") && typeof m.parameter === "string") {
    if (m.parameter.match(/^([a-zA-Z]:[\\/]|[\\/]|\w+:\/\/)/)) throw Error("file operations confine: relative paths only, never absolute, never URLs");
    if (m.parameter.includes("..")) throw Error("file operations confine: no parent traversal");
  }
  if (m.operation === "pinned-shell") {
    if (typeof m.parameter !== "string" || !m.parameter.trim()) throw Error("pinned-shell requires the exact command as its parameter — a component with no pinned command is a shell in a trench coat");
    if (m.input !== "null" && m.input !== "any") throw Error("pinned-shell input must be null or any — input NEVER interpolates into the command. what the hash pins is what runs");
    // THE LAUNDERING LAW: the adversarial shell classifier decides admission.
    // irreversible-class commands can never become components — not for
    // anyone, not for the person. irreversible work goes through the gate
    // and its card, never through a deterministic pipeline
    // the lexical root is real but arbitrary: relative-path analysis is
    // root-independent shape, and ACTUAL confinement is enforced at execution
    // (cwd = the workspace) — admission analyzes the command's shape, never
    // trusts it
    const verdict = classifyShell(m.parameter, process.cwd());
    if (verdict.effect === "irreversible") {
      throw Error(`pinned-shell refused: '${m.parameter.slice(0, 80)}' is irreversible-class (${verdict.reason}). components are deterministic and safe — that is what they are FOR`);
    }
    // metacharacters make verbatim execution a lie — pipelines, chains and
    // redirects are refused even when the classifier can read them: a
    // component is ONE process. compose transforms as components — that is
    // the point of the system
    if (/[|&;<>\n\r]/.test(m.parameter)) throw Error("pinned-shell is one process, verbatim — no pipes, chains or redirects. compose transforms as COMPONENTS, that is the point of the system");
  }
  return {
    schema: "factory.component/1",
    input: String(m.input),
    output: String(m.output),
    operation: String(m.operation),
    parameter: m.parameter as number | string | boolean | undefined,
    description: String(m.description || ""),
  };
}

const SECRET_PATTERN = /(api[_-]?key|secret|password|token|bearer|private[_-]?key)\s*[:=]\s*["']?[\w-]{8,}/i;

function assertNoSecrets(value: unknown, context: string): void {
  const text = JSON.stringify(value);
  if (SECRET_PATTERN.test(text)) throw Error(`${context} contains what looks like a secret — refused. secrets never enter component definitions`);
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

// ———————————————————————————— execution ————————————————————————————

export function executeComponent(manifest: unknown, input: unknown, workspace?: string): unknown {
  const spec = validateComponentManifest(manifest);
  const actual = typeOf(input);
  if (!typeCompatible(actual, spec.input)) throw Error(`component input type mismatch: expected ${spec.input}, got ${actual}`);
  let output: unknown;
  switch (spec.operation) {
    case "identity":
      output = input;
      break;
    case "uppercase":
      output = String(input).toUpperCase();
      break;
    case "lowercase":
      output = String(input).toLowerCase();
      break;
    case "trim":
      output = String(input).trim();
      break;
    case "parse-number": {
      const n = Number(input);
      if (!Number.isFinite(n)) throw Error("input does not parse to a finite number");
      output = n;
      break;
    }
    case "number-add":
      output = Number(input) + Number(spec.parameter ?? 0);
      break;
    case "number-multiply":
      output = Number(input) * Number(spec.parameter ?? 1);
      break;
    case "number-divide": {
      const divisor = Number(spec.parameter ?? 1);
      if (divisor === 0) throw Error("component divisor cannot be zero");
      output = Number(input) / divisor;
      break;
    }
    case "boolean-not":
      output = !input;
      break;
    case "json-stringify":
      output = JSON.stringify(input);
      break;
    case "json-parse":
      output = JSON.parse(String(input));
      break;
    case "template":
      // parameter is a template string; {value} interpolates the input.
      // deliberately inexpressive — no logic, no nesting, no eval
      output = String(spec.parameter ?? "").replace(/\{value\}/g, String(input));
      break;
    case "concat":
      output = String(input) + String(spec.parameter ?? "");
      break;
    case "read-file": {
      if (!workspace) throw Error("read-file requires a workspace — confinement is meaningless without a root");
      const rel = typeof spec.parameter === "string" ? spec.parameter : String(input);
      if (rel.match(/^([a-zA-Z]:[\\/]|[\\/])/) || rel.includes("..")) throw Error("confinement: the path escapes");
      const full = normalize(join(workspace, rel));
      if (!full.startsWith(normalize(workspace))) throw Error("confinement: resolved path escapes the workspace");
      if (!existsSync(full)) throw Error(`no such file: ${rel}`);
      output = readFileSync(full, "utf8").slice(0, 100_000);
      break;
    }
    case "write-file": {
      if (!workspace) throw Error("write-file requires a workspace — confinement is meaningless without a root");
      const rel = typeof spec.parameter === "string" ? spec.parameter : "output.txt";
      if (rel.match(/^([a-zA-Z]:[\\/]|[\\/])/) || rel.includes("..")) throw Error("confinement: the path escapes");
      const full = normalize(join(workspace, rel));
      if (!full.startsWith(normalize(workspace))) throw Error("confinement: resolved path escapes the workspace");
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, String(input));
      output = { written: rel, bytes: String(input).length };
      break;
    }
    case "pinned-shell": {
      if (!workspace) throw Error("pinned-shell requires a workspace — the command runs THERE, confined, or nowhere");
      // what the hash pins is what runs: the command string is split verbatim
      // into argv — no shell interpretation, no input interpolation, ever.
      // admission already refused metacharacters, so splitting is honest
      const command = String(spec.parameter);
      const argv = command.split(/\s+/).filter(Boolean);
      if (!argv.length) throw Error("empty pinned command");
      try {
        output = execFileSync(argv[0], argv.slice(1), {
          cwd: normalize(workspace),
          timeout: 30_000,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        }).slice(0, 100_000);
      } catch (e: any) {
        // failure is honest output, never success-shaped: non-zero exits and
        // timeouts throw with the reason intact
        throw Error(`pinned command failed (${e.status ?? "signal/timeout"}): ${String(e.stderr || e.message).slice(0, 200)}`);
      }
      break;
    }
    default:
      throw Error(`no executor for ${spec.operation}`);
  }
  const outputType = typeOf(output);
  if (!typeCompatible(outputType, spec.output)) throw Error(`component output type mismatch: expected ${spec.output}, got ${outputType}`);
  if (typeof output === "number" && !Number.isFinite(output)) throw Error("component produced a non-finite number");
  return output;
}

// ———————————————————————————— the registry ————————————————————————————

export function registerComponent(name: string, manifest: unknown, version = "1.0.0"): { name: string; version: string; hash: string } {
  if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(name)) throw Error("invalid component name");
  const valid = validateComponentManifest(manifest);
  assertNoSecrets(manifest, "component definition");
  const hash = sha256(JSON.stringify(valid));
  db().prepare("INSERT OR REPLACE INTO components (name, version, manifest, hash, created_at) VALUES (?,?,?,?, datetime('now'))").run(
    name,
    version,
    JSON.stringify(valid),
    hash,
  );
  return { name, version, hash };
}

export function getComponent(name: string, version = ""): { name: string; version: string; manifest: ComponentManifest; hash: string } | null {
  const row = (version
    ? db().prepare("SELECT * FROM components WHERE name = ? AND version = ?").get(name, version)
    : db().prepare("SELECT * FROM components WHERE name = ? ORDER BY created_at DESC LIMIT 1").get(name)) as any;
  if (!row) return null;
  // hash-verify at use: a tampered registry entry does not run
  const recomputed = sha256(row.manifest);
  if (recomputed !== row.hash) throw Error(`component ${name} failed registry verification — the stored manifest does not match its hash. tampering is refused, not executed`);
  return { name: row.name, version: row.version, manifest: JSON.parse(row.manifest), hash: row.hash };
}

export function listComponents(): { name: string; version: string; hash: string; description: string }[] {
  const rows = db().prepare("SELECT * FROM components ORDER BY name, version").all() as any[];
  return rows.map((r) => ({ name: r.name, version: r.version, hash: r.hash, description: JSON.parse(r.manifest).description }));
}

// ———————————————————————————— composition ————————————————————————————

export interface ChainStep {
  use: string;
  version?: string;
}

interface TypedChain {
  inputType: string;
  outputType: string;
  steps: { use: string; version: string; hash: string; input: string; output: string; operation: string }[];
}

export function validateChain(chain: ChainStep[]): TypedChain {
  if (!Array.isArray(chain) || !chain.length || chain.length > 64) throw Error("chain must contain 1 to 64 steps");
  const resolved = [];
  let previousOutput = "any";
  for (const [index, raw] of chain.entries()) {
    const step = typeof raw === "string" ? { use: raw } : raw;
    if (!step || typeof step.use !== "string") throw Error(`chain step ${index + 1} requires a component name`);
    const artifact = getComponent(step.use, step.version || "");
    if (!artifact) throw Error(`unknown component ${step.use}`);
    const spec = validateComponentManifest(artifact.manifest);
    if (index > 0 && !typeCompatible(previousOutput, spec.input))
      throw Error(`socket mismatch at step ${index + 1}: ${previousOutput} cannot feed ${spec.input}`);
    resolved.push({ use: artifact.name, version: artifact.version, hash: artifact.hash, input: spec.input, output: spec.output, operation: spec.operation });
    previousOutput = spec.output;
  }
  return { inputType: resolved[0]?.input || "any", outputType: previousOutput, steps: resolved };
}

export interface ChainExecution {
  output: unknown;
  outputType: string;
  inputType: string;
  trace: { index: number; component: string; version: string; hash: string; outputType: string; durationMs: number }[];
}

export function executeChain(chain: ChainStep[], input: unknown, workspace?: string): ChainExecution {
  const typed = validateChain(chain);
  const inputType = typeOf(input);
  if (!typeCompatible(inputType, typed.inputType)) throw Error(`workflow input type mismatch: expected ${typed.inputType}, got ${inputType}`);
  const trace: ChainExecution["trace"] = [];
  let value = input;
  for (const [index, step] of typed.steps.entries()) {
    const artifact = getComponent(step.use, step.version)!;
    const started = performance.now();
    value = executeComponent(artifact.manifest, value, workspace);
    trace.push({ index, component: step.use, version: step.version, hash: step.hash, outputType: typeOf(value), durationMs: Math.round((performance.now() - started) * 1000) / 1000 });
  }
  return { output: value, outputType: typeOf(value), inputType: typed.inputType, trace };
}

// ———————————————————————————— workflows: persistent verified compositions ————————————————————————————

export function registerWorkflow(input: {
  name: string;
  chain: ChainStep[];
  sampleInput: unknown;
  createdBy: string;
  workspace?: string;
}): { id: string; name: string; inputType: string; outputType: string; chainHash: string } {
  if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(input.name || "")) throw Error("invalid workflow name");
  assertNoSecrets({ chain: input.chain, sampleInput: input.sampleInput }, "workflow definition");
  const typed = validateChain(input.chain);
  // EXECUTION-VERIFIED REGISTRATION: the workflow proves itself on the sample
  // before it persists. a composition that cannot run is not registered —
  // it is refused with the reason intact
  const proof = executeChain(input.chain, input.sampleInput, input.workspace);
  const id = crypto.randomUUID();
  const chainHash = sha256(JSON.stringify(typed.steps.map((s) => [s.use, s.version, s.hash])));
  db().prepare(
    "INSERT INTO workflows (id, name, chain, input_type, output_type, sample_input, proof, chain_hash, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?, datetime('now'))",
  ).run(id, input.name, JSON.stringify(input.chain), typed.inputType, typed.outputType, JSON.stringify(input.sampleInput ?? null), JSON.stringify({ output: proof.output, trace: proof.trace }), chainHash, input.createdBy);
  return { id, name: input.name, inputType: typed.inputType, outputType: typed.outputType, chainHash };
}

export function getWorkflow(idOrName: string): any {
  const row = db().prepare("SELECT * FROM workflows WHERE id = ? OR name = ? ORDER BY created_at DESC LIMIT 1").get(idOrName, idOrName) as any;
  if (!row) return null;
  return { ...row, chain: JSON.parse(row.chain), sample_input: JSON.parse(row.sample_input), proof: JSON.parse(row.proof) };
}

export function listWorkflows(): any[] {
  const rows = db().prepare("SELECT id, name, input_type, output_type, chain_hash, created_by, created_at FROM workflows ORDER BY created_at DESC LIMIT 200").all() as any[];
  return rows;
}

export function runWorkflow(idOrName: string, input: unknown, actor: string, workspace?: string): ChainExecution & { workflowId: string } {
  assertNoSecrets(input, "workflow input");
  const workflow = getWorkflow(idOrName);
  if (!workflow) throw Error(`unknown workflow ${idOrName}`);
  const execution = executeChain(workflow.chain, input, workspace);
  // every run is evidence — append-only in the floor's own event stream
  db().prepare("INSERT INTO component_runs (id, workflow_id, actor, input_type, output_type, output_hash, trace, created_at) VALUES (?,?,?,?,?,?,?, datetime('now'))").run(
    crypto.randomUUID(),
    workflow.id,
    actor,
    execution.inputType,
    execution.outputType,
    sha256(JSON.stringify(execution.output ?? null)),
    JSON.stringify(execution.trace),
  );
  return { workflowId: workflow.id, ...execution };
}

export function listComponentRuns(workflowId?: string, limit = 50): any[] {
  const rows = workflowId
    ? db().prepare("SELECT * FROM component_runs WHERE workflow_id = ? ORDER BY created_at DESC LIMIT ?").all(workflowId, limit)
    : db().prepare("SELECT * FROM component_runs ORDER BY created_at DESC LIMIT ?").all(limit);
  return rows as any[];
}

// ———————————————————————————— the seed inventory ————————————————————————————

export function seedComponents(): { seeded: number } {
  const seeds: [string, object][] = [
    ["text.identity", { schema: "factory.component/1", input: "string", output: "string", operation: "identity", description: "pass text through unchanged" }],
    ["text.uppercase", { schema: "factory.component/1", input: "string", output: "string", operation: "uppercase", description: "uppercase text" }],
    ["text.lowercase", { schema: "factory.component/1", input: "string", output: "string", operation: "lowercase", description: "lowercase text" }],
    ["text.trim", { schema: "factory.component/1", input: "string", output: "string", operation: "trim", description: "trim surrounding whitespace" }],
    ["number.parse", { schema: "factory.component/1", input: "string", output: "number", operation: "parse-number", description: "parse numeric text" }],
    ["number.double", { schema: "factory.component/1", input: "number", output: "number", operation: "number-multiply", parameter: 2, description: "multiply by two" }],
    ["json.parse", { schema: "factory.component/1", input: "string", output: "any", operation: "json-parse", description: "parse JSON text" }],
    ["json.stringify", { schema: "factory.component/1", input: "any", output: "string", operation: "json-stringify", description: "serialize to JSON text" }],
    ["file.write-output", { schema: "factory.component/1", input: "string", output: "object", operation: "write-file", parameter: "output.txt", description: "write text to output.txt inside the workspace — confined" }],
    ["file.read-output", { schema: "factory.component/1", input: "any", output: "string", operation: "read-file", parameter: "output.txt", description: "read output.txt inside the workspace — confined" }],
  ];
  let count = 0;
  for (const [name, manifest] of seeds) {
    if (!getComponent(name, "1.0.0")) {
      registerComponent(name, manifest);
      count++;
    }
  }
  return { seeded: count };
}

// ———————————————————————————— the floor connection ————————————————————————————
// a task whose work is a component chain executes DETERMINISTICALLY — no model,
// no inference cost, no improvisation. but the law does not bend: the chain's
// output is not the verification. the floor's outcome checks verify, exactly
// as they verify a model's work. done means checked, whoever — whatever — did it.

import { getTask, claimTask, attachEvidence, submitReview, runCheck, evaluateVerification, promoteIfReady } from "./factory.ts";

export interface WorkflowTaskResult {
  taskId: string;
  verdict: string;
  reason: string;
  outputType: string;
  outputHash: string;
  deterministic: true;
}

export function runWorkflowTask(taskId: string, workflowIdOrName: string, input: unknown, workspace: string, workerId: string): WorkflowTaskResult {
  const task = getTask(taskId);
  if (!task) throw Error("no such task");
  promoteIfReady(taskId);
  // claimTask throws honestly when the state machine refuses — wrong state,
  // foreign lease. no boolean to misread here
  claimTask(taskId, workerId);
  // the work: deterministic execution, traced, confined. a chain that throws
  // NEVER strands its claim — who claims, releases. the failure still
  // propagates: hygiene is not forgiveness, and the caller (the runner)
  // owns the failure record
  let execution;
  try {
    execution = runWorkflow(workflowIdOrName, input, workerId, workspace);
  } catch (error) {
    db().prepare("UPDATE agent_claims SET released_at = datetime('now'), release_reason = 'chain_crashed' WHERE task_id = ? AND released_at IS NULL").run(taskId);
    throw error;
  }
  const outputHash = createHash("sha256").update(JSON.stringify(execution.output ?? null)).digest("hex");
  // evidence is SYSTEM-WITNESSED: the floor itself records what the chain
  // produced — output type, hash, full trace. the worker cannot self-report
  // any of this; it never touches the evidence record
  // check_output is the lawful kind: system-generated execution output.
  // the floor's CHECK constraint enumerating kinds is integrity working as
  // designed — evidence types are a closed vocabulary, like everything else
  const evidence = attachEvidence(taskId, {
    kind: "check_output",
    label: `workflow ${workflowIdOrName} executed deterministically`,
    text: JSON.stringify({ outputType: execution.outputType, outputHash, trace: execution.trace, output: typeof execution.output === "string" ? execution.output.slice(0, 2000) : execution.output }),
    capturedBy: "floor",
  });
  submitReview(taskId, workerId, `deterministic chain execution — evidence ${evidence.id}`);
  // the outcome checks run exactly as they do for model work
  const checks = db().prepare("SELECT id FROM outcome_checks WHERE task_id = ? AND approved = 1").all(taskId) as { id: string }[];
  for (const c of checks) runCheck(c.id, workspace);
  const verdict = evaluateVerification(taskId);
  return { taskId, verdict: verdict.verdict, reason: verdict.reason, outputType: execution.outputType, outputHash, deterministic: true };
}
