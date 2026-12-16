// vault.ts — the secrets store. ported from kwant's saved-passwords doctrine,
// including its exemplary honesty about limits:
//
//   "The built-in store protects against copies of the data folder. It does
//    NOT protect against a bot that runs as the same user with approvals
//    off." — kwant's own audit finding, documented, not hidden
//
// the laws:
//   1. WRITE-ONLY ALWAYS — secrets enter the vault and never come back out
//      through any API. routes can store, list NAMES, and delete. a route
//      that returns a value does not exist, by construction
//   2. ENCRYPTED AT REST — AES-256-GCM, machine-local keyfile (0600). this
//      protects against copies of the data folder. it does NOT protect
//      against a process running as the same user with full access — that
//      limit is documented here because hiding it would be a lie
//   3. INJECTION IS SYSTEM-SIDE — secrets reach processes only as spawn-time
//      env, resolved by the system. they never enter prompts, tool inputs,
//      the inventory, or any text a model can see
//   4. REFERENCES, NOT VALUES — configuration (MCP servers etc.) names the
//      secret; the value never lives in config, logs, or the database
//   5. EXPOSURE IS HONEST — when secrets exist AND loose tiers are in use,
//      the risk is surfaced as a warning, never quietly accepted
//   6. never in argv — command-line arguments are world-visible on most
//      systems; secrets pass through env only

import { randomBytes, createCipheriv, createDecipheriv, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, unlinkSync, chmodSync } from "node:fs";
import { join } from "node:path";

function vaultDir(): string {
  const home = process.env.A0_AGENT_HOME || join(process.env.HOME || process.env.USERPROFILE || ".", ".agent");
  return join(home, "vault");
}

function keyPath(): string {
  return join(vaultDir(), ".vault-key");
}

function loadKey(): Buffer {
  mkdirSync(vaultDir(), { recursive: true });
  if (existsSync(keyPath())) return Buffer.from(readFileSync(keyPath(), "utf8"), "hex");
  const key = randomBytes(32);
  writeFileSync(keyPath(), key.toString("hex"), { mode: 0o600 });
  try {
    chmodSync(keyPath(), 0o600);
  } catch {
    /* windows perms are acl-shaped — the file is still user-local by location */
  }
  return key;
}

function encrypt(value: string): string {
  const key = loadKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decrypt(stored: string): string {
  const [ivHex, tagHex, dataHex] = stored.split(":");
  const decipher = createDecipheriv("aes-256-gcm", loadKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
}

function secretPath(name: string): string {
  if (!/^[\w.-]{1,60}$/.test(name)) throw Error("secret names are slug-shaped — letters, digits, dash, dot, underscore");
  return join(vaultDir(), `${name}.secret`);
}

// store: write-only. the value never returns through any read path
export function storeSecret(name: string, value: string, actor: string): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "only the person stores secrets — a bot that could write the vault could overwrite what it cannot read, and corruption is a quieter attack than theft" };
  if (!value?.trim()) return { ok: false, reason: "an empty secret protects nothing" };
  mkdirSync(vaultDir(), { recursive: true });
  writeFileSync(secretPath(name), encrypt(value), { mode: 0o600 });
  return { ok: true, reason: `stored — encrypted at rest. the honest limit: this protects against copies of the data folder, not against processes running as your user` };
}

// names only — NEVER values. the list route proves write-only by shape
export function listSecretNames(): string[] {
  if (!existsSync(vaultDir())) return [];
  return readdirSync(vaultDir())
    .filter((f) => f.endsWith(".secret"))
    .map((f) => f.replace(/\.secret$/, ""));
}

export function deleteSecret(name: string, actor: string): { ok: boolean; reason: string } {
  if (actor !== "person") return { ok: false, reason: "only the person deletes from the vault" };
  const path = secretPath(name);
  if (!existsSync(path)) return { ok: false, reason: "no such secret" };
  unlinkSync(path);
  return { ok: true, reason: "deleted — gone from disk, not merely hidden" };
}

// resolution is SYSTEM-SIDE ONLY — spawn-time injection. this function is
// never exposed through any route or tool; it exists for the process
// machinery alone
export function resolveSecret(name: string): string | null {
  const path = secretPath(name);
  if (!existsSync(path)) return null;
  try {
    return decrypt(readFileSync(path, "utf8"));
  } catch {
    return null; // corruption fails closed — a mangled secret is absent, never garbled-into-use
  }
}

// resolve env references: { VAR: { secret: "name" } } → { VAR: value }.
// plain strings pass through (the operator's choice, honestly theirs).
// missing secrets fail closed — the var is absent, never empty-string-into-use
export function resolveEnvRefs(spec: Record<string, any>): { env: Record<string, string>; missing: string[] } {
  const env: Record<string, string> = {};
  const missing: string[] = [];
  for (const [k, v] of Object.entries(spec || {})) {
    if (typeof v === "string") {
      env[k] = v;
    } else if (v && typeof v === "object" && typeof v.secret === "string") {
      const value = resolveSecret(v.secret);
      if (value === null) missing.push(v.secret);
      else env[k] = value;
    }
  }
  return { env, missing };
}

// the honest exposure report: secrets exist + who could reach them.
// visibility, never quiet acceptance
export function exposureReport(): { secrets: number; warning: string | null } {
  const count = listSecretNames().length;
  if (!count) return { secrets: 0, warning: null };
  return {
    secrets: count,
    warning: `${count} secret(s) in the built-in vault. the vault protects against copies of the data folder — NOT against processes running as your user with broad permissions. that is the honest limit, visible because hiding it would be a lie`,
  };
}
