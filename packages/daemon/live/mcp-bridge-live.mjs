// the MCP bridge live-fire: wire-don't-duplicate, proven. the user's own
// sva-mcp server registers, its tools join the inventory under the same
// law as everything, and a real call returns real evidence. no mocks —
// the actual server, the actual stdio protocol, the actual inventory.
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-mcplive-home-"));

const SVA = "C:/Users/eyeka/fraymus-logic-agent/server/sva-mcp.mjs";

const { registerServer, listServers, connectAndListTools, callServerTool, bridgedTools } = await import("../src/kernel/mcp.ts");

console.log("the MCP bridge — live proof against the user's own server\n");

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
}

// ——— act 1: registration is the person's ———
const asBot = registerServer({ name: "sva", command: "node", args: [SVA], actor: "worker-bot" });
check("a bot registering is refused — capability sources are the person's alone", !asBot.ok, asBot.reason.slice(0, 60));

const reg = registerServer({ name: "sva", command: "node", args: [SVA], actor: "person" });
check("the person registers the user's own server", reg.ok, reg.reason.slice(0, 60));

// ——— act 2: the handshake — real stdio JSON-RPC ———
const server = listServers().find((s) => s.name === "sva");
const listed = await connectAndListTools(server, 15000);
check("the server answers tools/list over stdio", listed.ok, `${listed.tools.length} tools listed`);
check("the inventory is the user's own — sva tools present", listed.tools.some((t) => t.name === "sva_seal_stream"), listed.ok ? `e.g. ${listed.tools.slice(0, 3).map((t) => t.name).join(", ")}` : listed.error || "none");

// ——— act 3: the inventory bridge ———
const bridged = await bridgedTools();
const svaBridged = bridged.filter((t) => t.server === "sva");
check("bridged tools join as mcp__sva__*", svaBridged.length > 10, `${svaBridged.length} bridged`);
check("foreign effects are tier-governed — kwant's external class", svaBridged.every((t) => t.effect === "write"), "the operator's tier governs; the payment floor never lifts");

// ——— act 4: a real call — harmless, read-only ———
const health = await callServerTool(server, "fraymus_health_summary", {}, 20000);
check("a real tool call returns real evidence", health.ok, health.ok ? JSON.stringify(health.result).slice(0, 90) : (health.error || "").slice(0, 90));

// ——— act 5: disabled means absent ———
const { setServerEnabled } = await import("../src/kernel/mcp.ts");
setServerEnabled("sva", false, "person");
const afterDisable = await bridgedTools();
check("disabled is absent, not dormant", !afterDisable.some((t) => t.server === "sva"), "the inventory truthfully empties");

console.log("");
const passed = results.filter((r) => r.ok).length;
console.log(`${passed}/${results.length} — ${passed === results.length ? "THE BRIDGE HOLDS: the user's machinery wired, never rebuilt" : "gaps — see above"}`);
process.exit(passed === results.length ? 0 : 1);
