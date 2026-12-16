// cite.ts — quote verification, ported from kwant's cite.rs doctrine:
//
//   "Nothing here is made up: a quote that isn't on the page word for word,
//    or is on it more than once, is refused."
//
// the laws:
//   1. the quote must be on the page WORD FOR WORD — whitespace runs and
//      line breaks count as one space, nothing else bends
//   2. it must be there EXACTLY ONCE — an ambiguous quote is refused,
//      because a link can't point at "one of several"
//   3. whole words only — a quote starting or ending mid-word is refused
//   4. the answer's quote is the PAGE'S own text, never the bot's version
//   5. the link uses browser text fragments (#:~:text=) with context words
//      added until the fragment's first match is exactly the quote —
//      because the browser folds case and accents, the verifier folds too,
//      and any earlier lookalike forces context or refusal
//   6. no match at all: honest refusal, with the folded near-match shown
//      so the correction is "quote it exactly as the page has it"

const EXACT_MAX_CHARS = 300;
const EDGE_WORDS = 5;
const CONTEXT_WORDS = 3;

export interface Citation {
  quote: string;
  url: string;
  link: string;
}

// ———————————————————————————— folding ————————————————————————————
// how a browser compares characters for text fragments: caseless, accentless.
// ß is ss, ς is σ, ﬁ is fi. folding MORE only adds context or refuses —
// never a false acceptance, so conservative folding is safe.

const SPECIAL_FOLDS: Record<string, string> = {
  "ß": "ss",
  "ς": "σ",
  "æ": "ae",
  "œ": "oe",
  "ø": "o",
  "ł": "l",
  "đ": "d",
  "ð": "d",
  "ħ": "h",
  "ŧ": "t",
  "ı": "i",
};

function foldChar(c: string): string {
  let out = "";
  for (const l of c.toLowerCase()) {
    for (const d of l.normalize("NFKD")) {
      if (/\p{M}/u.test(d)) continue; // combining marks fold away
      out += SPECIAL_FOLDS[d] ?? d.toLowerCase();
    }
  }
  return out;
}

function fold(s: string): string[] {
  const out: string[] = [];
  for (const c of s) out.push(...foldChar(c));
  return out;
}

interface Folded {
  chars: string[];
  from: number[]; // from[k]: the page char index folded char k is part of
  first: boolean[]; // whether folded char k is the first of its page char
  len: number;
}

function foldPage(hay: string[]): Folded {
  const chars: string[] = [];
  const from: number[] = [];
  const first: boolean[] = [];
  for (let i = 0; i < hay.length; i++) {
    const n = chars.length;
    chars.push(...foldChar(hay[i]));
    for (let k = n; k < chars.length; k++) {
      from.push(i);
      first.push(k === n);
    }
  }
  return { chars, from, first, len: hay.length };
}

function pageAt(page: Folded, k: number): number | null {
  if (k === page.chars.length) return page.len;
  return page.first[k] ? page.from[k] : null; // inside a folded char (ß) — never a boundary
}

// ———————————————————————————— matching ————————————————————————————

const isSpace = (c: string) => c === " " || c === "\n";

// where pat matches hay at `at` — a space in pat matches a space or line break
function matchAt(hay: string[], at: number, pat: string[]): number | null {
  if (pat.length === 0 || at + pat.length > hay.length) return null;
  for (let i = 0; i < pat.length; i++) {
    const h = hay[at + i];
    const p = pat[i];
    if (!(p === " " ? isSpace(h) : h === p)) return null;
  }
  return at + pat.length;
}

function skipSpace(hay: string[], at: number): number {
  while (at < hay.length && isSpace(hay[at])) at++;
  return at;
}

function allMatches(hay: string[], pat: string[]): number[] {
  const out: number[] = [];
  for (let p = 0; p < hay.length; p++) if (matchAt(hay, p, pat) !== null) out.push(p);
  return out;
}

function midWord(hay: string[], at: number): boolean {
  return at > 0 && at < hay.length && /[\p{L}\p{N}]/u.test(hay[at - 1]) && /[\p{L}\p{N}]/u.test(hay[at]);
}

// ———————————————————————————— text fragments ————————————————————————————

interface Fragment {
  prefix: string | null;
  start: string;
  end: string | null;
  suffix: string | null;
}

