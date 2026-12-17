// ————————————————————————————————————————————————————————————————
// rights.ts — the rights-clearance machinery, extracted VERBATIM from
// fraymus-logic-agent: directorCraftCompiler.js (the IP rewriter: dis-
// ambiguation rules, public-domain master preservation, post-1912 style
// substitution, copyrighted character substitution) and agencyOs.js
// (auditRightsClearanceCore, the compliance audit). FIRMX-01's legal-
// discovery/rights-ip core as deterministic lattice machinery. the
// audit's db-signing is exogenous and stays at the floor — the clearance
// arithmetic is the pure component.
// ————————————————————————————————————————————————————————————————

import { createHash } from "node:crypto";

const DISAMBIGUATION_RULES = [
  {
    id: "crane_homonym",
    term: "crane",
    ambiguityRe: /\bcrane\b/i,
    contextRe: /\b(?:bird|heron|flock|feather|marsh|wildlife|wing|fly|flying)\b/i,
    replacement: "mechanical cinema jib crane",
    ban: "[Bans] Fail if a waterfowl/bird crane appears instead of a mechanical camera crane rig.",
  },
  {
    id: "pan_homonym",
    term: "pan",
    ambiguityRe: /\bpan\b/i,
    contextRe: /\b(?:kitchen|stove|fry|skillet|cook|chef|sauce|food|egg|omelette)\b/i,
    replacement: "horizontal tripod camera pan",
    ban: "[Bans] Fail if camera perspective rotates with cookware motion or confuses panning with a frying pan.",
  },
  {
    id: "shoot_homonym",
    term: "shoot",
    ambiguityRe: /\bshoot\b/i,
    contextRe: /\b(?:gun|rifle|pistol|weapon|bullet|range|combat|tactical|officer)\b/i,
    replacement: "principal photography film capture",
    ban: "[Bans] Fail if firearm discharge or muzzle flash replaces camera filming action.",
  },
  {
    id: "shot_homonym",
    term: "shot",
    ambiguityRe: /\bshot\b/i,
    contextRe: /\b(?:bar|whiskey|tequila|drink|glass|bartender|espresso|cafe|liquor)\b/i,
    replacement: "tight single camera setup",
    ban: "[Bans] Fail if an alcohol/espresso shot glass hijacks framing when describing camera coverage.",
  },
  {
    id: "dolly_homonym",
    term: "dolly",
    ambiguityRe: /\bdolly\b/i,
    contextRe: /\b(?:toy|doll|child|playhouse|nursery|kids)\b/i,
    replacement: "tracked wheeled camera dolly",
    ban: "[Bans] Fail if a child's doll prop appears instead of smooth tracked dolly camera travel.",
  },
];

export function lintDirectorPrompt(prompt = "") {
  const original = String(prompt || "").trim();
  let rewritten = original;
  const findings = [];
  const bans = [];

  for (const rule of DISAMBIGUATION_RULES) {
    if (rule.ambiguityRe.test(original) && rule.contextRe.test(original)) {
      findings.push({
        rule_id: rule.id,
        term: rule.term,
        severity: "warning",
        suggestion: `Disambiguate "${rule.term}" -> "${rule.replacement}" to prevent diffusion concept hijack.`,
        ban: rule.ban,
      });
      bans.push(rule.ban);
      rewritten = rewritten.replace(new RegExp(rule.ambiguityRe.source, "gi"), rule.replacement);
    }
  }

  return {
    ok: true,
    clean: findings.length === 0,
    original_prompt: original,
    rewritten_prompt: rewritten,
    finding_count: findings.length,
    findings,
    bans,
  };
}

const PUBLIC_DOMAIN_MASTERS = [
  "van gogh",
  "vincent van gogh",
  "goya",
  "francisco goya",
  "rembrandt",
  "vermeer",
  "johannes vermeer",
  "hokusai",
  "caravaggio",
  "da vinci",
  "leonardo da vinci",
  "michelangelo",
  "turner",
  "j.m.w. turner",
  "botticelli",
  "durer",
];

