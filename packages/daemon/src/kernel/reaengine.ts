// ————————————————————————————————————————————————————————————————
// reaengine.ts — the reverse-engineering brain, extracted VERBATIM
// from fraymus team/reaEngine.js (itself abstracted from morluto/rea
// MIT v7.0.0). read-only static inspection as arithmetic: magic-byte
// format detection across every family, pe/elf/wasm/zip/asar binary
// parsers, printable-string extraction, shannon entropy, secret-
// scrubbed javascript source analysis, evidence comparison. buffers
// arrive as DATA (hex/base64), never filesystem paths — the lattice
// is not a file reader. invented clocks stripped per doctrine.
// ————————————————————————————————————————————————————————————————

import crypto from "node:crypto";
import path from "node:path";

const MAX_STRINGS = 120;
const MAX_ARCHIVE_ENTRIES = 250;
const MAX_ASAR_DEPTH = 64;
const REA_VERSION = "7.0.0-fraymus";

function makeEvidenceId(operation, subjectSha256, normalizedResult) {
  const digest = crypto
    .createHash("sha256")
    .update(JSON.stringify({ operation, subjectSha256, normalizedResult }))
    .digest("hex")
    .slice(0, 16);
  return `ev_${digest}`;
}

function buildEvidenceRecord({
  operation,
  subject,
  observations = [],
  derivations = [],
  inferences = [],
  unknowns = [],
  limitations = [],
  coverage = { scope: "root", status: "complete" },
  normalizedResult = {},
}) {
  // lattice doctrine: the original embeds created_at — invented time stripped;
  // the evidence is a pure function of the artifact, not of the clock.
  const evidenceId = makeEvidenceId(operation, subject.sha256 || "none", normalizedResult);
  return {
    evidence_id: evidenceId,
    engine: `fraymus-rea/${REA_VERSION}`,
    operation,
    subject,
    coverage,
    observations,
    derivations,
    inferences,
    unknowns,
    limitations,
    normalized_result: normalizedResult,
  };
}

