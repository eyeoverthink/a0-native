// the watchdog laws — bounded execution is physics, not hope. extracted from
// the user's phi-harmonic Rule 3 and the gauntlet's sandbox timeouts, attacked
// first: a hung engine must fail finite, classed as infrastructure, and the
// failure must never impersonate work.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";

let hanging: Server;
let hangPort = 0;
let fast: Server;
let fastPort = 0;

before(async () => {
  // the engine that never answers — death wearing patience's clothes
  hanging = createServer(() => {
    // never responds — the exact failure shape the watchdog exists for
  });
  await new Promise<void>((r) => hanging.listen(0, "127.0.0.1", r));
  hangPort = (hanging.address() as any).port;
  // a live engine answering in the ollama shape — control group
  fast = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ message: { role: "assistant", content: "the engine answered" }, prompt_eval_count: 10, eval_count: 5, total_duration: 1e9 }));
    });
  });
  await new Promise<void>((r) => fast.listen(0, "127.0.0.1", r));
  fastPort = (fast.address() as any).port;
});

after(() => {
  hanging.close();
  fast.close();
});

test("a hung inference fails FINITE — patience is never indistinguishable from death", async () => {
  process.env.A0_INFER_WATCHDOG_MS = "700"; // test-scale bound — the law is finiteness, not the number
  const { infer } = await import("../src/kernel/router.ts");
  const started = Date.now();
  const err = await infer(
    { provider: "ollama", model: "hanged-model", endpoint: `http://127.0.0.1:${hangPort}` },
    [{ role: "user", content: "hello?" }],
  ).catch((e) => e);
  const elapsed = Date.now() - started;
  assert.ok(err instanceof Error, "the call fails — it never hangs forever");
  assert.ok(elapsed < 5000, `the bound holds: failed in ${elapsed}ms, not never`);
  assert.ok(elapsed >= 600, `the wait was genuinely patient first: ${elapsed}ms`);
  assert.match(err.message, /unreachable/, "the failure is classed — infrastructure, never work");
  assert.match(err.message, /watchdog/, "and named exactly");
  delete process.env.A0_INFER_WATCHDOG_MS;
});

test("the watchdog never fires on a healthy engine — patience where patience is owed", async () => {
  process.env.A0_INFER_WATCHDOG_MS = "5000";
  const { infer } = await import("../src/kernel/router.ts");
  const r = await infer({ provider: "ollama", model: "live-model", endpoint: `http://127.0.0.1:${fastPort}` }, [{ role: "user", content: "ping" }]);
  assert.equal(r.content, "the engine answered");
  assert.equal(r.tokensUsed, 15, "measured, never estimated");
  delete process.env.A0_INFER_WATCHDOG_MS;
});

test("endpoint death also classifies — the class travels in the error, nothing guesses downstream", async () => {
  const { infer } = await import("../src/kernel/router.ts");
  const err = await infer({ provider: "ollama", model: "ghost", endpoint: "http://127.0.0.1:59997" }, [{ role: "user", content: "ping" }]).catch((e) => e);
  assert.match(err.message, /unreachable/, "connection refusal is the same class: the model never spoke");
});

test("the watchdog failure reaches infrastructure classification through the failover chain", async () => {
  process.env.A0_INFER_WATCHDOG_MS = "500";
  const { inferWithFailover } = await import("../src/kernel/router.ts");
  const err = await inferWithFailover(
    [{ provider: "ollama", model: "hanged", endpoint: `http://127.0.0.1:${hangPort}` }],
    [{ role: "user", content: "hello" }],
  ).catch((e) => e);
  assert.match(err.message, /every endpoint in the chain failed/, "total failure is honest");
  assert.match(err.message, /unreachable/, "the infrastructure class survives the chain");
  delete process.env.A0_INFER_WATCHDOG_MS;
});