const POST_1912_STYLE_MAP = [
  {
    name: "Studio Ghibli",
    re: /\b(?:in\s+the\s+style\s+of\s+)?(?:studio\s+ghibli|hayao\s+miyazaki|miyazaki)\b/gi,
    adjectives: ["pastoral", "hand-painted", "luminous"],
    movement: "late-20th-century Japanese theatrical animation",
    medium: "gouache watercolor backgrounds with expressive ink cel linework",
  },
  {
    name: "Pixar / Disney 3D",
    re: /\b(?:in\s+the\s+style\s+of\s+)?(?:pixar|disney(?:\s+animation)?|walt\s+disney)\b/gi,
    adjectives: ["tactile", "warm-lit", "expressive"],
    movement: "contemporary stylized 3D feature animation",
    medium: "subsurface-scattered CGI renders with soft global illumination",
  },
  {
    name: "Pablo Picasso",
    re: /\b(?:in\s+the\s+style\s+of\s+)?(?:pablo\s+)?picasso\b/gi,
    adjectives: ["geometric", "fractured", "boldly-contoured"],
    movement: "early-20th-century analytical Cubist movement",
    medium: "layered oil on canvas with angular flattened planes",
  },
  {
    name: "Frida Kahlo",
    re: /\b(?:in\s+the\s+style\s+of\s+)?(?:frida\s+)?kahlo\b/gi,
    adjectives: ["botanical", "intimate", "richly-saturated"],
    movement: "mid-20th-century Mexican folk-surrealist portraiture",
    medium: "detailed oil on masonite with symbolic organic motifs",
  },
  {
    name: "Andy Warhol",
    re: /\b(?:in\s+the\s+style\s+of\s+)?(?:andy\s+)?warhol\b/gi,
    adjectives: ["high-contrast", "halftone", "electric-hued"],
    movement: "1960s American Pop Art movement",
    medium: "offset silkscreen ink print on vibrant flat-color panels",
  },
  {
    name: "Salvador Dali",
    re: /\b(?:in\s+the\s+style\s+of\s+)?(?:salvador\s+)?dal[ií]\b/gi,
    adjectives: ["dreamlike", "hyper-crisp", "impossible-scale"],
    movement: "1930s European Surrealist painting",
    medium: "fine glazed oil painting with stark desert horizon shadows",
  },
  {
    name: "Wes Anderson",
    re: /\b(?:in\s+the\s+style\s+of\s+)?wes\s+anderson\b/gi,
    adjectives: ["deadpan-symmetrical", "pastel-curated", "planimetric"],
    movement: "21st-century indie auteur live-action cinema",
    medium: "35mm anamorphic film photography with center-framed production design",
  },
  {
    name: "Tim Burton",
    re: /\b(?:in\s+the\s+style\s+of\s+)?tim\s+burton\b/gi,
    adjectives: ["spindly", "gothic-whimsical", "chiaroscuro"],
    movement: "late-20th-century expressionist dark fantasy cinema",
    medium: "stop-motion claymation miniatures with twisted architectural silhouettes",
  },
  {
    name: "Banksy",
    re: /\b(?:in\s+the\s+style\s+of\s+)?banksy\b/gi,
    adjectives: ["gritty", "satirical", "high-contrast"],
    movement: "contemporary urban street-art stenciling",
    medium: "layered aerosol spray-paint stencil on weathered brick wall",
  },
  {
    name: "Makoto Shinkai",
    re: /\b(?:in\s+the\s+style\s+of\s+)?makoto\s+shinkai\b/gi,
    adjectives: ["radiant", "hyper-detailed", "melancholic"],
    movement: "modern Japanese digital anime filmmaking",
    medium: "high-dynamic-range digital sky-painting with dramatic lens flare",
  },
  {
    name: "Greg Rutkowski",
    re: /\b(?:in\s+the\s+style\s+of\s+)?greg\s+rutkowski\b/gi,
    adjectives: ["painterly", "dramatic", "atmospheric"],
    movement: "contemporary high-fantasy concept illustration",
    medium: "textured digital oil brushwork with rim-lit volumetric haze",
  },
];