function detectArtifactFormat(buf, label = "") {
  const ext = path.extname(String(label || "")).toLowerCase();
  if (!buf || buf.length === 0) return { format: "empty", family: "empty", confidence: "observed" };

  if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
    return { format: "elf", family: "native", confidence: "observed" };
  }
  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
    return { format: "pe", family: "native", confidence: "observed" };
  }
  if (buf.length >= 4) {
    const u32be = buf.readUInt32BE(0);
    if ([0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe, 0xbebafeca].includes(u32be)) {
      if (u32be === 0xcafebabe && buf.length >= 8 && buf.readUInt32BE(4) > 32) {
        return { format: "jvm-class", family: "managed", confidence: "observed" };
      }
      return { format: "mach-o", family: "native", confidence: "observed" };
    }
    if (buf[0] === 0x00 && buf[1] === 0x61 && buf[2] === 0x73 && buf[3] === 0x6d) {
      return { format: "wasm", family: "bytecode", confidence: "observed" };
    }
    if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)) {
      const format = ext === ".apk" ? "apk" : ext === ".jar" ? "jar" : ext === ".vsix" ? "vsix" : "zip";
      return { format, family: "archive", confidence: "observed" };
    }
    if (buf.subarray(0, 4).toString("ascii") === "GGUF") {
      return { format: "gguf", family: "ml-model", confidence: "observed" };
    }
  }
  if (buf.length >= 16 && buf.subarray(0, 16).toString("ascii") === "SQLite format 3\0") {
    return { format: "sqlite3", family: "database", confidence: "observed" };
  }
  // Electron ASAR pickle header: uint32(4), uint32(headerSize), uint32(headerStringSize), uint32(jsonLen), '{'
  if (buf.length >= 20 && buf.readUInt32LE(0) === 4) {
    const jsonLen = buf.readUInt32LE(12);
    if (jsonLen >= 2 && 16 + jsonLen <= buf.length && buf[16] === 0x7b) {
      return { format: "asar", family: "electron-archive", confidence: "observed" };
    }
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "%PDF") {
    return { format: "pdf", family: "document", confidence: "observed" };
  }
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: "png", family: "media", confidence: "observed" };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { format: "jpeg", family: "media", confidence: "observed" };
  }
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF") {
    const riffKind = buf.subarray(8, 12).toString("ascii");
    if (riffKind === "WAVE") return { format: "wav", family: "media", confidence: "observed" };
    if (riffKind === "WEBP") return { format: "webp", family: "media", confidence: "observed" };
  }
  if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
    return { format: "mp4", family: "media", confidence: "observed" };
  }

  // Heuristic text / JavaScript / polyglot source detection
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  let nonText = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if (b === 0 || (b < 0x09 && b !== 0x00) || (b > 0x0d && b < 0x20)) nonText++;
  }
  if (nonText / Math.max(1, sample.length) < 0.02) {
    if ([".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx"].includes(ext)) {
      return { format: "javascript", family: "javascript", confidence: "observed" };
    }
    if (ext === ".py") return { format: "python", family: "source", confidence: "observed" };
    if (ext === ".java") return { format: "java", family: "source", confidence: "observed" };
    if (ext === ".ps1") return { format: "powershell", family: "source", confidence: "observed" };
    if (ext === ".sh") return { format: "shell", family: "source", confidence: "observed" };
    if (ext === ".mender") return { format: "mender-scene", family: "source", confidence: "observed" };
    if ([".go", ".rs", ".c", ".cpp", ".h"].includes(ext)) {
      return { format: ext.slice(1), family: "source", confidence: "observed" };
    }
    if (ext === ".json") return { format: "json", family: "text", confidence: "observed" };
    if ([".md", ".txt", ".yml", ".yaml", ".toml", ".html", ".css", ".env", ".xml", ".ini", ".cfg", ".conf"].includes(ext)) {
      return { format: ext.slice(1), family: "text", confidence: "observed" };
    }
    return { format: "utf8-text", family: "text", confidence: "derived" };
  }

  return { format: "unknown-binary", family: "unknown", confidence: "observed" };
}

