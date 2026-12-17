// ————————————————————————————————————————————————————————————————
// reviewengine.ts — the c-level oversight machinery, extracted from
// fraymus team/review.js. the auto-review policy decision core,
// restructured per lattice doctrine: what the original read from db
// and filesystem arrives as INPUTS (rules, autoReviewEnabled,
// workspaceFileExists) — the decision itself is a pure function of
// the situation. the anti-bypass doctrine verbatim: url fetches never
// match lossy action-summary allows, irreversible gates enforce even
// when auto-review is off, the untrusted-url provenance gate blocks
// indirect prompt-injection exfiltration, ask_first always overrides
// allow_auto. plus the receipt verification half (never signing —
// keys never flow through evidence) and the plain-english rule-
// matching algebra.
// ————————————————————————————————————————————————————————————————

import crypto from "node:crypto";

const BUILTIN_GATED_TOOLS = new Set(["workspace_delete", "external_dispatch"]);

const READ_ONLY_TOOLS = new Set([
  "workspace_list",
  "workspace_read",
  "fetch_url",
  "batch_fetch_urls",
  "scan_security",
  "check_rights_clearance",
  "rea_inspect_artifact",
  "rea_byte_entropy",
  "rea_analyze_javascript",
  "rea_audit_release_exposure",
]);

function canonicalizeUrlForProvenance(raw) {
  try {
    return new URL(String(raw || "").trim()).toString();
  } catch {
    return String(raw || "").trim();
  }
}

function normalizeRelWorkspacePath(raw) {
  return String(raw || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^workspace\/+/, "")
    .replace(/^\.\/+/, "")
    .replace(/\/+/g, "/")
    .replace(/\/+$/, "")
    .split("/")
    .map((seg) => seg.replace(/:[^/]*$/, "").trim())
    .filter(Boolean)
    .join("/")
    .toLowerCase();
}

function extractRulePathCandidates(rl) {
  const candidates = [];
  const re = /(?:^|[\s`"'(])(\/?(?:[a-z0-9_.-]+\/)*(?:\.[a-z0-9][a-z0-9._-]*|[a-z0-9_-]+(?:\.[a-z0-9_-]+)+))(?=$|[\s`"'(),;:!?])/gi;
  for (const m of String(rl || "").matchAll(re)) {
    const clean = normalizeRelWorkspacePath(m[1]);
    if (clean) candidates.push(clean);
  }
  return candidates;
}

function verifyApprovalDecisionReceipt(receipt) {
  if (!receipt || !receipt.payload_sha256 || !receipt.signature_hex || !receipt.public_key_hex) {
    return false;
  }
  const { payload_sha256, signature_hex, ...base } = receipt;
  const recomputed = crypto.createHash("sha256").update(JSON.stringify(base), "utf8").digest("hex");
  if (recomputed !== payload_sha256) return false;
  const rawPub = Buffer.from(String(receipt.public_key_hex || ""), "hex");
  const spki =
    rawPub.length === 32
      ? Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), rawPub])
      : rawPub;
  const pub = crypto.createPublicKey({ key: spki, format: "der", type: "spki" });
  return crypto.verify(
    null,
    Buffer.from(payload_sha256, "utf8"),
    pub,
    Buffer.from(signature_hex, "hex")
  );
}

