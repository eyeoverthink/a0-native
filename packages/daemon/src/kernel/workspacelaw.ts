// ————————————————————————————————————————————————————————————————
// workspacelaw.ts — the traversal defense law, extracted VERBATIM
// from fraymus team/workspace.js. the complete windows-aware path
// validation algebra: nul bytes rejected, absolute paths prohibited
// (drive letters, unc, posix), traversal segments prohibited,
// control chars + ntfs alternate-data-stream colons rejected,
// trailing dots/spaces rejected, reserved device names rejected
// (con, prn, aux, nul, com1-9, lpt1-9, conin$, conout$). the pure
// validation core — filesystem resolution stays runtime-side.
// ————————————————————————————————————————————————————————————————

function normalizeRelWorkspacePath(rawPath) {
  const raw = String(rawPath || "");
  if (raw.includes("\0")) {
    throw new Error("Invalid NUL byte in workspace path.");
  }
  const normalizedSlashes = raw.trim().replace(/\\/g, "/");
  if (
    /^[a-zA-Z]:/.test(normalizedSlashes) ||
    normalizedSlashes.startsWith("//") ||
    (normalizedSlashes.startsWith("/") && !normalizedSlashes.startsWith("/workspace/"))
  ) {
    throw new Error("Absolute paths outside /workspace are prohibited.");
  }
  const cleaned = normalizedSlashes
    .replace(/^\/workspace\/+/, "")
    .replace(/^\.\/+/, "")
    .replace(/\/+/g, "/")
    .replace(/\/+$/, "");
  if (!cleaned || cleaned === ".") {
    throw new Error("A valid relative file path inside /workspace is required.");
  }
  const segments = cleaned.split("/");
  if (segments.some((seg) => seg === ".." || seg === ".")) {
    throw new Error("Path traversal segments are prohibited in /workspace.");
  }
  const WIN_INVALID_CHAR_RE = /[<>:"|?*]/;
  const hasControlChar = (seg) => {
    for (let i = 0; i < seg.length; i += 1) {
      if (seg.charCodeAt(i) < 0x20) return true;
    }
    return false;
  };
  const WIN_RESERVED_RE = /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9]|CONIN\$|CONOUT\$)(?:\s*\.|$)/i;
  if (segments.some((seg) => WIN_INVALID_CHAR_RE.test(seg) || hasControlChar(seg))) {
    throw new Error("Invalid filename characters (including colons and NTFS alternate data streams) are prohibited in /workspace.");
  }
  if (segments.some((seg) => /[. ]$/.test(seg) || WIN_RESERVED_RE.test(seg))) {
    throw new Error("Trailing dots, trailing spaces, and reserved device names are prohibited in /workspace.");
  }
  return cleaned;
}

function canonicalVaultKeyName(keyName) {
  return String(keyName || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "_");
}


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function workspaceNormalizePath(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  try {
    return { ok: true, normalized: normalizeRelWorkspacePath(String(o?.path ?? (typeof opts === "string" ? opts : ""))) };
  } catch (e) {
    return { ok: false, error: String((e as Error).message) };
  }
}
export function workspaceCanonicalVaultKey(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, canonical: canonicalVaultKeyName(String(o?.key ?? (typeof opts === "string" ? opts : ""))) };
}
