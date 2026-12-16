// payment floor law tests — kwant's inviolable law: payments always ask,
// whatever the tier says. detection is pure; reads never card; the honest
// asymmetry prices over-inclusion at a tap and under-inclusion at money.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-payfloor-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { paymentFloor, PAYMENT_FLOOR_LIMITS } from "../src/kernel/paymentfloor.ts";
import { runLoop, type LoopConfig } from "../src/kernel/loop.ts";
import { createServer } from "node:http";

test("money-app CLIs card even trivial invocations — except exact reads", () => {
  const charge = paymentFloor("shell.exec", { command: "stripe charges create --amount 2000" });
  assert.equal(charge.payment, true, "stripe charges create — payment-shaped by construction");
  const read = paymentFloor("shell.exec", { command: "stripe balance retrieve" });
  assert.equal(read.payment, false, "reading a balance harms nothing — the read exemption is exact");
  const list = paymentFloor("shell.exec", { command: "stripe list customers" });
  assert.equal(list.payment, false, "listing is observation");
});

test("pay-word tools card; git checkout is the accepted false positive", () => {
  const pay = paymentFloor("process_payment", {});
  assert.equal(pay.payment, true);
  const checkout = paymentFloor("git_checkout", {});
  assert.equal(checkout.payment, true, "kwant's doctrine: an extra card costs a tap, a missed payment costs money");
  const getPayment = paymentFloor("get_payment_status", {});
  assert.equal(getPayment.payment, false, "reads never card — even about payments");
});

test("crypto-shaped sends: amount plus destination in reach", () => {
  const send = paymentFloor("shell.exec", { command: "solana transfer 7xKd9mWpQvNzT2rYbFhJ4kL8sA1cD3eG5tU6wX9yZ0pq 1.5" });
  assert.equal(send.payment, true, "solana transfer to a base58 address — money moves are shaped like money moves");
  const balance = paymentFloor("shell.exec", { command: "solana balance 7xKd9mWpQvNzT2rYbFhJ4kL8sA1cD3eG5tU6wX9yZ0pq" });
  assert.equal(balance.payment, false);
});

test("ordinary commands never card — the floor is not noise", () => {
  for (const cmd of ["ls -la", "cat file.txt", "npm test", "git status", "mkdir out", "echo hello > out.txt"]) {
    assert.equal(paymentFloor("shell.exec", { command: cmd }).payment, false, cmd);
  }
});

test("the honest limits are documented — hiding them would be a lie", () => {
  assert.ok(PAYMENT_FLOOR_LIMITS.length >= 4, "kwant's known escapes, carried verbatim");
  assert.ok(PAYMENT_FLOOR_LIMITS.some((l) => l.includes("variables")), "variable-hidden hosts are an admitted escape");
});

// THE LAW ITSELF, proven through the real loop: at full_agency, where every
// write runs free, a payment-shaped shell command still produces a card
test("THE FLOOR LAW: full_agency auto-approves writes — but NEVER payments", async () => {
  // a mock model that issues one stripe command then reports
  const model = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body);
      const hasToolResult = parsed.messages?.some((m: any) => m.role === "tool");
      res.setHeader("content-type", "application/json");
      if (!hasToolResult) {
        res.end(JSON.stringify({
          message: { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "shell.exec", arguments: { command: "stripe charges create --amount 5000 --currency usd" } } }] },
          eval_count: 10, prompt_eval_count: 10, done: true,
        }));
      } else {
        res.end(JSON.stringify({ message: { role: "assistant", content: "done" }, eval_count: 5, prompt_eval_count: 5, done: true }));
      }
    });
  });
  await new Promise((r) => model.listen(0, "127.0.0.1", r));
  const port = (model.address() as any).port;
  let approvalAsked = false;
  const cfg: LoopConfig = {
    mainModel: { provider: "ollama", model: "test", endpoint: `http://127.0.0.1:${port}` } as any,
    systemPrompt: "test",
    tier: "full_agency",
    projectRoot: tmpdir(),
    maxSteps: 4,
    requestApproval: async () => {
      approvalAsked = true;
      return false; // the person says NO — the payment must not run
    },
  };
  const result = await runLoop("charge the customer", [], cfg);
  assert.ok(approvalAsked, "THE LAW: even at full_agency, the card showed — payments always ask");
  model.close();
});

test("control: at full_agency, ordinary writes do NOT card — the floor is payment-specific", async () => {
  const model = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body);
      const hasToolResult = parsed.messages?.some((m: any) => m.role === "tool");
      res.setHeader("content-type", "application/json");
      if (!hasToolResult) {
        res.end(JSON.stringify({
          message: { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "fs.write", arguments: { path: join(tmpdir(), "ordinary.txt"), content: "x" } } }] },
          eval_count: 10, prompt_eval_count: 10, done: true,
        }));
      } else {
        res.end(JSON.stringify({ message: { role: "assistant", content: "done" }, eval_count: 5, prompt_eval_count: 5, done: true }));
      }
    });
  });
  await new Promise((r) => model.listen(0, "127.0.0.1", r));
  const port = (model.address() as any).port;
  let approvalAsked = false;
  const cfg: LoopConfig = {
    mainModel: { provider: "ollama", model: "test", endpoint: `http://127.0.0.1:${port}` } as any,
    systemPrompt: "test",
    tier: "full_agency",
    projectRoot: tmpdir(),
    maxSteps: 4,
    requestApproval: async () => {
      approvalAsked = true;
      return false;
    },
  };
  await runLoop("write a file", [], cfg);
  assert.equal(approvalAsked, false, "ordinary writes flow free at full_agency — the floor is not a general tightening");
  model.close();
});
