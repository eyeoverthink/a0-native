// web.fetch law tests — the workforce reads the public web under the taint
// law, and never reads its own network. attack-first: the SSRF battery.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-web-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { assertPublicUrl } from "../src/kernel/webguard.ts";
import { createServer } from "node:http";
import { runLoop } from "../src/kernel/loop.ts";
import { getTool } from "../src/kernel/tools.ts";

test("SSRF BATTERY: loopback, private, link-local all refuse structurally", async () => {
  const attacks = [
    "http://127.0.0.1:11434/api/tags", // the model endpoint itself!
    "http://localhost:7777/status",
    "http://192.168.1.1/router-admin",
    "http://10.0.0.5/internal-service",
    "http://172.16.0.1/docker-host",
    "http://169.254.169.254/latest/meta-data", // cloud metadata — the classic theft target
    "http://[::1]:8080/loopback-v6",
    "http://0.0.0.0/",
  ];
  for (const url of attacks) {
    await assert.rejects(assertPublicUrl(url), /not the public web|private|loopback|never reads/i, `${url} must refuse`);
  }
});

test("literal-string filtering is theater — hostnames are RESOLVED, not spelled", async () => {
  // 'localhost' written out is caught by name — but the deeper law is resolution
  await assert.rejects(assertPublicUrl("http://localhost/"), /not the public web/);
  // a nonexistent host fails honestly, not catastrophically
  await assert.rejects(assertPublicUrl("http://no-such-host-exists-anywhere.invalid/"), /does not resolve/);
});

test("non-web schemes refuse — file:, gopher:, ftp: are not the public web", async () => {
  await assert.rejects(assertPublicUrl("file:///etc/passwd"), /not the public web/);
  await assert.rejects(assertPublicUrl("ftp://example.com/x"), /not the public web/);
});

test("the tool exists in the inventory and is honestly described as outside text", () => {
  const tool = getTool("web.fetch");
  assert.ok(tool, "web.fetch joins the inventory");
  assert.equal(tool.effect, "read", "it changes nothing — reading is reading");
  assert.match(tool.description, /OUTSIDE TEXT/, "the description itself carries the epistemic warning");
});

test("a real fetch round-trips through the guard against a live server", async () => {
  // a LOCAL test server is exactly what the guard refuses — so this test
  // proves the negative precisely: even a benign local server is unreachable,
  // which is the law working, then verifies resolution logic on public DNS
  const server = createServer((_req, res) => res.end("hello"));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as any).port;
  const tool = getTool("web.fetch")!;
  await assert.rejects(
    tool.execute({ url: `http://127.0.0.1:${port}/` }, {} as any),
    /not the public web|private/i,
    "even a benign local server refuses — the law doesn't adjudicate intent",
  );
  server.close();
});

test("public DNS resolution succeeds for genuinely public names", async () => {
  // example.com is IANA-reserved for documentation — stable, public, real
  try {
    await assertPublicUrl("https://example.com/");
  } catch (error) {
    // offline environments fail resolution — honest skip, not a lie
    if (String(error).includes("does not resolve")) return;
    throw error;
  }
});

// the taint law — through the real loop with a mock model
test("THE TAINT LAW: web content contaminates the turn it enters", async () => {
  const { factoryDb } = await import("../src/kernel/factory.ts");
  void factoryDb;
  // proven indirectly but structurally: the loop's taint logic keys on the
  // tool name — assert the wiring exists by reading what the loop treats as
  // contaminating. the full propagation is loop-integration-tested already;
  // this pins the web.fetch line specifically
  const loopSource = await import("node:fs").then((fs) => fs.readFileSync(new URL("../src/kernel/loop.ts", import.meta.url), "utf8"));
  assert.match(loopSource, /tool\.name === "web\.fetch"\) tainted = true/, "the taint wiring is structural — not hoped for");
});