// what a browser highlights for f: the first match, as page positions.
// more lenient than a browser (no word-boundary or block rules), so it finds
// every match a browser would — a link is only given when the first IS the quote
function resolveFragment(page: Folded, f: Fragment): [number, number] | null {
  const hay = page.chars;
  const start = fold(f.start);
  const prefix = f.prefix != null ? fold(f.prefix) : null;
  const end = f.end != null ? fold(f.end) : null;
  const suffix = f.suffix != null ? fold(f.suffix) : null;
  const suffixOk = (at: number) => (suffix ? matchAt(hay, skipSpace(hay, at), suffix) !== null : true);
  const onPage = (s: number, e: number): [number, number] => {
    const ps = pageAt(page, s);
    const pe = pageAt(page, e);
    return ps != null && pe != null ? [ps, pe] : [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
  };
  for (let p = 0; p < hay.length; p++) {
    let s = p;
    if (prefix) {
      const pe = matchAt(hay, p, prefix);
      if (pe === null) continue;
      s = skipSpace(hay, pe);
    }
    const se = matchAt(hay, s, start);
    if (se === null) continue;
    if (!end) {
      if (suffixOk(se)) return onPage(s, se);
      continue;
    }
    for (let q = se; q < hay.length; q++) {
      const qe = matchAt(hay, q, end);
      if (qe !== null && suffixOk(qe)) return onPage(s, qe);
    }
  }
  return null;
}

function encodePart(part: string): string {
  let out = "";
  for (const b of Buffer.from(part, "utf8")) {
    if ((b >= 48 && b <= 57) || (b >= 65 && b <= 90) || (b >= 97 && b <= 122) || b === 46 || b === 95 || b === 126) {
      out += String.fromCharCode(b);
    } else {
      out += "%" + b.toString(16).toUpperCase().padStart(2, "0");
    }
  }
  return out;
}

function fragmentParam(f: Fragment): string {
  let t = "text=";
  if (f.prefix) t += encodePart(f.prefix) + "-,";
  t += encodePart(f.start);
  if (f.end) t += "," + encodePart(f.end);
  if (f.suffix) t += ",-" + encodePart(f.suffix);
  return t;
}

export function linkFor(url: string, f: Fragment): string {
  const i = url.indexOf(":~:");
  const base = i >= 0 ? url.slice(0, i) : url;
  const sep = base.includes("#") ? ":~:" : "#:~:";
  return `${base}${sep}${fragmentParam(f)}`;
}

// ———————————————————————————— fragment construction ————————————————————————————

function wordsIn(hay: string[], from: number, to: number): [number, number][] {
  const out: [number, number][] = [];
  let i = from;
  while (i < to) {
    if (isSpace(hay[i])) {
      i++;
      continue;
    }
    const s = i;
    while (i < to && !isSpace(hay[i])) i++;
    out.push([s, i]);
  }
  return out;
}

const textOf = (hay: string[], s: number, e: number) => hay.slice(s, e).map((c) => (c === "\n" ? " " : c)).join("");

function lineAround(hay: string[], at: number): [number, number] {
  let s = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (hay[i] === "\n") {
      s = i + 1;
      break;
    }
  }
  let e = hay.length;
  for (let i = at; i < hay.length; i++) {
    if (hay[i] === "\n") {
      e = i;
      break;
    }
  }
  return [s, e];
}

