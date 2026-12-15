// kernel tests — the permission law is verified pure and fast; inference
// itself is proven live, not mocked (mocks would violate zero-stub doctrine
// in spirit: a mocked reasoning engine proves nothing about breathing).
import test from "node:test";
import assert from "node:assert/strict";
import { decide, insideScope } from "../src/kernel/permissions.ts";

test("THE LAW: irreversible effects require human approval in EVERY tier", () => {
  for (const tier of ["ask", "project_auto", "full_agency"] as const) {
    const d = decide("irreversible", tier, true);
    assert.equal(d.allowed, false, `${tier}: irreversible never auto-allows`);
    assert.equal(d.needsApproval, true, `${tier}: irreversible always needs the human`);
  }
});

test("reads are free in every tier — observation harms nothing", () => {
  for (const tier of ["ask", "project_auto", "full_agency"] as const) {
    assert.equal(decide("read", tier, false).allowed, true);
  }
});

test("project_auto: the scope boundary is real", () => {
  assert.equal(decide("write", "project_auto", true).allowed, true, "inside scope proceeds");
  const outside = decide("write", "project_auto", false);
  assert.equal(outside.allowed, false);
  assert.equal(outside.needsApproval, true, "outside scope escalates to the human");
});

test("full_agency writes proceed; ask tier never does alone", () => {
  assert.equal(decide("write", "full_agency", false).allowed, true);
  assert.equal(decide("write", "ask", true).allowed, false);
});

test("path confinement: escapes are outside, always", () => {
  assert.equal(insideScope("/project", "/project/src/file.ts"), true);
  assert.equal(insideScope("/project", "/project"), true);
  assert.equal(insideScope("/project", "/project/../escape"), false, "traversal is outside");
  assert.equal(insideScope("/project", "/etc/passwd"), false);
  assert.equal(insideScope("C:\\proj", "C:\\proj\\file.txt"), true, "windows paths confine");
  assert.equal(insideScope("C:\\proj", "C:\\projevil\\file.txt"), false, "prefix-similar siblings are NOT inside — the separator matters");
});
