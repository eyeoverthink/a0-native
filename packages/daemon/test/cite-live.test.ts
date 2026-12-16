// quote-verification integration law tests — a real HTTP server, real fetches,
// the full epistemic arc through the truth ledger.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-cite-home-"));

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer, type Server } from "node:http";
import { writeFact, verifyFactQuote } from "../src/kernel/truth.ts";
import { factoryDb } from "../src/kernel/factory.ts";
import { htmlToText, fetchPageText } from "../src/kernel/citefetch.ts";

let server: Server;
let base: string;

before(async () => {
  server = createServer((req, res) => {
    if (req.url === "/page") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html><body><h1>Report</h1><p>The revenue grew 40 percent last year.</p><p>Other text follows here.</p><script>var x=1;</script></body></html>");
    } else if (req.url === "/redirect-same") {
      res.writeHead(302, { location: "/page" });
      res.end();
    } else if (req.url === "/redirect-off") {
      res.writeHead(302, { location: "http://evil.example/page" });
      res.end();
    } else if (req.url === "/gone") {
      res.writeHead(404);
      res.end();
    } else {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("plain");
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});

after(() => server?.close());

test("the full arc: a true quote verifies against the live page — evidence-grade provenance", async () => {
  const fact = writeFact({
    subject: "revenue",
    content: "revenue grew 40% last year",
    createdBy: "bot",
    tainted: true,
    sourceUrl: `${base}/page`,
    quote: "The revenue grew 40 percent last year.",
  });
  const result = await verifyFactQuote(fact.id);
  assert.equal(result.verdict, "verified", "the words are really on the page");
  const row = factoryDb().prepare("SELECT * FROM facts WHERE id = ?").get(fact.id) as any;
  assert.equal(row.quote_status, "verified");
  assert.ok(row.quote_link.includes("#:~:text="), "the highlight link is stored");
});

test("THE FABRICATED QUOTE: words not on the page are refuted — never quote from memory", async () => {
  const fact = writeFact({
    subject: "hallucination",
    content: "the report says profits doubled",
    createdBy: "bot",
    tainted: true,
    sourceUrl: `${base}/page`,
    quote: "profits doubled last quarter",
  });
  const result = await verifyFactQuote(fact.id);
  assert.equal(result.verdict, "refuted", "the fabrication is caught");
  assert.match(result.reason, /aren't on the page|never quote from memory/);
  const row = factoryDb().prepare("SELECT * FROM facts WHERE id = ?").get(fact.id) as any;
  assert.equal(row.quote_status, "refuted");
  const events = factoryDb().prepare("SELECT * FROM fact_events WHERE fact_id = ? AND kind = 'fabrication_signal'").all(fact.id);
  assert.equal(events.length, 1, "the fabrication signal is ledgered permanently");
});

test("a misquote is refuted even when close — exactness is the law", async () => {
  const fact = writeFact({
    subject: "close-but-wrong",
    content: "growth figure",
    createdBy: "bot",
    tainted: true,
    sourceUrl: `${base}/page`,
    quote: "The revenue grew 41 percent last year.", // 41, not 40 — one digit off
  });
  const result = await verifyFactQuote(fact.id);
  assert.equal(result.verdict, "refuted", "one digit off is a misquote — exactness doesn't bend");
});

test("bounded honesty: an unreachable page is unverifiable — never silently pass or fail", async () => {
  const fact = writeFact({
    subject: "gone-page",
    content: "something",
    createdBy: "bot",
    tainted: true,
    sourceUrl: `${base}/gone`,
    quote: "anything",
  });
  const result = await verifyFactQuote(fact.id);
  assert.equal(result.verdict, "unverifiable");
  assert.match(result.reason, /404|couldn't verify/);
  const row = factoryDb().prepare("SELECT * FROM facts WHERE id = ?").get(fact.id) as any;
  assert.equal(row.quote_status, "unverifiable", "the third verdict is recorded honestly");
});

test("redirect hygiene: same-host redirects follow, off-host refuse", async () => {
  const same = await fetchPageText(`${base}/redirect-same`);
  assert.equal(same.ok, true, "same-host redirect is the same page continued");
  const off = await fetchPageText(`${base}/redirect-off`);
  assert.equal(off.ok, false, "off-host redirect is a different page — refused");
  assert.match(off.error!, /off-host/);
});

test("htmlToText: scripts never reach the comparison — extraction honesty", () => {
  const text = htmlToText("<p>visible words</p><script>invisible evil words</script>");
  assert.match(text, /visible words/);
  assert.doesNotMatch(text, /invisible evil/, "script content is not page text");
});

test("the person still decides: a verified quote does not accept the fact", async () => {
  const fact = writeFact({
    subject: "verification-vs-truth",
    content: "revenue grew",
    createdBy: "bot",
    tainted: true,
    sourceUrl: `${base}/page`,
    quote: "The revenue grew 40 percent last year.",
  });
  await verifyFactQuote(fact.id);
  const row = factoryDb().prepare("SELECT * FROM facts WHERE id = ?").get(fact.id) as any;
  assert.equal(row.quote_status, "verified", "the quote is proven real");
  assert.equal(row.status, "proposed", "but the FACT still waits for the person — a true quote is not a true claim");
});
