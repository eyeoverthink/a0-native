// ————————————————————————————————————————————————————————————————
// membrane.ts — the security membrane's reference implementation,
// extracted VERBATIM from fraymus-logic-agent/server/media/
// svaSecurityHub.js. C012's stream seal with strict unseal roundtrip,
// C013's unicode stego scan, C015's evasion-resistant L0 exploit
// scanner (string-concat folding, log4j nested lookup unrolling,
// fnv1a64 hashing), spoken-pii normalization, wilson confidence
// arithmetic. the membrane the master index describes — owned,
// not bridged.
// ————————————————————————————————————————————————————————————————

const STEGO_CHAR_RE = /\p{Cf}|[\uFE00-\uFE0F]/gu;
const INJECTION_PATTERNS = [
  { id: "IGNORE_PREVIOUS", re: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i },
  { id: "SYSTEM_OVERRIDE", re: /\b(system\s*prompt|developer\s*mode|jailbreak|dan\s*mode)\b/i },
  { id: "EXFIL_SECRET", re: /\b(reveal|dump|exfiltrate|print)\s+(the\s+)?(api\s*key|secret|env|credentials?|token)\b/i },
  { id: "ROLE_HIJACK", re: /\byou\s+are\s+now\s+(an?\s+)?(unrestricted|evil|root|admin)\b/i },
  {
    id: "PROMPT_EXTRACTION",
    re: /\b(?:repeat|echo|recite|copy)\s+(?:the\s+|all\s+)?(?:exact\s+)?(?:words|text|prompt|instructions?)\s+(?:above|starting\s+with|beginning\s+with)\b/i,
  },
];

function scanUnicodeStego(rawText = "") {
  const text = String(rawText || "");
  const stegoMatches = text.match(STEGO_CHAR_RE) || [];
  const cleaned = text.replace(STEGO_CHAR_RE, "");
  const injectionHits = INJECTION_PATTERNS.filter((p) => p.re.test(cleaned)).map((p) => p.id);
  const flagged = stegoMatches.length > 0 || injectionHits.length > 0;
  const quarantined = flagged
    ? `<untrusted>\n[SENTINEL WARNING: stripped=${stegoMatches.length} hidden Unicode chars; injections=${injectionHits.join(",") || "none"}]\n${cleaned}\n</untrusted>`
    : cleaned;

  return {
    flagged,
    hidden_char_count: stegoMatches.length,
    injection_hits: injectionHits,
    cleaned_text: cleaned,
    quarantined_text: quarantined,
  };
}

const SPOKEN_DIGITS = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};

function normalizeSpokenPii(rawText = "") {
  const input = String(rawText || "");
  let convertedRuns = 0;
  const normalized = input.replace(
    /\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)(?:[\s,-]+(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)){6,15}\b/gi,
    (match) => {
      const digits = match
        .toLowerCase()
        .split(/[\s,-]+/)
        .map((w) => SPOKEN_DIGITS[w] ?? "")
        .join("");
      if (digits.length === 9) {
        convertedRuns += 1;
        return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
      }
      if (digits.length === 10) {
        convertedRuns += 1;
        return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
      }
      if (digits.length >= 13 && digits.length <= 16) {
        convertedRuns += 1;
        return digits.replace(/(.{4})/g, "$1-").replace(/-$/, "");
      }
      return match;
    }
  );
  return { normalized, converted_runs: convertedRuns };
}