function evaluateActionCore(env, toolName, args = {}, actionSummary = "", { authorizedUrls = null } = {}) {
    // env carries what the original read from db/fs: { rules, autoReviewEnabled, workspaceFileExists(path)→bool }
    const rules = env.rules || [];
    const askRules = rules.filter((r) => r.kind === "ask_first");
    const allowRules = rules.filter((r) => r.kind === "allow_auto");

    const isUrlFetchTool = toolName === "fetch_url" || toolName === "batch_fetch_urls";

    // 1. Explicit "Always allow" rules saved from prior cards, unless superseded by a newer ask_first rule
    // NEVER match fetch_url / batch_fetch_urls via lossy/truncated actionSummary (prevents slice(0,3) & 90-char prefix bypasses)
    const explicitAllow = isUrlFetchTool ? null : findExplicitAlwaysAllow(allowRules, toolName, actionSummary);
    if (explicitAllow) {
      const newerAsk = askRules
        .filter((r) => r.created_at > explicitAllow.created_at)
        .find((r) => doesRuleMatchAction(r, toolName, args));
      if (!newerAsk) {
        return {
          requires_approval: false,
          risk_note: "",
          matched_rule: explicitAllow.rule,
        };
      }
    }

    // 2. Built-in irreversible gates always enforce human confirmation even if Auto-Review is toggled off
    if (BUILTIN_GATED_TOOLS.has(toolName)) {
      return {
        requires_approval: true,
        risk_note:
          toolName === "workspace_delete"
            ? "Permanent file deletion in shared /workspace cannot be undone."
            : "External webhook dispatch leaves the sandbox.",
        matched_rule: "Built-in irreversible action safeguard",
      };
    }

    // 2b. Built-in untrusted-URL provenance gate (prevents indirect prompt-injection exfiltration via fetched pages)
    // Validates EVERY requested canonical URL individually against operator-provided URLs ∪ exact full-URL allow rules.
    if (isUrlFetchTool && authorizedUrls instanceof Set) {
      const explicitlyAllowedUrls = extractExplicitlyAllowedCanonicalUrls(allowRules, askRules, toolName, args);
      const requestedUrls =
        toolName === "fetch_url"
          ? [args.url].filter(Boolean)
          : Array.isArray(args.urls)
          ? args.urls.filter(Boolean)
          : [];
      const untrusted = requestedUrls
        .map(canonicalizeUrlForProvenance)
        .filter((u) => u && !authorizedUrls.has(u) && !explicitlyAllowedUrls.has(u));
      if (untrusted.length > 0) {
        return {
          requires_approval: true,
          risk_note: `URL not explicitly provided by operator (${untrusted[0].slice(0, 90)}); approval required to block indirect prompt-injection exfiltration.`,
          matched_rule: "Built-in untrusted-URL provenance gate",
        };
      }
    }

    if (!env.autoReviewEnabled) {
      return { requires_approval: false, risk_note: "" };
    }

    // 3. Deterministic workspace overwrite check on existing files
    if (toolName === "workspace_write") {
      const targetPath = normalizeRelWorkspacePath(args.path);
      let existing = false;
      if (targetPath) {
        existing = Boolean(typeof env.workspaceFileExists === "function" ? env.workspaceFileExists(targetPath) : env.workspaceFileExists);
      }
      if (existing) {
        const overwriteRule = askRules.find((r) => doesRuleMatchWorkspaceOverwrite(r, targetPath));
        if (overwriteRule) {
          return {
            requires_approval: true,
            risk_note: `Overwriting existing workspace file (${targetPath}).`,
            matched_rule: overwriteRule.rule,
          };
        }
      }
    }

    // 4. Plain-English policy matching: ask_first always overrides allow_auto
    const directAsk = askRules.find((r) => doesRuleMatchAction(r, toolName, args));
    if (directAsk) {
      return {
        requires_approval: true,
        risk_note: 'Action matched an active "Ask first" policy rule.',
        matched_rule: directAsk.rule,
      };
    }

    const directAllow = allowRules.find((r) => doesRuleMatchAction(r, toolName, args));
    if (directAllow) {
      return {
        requires_approval: false,
        risk_note: "",
        matched_rule: directAllow.rule,
      };
    }

    return { requires_approval: false, risk_note: "" };
  }

function extractExplicitlyAllowedCanonicalUrls(allowRules, askRules, toolName, args) {
    const allowed = new Set();
    const urlRuleRe = /^allow\s+automatically\s+\[(?:url|fetch_url)\]:\s*(https?:\/\/\S+)$/i;
    for (const r of allowRules) {
      const m = String(r.rule || "").trim().match(urlRuleRe);
      if (!m) continue;
      const newerAsk = askRules
        .filter((a) => a.created_at > r.created_at)
        .find((a) => doesRuleMatchAction(a, toolName, args));
      if (newerAsk) continue;
      const canon = canonicalizeUrlForProvenance(m[1]);
      if (/^https?:\/\//i.test(canon)) {
        allowed.add(canon);
      }
    }
    return allowed;
  }

