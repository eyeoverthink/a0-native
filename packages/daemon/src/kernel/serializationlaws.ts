// ————————————————————————————————————————————————————————————————
// serializationlaws.ts — the small exact laws of serialization and
// recursive redaction, extracted VERBATIM from fraymus
// studioBackupSync.js and distributionCommand.js. the recursive key-
// name scrubber: secrets are identified by KEY NAME not value shape —
// a backup must not carry provider keys even when the values look
// innocuous. the csv quoting law (rfc 4180: quote when comma, quote,
// or newline; double the quotes inside). and the pkcs8 der prefix
// arithmetic — an ed25519 private key reconstructed from its raw
// 32-byte seed by prepending the asn.1 scaffolding verbatim.
// ————————————————————————————————————————————————————————————————

const SECRET_KEY_RE = /(api_key|provider_keys|webhook_secret|access_key|secret|token|password|private_key|seed_hex|authorization|credential|signed_client_url)/i;

function scrubNestedSecrets(val, counter) {
  if (!val || typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map((item) => scrubNestedSecrets(item, counter));
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (SECRET_KEY_RE.test(k)) {
      if (v) counter.redactedCount += 1;
      continue;
    }
    out[k] = scrubNestedSecrets(v, counter);
  }
  return out;
}

function csvEscape(val) {
  const s = String(val ?? "");
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// the ed25519 pkcs8 der prefix — asn.1 scaffolding for a raw 32-byte seed.
// 30 2e = SEQUENCE len 46 · 02 01 00 = INTEGER 0 (version) · 30 05 06 03 2b6570
// = SEQUENCE { OID 1.3.101.112 (Ed25519) } · 04 22 04 20 = OCTET STRING len 34
// wrapping OCTET STRING len 32 (the seed itself)
const PKCS8_ED25519_PREFIX_HEX = "302e020100300506032b657004220420";

function pkcs8FromSeedHex(seedHex) {
  return PKCS8_ED25519_PREFIX_HEX + String(seedHex || "").toLowerCase();
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function scrubSecrets(opts: unknown): unknown {
  const o = opts && typeof opts === "object" ? opts : {};
  const counter = { redactedCount: 0 };
  const scrubbed = scrubNestedSecrets(o, counter);
  return { ok: true, scrubbed, redacted_count: counter.redactedCount };
}
export function csvEscapeLaw(opts: unknown): unknown {
  return { ok: true, escaped: csvEscape(opts && typeof opts === "object" ? (opts as any)?.value ?? "" : opts) };
}
export function pkcs8Derive(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const seedHex = String(o?.seed_hex ?? (typeof opts === "string" ? opts : ""));
  if (!/^[0-9a-fA-F]{64}$/.test(seedHex)) return { ok: false, error: "seed must be 32 bytes hex (64 chars)" };
  return { ok: true, der_hex: pkcs8FromSeedHex(seedHex), prefix_hex: PKCS8_ED25519_PREFIX_HEX };
}
