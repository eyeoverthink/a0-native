// ————————————————————————————————————————————————————————————————
// streamguard.ts — the cross-token boundary defense, extracted
// VERBATIM from @eyeoverthink/sva-gate stream-guard.js. secrets and
// pii split across arbitrary token boundaries ("sk-" + "ant-...")
// must never leak mid-stream: tail-hold arithmetic answers how many
// trailing characters could be the start of a split secret, an
// accumulating token, a partial digit run (ssn/phone/card), or a
// partial email — so the stream holds them back until resolved.
// ————————————————————————————————————————————————————————————————

const SECRET_PREFIXES = [
  'sk-ant-',
  'sk-proj-',
  'sk-',
  'AIza',
  'ghp_',
  'gho_',
  'github_pat_',
  'AKIA',
  'xoxb-',
  'xoxp-',
  'Bearer ',
  '-----BEGIN ',
];

const MAX_PREFIX_LEN = Math.max(...SECRET_PREFIXES.map((p) => p.length));
const CRED_CHAR = /[A-Za-z0-9_\-./+=:]/;

// Returns how many trailing characters of `text` could be the start of a split secret prefix,
// an in-progress token/key, an email local-part, or a partial SSN/phone/card digit run.
function tailHoldLength(text) {
  if (!text) return 0;
  let hold = 0;

  // 1. Partial match against any known secret prefix (e.g. trailing "sk-" or "ghp")
  const maxCheck = Math.min(text.length, MAX_PREFIX_LEN);
  for (const pfx of SECRET_PREFIXES) {
    for (let len = 1; len <= Math.min(pfx.length, maxCheck); len++) {
      if (text.endsWith(pfx.slice(0, len))) hold = Math.max(hold, len);
    }
  }

  // 2. Active secret prefix still accumulating token chars right up to the end of the chunk
  for (const pfx of SECRET_PREFIXES) {
    const idx = text.lastIndexOf(pfx);
    if (idx !== -1) {
      const tail = text.slice(idx);
      if (/^[A-Za-z0-9_\-./+=: ]+$/.test(tail) && tail.length < 256) {
        hold = Math.max(hold, tail.length);
      }
    }
  }

  // 3. Partial trailing digit/separator run (could become SSN 123-45-6789, phone, or card number)
  const digitTail = text.match(/[+\d][\d\s.\-()]{0,22}$/);
  if (digitTail) hold = Math.max(hold, digitTail[0].length);

  // 4. Partial trailing email-like token containing '@' or identifier before '@'
  const emailTail = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]*$/);
  if (emailTail) hold = Math.max(hold, emailTail[0].length);

  return Math.min(hold, text.length);
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function streamTailHold(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const text = String(o?.text ?? (typeof opts === "string" ? opts : ""));
  return { ok: true, hold: tailHoldLength(text), text_length: text.length };
}
export function streamSecretPrefixes(opts: unknown): unknown {
  return { ok: true, prefixes: [...SECRET_PREFIXES], count: SECRET_PREFIXES.length };
}
