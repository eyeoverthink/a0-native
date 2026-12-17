// check-jail laws — earned live 2026-12-17: the deterministic film production
// proof wrote its artifact correctly and BOTH checks jailed falsely. the
// workspace rode in forward-slash Windows form; resolve() canonicalized the
// joined path to backslashes while the root stayed forward — the confinement
// comparison failed against ITSELF. the factory's own law is separator-
// immunity; the jail is not exempt.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-jail-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { runCheck, createTask, addCheck, factoryDb } from "../src/kernel/factory.ts";

function taskWithCheck(kind: string, spec: object): { taskId: string; checkId: string } {
  const t = createTask({ title: "jail-test " + Date.now() + Math.random(), acceptance: "x", createdBy: "person" });
  const c = addCheck(t.id, { kind, spec, requestedBy: "person" });
  return { taskId: t.id, checkId: (c as any).id || c };
}

test("SEPARATOR-IMMUNITY: a forward-slash workspace does not falsely jail its own files", () => {
  const wsNative = mkdtempSync(join(tmpdir(), "jail-ws-"));
  writeFileSync(join(wsNative, "output.txt"), "payload");
  // reformat the workspace forward-slash, the way cross-platform callers pass it
  const wsForward = wsNative.split("\\").join("/");
  const { checkId } = taskWithCheck("file_exists", { path: "output.txt" });
  const result = runCheck(checkId, wsForward);
  assert.equal(result.status, "passed", `the file exists and the path is inside — got: ${result.status} ${result.output?.slice(0, 80)}`);
});

test("THE JAIL HOLDS: genuine traversal still refuses, canonicalized or not", () => {
  const ws = mkdtempSync(join(tmpdir(), "jail-ws2-"));
  const { checkId } = taskWithCheck("file_exists", { path: "../outside.txt" });
  const result = runCheck(checkId, ws);
  assert.notEqual(result.status, "passed", "traversal never verifies");
  assert.ok(/escapes/.test(result.output || ""), "the refusal says why");
});

test("THE JAIL HOLDS: absolute foreign paths are reconnaissance, not verification", () => {
  const ws = mkdtempSync(join(tmpdir(), "jail-ws3-"));
  const foreign = resolve(tmpdir()).charAt(0) + ":/";
  const { checkId } = taskWithCheck("file_exists", { path: foreign.split("\\").join("/") + "windows" });
  const result = runCheck(checkId, ws);
  assert.notEqual(result.status, "passed", "a path outside the workspace is not verification");
});

test("SEPARATOR-IMMUNITY, the strip law: leading backslashes strip exactly like leading slashes", () => {
  // earned in the composition extraction 2026-12-17: extracting the
  // executor lost one backslash byte — the two-backslash strip class
  // became one — and every jail test passed anyway because none covered
  // a leading-backslash spec path. windows callers write a leading-backslash
  // path as naturally as a leading-slash one; both mean <workspace>/out.txt
  // by the workspace-rooted convention.
  const ws = mkdtempSync(join(tmpdir(), "jail-ws-bs-"));
  writeFileSync(join(ws, "output.txt"), "payload");
  const { checkId } = taskWithCheck("file_exists", { path: "\\output.txt" });
  const result = runCheck(checkId, ws);
  assert.equal(result.status, "passed", `a leading-backslash spec is workspace-rooted, never foreign — got: ${result.status} ${result.output?.slice(0, 80)}`);
});