const COPYRIGHTED_CHARACTER_MAP = [
  {
    name: "Mickey Mouse",
    re: /\bmickey\s+mouse\b/gi,
    original: "an original cheerful vintage ink-drawn field mouse wearing a cobalt vest, brass button suspenders, and canvas boots",
  },
  {
    name: "Spider-Man",
    re: /\bspider[- ]?man\b/gi,
    original: "an original agile rooftop acrobat hero in an emerald-and-obsidian carbon-weave suit with amber visor lenses and mechanical grappling cables",
  },
  {
    name: "Batman",
    re: /\bbatman\b/gi,
    original: "an original nocturnal urban vigilante in a slate-armored trench cape with an angular owl-crested cowl silhouette",
  },
  {
    name: "Superman",
    re: /\bsuperman\b/gi,
    original: "an original soaring solar-powered guardian in a deep teal flight tunic with a silver starburst crest and flowing ochre cloak",
  },
  {
    name: "Iron Man",
    re: /\biron\s+man\b/gi,
    original: "an original powered-exoskeleton engineer in brushed titanium and burnt-copper modular flight armor with a glowing cyan chest core",
  },
  {
    name: "Darth Vader",
    re: /\bdarth\s+vader\b/gi,
    original: "an original towering obsidian-armored starfleet commander wearing a matte angular respirator helm and heavy woven cloak",
  },
  {
    name: "Pikachu",
    re: /\bpikachu\b/gi,
    original: "an original nimble electric lynx-kit creature with coral-orange fur, copper-tipped tufted ears, and crackling blue cheek sparks",
  },
  {
    name: "Super Mario",
    re: /\b(?:super\s+)?mario\b/gi,
    original: "an original upbeat retro platformer mechanic wearing a forest-green newsboy cap, waxed-canvas overalls, and a thick silver mustache",
  },
  {
    name: "SpongeBob",
    re: /\bspongebob(?:\s+squarepants)?\b/gi,
    original: "an original cheerful sea-coral reef character with rounded turquoise geometry, a striped sailor neckerchief, and wooden deck clogs",
  },
  {
    name: "Goku",
    re: /\b(?:son\s+)?goku\b/gi,
    original: "an original martial-arts sky-monk with windswept silver-streaked hair wearing a crimson-and-indigo sash gi and wrapped wrist guards",
  },
  {
    name: "Naruto",
    re: /\bnaruto(?:\s+uzumaki)?\b/gi,
    original: "an original agile shinobi courier with spiky copper hair wearing a charcoal utility jacket, bronze headband plate, and twin scroll pouches",
  },
  {
    name: "Barbie",
    re: /\bbarbie\b/gi,
    original: "an original fashion-studio runway icon with platinum bobbed hair wearing a tailored tangerine-and-ivory mod blazer",
  },
];