function parsePeMetadata(buf) {
  if (buf.length < 0x40 || buf[0] !== 0x4d || buf[1] !== 0x5a) return null;
  const peOffset = buf.readUInt32LE(0x3c);
  if (peOffset + 24 > buf.length || buf.subarray(peOffset, peOffset + 4).toString("ascii") !== "PE\0\0") {
    return { valid_pe_header: false, note: "DOS MZ stub present without valid PE\\0\\0 signature in read window." };
  }
  const machine = buf.readUInt16LE(peOffset + 4);
  const numSections = buf.readUInt16LE(peOffset + 6);
  const timestamp = buf.readUInt32LE(peOffset + 8);
  const optHeaderSize = buf.readUInt16LE(peOffset + 20);
  const characteristics = buf.readUInt16LE(peOffset + 22);

  const machineMap = { 0x014c: "x86 (i386)", 0x8664: "x86_64 (AMD64)", 0xaa64: "ARM64 (AArch64)", 0x01c4: "ARMv7" };
  const optStart = peOffset + 24;
  let peKind = "unknown";
  let dllCharacteristics = 0;
  let subsystem = 0;
  let entryPointRva = 0;
  let isDotNet = false;

  if (optHeaderSize >= 2 && optStart + optHeaderSize <= buf.length) {
    const optMagic = buf.readUInt16LE(optStart);
    peKind = optMagic === 0x20b ? "PE32+ (64-bit)" : optMagic === 0x10b ? "PE32 (32-bit)" : `0x${optMagic.toString(16)}`;
    if (optHeaderSize >= 72) {
      entryPointRva = buf.readUInt32LE(optStart + 16);
      subsystem = buf.readUInt16LE(optStart + 68);
      dllCharacteristics = buf.readUInt16LE(optStart + 70);
    }
    // Check CLR Runtime Header Data Directory (#14)
    const ddOffset = optMagic === 0x20b ? optStart + 112 : optStart + 96;
    const clrDirOffset = ddOffset + 14 * 8;
    if (clrDirOffset + 8 <= optStart + optHeaderSize) {
      const clrRva = buf.readUInt32LE(clrDirOffset);
      const clrSize = buf.readUInt32LE(clrDirOffset + 4);
      isDotNet = clrRva > 0 && clrSize > 0;
    }
  }

  const sections = [];
  const secStart = optStart + optHeaderSize;
  for (let i = 0; i < Math.min(numSections, 64); i++) {
    const off = secStart + i * 40;
    if (off + 40 > buf.length) break;
    const name = buf.subarray(off, off + 8).toString("ascii").replace(/\0+$/, "");
    const virtualSize = buf.readUInt32LE(off + 8);
    const virtualAddr = buf.readUInt32LE(off + 12);
    const rawSize = buf.readUInt32LE(off + 16);
    const rawPtr = buf.readUInt32LE(off + 20);
    const secChars = buf.readUInt32LE(off + 36);
    sections.push({
      name,
      virtual_size: virtualSize,
      virtual_address: `0x${virtualAddr.toString(16)}`,
      raw_size: rawSize,
      raw_offset: `0x${rawPtr.toString(16)}`,
      executable: Boolean(secChars & 0x20000000),
      readable: Boolean(secChars & 0x40000000),
      writable: Boolean(secChars & 0x80000000),
    });
  }

  return {
    valid_pe_header: true,
    pe_kind: peKind,
    architecture: machineMap[machine] || `0x${machine.toString(16)}`,
    is_dll: Boolean(characteristics & 0x2000),
    is_dotnet_managed: isDotNet,
    entry_point_rva: `0x${entryPointRva.toString(16)}`,
    compile_timestamp_utc: timestamp ? new Date(timestamp * 1000).toISOString() : null,
    subsystem,
    hardening: {
      aslr_dynamic_base: Boolean(dllCharacteristics & 0x0040),
      high_entropy_va: Boolean(dllCharacteristics & 0x0020),
      dep_nx_compat: Boolean(dllCharacteristics & 0x0100),
      control_flow_guard: Boolean(dllCharacteristics & 0x4000),
      no_seh: Boolean(dllCharacteristics & 0x0400),
      force_integrity: Boolean(dllCharacteristics & 0x0080),
    },
    section_count: numSections,
    sections,
  };
}

function parseElfMetadata(buf) {
  if (buf.length < 52 || buf[0] !== 0x7f || buf[1] !== 0x45 || buf[2] !== 0x4c || buf[3] !== 0x46) return null;
  const eiClass = buf[4]; // 1=32-bit, 2=64-bit
  const eiData = buf[5]; // 1=LE, 2=BE
  const read16 = (off) => (eiData === 2 ? buf.readUInt16BE(off) : buf.readUInt16LE(off));
  const read32 = (off) => (eiData === 2 ? buf.readUInt32BE(off) : buf.readUInt32LE(off));
  const eType = read16(16);
  const eMachine = read16(18);

  const typeMap = { 1: "ET_REL (Relocatable)", 2: "ET_EXEC (Executable)", 3: "ET_DYN (Shared/PIE)", 4: "ET_CORE (Core Dump)" };
  const machMap = { 3: "x86", 40: "ARM", 62: "x86_64", 183: "AArch64", 243: "RISC-V" };
  let entryPoint = "0x0";
  if (eiClass === 2 && buf.length >= 32) {
    const val = eiData === 2 ? buf.readBigUInt64BE(24) : buf.readBigUInt64LE(24);
    entryPoint = `0x${val.toString(16)}`;
  } else if (eiClass === 1 && buf.length >= 28) {
    entryPoint = `0x${read32(24).toString(16)}`;
  }

  return {
    bits: eiClass === 2 ? 64 : eiClass === 1 ? 32 : 0,
    endianness: eiData === 2 ? "big-endian" : "little-endian",
    elf_type: typeMap[eType] || `0x${eType.toString(16)}`,
    architecture: machMap[eMachine] || `0x${eMachine.toString(16)}`,
    entry_point: entryPoint,
    hardening: {
      pie_or_shared: eType === 3,
    },
  };
}

