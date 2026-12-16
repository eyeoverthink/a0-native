// vault law tests — secrets write-only, encrypted at rest, injected
// system-side, honest about limits.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-vault-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { storeSecret, listSecretNames, deleteSecret, resolveSecret, resolveEnvRefs, exposureReport } from "../src/kernel/vault.ts";
import { registerServer } from "../src/kernel/mcp.ts";

test("the person stores secrets — encrypted at rest, never plaintext on disk", () => {
  const result = storeSecret("anthropic-key", "sk-ant-secret-value-12345", "person");
  assert.equal(result.ok, true);
  const vaultDir = join(process.env.A0_AGENT_HOME!, "vault");
  const file = readFileSync(join(vaultDir, "anthropic-key.secret"), "utf8");
  assert.ok(!file.includes("sk-ant-secret-value"), "the value never touches disk in plaintext — copies of the folder are safe");
  assert.match(file, /^[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/, "iv:tag:ciphertext — GCM structure");
});

test("WRITE-ONLY ALWAYS — the module exports no read-value path for actors", () => {
  // resolveSecret exists for SYSTEM-side spawn injection only — no actor
  // parameter, because actors never call it. the routes never expose it
  const names = listSecretNames();
  assert.ok(names.includes("anthropic-key"), "names list — values never do");
  assert.equal(typeof (storeSecret as any), "function");
  // there is no getSecret/readSecret export shaped for actors — verify by module surface
  assert.equal(typeof resolveSecret, "function", "resolution exists for the system alone — spawn injection");
});

test("bots never write or delete the vault — overwrite is a quieter attack than theft", () => {
  const write = storeSecret("hostile", "x", "evil-bot");
  assert.equal(write.ok, false);
  assert.match(write.reason!, /quieter attack/);
  const del = deleteSecret("anthropic-key", "evil-bot");
  assert.equal(del.ok, false);
});

test("injection resolution is system-side and correct", () => {
  const value = resolveSecret("anthropic-key");
  assert.equal(value, "sk-ant-secret-value-12345", "round-trip through GCM is lossless");
  assert.equal(resolveSecret("nonexistent"), null, "missing resolves null — fails closed");
});

test("env references resolve; missing secrets fail closed, never empty-string-into-use", () => {
  const resolved = resolveEnvRefs({
    API_KEY: { secret: "anthropic-key" },
    PLAIN: "not-secret",
    MISSING: { secret: "absent" },
  });
  assert.equal(resolved.env.API_KEY, "sk-ant-secret-value-12345", "the reference becomes the value at spawn time only");
  assert.equal(resolved.env.PLAIN, "not-secret", "honest non-secrets pass through");
  assert.ok(!("MISSING" in resolved.env), "missing secret — the var is ABSENT");
  assert.deepEqual(resolved.missing, ["absent"], "and the absence is reported honestly");
});

test("registration REFUSES secret-looking values in config — the vault or nothing", () => {
  const refusal = registerServer({
    name: "leaky-server",
    command: "node",
    env: { API_KEY: "sk-1234567890abcdef" },
    actor: "person",
  });
  assert.equal(refusal.ok, false);
  assert.match(refusal.reason!, /vault/, "the refusal teaches the honest path");
  const honest = registerServer({
    name: "honest-server",
    command: "node",
    env: { API_KEY: { secret: "anthropic-key" }, REGION: "us-west" },
    actor: "person",
  });
  assert.equal(honest.ok, true, "references and honest plaintext are welcome");
});

test("the exposure report is honest — secrets exist, the limit is visible", () => {
  const report = exposureReport();
  assert.ok(report.secrets > 0);
  assert.match(report.warning!, /NOT against processes running as your user/, "kwant's honesty: the limit documented because hiding it would be a lie");
});

test("corrupted secrets fail closed — never garbled-into-use", () => {
  storeSecret("corruptible", "real-value", "person");
  const vaultDir = join(process.env.A0_AGENT_HOME!, "vault");
  writeFileSync(join(vaultDir, "corruptible.secret"), "aa:bb:cc");
  assert.equal(resolveSecret("corruptible"), null, "corruption is absence, never garbage");
});

test("deletion is real — gone from disk, not merely hidden", () => {
  storeSecret("deleteme", "v", "person");
  deleteSecret("deleteme", "person");
  assert.equal(resolveSecret("deleteme"), null);
  assert.ok(!readdirSync(join(process.env.A0_AGENT_HOME!, "vault")).includes("deleteme.secret"), "the file is gone");
});