function findExplicitAlwaysAllow(allowRules, toolName, actionSummary) {
    const exactStructured = `Allow automatically [${toolName}]: ${actionSummary}`.toLowerCase();
    const exactLegacy = `Allow automatically: ${actionSummary}`.toLowerCase();
    const toolWide = `Allow automatically [${toolName}]: *`.toLowerCase();
    const allowWildcard =
      !BUILTIN_GATED_TOOLS.has(toolName) && toolName !== "fetch_url" && toolName !== "batch_fetch_urls";

    return allowRules.find((r) => {
      const rl = r.rule.trim().toLowerCase();
      if (rl === exactStructured || rl === exactLegacy) return true;
      return allowWildcard && rl === toolWide;
    });
  }

function doesRuleMatchWorkspaceOverwrite(rule, normalizedTargetPath) {
    const rl = rule.rule.toLowerCase();
    const mentionsOverwriteOrModify =
      rl.includes("overwrit") || rl.includes("modif") || rl.includes("replace");
    if (!mentionsOverwriteOrModify) return false;

    const pathCandidates = extractRulePathCandidates(rl);
    for (const cleanRulePath of pathCandidates) {
      if (cleanRulePath && normalizedTargetPath === cleanRulePath) {
        return true;
      }
    }

    if (
      rl.includes("production") &&
      (normalizedTargetPath.includes("prod") || normalizedTargetPath.endsWith(".env"))
    ) {
      return true;
    }

    return false;
  }

function doesRuleMatchAction(rule, toolName, args = {}) {
    const rl = rule.rule.toLowerCase();

    if (READ_ONLY_TOOLS.has(toolName)) {
      if ((toolName === "workspace_read" || toolName === "workspace_list") && /\b(read|reading|list|listing)\b/.test(rl)) {
        return true;
      }
      if (toolName === "fetch_url" && /\b(fetch url|external url|browse)\b/.test(rl)) {
        return true;
      }
      return false;
    }

    if (toolName === "workspace_delete") return rl.includes("delet") || rl.includes("remov");
    if (toolName === "external_dispatch") return rl.includes("webhook") || rl.includes("dispatch") || rl.includes("external");
    if (toolName === "update_memory") {
      const target = String(args.target || "agent").toLowerCase();
      if (target === "user" && (rl.includes("user.md") || rl.includes("user memory"))) return true;
      return rl.includes("memory") || rl.includes("memory.md");
    }
    if (toolName === "workspace_write") {
      const targetPath = normalizeRelWorkspacePath(args.path);
      const pathCandidates = extractRulePathCandidates(rl);
      for (const cleanRulePath of pathCandidates) {
        if (cleanRulePath && targetPath === cleanRulePath) {
          if (rl.includes("overwrit")) continue;
          return true;
        }
      }
      if (/\b(all file writes|writing any file|create any file)\b/.test(rl)) return true;
      return false;
    }
    if (toolName === "manage_routine") {
      const action = String(args.action || "").toLowerCase();
      if (action === "list") return false;
      if (action === "delete" && rl.includes("routine") && rl.includes("delet")) return true;
      return /\b(routine|routines|cron|schedule)\b/.test(rl);
    }
    if (toolName === "ask_agent") {
      return /\b(delegate|delegating|ask_agent|teammate)\b/.test(rl);
    }
    return false;
  }

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function reviewEvaluate(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const env = {
    rules: Array.isArray(o?.rules) ? o.rules : [],
    autoReviewEnabled: o?.autoReviewEnabled !== false,
    workspaceFileExists: Boolean(o?.workspaceFileExists),
  };
  return evaluateActionCore(env, String(o?.toolName ?? ""), o?.args ?? {}, String(o?.actionSummary ?? ""), {
    authorizedUrls: Array.isArray(o?.authorizedUrls) ? new Set(o.authorizedUrls) : null,
  });
}
export function reviewVerifyReceipt(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, valid: verifyApprovalDecisionReceipt(o?.receipt ?? o) };
}
export function reviewRuleMatches(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return {
    ok: true,
    matches: doesRuleMatchAction({ rule: String(o?.rule ?? "") }, String(o?.toolName ?? ""), o?.args ?? {}),
  };
}
export function reviewCanonicalizeUrl(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, canonical: canonicalizeUrlForProvenance(String(o?.url ?? (typeof opts === "string" ? opts : ""))) };
}
