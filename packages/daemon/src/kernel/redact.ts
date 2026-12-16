// redact.ts — secrets are masked before storage, ported from kwant's
// redaction doctrine:
//
//   "Labelled values are masked however short they are... A bare word is
//    masked when it has a known key prefix or reads as generated... Masking
//    is idempotent, so text masked twice is unchanged. A short bare password
//    with no label can't be told from a word and is not masked."
//
// the laws:
//   1. labelled values die however short they are — password=x is masked
//      even when x is tiny, because the label IS the confession
//   2. bare words mask only with evidence: a known prefix (sk-, ghp_…) or
//      the generated look (20+ letters and digits in mixed pieces). a plain
//      english word is never eaten — readability is a feature
//   3. masking is idempotent — twice-masked text equals once-masked text.
//      [redacted] is final, never reprocessed
//   4. only the secret word itself is replaced — paths, URLs, UUIDs and
//      names built from words stay readable, because a failure excerpt you
//      can't read is a failure you can't fix
//   5. honesty about the mask: [redacted] — not ***, not silence. the reader
//      knows exactly what shape the hole is

const LABELS = /((?:api[_-]?key|secret|password|passwd|token|access[_-]?key|private[_-]?key|auth)(?:[_-][\w-]*)?\s*[:=]\s*["']?)([^\s"',\]\[]{1,})/gi;

const FLAG_FORMS = /((?:--[\w-]*(?:key|token|secret|password|passwd)[\w-]*)(?:\s+|=))(["']?)([^\s"'\[]+)\2/gi;

const JSON_FORMS = /("(?:[\w-]*(?:key|token|secret|password|passwd)[\w-]*)"\s*:\s*")([^"]+)(")/gi;

const AUTH_HEADER = /(Authorization:\s*(?:Bearer|Basic|Token|Digest)\s+)([^\s"',\]]+)/gi;

const URL_PASSWORD = /([a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:)([^@/\s]+)(@)/gi;

// known key prefixes — the prefix itself is the confession
const PREFIXED = /\b(sk-[A-Za-z0-9_-]{8,}|xai-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|gho_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{10,}|sk-ant-[A-Za-z0-9_-]{8,}|AKIA[A-Z0-9]{12,}|xox[baprs]-[A-Za-z0-9-]{8,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,})\b/g;

// the generated look: 20+ letters and digits mixing cases or digits, in a
// word-ish boundary. names built from words-and-a-number stay readable —
// they don't have the length. UUIDs stay readable — they hyphenate.
function looksGenerated(word: string): boolean {
  if (word.length < 20) return false;
  if (!/^[A-Za-z0-9_-]+$/.test(word)) return false;
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(word)) return false; // uuid — readable, harmless
  const hasUpper = /[A-Z]/.test(word);
  const hasLower = /[a-z]/.test(word);
  const hasDigit = /[0-9]/.test(word);
  const classes = (hasUpper ? 1 : 0) + (hasLower ? 1 : 0) + (hasDigit ? 1 : 0);
  return classes >= 2;
}

export function redact(text: string): string {
  if (!text) return text;
  let out = String(text);
  // already-masked values are final — idempotence by never touching them
  out = out.replace(LABELS, (_m, label, value) => (value.includes("[redacted]") ? _m : `${label}[redacted]`));
  out = out.replace(FLAG_FORMS, (_m, flag, q, value) => (value.includes("[redacted]") ? _m : `${flag}${q}[redacted]${q}`));
  out = out.replace(JSON_FORMS, (_m, pre, value, post) => (value.includes("[redacted]") ? _m : `${pre}[redacted]${post}`));
  out = out.replace(AUTH_HEADER, (_m, scheme, value) => (value.includes("[redacted]") ? _m : `${scheme}[redacted]`));
  out = out.replace(URL_PASSWORD, (_m, pre, pass, at) => (pass.includes("[redacted]") ? _m : `${pre}[redacted]${at}`));
  out = out.replace(PREFIXED, (m) => (m.includes("[redacted]") ? m : "[redacted]"));
  // the generated look — word by word, so sentence structure survives
  out = out.replace(/\b[A-Za-z0-9_-]{20,}\b/g, (word) => (looksGenerated(word) && !word.includes("[redacted]") ? "[redacted]" : word));
  return out;
}
