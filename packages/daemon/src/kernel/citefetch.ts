// citefetch.ts — verifying quotes against live pages.
// kwant doctrine, ported honestly:
//
//   bounded honesty: "couldn't verify" is a verdict of its own, never
//   silently counted as pass or fail. a fetch that fails says so.
//
//   redirect hygiene: redirects are followed only within the same host —
//   a redirect off-host is a different page than the one cited, and
//   following it silently would verify words against the wrong source.
//
//   fabrication signal: a quote that ISN'T on the page word-for-word is
//   not a small error — it is evidence the words were made up. the law is
//   "never quote from memory", and the machinery enforces it.

import { citeText, type CiteResult } from "./cite.ts";

const FETCH_TIMEOUT_MS = 15_000;
const MAX_PAGE_BYTES = 2_000_000;

// html → text: crude, honest extraction. scripts and styles drop, tags drop,
// entities decode, block elements become line breaks. NOT a browser — the
// verifier admits exactly what it saw
export function htmlToText(html: string): string {
  let t = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
  t = t.replace(/<!--[\s\S]*?-->/g, " ");
  // block elements become line breaks — structure survives flattening
  t = t.replace(/<\/(p|div|li|h[1-6]|tr|td|th|section|article|header|footer|blockquote|pre)>/gi, "\n");
  t = t.replace(/<br\s*\/?>/gi, "\n");
  t = t.replace(/<[^>]+>/g, "");
  t = t
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
  return t;
}

export interface FetchResult {
  ok: boolean;
  text?: string;
  finalUrl?: string;
  error?: string;
}

// the honest fetch: timeout-bounded, size-capped, same-host redirects only
export async function fetchPageText(url: string, maxRedirects = 3): Promise<FetchResult> {
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return { ok: false, error: `not a URL: ${current.slice(0, 120)}` };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, error: `only http(s) pages can be quote-verified — ${parsed.protocol} is out of reach` };
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      const res = await fetch(current, {
        signal: controller.signal,
        redirect: "manual",
        headers: { "user-agent": "a0-native-quote-verifier/1.0", accept: "text/html,text/plain,*/*" },
      });
      clearTimeout(timer);
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) return { ok: false, error: `redirect with no location — the trail ends honestly` };
        const next = new URL(location, current);
        // redirect hygiene: same host only. off-host is a different page
        if (next.host !== parsed.host) {
          return { ok: false, error: `redirect off-host (${parsed.host} → ${next.host}) — a different page than the one cited. cite the final address directly` };
        }
        current = next.toString();
        continue;
      }
      if (!res.ok) return { ok: false, error: `the page answered ${res.status} — couldn't verify` };
      const reader = res.body?.getReader();
      if (!reader) return { ok: false, error: "no body — couldn't verify" };
      const chunks: Uint8Array[] = [];
      let total = 0;
      let truncated = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > MAX_PAGE_BYTES) {
          truncated = true;
          chunks.push(value.slice(0, Math.max(0, value.length - (total - MAX_PAGE_BYTES))));
          break;
        }
        chunks.push(value);
      }
      try {
        reader.cancel();
      } catch {}
      const bytes = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      const html = bytes.toString("utf8");
      const text = htmlToText(html);
      if (truncated) {
        // honesty: the cap is admitted in the text itself
        return { ok: true, text: text + "\n[page truncated at 2MB — verification covers only what was read]", finalUrl: current };
      }
      return { ok: true, text, finalUrl: current };
    } catch (e) {
      const msg = String((e as Error).message || e);
      if (msg.includes("abort")) return { ok: false, error: `the page didn't answer in ${FETCH_TIMEOUT_MS / 1000}s — couldn't verify` };
      return { ok: false, error: `fetch failed: ${msg.slice(0, 150)} — couldn't verify` };
    }
  }
  return { ok: false, error: `too many redirects (>${maxRedirects}) — the trail is honest about ending` };
}

export interface QuoteVerification {
  verdict: "verified" | "refuted" | "unverifiable";
  reason: string;
  citation?: { quote: string; url: string; link: string };
}

// the whole epistemic act: fetch the cited page, check the words are really
// there — exactly once, word for word, whole words. three honest verdicts
export async function verifyQuoteFromUrl(url: string, quote: string): Promise<QuoteVerification> {
  const page = await fetchPageText(url);
  if (!page.ok) {
    return { verdict: "unverifiable", reason: page.error!, };
  }
  const result: CiteResult = citeText(page.text!, quote, page.finalUrl!);
  if (result.ok) {
    return {
      verdict: "verified",
      reason: "the words are on the page, exactly once, word for word — evidence-grade provenance",
      citation: result.citation,
    };
  }
  // a citation-shape failure (uniqueness/link construction) is different from
  // the words being absent — but both mean the quote as given doesn't verify
  return { verdict: "refuted", reason: result.error! };
}