// a text fragment whose first match is exactly hay[s..e], adding context words
// until it is — null when no fragment can (the page repeats it in the same words)
function fragmentFor(hay: string[], s: number, e: number): Fragment | null {
  const spanWords = wordsIn(hay, s, e);
  const multiLine = hay.slice(s, e).includes("\n");
  const shapes: [string, string | null][] = [];
  if (!multiLine && e - s <= EXACT_MAX_CHARS) shapes.push([textOf(hay, s, e), null]);
  // first and last words, each kept within its own line
  const firstLineEnd = lineAround(hay, s)[1];
  const lastLineStart = lineAround(hay, Math.max(e - 1, 0))[0];
  const head = spanWords.filter((w) => w[1] <= firstLineEnd).slice(0, EDGE_WORDS);
  const tailAll = spanWords.filter((w) => w[0] >= lastLineStart);
  const tail = tailAll.slice(Math.max(tailAll.length - EDGE_WORDS, 0));
  if (head.length && tail.length) {
    const [h0, h1, t0, t1] = [head[0], head[head.length - 1], tail[0], tail[tail.length - 1]];
    if (h1[1] <= t0[0]) shapes.push([textOf(hay, h0[0], h1[1]), textOf(hay, t0[0], t1[1])]);
  }
  const page = foldPage(hay);
  const lineS = lineAround(hay, s)[0];
  const lineE = lineAround(hay, Math.max(e - 1, 0))[1];
  const before = wordsIn(hay, lineS, s);
  const after = wordsIn(hay, e, lineE);
  const prefixK = (k: number): string | null => {
    const w = before.slice(Math.max(before.length - k, 0));
    return k > 0 && w.length ? textOf(hay, w[0][0], w[w.length - 1][1]) : null;
  };
  const suffixK = (k: number): string | null => {
    const w = after.slice(0, Math.min(k, after.length));
    return k > 0 && w.length ? textOf(hay, w[0][0], w[w.length - 1][1]) : null;
  };
  for (const [start, end] of shapes) {
    const tries: [string | null, string | null][] = [[null, null]];
    for (let k = 1; k <= CONTEXT_WORDS; k++) {
      tries.push([prefixK(k), null], [null, suffixK(k)], [prefixK(k), suffixK(k)]);
    }
    for (const [prefix, suffix] of tries) {
      const f: Fragment = { prefix, start, end, suffix };
      const r = resolveFragment(page, f);
      if (r && r[0] === s && r[1] === e) return f;
    }
  }
  return null;
}

// ———————————————————————————— the public verification ————————————————————————————

// a page's text as lines, whitespace runs made one space, empty lines dropped
export function pageLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.split(/\s+/).filter(Boolean).join(" "))
    .filter((l) => l.length > 0);
}

function joined(text: string): string[] {
  return [...pageLines(text).join("\n")];
}

const normalize = (quote: string) => quote.split(/\s+/).filter(Boolean).join(" ");

function citeAt(url: string, hay: string[], s: number, e: number): Citation | { error: string } {
  const quote = textOf(hay, s, e);
  const f = fragmentFor(hay, s, e);
  if (!f) {
    return {
      error:
        "Couldn't make a link that points only at this passage (the page repeats it in the same words); quote a longer or different passage.",
    };
  }
  return { quote, url, link: linkFor(url, f) };
}

export interface CiteResult {
  ok: boolean;
  citation?: Citation;
  error?: string;
}

// the heart: cite quote from a page's text. word for word, exactly once,
// whole words — or honestly refused with the reason in plain language
export function citeText(pageText: string, quote: string, url: string): CiteResult {
  const q = normalize(quote);
  if (!q) return { ok: false, error: "give the exact words to cite — empty quotes verify nothing" };
  const pat = [...q];
  const hay = joined(pageText);
  const found = allMatches(hay, pat);
  if (found.length === 0) {
    // the folded near-match: same words, different capitals or accents —
    // the correction is exact, never vague
    const foldedPat = fold(q);
    const page = foldPage(hay);
    let near: string | null = null;
    for (const k of allMatches(page.chars, foldedPat)) {
      const s = pageAt(page, k);
      const e = pageAt(page, k + foldedPat.length);
      if (s != null && e != null) {
        near = textOf(hay, s, e);
        break;
      }
    }
    return {
      ok: false,
      error: near
        ? `Not cited: the page has these words with other capitals or accents ("${near}"). Quote them exactly as the page has them.`
        : "Not cited: these words aren't on the page as given. Quote the page word for word; never quote from memory.",
    };
  }
  if (found.length > 1) {
    return { ok: false, error: `Not cited: these words are on the page ${found.length} times. Quote a longer passage, so it is only there once.` };
  }
  const p = found[0];
  const e = p + pat.length;
  if (midWord(hay, p) || midWord(hay, e)) {
    return { ok: false, error: "Not cited: the quote starts or ends in the middle of a word. Quote whole words." };
  }
  const cited = citeAt(url, hay, p, e);
  if ("error" in cited) return { ok: false, error: cited.error };
  return { ok: true, citation: cited };
}
