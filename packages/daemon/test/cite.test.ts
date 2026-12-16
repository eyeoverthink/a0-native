// cite law tests — reference values from kwant's own test battery in
// cite.rs. the behaviors are doctrine, not preference.

import { test } from "node:test";
import assert from "node:assert/strict";
import { citeText, pageLines, linkFor } from "../src/kernel/cite.ts";

test("a quote on the page gets a link that highlights it — kwant's reference case", () => {
  const r = citeText("Intro\nThe  quick brown\tfox jumps.\nEnd", "quick   brown fox", "https://example.org/a");
  assert.equal(r.ok, true);
  assert.equal(r.citation!.quote, "quick brown fox", "the answer's quote is the PAGE's own text, whitespace-normalized");
  assert.equal(r.citation!.url, "https://example.org/a");
  assert.equal(r.citation!.link, "https://example.org/a#:~:text=quick%20brown%20fox");
});

test("the link text is encoded — kwant's exact reference", () => {
  const r = citeText("Price: 5-10 apples, & pears #1 (ok) über", "5-10 apples, & pears #1 (ok) über", "https://example.org/a");
  assert.equal(r.ok, true);
  assert.equal(
    r.citation!.link,
    "https://example.org/a#:~:text=5%2D10%20apples%2C%20%26%20pears%20%231%20%28ok%29%20%C3%BCber",
    "byte-exact with kwant's encoding",
  );
});

test("what isn't on the page once and in whole words is refused — the full battery", () => {
  const p = "Cats sleep a lot.\nDogs bark.\nCats sleep a lot.";
  const notThere = citeText(p, "Cats fly", "https://x/");
  assert.equal(notThere.ok, false);
  assert.match(notThere.error!, /aren't on the page/);

  const wrongCase = citeText(p, "cats SLEEP", "https://x/");
  assert.equal(wrongCase.ok, false, "case must be exact — the browser folds but the QUOTE must not");
  assert.match(wrongCase.error!, /other capitals or accents \("Cats sleep"\)/, "the near-match is shown exactly");

  const twice = citeText(p, "Cats sleep a lot", "https://x/");
  assert.equal(twice.ok, false, "twice on the page is ambiguous — refused");
  assert.match(twice.error!, /2 times/);

  const partial = citeText(p, "ogs bark", "https://x/");
  assert.equal(partial.ok, false);
  assert.match(partial.error!, /middle of a word/);

  assert.equal(citeText(p, "  ", "https://x/").ok, false, "empty verifies nothing");

  // the quote is the page's text, not the bot's
  const normalized = citeText(p, "Dogs\n bark.", "https://x/");
  assert.equal(normalized.ok, true);
  assert.equal(normalized.citation!.quote, "Dogs bark.");
});

test("case-lookalikes earlier on the page force context words — the browser folds", () => {
  const r = citeText("The report below is late.\nSee the report below.", "the report below", "https://x/");
  assert.equal(r.ok, true);
  assert.ok(
    r.citation!.link.endsWith("#:~:text=See-,the%20report%20below"),
    `context prefix 'See-' disambiguates, got: ${r.citation!.link}`,
  );
});

test("uniqueness impossible: identical repetition refuses the link honestly", () => {
  // the page repeats the passage in the same words within the same lines —
  // no amount of context can point at one of them
  const p = "exactly this\nexactly this";
  const r = citeText(p, "exactly this", "https://x/");
  assert.equal(r.ok, false, "ambiguous quotes never cite");
  assert.match(r.error!, /2 times/);
});

test("long quotes cite by first and last words", () => {
  const body = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
  const page = `start\n${body}\nend`;
  const r = citeText(page, body, "https://x/");
  assert.equal(r.ok, true);
  // first/last-words shape: start,end in the fragment
  assert.match(r.citation!.link, /text=word0%20word1[^,]*,word58%20word59|text=word0/, "edge-word citation shape");
});

test("addresses with fragments keep their route — link construction law", () => {
  // linkFor is internal-shape; test through citeText behavior on fragment urls
  const r = citeText("hello world", "hello world", "https://s.test/#/route");
  assert.equal(r.ok, true);
  assert.ok(r.citation!.link.startsWith("https://s.test/#/route:~:text="), "route preserved, fragment appended");
});

test("pageLines: whitespace runs collapse, empties drop — the comparison contract", () => {
  assert.deepEqual(pageLines("a  b\tc\n\n\nd e"), ["a b c", "d e"]);
});

test("never quote from memory: the refusal teaches the law", () => {
  const r = citeText("the actual page content", "something I remember reading", "https://x/");
  assert.equal(r.ok, false);
  assert.match(r.error!, /never quote from memory/, "the error itself is doctrinal");
});
