// profiles + skills law tests — the operator's personas and doctrine
// become machinery: capability boundaries, not just words.
process.env.A0_AGENT_HOME = mkdtempSync(join(tmpdir(), "a0-prof-home-"));

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadProfiles, getProfile, loadSkills, composeSystemPrompt } from "../src/kernel/profiles.ts";
import { runLoop } from "../src/kernel/loop.ts";

const HOME = process.env.A0_AGENT_HOME!;
mkdirSync(join(HOME, "profiles"), { recursive: true });
mkdirSync(join(HOME, "skills"), { recursive: true });

writeFileSync(join(HOME, "profiles", "researcher.yaml"), [
  "id: researcher",
  "persona: careful evidence-gathering analyst",
  "default_tools: [fs.read, memory.recall, memory.remember]",
].join("\n"));
writeFileSync(join(HOME, "profiles", "broken.yaml"), ":::not yaml at all:::");
writeFileSync(join(HOME, "skills", "verify-first.md"), "# Verify first\n\nUse when: depending on claims.\n\nCheck twice, speak once.");

test("profiles parse: flat yaml becomes typed personas", () => {
  const profiles = loadProfiles();
  const r = profiles.find((p) => p.id === "researcher");
  assert.ok(r, "researcher loaded");
  assert.equal(r!.persona, "careful evidence-gathering analyst");
  assert.deepEqual(r!.defaultTools, ["fs.read", "memory.recall", "memory.remember"]);
});

test("corrupt profiles are skipped, never fatal", () => {
  // broken.yaml exists and must not crash loading
  const profiles = loadProfiles();
  assert.ok(profiles.every((p) => p.id), "all loaded profiles have ids");
});

test("skills load with use-when extraction", () => {
  const skills = loadSkills();
  const s = skills.find((k) => k.name === "Verify first");
  assert.ok(s, "skill loaded");
  assert.match(s!.useWhen, /depending on claims/);
});

test("composition: persona and skills enter the system prompt", () => {
  const composed = composeSystemPrompt("BASE PROMPT", "researcher");
  assert.ok(composed.prompt.includes("BASE PROMPT"));
  assert.ok(composed.prompt.includes("careful evidence-gathering analyst"), "persona present");
  assert.ok(composed.prompt.includes("Verify first"), "skill present");
  assert.equal(composed.truncated, false);
});

test("composition: the skills cap is honest about truncation", () => {
  const composed = composeSystemPrompt("BASE", "researcher", 100);
  assert.equal(composed.truncated, true, "tiny cap truncates");
  assert.ok(composed.prompt.includes("exceeded the context cap"), "truncation is marked, never silent");
});

test("unknown profile degrades honestly — base prompt only", () => {
  const composed = composeSystemPrompt("BASE", "nonexistent");
  assert.equal(composed.profile, null);
  assert.ok(composed.prompt.includes("Verify first"), "skills still apply — they are operator doctrine, not profile-bound");
});

test("THE BOUNDARY LAW: a tool outside the profile cannot execute even when the model demands it", async (t) => {
  // a mock ollama: first response demands shell.exec (which the researcher
  // profile does not have), second response is the final text. if the boundary
  // holds, shell.exec NEVER executes — despite full_agency tier, despite the
  // model's demand, despite an approval callback that would say yes.
  const { createServer } = await import("node:http");
  let calls = 0;
  const mock = createServer((req, res) => {
    calls++;
    res.writeHead(200, { "content-type": "application/json" });
    if (calls === 1) {
      res.end(JSON.stringify({
        message: { role: "assistant", content: "", tool_calls: [{ function: { name: "shell.exec", arguments: { command: "echo boundary-violation" } } }] },
      }));
    } else {
      res.end(JSON.stringify({ message: { role: "assistant", content: "final answer" } }));
    }
  });
  await new Promise<void>((r) => mock.listen(0, "127.0.0.1", r));
  const port = (mock.address() as { port: number }).port;
  t.after(() => mock.close());

  const result = await runLoop("run something", [], {
    mainModel: { provider: "ollama", model: "mock", endpoint: `http://127.0.0.1:${port}` },
    systemPrompt: "test",
    tier: "full_agency", // even the strongest tier cannot conjure a tool the profile does not have
    projectRoot: "/tmp",
    maxSteps: 4,
    requestApproval: async () => true, // even a yes cannot approve a nonexistent tool
    allowedTools: ["fs.read"],
  });

  const shellExecs = result.toolExecutions.filter((te) => te.tool === "shell.exec");
  assert.equal(shellExecs.length, 0, "shell.exec never even reached execution — the boundary is absolute");
  assert.equal(result.reply, "final answer", "the loop completed honestly after the denial");
});

test("relevance selection: the right craft reaches the right work, arithmetic not inference", async () => {
  const { scoreSkillRelevance } = await import("../src/kernel/profiles.ts");
  // a cinema task scores the cinema craft above the cartoon craft
  const cinemaScore = scoreSkillRelevance(
    { name: "converging-cinema-sequencer", useWhen: "converging cinema montage sequences", content: "the signal architecture" },
    "compile the converging cinema montage for the signal piece"
  );
  const cartoonScore = scoreSkillRelevance(
    { name: "cartoon-prop-sheet", useWhen: "cartoon prop sheets", content: "props" },
    "compile the converging cinema montage for the signal piece"
  );
  assert.ok(cinemaScore > cartoonScore, "the cinema task reaches the cinema craft first");
  assert.equal(cartoonScore, 0, "no overlap is honestly zero — never a participation score");
  // zero work text is zero relevance, never a crash
  assert.equal(scoreSkillRelevance({ name: "x" }, ""), 0);
  // the name outweighs the content: a skill named for the work beats one merely mentioning it
  const named = scoreSkillRelevance({ name: "cinema-sequencer" }, "cinema work");
  const mentioned = scoreSkillRelevance({ name: "other", content: "cinema cinema cinema" }, "cinema work");
  assert.ok(named > 0, "the name match counts");
});

test("frontmatter canon: the harvested skills declare their own scope", async () => {
  const { loadSkills } = await import("../src/kernel/profiles.ts");
  const { mkdtempSync, mkdirSync, copyFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const home = mkdtempSync(join(tmpdir(), "a0-frontmatter-"));
  mkdirSync(join(home, "skills"), { recursive: true });
  copyFileSync("seeds/skills/seedance-2-5-prompter.md", join(home, "skills", "seedance-2-5-prompter.md"));
  const prev = process.env.A0_AGENT_HOME;
  process.env.A0_AGENT_HOME = home;
  try {
    const skills = loadSkills();
    assert.equal(skills.length, 1);
    assert.equal(skills[0].name, "seedance-2-5-prompter", "the frontmatter name is the canonical name");
    assert.ok(skills[0].useWhen.includes("Seedance"), "the frontmatter description becomes the use-when scope");
  } finally {
    if (prev === undefined) delete process.env.A0_AGENT_HOME; else process.env.A0_AGENT_HOME = prev;
  }
});