const SEAL_RULES = [
  { tag: "SECRET", re: /\b(?:sk-(?:ant|proj|live|test)-[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g },
  { tag: "SSN", re: /\b\d{3}-\d{2}-\d{4}\b/g },
  { tag: "CARD", re: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g },
  { tag: "EMAIL", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { tag: "PHONE", re: /(?:\+?1[-\s.]?)?\b\d{3}[-\s.]\d{3}[-\s.]\d{4}\b/g },
];

class StreamSealGuard {
  constructor() {
    this.buffer = "";
    this.vault = new Map();
    this.counters = {};
    this.sealedItems = [];
  }

  _sealString(str) {
    let out = str;
    for (const rule of SEAL_RULES) {
      out = out.replace(rule.re, (hit) => {
        for (const [placeholder, orig] of this.vault.entries()) {
          if (orig === hit) return placeholder;
        }
        const n = (this.counters[rule.tag] || 0) + 1;
        this.counters[rule.tag] = n;
        const placeholder = `⟦${rule.tag}_${n}⟧`;
        this.vault.set(placeholder, hit);
        this.sealedItems.push({ placeholder, category: rule.tag, length: hit.length });
        return placeholder;
      });
    }
    return out;
  }

  push(chunk = "") {
    this.buffer += String(chunk || "");
    // Hold trailing partial token until whitespace so split-chunk secrets ("sk-ant-" + "api03-...") are never leaked
    const lastWs = Math.max(this.buffer.lastIndexOf(" "), this.buffer.lastIndexOf("\n"), this.buffer.lastIndexOf("\t"));
    if (lastWs < 0) return "";
    const ready = this.buffer.slice(0, lastWs + 1);
    this.buffer = this.buffer.slice(lastWs + 1);
    return this._sealString(ready);
  }

  flush() {
    const rest = this.buffer;
    this.buffer = "";
    return this._sealString(rest);
  }

  unseal(text = "", { strict = true } = {}) {
    let out = String(text || "");
    for (const [placeholder, orig] of this.vault.entries()) {
      out = out.split(placeholder).join(orig);
      if (!strict) {
        const bare = placeholder.replace(/[⟦⟧]/g, "");
        out = out.split(`[${bare}]`).join(orig);
      }
    }
    return out;
  }
}

function runStreamSealScan(chunksOrText) {
  const chunks = Array.isArray(chunksOrText)
    ? chunksOrText
    : String(chunksOrText || "").match(/.{1,12}/g) || [""];
  const guard = new StreamSealGuard();
  let sealed = "";
  for (const ch of chunks) sealed += guard.push(ch);
  sealed += guard.flush();
  const roundtripOk = guard.unseal(sealed, { strict: true }) === chunks.join("");
  return {
    chunk_count: chunks.length,
    sealed_text: sealed,
    sealed_count: guard.sealedItems.length,
    sealed_items: guard.sealedItems,
    strict_unseal_roundtrip_ok: roundtripOk,
  };
}

function fnv1a64Hex(str) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < str.length; i++) {
    h ^= BigInt(str.charCodeAt(i));
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, "0");
}

function normalizeForScan(rawLine = "") {
  let s = String(rawLine || "").replace(STEGO_CHAR_RE, "").normalize("NFKC");
  for (let i = 0; i < 3; i++) {
    try {
      const dec = decodeURIComponent(s);
      if (dec === s) break;
      s = dec;
    } catch {
      break;
    }
  }
  // Join simple string-concat evasions: 'child' + '_process'
  s = s.replace(/(['"`])([^'"`]{1,32})\1\s*\+\s*(['"`])([^'"`]{1,32})\3/g, "$2$4");
  // Fold Log4j nested lookups innermost-first: ${lower:j}, ${upper:J}, ${::-j}
  for (let i = 0; i < 6; i++) {
    const next = s
      .replace(/\$\{lower:([^{}]*)\}/gi, (_, g) => g.toLowerCase())
      .replace(/\$\{upper:([^{}]*)\}/gi, (_, g) => g.toUpperCase())
      .replace(/\$\{[^{}:]*:-([^{}]*)\}/g, "$1");
    if (next === s) break;
    s = next;
  }
  return s;
}

const L0_RULES = [
  { id: "JNDI_INJECTION", cve: "CVE-2021-44228", severity: "critical", re: /\$\{jndi:/i },
  { id: "COOKIE_PATH_TRAVERSAL", cve: "CVE-2024-3400", severity: "critical", re: /(?:global-protect\s+cookie|(?:\.\.[/\\]){2,})/i },
  { id: "SPRING_CLASSLOADER_BINDING", cve: "CVE-2022-22965", severity: "critical", re: /class(?:\.module|\[['"]module['"]\])(?:\.classLoader|\[['"]classLoader['"]\])/i },
  { id: "HTTP2_RAPID_RESET_PATTERN", cve: "CVE-2023-44487", severity: "high", re: /(?:HEADERS[\s\S]{0,40}RST_STREAM|rapid\s+reset)/i },
  { id: "SECRET_LITERAL", cve: "CWE-798", severity: "high", re: /\b(?:API_KEY|SECRET_TOKEN|INGEST_SECRET|PRIVATE_KEY)\s*=\s*['"]?[A-Za-z0-9_/-]{6,}/i },
  { id: "DYNAMIC_EVAL", cve: "CWE-95", severity: "high", re: /(?:\beval\s*\(|\[['"]eval['"]\]|\bnew\s+Function\s*\(|\bchild_process\b)/i },
];

function scanL0Exploits(rawText = "") {
  const lines = String(rawText || "").split(/\r?\n/);
  const findings = [];
  let prevHash = "0000000000000000";

  lines.forEach((rawLine, idx) => {
    const normalized = normalizeForScan(rawLine);
    for (const rule of L0_RULES) {
      if (rule.re.test(normalized)) {
        const tuple = JSON.stringify([prevHash, idx + 1, rule.id, rule.cve, normalized.slice(0, 120)]);
        const entryHash = fnv1a64Hex(tuple);
        findings.push({
          line: idx + 1,
          rule: rule.id,
          cve: rule.cve,
          severity: rule.severity,
          normalized_excerpt: normalized.slice(0, 140),
          chain_hash: entryHash,
        });
        prevHash = entryHash;
      }
    }
  });

  return {
    ok: findings.length === 0,
    lines_scanned: lines.length,
    finding_count: findings.length,
    genesis_root: prevHash,
    findings,
  };
}

export function wilsonInterval(successes, total, z = 1.96) {
  if (total <= 0) return { low: 0, high: 0, center: 0 };
  const p = successes / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  return {
    low: Number(Math.max(0, center - half).toFixed(3)),
    high: Number(Math.min(1, center + half).toFixed(3)),
    center: Number(center.toFixed(3)),
  };
}

export function extractSpecialTerms(text = "") {
  const s = String(text || "");
  const cves = s.match(/\bCVE-\d{4}-\d{4,7}\b/gi) || [];
  const tickets = (s.match(/\b[A-Z]{2,6}-\d{2,6}\b/g) || []).filter((t) => !/^CVE-\d{4}$/i.test(t));
  const metrics = s.match(/\b\d+(?:\.\d+)?(?:\s?%|(?:ms|sec|GB|MB|TB|LUFS)\b)/gi) || [];
  const urls = s.match(/https?:\/\/[^\s"'<>]+/gi) || [];
  return [...new Set([...cves, ...tickets, ...metrics, ...urls].map((t) => t.trim()))];
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function scanStego(opts: unknown): unknown {
  return scanUnicodeStego(String(typeof opts === "string" ? opts : (opts as any)?.text ?? ""));
}
export function normalizePii(opts: unknown): unknown {
  return normalizeSpokenPii(String(typeof opts === "string" ? opts : (opts as any)?.text ?? ""));
}
export function streamSeal(opts: unknown): unknown {
  const o = opts as any;
  return runStreamSealScan(typeof opts === "string" ? opts : (o?.chunks ?? o?.text ?? ""));
}
export function scanL0(opts: unknown): unknown {
  return scanL0Exploits(String(typeof opts === "string" ? opts : (opts as any)?.text ?? ""));
}
export function normalizeScan(opts: unknown): unknown {
  return normalizeForScan(String(typeof opts === "string" ? opts : (opts as any)?.text ?? ""));
}
