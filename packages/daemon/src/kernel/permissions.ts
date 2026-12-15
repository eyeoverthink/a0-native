// permissions.ts — the fail-closed permission layer.
// doctrine absorbed from the SVA node: effects are classified read / write /
// irreversible, the classification is part of the TOOL not the model (the
// model can request, never reclassify), and irreversible means human
// confirmation no matter what tier — some doors only people open.
// tiers decide how much the machine may do alone; nothing decides away the
// operator's ownership of irreversible consequences.

export type EffectClass = "read" | "write" | "irreversible";
export type Tier = "ask" | "project_auto" | "full_agency";

export interface PermissionDecision {
  allowed: boolean;
  needsApproval: boolean;
  reason: string;
}

// the law, in one pure function:
// - read: always allowed, every tier — observation harms nothing
// - write: full_agency allows; project_auto allows inside project scope only;
//   ask always requires approval
// - irreversible: ALWAYS requires approval, every tier, no exceptions —
//   the SVA law: human-owned irreversible writes
export function decide(effect: EffectClass, tier: Tier, insideProjectScope: boolean): PermissionDecision {
  if (effect === "read") {
    return { allowed: true, needsApproval: false, reason: "reads are free — observation harms nothing" };
  }
  if (effect === "irreversible") {
    return {
      allowed: false,
      needsApproval: true,
      reason: "irreversible effects are human-owned in every tier — the operator confirms or it does not happen",
    };
  }
  // effect === write
  if (tier === "full_agency") {
    return { allowed: true, needsApproval: false, reason: "full_agency tier: writes proceed" };
  }
  if (tier === "project_auto") {
    return insideProjectScope
      ? { allowed: true, needsApproval: false, reason: "project_auto: write inside project scope" }
      : { allowed: false, needsApproval: true, reason: "project_auto: outside project scope needs approval — the boundary is real" };
  }
  return { allowed: false, needsApproval: true, reason: "ask tier: writes need approval" };
}

// path confinement: a write is inside scope only if the resolved path stays
// under the project root. escapes are classified outside — never permissioned
// by scope, never silent.
import { normalize, sep } from "node:path";

export function insideScope(projectRoot: string, targetPath: string): boolean {
  // separator-immune canonical form: platform separators vary, the law does not.
  // everything reduces to forward-slash form before comparison — immune to
  // windows/posix mixing, which is exactly how traversal bugs hide.
  const canon = (p: string) => normalize(p).replace(/\\/g, "/");
  const root = canon(projectRoot);
  const resolved = canon(targetPath);
  return resolved === root || resolved.startsWith(root + "/");
}