function parseWasmMetadata(buf) {
  if (buf.length < 8) return null;
  const version = buf.readUInt32LE(4);
  const sectionNames = {
    0: "custom", 1: "type", 2: "import", 3: "function", 4: "table", 5: "memory",
    6: "global", 7: "export", 8: "start", 9: "element", 10: "code", 11: "data", 12: "data_count",
  };
  const sections = [];
  let off = 8;
  let malformedSection = false;
  while (off < buf.length && sections.length < 64) {
    const id = buf[off++];
    let size = 0;
    let multiplier = 1;
    let bytesRead = 0;
    let terminated = false;
    while (off < buf.length && bytesRead < 5) {
      const byte = buf[off++];
      bytesRead++;
      size += (byte & 0x7f) * multiplier;
      if ((byte & 0x80) === 0) {
        terminated = true;
        break;
      }
      multiplier *= 128;
    }
    if (!terminated || size < 0 || size > 0x7fffffff || off + size > buf.length) {
      malformedSection = true;
      break;
    }
    sections.push({ id, name: sectionNames[id] || `section_${id}`, size_bytes: size });
    off += size;
  }
  return {
    wasm_version: version,
    malformed_section: malformedSection,
    section_count: sections.length,
    sections,
  };
}

function parseZipCentralDirectory(buf) {
  // Locate End of Central Directory (EOCD) signature 0x06054b50 from tail
  let eocd = -1;
  const minPos = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x05 && buf[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) return { valid_zip: false, entries: [], total_entries: 0 };

  const totalEntries = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const entries = [];
  let pos = cdOffset;

  while (pos + 46 <= buf.length && entries.length < Math.min(totalEntries, MAX_ARCHIVE_ENTRIES)) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const uncompSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    entries.push({ path: name, compression_method: method, compressed_bytes: compSize, uncompressed_bytes: uncompSize });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return {
    valid_zip: true,
    total_entries: totalEntries,
    truncated_listing: totalEntries > entries.length,
    entries,
  };
}

function parseAsarHeader(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 4) return null;
  const jsonLen = buf.readUInt32LE(12);
  if (16 + jsonLen > buf.length) return null;
  try {
    const header = JSON.parse(buf.subarray(16, 16 + jsonLen).toString("utf8"));
    const entries = [];
    let maxDepthExceeded = false;
    const walk = (node, prefix = "", depth = 0) => {
      if (depth > MAX_ASAR_DEPTH) {
        maxDepthExceeded = true;
        return;
      }
      if (!node || typeof node !== "object" || entries.length >= MAX_ARCHIVE_ENTRIES) return;
      const files = node.files;
      if (!files || typeof files !== "object") return;
      for (const [name, meta] of Object.entries(files)) {
        if (entries.length >= MAX_ARCHIVE_ENTRIES) break;
        const p = prefix ? `${prefix}/${name}` : name;
        if (meta && typeof meta === "object" && meta.files) {
          walk(meta, p, depth + 1);
        } else {
          entries.push({
            path: p,
            size_bytes: Number(meta?.size || 0),
            unpacked: Boolean(meta?.unpacked),
            offset: meta?.offset !== undefined ? String(meta.offset) : null,
          });
        }
      }
    };
    walk(header, "", 0);
    return {
      valid_asar: true,
      header_json_bytes: jsonLen,
      entry_count: entries.length,
      truncated_depth: maxDepthExceeded,
      entries,
    };
  } catch {
    return { valid_asar: false, entries: [] };
  }
}

const SENSITIVE_URL_PARAM_RE = /(?:key|token|secret|auth|pass|pwd|sig|signature|jwt|session|cred|bearer|code|private)/i;