const CONFLICTING_EDIT_AXES = [
  { axis: "time_of_day", re: /\b(?:night|nighttime|midnight|dawn|sunrise|sunset|golden\s+hour|midday|noon|daylight|dusk|twilight)\b/gi },
  { axis: "weather", re: /\b(?:rain|rainy|pouring|snow|snowy|blizzard|sunny|clear\s+sky|foggy|misty|stormy|overcast)\b/gi },
  { axis: "framing", re: /\b(?:extreme\s+close[- ]?up|close[- ]?up|wide\s+shot|wide\s+angle|medium\s+shot|aerial\s+view|bird'?s[- ]?eye)\b/gi },
];

function escapeReLiteral(s) {
  return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesPublicDomainMaster(text, master) {
  const re = new RegExp(`(?<![A-Za-z0-9-])${escapeReLiteral(master)}(?![A-Za-z0-9-])`, "i");
  return re.test(text);
}

function rewriteRightsSafePromptCore({
  prompt = "",
  previous_prompt = "",
  edit_instruction = "",
  referenced_asset_ids = [],
} = {}) {
  const isRefactorMode = Boolean(String(previous_prompt || "").trim() && String(edit_instruction || "").trim());
  const rawInput = isRefactorMode
    ? String(previous_prompt).trim()
    : String(prompt || previous_prompt || "").trim();
  const editNote = String(edit_instruction || "").trim();
  let working = rawInput;
  const rewrites = [];
  const publicDomainPreserved = [];

  // 1. If editing a previous prompt, refactor conflicting axes instead of blind concatenation
  if (isRefactorMode) {
    let base = String(previous_prompt).trim();
    const replacedAxes = [];
    for (const ax of CONFLICTING_EDIT_AXES) {
      const probeRe = new RegExp(ax.re.source, "i");
      if (probeRe.test(editNote) && probeRe.test(base)) {
        base = base.replace(new RegExp(ax.re.source, "gi"), "");
        replacedAxes.push(ax.axis);
      }
    }
    // Clean up orphaned prepositions/articles and punctuation left behind by axis removal
    base = base
      .replace(/\s{2,}/g, " ")
      .replace(/^\s*(?:of|in|at|on|during)\s+/i, "")
      .replace(/\b(?:at|in|during|on|of)\s+(?=(?:with|and|or|,|\.|;|$))/gi, "")
      .replace(/\s+([,.;])/g, "$1")
      .replace(/,\s*,+/g, ",")
      .replace(/\s{2,}/g, " ")
      .trim();
    working = `${base.replace(/[.,;\s]+$/, "")}, refactored with ${editNote}`.trim();
    rewrites.push({
      type: "prompt_refactor",
      original: editNote,
      replacement: `Refactored base prompt cleanly (replaced conflicting axes: ${replacedAxes.join(", ") || "none"})`,
    });
  }

  // 2. Preserve pre-1912 public-domain masters explicitly (strict word/hyphen boundaries + longest-first alias dedupe)
  const sortedMasters = [...PUBLIC_DOMAIN_MASTERS].sort((a, b) => b.length - a.length);
  for (const master of sortedMasters) {
    if (matchesPublicDomainMaster(working, master)) {
      const alreadyCovered = publicDomainPreserved.some((existing) => existing.includes(master));
      if (!alreadyCovered) {
        publicDomainPreserved.push(master);
      }
    }
  }

  // 3. Substitute post-1912 artists/studios -> (3 adjectives + movement/era + primary medium)
  for (const rule of POST_1912_STYLE_MAP) {
    const re = new RegExp(rule.re.source, "gi");
    if (re.test(working)) {
      const replacement = `${rule.adjectives.join(", ")} aesthetic rooted in ${rule.movement}, rendered via ${rule.medium}`;
      working = working.replace(new RegExp(rule.re.source, "gi"), replacement);
      rewrites.push({
        type: "post_1912_style_substitution",
        original: rule.name,
        adjectives: rule.adjectives,
        movement: rule.movement,
        medium: rule.medium,
        replacement,
      });
    }
  }

  // 4. Substitute copyrighted characters -> visually distinct original characters
  for (const charRule of COPYRIGHTED_CHARACTER_MAP) {
    const re = new RegExp(charRule.re.source, "gi");
    if (re.test(working)) {
      working = working.replace(new RegExp(charRule.re.source, "gi"), charRule.original);
      rewrites.push({
        type: "character_substitution",
        original: charRule.name,
        replacement: charRule.original,
      });
    }
  }

  // 4b. Detect unlisted living-artist/studio style references not in PUBLIC_DOMAIN_MASTERS
  const unverifiedStyleRefs = [];
  const styleClauseRe = /\b(?:in\s+the\s+style\s+of|style\s+of|(?:drawn|painted|illustrated|directed|animated)\s+by)\s+([^.,;\n]+)/gi;
  for (const m of working.matchAll(styleClauseRe)) {
    const rawClause = String(m[1] || "").trim();
    if (!rawClause || /aesthetic rooted in/i.test(rawClause)) continue;
    const parts = rawClause
      .split(/\s*(?:,|&|\band\b)\s*/i)
      .map((p) => p.replace(/^(?:the|a|an)\s+/i, "").trim())
      .filter(Boolean);
    for (const part of parts) {
      if (PUBLIC_DOMAIN_MASTERS.some((master) => matchesPublicDomainMaster(part, master))) continue;
      // Flag capitalized proper-noun artist/studio names (e.g. "Akira Toriyama", "Studio Trigger")
      if (/\b[A-Z][a-zA-Z'-]{1,}(?:\s+[A-Z][a-zA-Z'-]{1,}){0,3}\b/.test(part)) {
        if (!unverifiedStyleRefs.includes(part)) {
          unverifiedStyleRefs.push(part);
        }
      }
    }
  }

  // 5. Run semantic homonym disambiguation pass
  const lint = lintDirectorPrompt(working);
  const finalPrompt = lint.rewritten_prompt.replace(/\s{2,}/g, " ").trim();
  const refIds = Array.isArray(referenced_asset_ids)
    ? referenced_asset_ids.map((id) => String(id || "").trim()).filter(Boolean).slice(0, 12)
    : [];

  return {
    ok: true,
    rights_safe: unverifiedStyleRefs.length === 0,
    original_prompt: rawInput,
    refactored_prompt: finalPrompt,
    word_count: finalPrompt ? finalPrompt.split(/\s+/).length : 0,
    rewrite_count: rewrites.length,
    rewrites,
    unverified_style_references: unverifiedStyleRefs,
    public_domain_masters_preserved: publicDomainPreserved,
    referenced_asset_ids: refIds,
    disambiguation_bans: lint.bans,
  };
}

function auditRightsClearanceCorePure({
    title = "Untitled Production",
    commercial_use = true,
    strict_commercial = false,
    voice_engine = "edge-tts",
    uses_digital_twin = false,
    twin_consent_verified = false,
    music_source = "procedural",
    third_party_assets = [],
    c2pa_ready = false,
    prompt = "",
    audited_at = "",
  } = {}
) {
  const warnings = [];
  const blockers = [];
  const checks = [];

  const isEdgeTts = /edge-?tts|bing-?tts/i.test(String(voice_engine || ""));
  if (commercial_use && isEdgeTts) {
    const msg =
      "Voice track uses consumer edge-tts; swap to licensed VoiceStudio, Piper, or Kokoro local TTS before paid commercial release.";
    if (strict_commercial) {
      blockers.push({ code: "VOICE_LICENSE_BLOCK", severity: "block", message: msg });
      checks.push({ id: "voice_license", passed: false, status: "BLOCK", detail: msg });
    } else {
      warnings.push({ code: "VOICE_LICENSE_WARN", severity: "warn", message: msg });
      checks.push({ id: "voice_license", passed: false, status: "WARN", detail: msg });
    }
  } else {
    checks.push({
      id: "voice_license",
      passed: true,
      status: "PASS",
      detail: `Voice engine "${voice_engine}" cleared for ${commercial_use ? "commercial" : "non-commercial"} distribution.`,
    });
  }

  if (uses_digital_twin && !twin_consent_verified) {
    const msg = "Digital Twin likeness used without signed biometric consent record (twin_consent_verified=false).";
    blockers.push({ code: "TWIN_CONSENT_MISSING", severity: "block", message: msg });
    checks.push({ id: "twin_consent", passed: false, status: "BLOCK", detail: msg });
  } else {
    checks.push({
      id: "twin_consent",
      passed: true,
      status: "PASS",
      detail: uses_digital_twin ? "Digital Twin likeness consent verified." : "No Digital Twin likeness used.",
    });
  }

  const assetList = Array.isArray(third_party_assets) ? third_party_assets : [];
  const unlicensedAssets = assetList.filter((a) => {
    if (typeof a === "string") return /unlicensed|unknown|copyright|ripped/i.test(a);
    return a && a.licensed === false;
  });
  if (unlicensedAssets.length > 0) {
    const msg = `${unlicensedAssets.length} third-party asset(s) lack explicit commercial license clearance.`;
    blockers.push({ code: "ASSET_LICENSE_MISSING", severity: "block", message: msg });
    checks.push({ id: "third_party_assets", passed: false, status: "BLOCK", detail: msg });
  } else if (/commercial-unknown|scraped/i.test(String(music_source || ""))) {
    const msg = `Music source "${music_source}" requires royalty-free or stem proof.`;
    warnings.push({ code: "MUSIC_CLEARANCE_WARN", severity: "warn", message: msg });
    checks.push({ id: "music_source", passed: false, status: "WARN", detail: msg });
  } else {
    checks.push({
      id: "third_party_assets",
      passed: true,
      status: "PASS",
      detail: `Music ("${music_source}") and ${assetList.length} external asset(s) cleared.`,
    });
  }

  if (!c2pa_ready) {
    const msg = "C2PA manifest not attached; attach Ed25519 SVA provenance stamp at Premiere publish.";
    warnings.push({ code: "C2PA_RECOMMENDED", severity: "warn", message: msg });
    checks.push({ id: "c2pa_provenance", passed: false, status: "WARN", detail: msg });
  } else {
    checks.push({
      id: "c2pa_provenance",
      passed: true,
      status: "PASS",
      detail: "C2PA / Ed25519 provenance metadata ready.",
    });
  }

  const safePromptRewrite = prompt ? rewriteRightsSafePromptCore({ prompt }) : null;
  if (safePromptRewrite && !safePromptRewrite.rights_safe) {
    const msg = `Prompt contains unverified style/artist reference(s) (${safePromptRewrite.unverified_style_references.join(", ")}); replace with adjectives + era + medium before commercial use.`;
    warnings.push({ code: "PROMPT_UNVERIFIED_STYLE_REF", severity: "warn", message: msg });
    checks.push({ id: "prompt_ip_clearance", passed: false, status: "WARN", detail: msg });
  } else if (safePromptRewrite && safePromptRewrite.rewrite_count > 0) {
    const msg = `Prompt contained ${safePromptRewrite.rewrite_count} protected style/character reference(s); auto-generated commercial-safe rewrite.`;
    warnings.push({ code: "PROMPT_IP_REWRITE_REQUIRED", severity: "warn", message: msg });
    checks.push({ id: "prompt_ip_clearance", passed: false, status: "WARN", detail: msg });
  } else if (prompt) {
    checks.push({
      id: "prompt_ip_clearance",
      passed: true,
      status: "PASS",
      detail: "Prompt passed post-1912 artist & copyrighted character clearance.",
    });
  }

  const status = blockers.length > 0 ? "BLOCK" : warnings.length > 0 ? "WARN" : "ALLOW";
  const core = {
    ...(safePromptRewrite ? { safe_prompt_rewrite: safePromptRewrite } : {}),
    title: String(title || "Untitled Production"),
    status,
    ok: status !== "BLOCK",
    blockers,
    warnings,
    checks,
    ...(audited_at ? { audited_at: String(audited_at) } : {}),
  };
  const proof = { sha256: createHash("sha256").update(JSON.stringify(core)).digest("hex"), fx_id: "fx-local" };

  return {
    ...core,
    clearance_hash: proof.sha256,
    fx_id: proof.fx_id,
  };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————

// the IP-clearing rewriter as one deterministic operation — verbatim core
export function rewriteRightsSafePrompt(opts: unknown): unknown {
  const input = (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;
  return rewriteRightsSafePromptCore(input as any);
}

// the compliance audit as one deterministic operation — verbatim arithmetic,
// db-signing exogenous (stays at the floor), audited_at caller-supplied or
// omitted: a deterministic component never invents time
export function auditRightsClearance(opts: unknown): unknown {
  const input = (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;
  return auditRightsClearanceCorePure(input as any);
}