const STRING_SCRUB_PATTERNS = [
  { id: "OPENAI", regex: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/g },
  { id: "AWS", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { id: "GITHUB", regex: /\bgh[pousr]_[A-Za-z0-9]{24,}\b/g },
  { id: "GITHUB_FINE_PAT", regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { id: "GITLAB_PAT", regex: /\bglpat-[A-Za-z0-9_-]{12,}\b/g },
  { id: "STRIPE", regex: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g },
  { id: "SLACK", regex: /\bxox[baprs]-[A-Za-z0-9-]{12,}\b/g },
  { id: "GOOGLE_API", regex: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  {
    id: "PRIVATE_KEY",
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |ED25519 )?PRIVATE KEY-----(?:[\s\S]*?-----END (?:RSA |EC |OPENSSH |ED25519 )?PRIVATE KEY-----|[^\r\n"'`]*)/g,
  },
  { id: "BEARER", regex: /\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi },
  {
    id: "BASIC_AUTH",
    regex: /(?:[Aa]uthorization\s*:\s*)?\b[Bb]asic\s+(?=[A-Za-z0-9+/=]{12,}(?:$|[\s"'`,;)]))(?![a-z]{12,}(?:$|[\s"'`,;)]))(?=[A-Za-z0-9+/=]*(?:[A-Z][a-z]|[a-z][A-Z]|[0-9+/=]))[A-Za-z0-9+/]{10,}={0,2}(?=$|[\s"'`,;)])/g,
  },
  { id: "JWT", regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { id: "URL_CRED", regex: /\b[a-z][a-z0-9+.-]*:\/\/[^/\s@]+@/gi },
];

function scrubRawSecretPatterns(str) {
  let out = String(str || "");
  let redacted = false;
  for (const pat of STRING_SCRUB_PATTERNS) {
    out = out.replace(pat.regex, () => {
      redacted = true;
      return `[REDACTED_SECRET:${pat.id}]`;
    });
  }
  return { value: out, redacted };
}

function sanitizeExtractedUrl(rawUrl) {
  let candidate = String(rawUrl || "").slice(0, 260);
  let redacted = false;
  try {
    const u = new URL(candidate);
    if (u.username || u.password) {
      u.username = "";
      u.password = "";
      redacted = true;
    }
    if (u.search) {
      const uniqueKeys = [...new Set(u.searchParams.keys())];
      for (const k of uniqueKeys) {
        const vals = u.searchParams.getAll(k);
        const shouldRedact =
          SENSITIVE_URL_PARAM_RE.test(k) || vals.some((v) => scrubRawSecretPatterns(v).redacted);
        if (shouldRedact) {
          u.searchParams.set(k, "[REDACTED]");
          redacted = true;
        }
      }
    }
    if (u.hash && u.hash.length > 1) {
      let nextHash = u.hash.replace(
        /([#?&])([A-Za-z0-9_.-]+)=([^&#\s]+)/g,
        (full, sep, key, val) => {
          if (SENSITIVE_URL_PARAM_RE.test(key) || scrubRawSecretPatterns(val).redacted) {
            redacted = true;
            return `${sep}${key}=[REDACTED]`;
          }
          return full;
        }
      );
      const hashScrub = scrubRawSecretPatterns(nextHash);
      if (hashScrub.redacted) {
        nextHash = hashScrub.value;
        redacted = true;
      }
      u.hash = nextHash;
    }
    candidate = u.toString();
  } catch {
    // Non-URL literal; fall through to regex secret scrub
  }
  const scrubbed = scrubRawSecretPatterns(candidate);
  return { value: scrubbed.value, redacted: redacted || scrubbed.redacted };
}

function scrubExtractedString(str) {
  let out = String(str || "");
  let redacted = false;

  // 1. Scrub embedded URLs (credentials, query params, and OAuth/SPA hash fragments)
  out = out.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`<>)]{4,260}/gi, (match) => {
    const res = sanitizeExtractedUrl(match);
    if (res.redacted) redacted = true;
    return res.value;
  });

  // 2. Scrub standalone or truncated sensitive query/fragment assignments (?api_key=..., #access_token=...)
  out = out.replace(/([?&#])([A-Za-z0-9_.-]+)=([^&#\s"'`<>]+)/g, (full, sep, key, val) => {
    if (SENSITIVE_URL_PARAM_RE.test(key) && val !== "[REDACTED]" && val !== "%5BREDACTED%5D") {
      redacted = true;
      return `${sep}${key}=[REDACTED]`;
    }
    return full;
  });

  // 3. Scrub token/key/URL credential patterns
  const patRes = scrubRawSecretPatterns(out);
  return { value: patRes.value, redacted: redacted || patRes.redacted };
}

function extractPrintableStrings(buf, minLen = 6, maxCount = MAX_STRINGS) {
  const found = [];
  const seen = new Set();
  let start = -1;
  let redactedCount = 0;
  let inPrivateKeyPem = false;
  const limit = Math.min(buf.length, 2 * 1024 * 1024);

  for (let i = 0; i <= limit; i++) {
    const b = i < limit ? buf[i] : 0;
    const printable = b >= 0x20 && b <= 0x7e;
    if (printable) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      const len = i - start;
      if (len >= minLen) {
        const rawStr = buf.subarray(start, Math.min(i, start + 180)).toString("ascii").trim();
        if (rawStr.length >= minLen) {
          let scrubbed;
          let redacted;
          if (/-----BEGIN (?:RSA |EC |OPENSSH |ED25519 )?PRIVATE KEY-----/.test(rawStr)) {
            inPrivateKeyPem = !/-----END (?:RSA |EC |OPENSSH |ED25519 )?PRIVATE KEY-----/.test(rawStr);
            const res = scrubExtractedString(rawStr);
            scrubbed = res.value;
            redacted = true;
          } else if (inPrivateKeyPem) {
            if (/-----END (?:RSA |EC |OPENSSH |ED25519 )?PRIVATE KEY-----/.test(rawStr)) {
              inPrivateKeyPem = false;
              scrubbed = "[REDACTED_SECRET:PRIVATE_KEY_END]";
              redacted = true;
            } else if (/^[A-Za-z0-9+/=]{12,}$/.test(rawStr)) {
              scrubbed = "[REDACTED_SECRET:PRIVATE_KEY_BODY]";
              redacted = true;
            } else {
              inPrivateKeyPem = false;
              const res = scrubExtractedString(rawStr);
              scrubbed = res.value;
              redacted = res.redacted;
            }
          } else {
            const res = scrubExtractedString(rawStr);
            scrubbed = res.value;
            redacted = res.redacted;
          }
          if (redacted) redactedCount++;
          if (!seen.has(scrubbed)) {
            seen.add(scrubbed);
            found.push({ offset: `0x${start.toString(16)}`, value: scrubbed });
            if (found.length >= maxCount) break;
          }
        }
      }
      start = -1;
    }
  }
  return { strings: found, redactedCount };
}

// =========================================================================
// 4. Byte Entropy Analysis (4 KiB Windowed Shannon Entropy)
// =========================================================================

function shannonEntropy(slice) {
  if (!slice || slice.length === 0) return 0;
  const counts = new Uint32Array(256);
  for (let i = 0; i < slice.length; i++) counts[slice[i]]++;
  let ent = 0;
  const len = slice.length;
  for (let i = 0; i < 256; i++) {
    if (counts[i] === 0) continue;
    const p = counts[i] / len;
    ent -= p * Math.log2(p);
  }
  return Number(ent.toFixed(4));
}

function analyzeJsSourceText(source, relPath) {
  const imports = new Set();
  const ipcChannels = new Set();
  const urls = new Set();
  const apiOrigins = new Set();
  const exportsList = new Set();
  let redactedTokens = 0;

  const addScrubbed = (set, rawVal) => {
    const s = scrubExtractedString(rawVal);
    if (s.redacted) redactedTokens++;
    set.add(s.value);
  };

  const fromImportRe = /\bfrom\s+["'`]([^"'`\n]{1,180})["'`]/g;
  for (const m of source.matchAll(fromImportRe)) addScrubbed(imports, m[1]);
  const bareImportRe = /\bimport\s+["'`]([^"'`\n]{1,180})["'`]/g;
  for (const m of source.matchAll(bareImportRe)) addScrubbed(imports, m[1]);
  const callImportRe = /\b(?:require|import)\s*\(\s*["'`]([^"'`\n]{1,180})["'`]\s*\)/g;
  for (const m of source.matchAll(callImportRe)) addScrubbed(imports, m[1]);

  const ipcRe = /(?:ipcRenderer|ipcMain|contextBridge)\.(?:invoke|send|sendSync|on|once|handle|handleOnce|exposeInMainWorld)\s*\(\s*["'`]([^"'`\n]{1,120})["'`]/g;
  for (const m of source.matchAll(ipcRe)) addScrubbed(ipcChannels, m[1]);

  const urlRe = /https?:\/\/[^\s"'`<>)]{1,220}/g;
  for (const m of source.matchAll(urlRe)) {
    const sanitized = sanitizeExtractedUrl(m[0]);
    if (sanitized.redacted) redactedTokens++;
    urls.add(sanitized.value);
    try {
      const parsedOrigin = new URL(sanitized.value).origin;
      const scrubbedOrigin = scrubRawSecretPatterns(parsedOrigin);
      if (scrubbedOrigin.redacted) redactedTokens++;
      apiOrigins.add(scrubbedOrigin.value);
    } catch {
      // ignore malformed URL candidate
    }
  }

  const exportRe = /export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  for (const m of source.matchAll(exportRe)) exportsList.add(m[1]);

  const sourceMapMatch = source.match(/\/\/[#@]\s*sourceMappingURL=([^\s]+)/);
  const scrubbedMap = sourceMapMatch ? sanitizeExtractedUrl(sourceMapMatch[1]) : null;
  if (scrubbedMap?.redacted) redactedTokens++;

  return {
    path: relPath,
    bytes: Buffer.byteLength(source, "utf8"),
    lines: source.split(/\r?\n/).length,
    redacted_tokens: redactedTokens,
    imports: [...imports].slice(0, 80),
    exports: [...exportsList].slice(0, 80),
    ipc_channels: [...ipcChannels].slice(0, 50),
    urls: [...urls].slice(0, 40),
    api_origins: [...apiOrigins].slice(0, 30),
    source_map_ref: scrubbedMap ? scrubbedMap.value : null,
  };
}

function compareArtifactsCore({ leftEvidence, rightEvidence } = {}) {
  if (!leftEvidence?.subject || !rightEvidence?.subject) {
    throw new Error("Both leftEvidence and rightEvidence records with subject metadata are required.");
  }
  const sameSha = leftEvidence.subject.sha256 === rightEvidence.subject.sha256;
  const sizeDelta = Number(rightEvidence.subject.size_bytes || 0) - Number(leftEvidence.subject.size_bytes || 0);
  const formatChanged = leftEvidence.subject.format !== rightEvidence.subject.format;

  const leftImports = new Set(leftEvidence.normalized_result?.unique_imports || leftEvidence.normalized_result?.parsed?.imports || []);
  const rightImports = new Set(rightEvidence.normalized_result?.unique_imports || rightEvidence.normalized_result?.parsed?.imports || []);
  const addedImports = [...rightImports].filter((x) => !leftImports.has(x));
  const removedImports = [...leftImports].filter((x) => !rightImports.has(x));

  const leftIpc = new Set(leftEvidence.normalized_result?.ipc_channels || leftEvidence.normalized_result?.parsed?.ipc_channels || []);
  const rightIpc = new Set(rightEvidence.normalized_result?.ipc_channels || rightEvidence.normalized_result?.parsed?.ipc_channels || []);
  const addedIpc = [...rightIpc].filter((x) => !leftIpc.has(x));
  const removedIpc = [...leftIpc].filter((x) => !rightIpc.has(x));

  const verdict = sameSha ? "unchanged" : "changed";
  const combinedSha = crypto
    .createHash("sha256")
    .update(`${leftEvidence.evidence_id}:${rightEvidence.evidence_id}`)
    .digest("hex");

  return buildEvidenceRecord({
    operation: "compare_artifacts",
    subject: {
      label: `${leftEvidence.subject.label} <-> ${rightEvidence.subject.label}`,
      sha256: combinedSha,
      left_evidence_id: leftEvidence.evidence_id,
      right_evidence_id: rightEvidence.evidence_id,
      format: "comparison",
    },
    coverage: {
      scope: leftEvidence.coverage?.scope === rightEvidence.coverage?.scope ? leftEvidence.coverage?.scope || "root" : "mixed",
      status:
        leftEvidence.coverage?.status === "complete" && rightEvidence.coverage?.status === "complete"
          ? "complete"
          : "partial",
    },
    observations: [
      `Left SHA-256: ${leftEvidence.subject.sha256} (${leftEvidence.subject.size_bytes} bytes, ${leftEvidence.subject.format}).`,
      `Right SHA-256: ${rightEvidence.subject.sha256} (${rightEvidence.subject.size_bytes} bytes, ${rightEvidence.subject.format}).`,
    ],
    derivations: [
      `Verdict: ${verdict} · Size delta: ${sizeDelta >= 0 ? "+" : ""}${sizeDelta} bytes · Format changed: ${formatChanged}.`,
      `Import delta: +${addedImports.length} / -${removedImports.length} · IPC channel delta: +${addedIpc.length} / -${removedIpc.length}.`,
    ],
    inferences: [],
    unknowns: ["Static artifact equality does not establish identical runtime behavior when external configs or dependencies differ."],
    limitations: [],
    normalizedResult: {
      verdict,
      same_sha256: sameSha,
      size_delta_bytes: sizeDelta,
      format_changed: formatChanged,
      added_imports: addedImports.slice(0, 50),
      removed_imports: removedImports.slice(0, 50),
      added_ipc_channels: addedIpc.slice(0, 50),
      removed_ipc_channels: removedIpc.slice(0, 50),
    },
  });
}

// =========================================================================
// 9. Host Deep-Analysis Provider Readiness Probe (Async, Cached, Non-Blocking)
// =========================================================================
const PROVIDER_CACHE_TTL_MS = 60_000;
let cachedProviderProbes = null;
let cachedProviderAt = 0;
let inflightProviderProbe = null;


// ———————————————————————————— the lattice surfaces ————————————————————————————
function toBuf(o) {
  if (o?.hex) return Buffer.from(String(o.hex), "hex");
  if (o?.base64) return Buffer.from(String(o.base64), "base64");
  if (typeof o?.text === "string") return Buffer.from(o.text, "utf8");
  return Buffer.alloc(0);
}
export function reaDetectFormat(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return detectArtifactFormat(toBuf(o), String(o?.label ?? ""));
}
export function reaParseBinary(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const buf = toBuf(o);
  const format = detectArtifactFormat(buf, String(o?.label ?? ""));
  let parsed = null;
  try {
    if (format.format === "pe") parsed = parsePeMetadata(buf);
    else if (format.format === "elf") parsed = parseElfMetadata(buf);
    else if (format.format === "wasm") parsed = parseWasmMetadata(buf);
    else if (format.family === "archive") parsed = parseZipCentralDirectory(buf);
    else if (format.format === "asar") parsed = parseAsarHeader(buf);
  } catch (e) {
    return { ok: false, format, error: String((e as Error).message).slice(0, 200) };
  }
  return { ok: true, format, parsed };
}
export function reaExtractStrings(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const r = extractPrintableStrings(toBuf(o), Number(o?.minLen) || 6);
  return { ok: true, strings: r.strings, redactedCount: r.redactedCount };
}
export function reaShannonEntropy(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, entropy: shannonEntropy(toBuf(o)) };
}
export function reaAnalyzeJs(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return analyzeJsSourceText(String(o?.source ?? (typeof opts === "string" ? opts : "")), String(o?.relPath ?? "input.js"));
}
export function reaCompareArtifacts(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return compareArtifactsCore({ leftEvidence: o?.left, rightEvidence: o?.right });
}
export function reaScrubSecrets(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, scrubbed: scrubRawSecretPatterns(String(o?.text ?? (typeof opts === "string" ? opts : ""))) };
}
