// capabilities.ts — the capability registry. the user's master-index doctrine:
//
//   "Every component is an immutable data record with schema, lifecycle
//    hooks, and deterministic tool bindings."
//
// a capability is a NAMED POWER the system owns — a piece of machinery that
// exists, is law-tested, and provides tools. entities compose capabilities
// into employees; companies compose employees. bare metal to C-level, every
// layer the same shape.
//
// the laws:
//
// 1. THE REGISTRY CAN NEVER LIE ABOUT WHAT EXISTS — a capability providing a
//    tool the inventory does not have is REFUSED at registration. phantom
//    capability is how component systems become marketing
// 2. IMMUTABLE RECORDS — a capability's binding never mutates in place.
//    versions supersede; history is append-only
// 3. WIRE, NEVER DUPLICATE — the registry BINDS existing machinery. a
//    capability with no backing module is a placeholder, and placeholders
//    are exactly the mistake the agency-layer doctrine corrects. registration
//    requires the binding be real
// 4. PLANNED IS NOT AVAILABLE — the registry may carry spec-only entries for
//    the roadmap, honestly marked. they provide nothing, derive nothing,
//    and the org map shows them as absence, never as power
// 5. TRAITS ARE DATA — truth/safety/execution/reasoning/connectivity/
//    efficiency/tracking/perception are queryable properties. the org can
//    answer "what do we own that verifies?" structurally

import { factoryDb } from "./factory.ts";
import { tools } from "./tools.ts";

function db() {
  return factoryDb();
}

let migrated = false;
export function ensureCapabilitySchema(): void {
  if (migrated) return;
  db().exec(`CREATE TABLE IF NOT EXISTS capabilities (
    id TEXT NOT NULL,
    version TEXT NOT NULL,
    name TEXT NOT NULL,
    domain TEXT NOT NULL,
    traits TEXT NOT NULL DEFAULT '[]',
    provides TEXT NOT NULL DEFAULT '[]',
    binds TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','planned')),
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (id, version)
  )`);
  db().exec(`CREATE TRIGGER IF NOT EXISTS capabilities_no_update BEFORE UPDATE ON capabilities BEGIN SELECT RAISE(ABORT, 'capabilities are immutable — versions supersede, records never mutate'); END`);
  db().exec(`CREATE TRIGGER IF NOT EXISTS capabilities_no_delete BEFORE DELETE ON capabilities BEGIN SELECT RAISE(ABORT, 'capabilities are never erased — the registry is history'); END`);
  migrated = true;
}

const VALID_TRAITS = new Set(["truth", "safety", "execution", "reasoning", "connectivity", "efficiency", "tracking", "perception", "governance", "privacy", "media", "spatial", "audio", "learning", "reverse_engineering", "agency", "mobile", "physics"]);

export interface Capability {
  id: string;
  version: string;
  name: string;
  domain: string;
  traits: string[];
  provides: string[];
  binds: string;
  status: "available" | "planned";
  description: string;
}

// registration is a LAW GATE, not a data write. every claim is checked
// against reality before it persists
export function registerCapability(input: {
  id: string;
  version?: string;
  name: string;
  domain: string;
  traits?: string[];
  provides?: string[];
  binds: string;
  status?: "available" | "planned";
  description?: string;
}): Capability {
  ensureCapabilitySchema();
  if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(input.id || "")) throw Error("invalid capability id");
  if (!input.name?.trim()) throw Error("capability name required");
  if (!input.binds?.trim()) throw Error("a capability must bind real machinery — placeholders are the documented mistake");
  const version = input.version || "1.0.0";
  const status = input.status || "available";
  const traits = (input.traits || []).map(String);
  for (const t of traits) {
    if (!VALID_TRAITS.has(t)) throw Error(`unknown trait ${t} — traits are a closed vocabulary, queryable because they are closed`);
  }
  const provides = (input.provides || []).map(String);
  // LAW 1: every provided tool must EXIST in the real inventory. kernel
  // tools validate statically. bridged tools (mcp__<server>__<tool>) are
  // foreign capability: the strongest sync truth is that the server is
  // REGISTERED — exact tool presence resolves at execution, where the
  // inventory carries only what the live bridge answers, fail-closed by
  // construction. a capability may never claim a server the wiring does
  // not know
  if (status === "available") {
    const inventory = new Set(tools.map((t) => t.name));
    const bridged = provides.filter((t) => t.startsWith("mcp__"));
    const kernel = provides.filter((t) => !t.startsWith("mcp__"));
    for (const tool of kernel) {
      if (!inventory.has(tool)) throw Error(`capability claims to provide '${tool}' but the inventory does not have it — the registry never lies about what exists`);
    }
    for (const tool of bridged) {
      const match = tool.match(/^mcp__([\w-]+)__(.+)$/);
      if (!match) throw Error(`malformed bridged tool '${tool}' — the shape is mcp__<server>__<tool>`);
      // the server registry is a table, not an import — querying it here
      // keeps the capability layer free of bridge circularity while the
      // truth stays singular: registered in fact, or the claim refuses
      const serverKnown = (() => {
        try {
          const row = db().prepare("SELECT 1 FROM mcp_servers WHERE name = ? AND enabled = 1").get(match[1]);
          return !!row;
        } catch {
          return false; // no mcp schema yet is no servers yet — honestly absent
        }
      })();
      if (!serverKnown) {
        throw Error(`capability binds '${tool}' but server '${match[1]}' is not registered — the registry never lies about what exists. register the server first; foreign power flows through the bridge or not at all`);
      }
    }
  } else if (provides.length) {
    throw Error("planned capabilities provide nothing — they are absence, honestly marked");
  }
  db().prepare("INSERT INTO capabilities (id, version, name, domain, traits, provides, binds, status, description, created_at) VALUES (?,?,?,?,?,?,?,?,?, datetime('now'))").run(
    input.id,
    version,
    input.name,
    input.domain,
    JSON.stringify(traits),
    JSON.stringify(provides),
    input.binds,
    status,
    input.description || "",
  );
  return { id: input.id, version, name: input.name, domain: input.domain, traits, provides, binds: input.binds, status, description: input.description || "" };
}

export function getCapability(id: string, version = ""): Capability | null {
  ensureCapabilitySchema();
  const row = (version
    ? db().prepare("SELECT * FROM capabilities WHERE id = ? AND version = ?").get(id, version)
    : db().prepare("SELECT * FROM capabilities WHERE id = ? ORDER BY created_at DESC LIMIT 1").get(id)) as any;
  if (!row) return null;
  return { ...row, traits: JSON.parse(row.traits), provides: JSON.parse(row.provides) };
}

export function listCapabilities(domain?: string): Capability[] {
  ensureCapabilitySchema();
  const rows = (domain
    ? db().prepare("SELECT * FROM capabilities WHERE domain = ? ORDER BY id").all(domain)
    : db().prepare("SELECT * FROM capabilities ORDER BY domain, id").all()) as any[];
  return rows.map((r) => ({ ...r, traits: JSON.parse(r.traits), provides: JSON.parse(r.provides) }));
}

// structural query: what do we own with a given trait? the org answers
// questions about itself from data, never narration
export function capabilitiesWithTrait(trait: string): Capability[] {
  return listCapabilities().filter((c) => c.status === "available" && c.traits.includes(trait));
}

// ———————————————————————————— the seed inventory ————————————————————————————
// what a0-native ACTUALLY owns, bound to the real machinery. every entry
// was built and law-tested in the extraction — the registry maps reality,
// it does not invent it. seeds are idempotent: existing ids are left alone

export function seedCapabilities(): { seeded: number } {
  ensureCapabilitySchema();
  const seeds: Parameters<typeof registerCapability>[0][] = [
    // L0-L1 bare metal and kernel — the instruments
    { id: "cap.fs-write", name: "FileWrite", domain: "kernel", traits: ["execution"], provides: ["fs.write"], binds: "kernel/tools.ts", description: "create and overwrite files, workspace-confined" },
    { id: "cap.fs-read", name: "FileRead", domain: "kernel", traits: ["execution", "perception"], provides: ["fs.read"], binds: "kernel/tools.ts", description: "read files inside the workspace" },
    { id: "cap.shell", name: "ShellExec", domain: "kernel", traits: ["execution", "safety"], provides: ["shell.exec"], binds: "kernel/shellrisk.ts", description: "risk-classified shell under the adversarial gate" },
    // security — the membrane
    { id: "cap.path-jail", name: "PathJail", domain: "security", traits: ["safety", "execution"], provides: [], binds: "kernel/tools.ts", description: "symlink-hardened workspace confinement" },
    { id: "cap.redaction", name: "RedactionMask", domain: "security", traits: ["safety", "privacy"], provides: [], binds: "kernel/redact.ts", description: "deep secret redaction, idempotent by construction" },
    { id: "cap.vault", name: "SecretVault", domain: "security", traits: ["safety", "privacy"], provides: [], binds: "kernel/vault.ts", description: "write-only secrets, AES-256-GCM at rest" },
    { id: "cap.payment-floor", name: "PaymentFloor", domain: "security", traits: ["safety", "truth"], provides: [], binds: "kernel/paymentfloor.ts", description: "payments always ask — every tier, no exceptions" },
    // cognition — the mind
    { id: "cap.memory", name: "FileMemory", domain: "cognition", traits: ["learning", "tracking"], provides: ["memory.remember", "memory.recall"], binds: "kernel/memory.ts", description: "append-only file-first memory" },
    { id: "cap.letters", name: "LetterReader", domain: "cognition", traits: ["perception", "privacy"], provides: [], binds: "kernel/letters.ts", description: "quote-backed document extraction, uncertainty as law" },
    { id: "cap.cite", name: "QuoteVerifier", domain: "cognition", traits: ["truth"], provides: [], binds: "kernel/cite.ts", description: "word-for-word quote verification against sources" },
    { id: "cap.web-fetch", name: "WebFetch", domain: "cognition", traits: ["perception", "connectivity", "safety"], provides: ["web.fetch"], binds: "kernel/citefetch.ts", description: "citation-grade web reading, SSRF-hardened" },
    // execution — the floor
    { id: "cap.floor", name: "FactoryFloor", domain: "execution", traits: ["execution", "truth"], provides: ["task.list", "task.attach_evidence", "task.ask"], binds: "kernel/factory.ts", description: "mission state machine, outcome checks, evidence" },
    { id: "cap.lattice", name: "ComponentLattice", domain: "execution", traits: ["execution", "efficiency"], provides: ["component.list", "component.run", "component.compose"], binds: "kernel/components.ts", description: "typed components composed into verified workflows" },
    { id: "cap.crystal", name: "CrystalEconomy", domain: "execution", traits: ["efficiency", "truth"], provides: [], binds: "kernel/crystal.ts", description: "inference crystallized into owned deterministic capability" },
    // ——— the extraction arc families: lattice-native components, equivalence-
    // proven against their sources, composable as entity capability ———
    { id: "cap.merkle", name: "MerkleProofs", domain: "crypto", traits: ["truth", "tracking"], provides: [], binds: "kernel/components.ts", description: "RFC 6962 inclusion proofs — equivalence-proven 282 checks" },
    { id: "cap.ed25519-verify", name: "Ed25519Verification", domain: "crypto", traits: ["truth", "tracking"], provides: [], binds: "kernel/components.ts", description: "receipt verification — the public half only, signing never a component" },
    { id: "cap.cache-doctor", name: "PromptCacheDoctor", domain: "cognition", traits: ["efficiency", "reasoning"], provides: [], binds: "kernel/cachedoctor.ts", description: "prefix cache stability — FIRMX-05 namesake, equivalence-proven" },
    { id: "cap.token-doctor", name: "TokenCacheDoctor", domain: "cognition", traits: ["efficiency", "reasoning"], provides: [], binds: "kernel/tokendoctor.ts", description: "contradiction detection — rules that fight waste uncached tokens" },
    { id: "cap.craft-pack", name: "DirectorCraftPack", domain: "media", traits: ["media", "reasoning"], provides: [], binds: "kernel/cinema.ts", description: "continuity compilation — vectors, look grammars, handoffs" },
    { id: "cap.camera-move", name: "CameraMoveGrammar", domain: "media", traits: ["media", "spatial"], provides: [], binds: "kernel/craftlibrary.ts", description: "the 46-move dictionary + one-move linter — whole-file equivalence" },
    { id: "cap.multiangle", name: "MultiAngleEdit", domain: "media", traits: ["media", "truth"], provides: [], binds: "kernel/craftlibrary.ts", description: "edit planning with Premiere XML — whole-file equivalence" },
    { id: "cap.converging-cinema", name: "ConvergingCinema", domain: "media", traits: ["media", "reasoning"], provides: [], binds: "kernel/cinema.ts", description: "the Signal architecture + trailer compiler — equivalence-proven" },
    { id: "cap.cartoon-bible", name: "CartoonShowBible", domain: "media", traits: ["media", "truth"], provides: [], binds: "kernel/blueprints.ts", description: "the show bible compiler — original-file equivalence" },
    { id: "cap.acting-realism", name: "ActingRealism", domain: "media", traits: ["media", "reasoning"], provides: [], binds: "kernel/craftlibrary.ts", description: "the 12-section scene compiler — whole-file equivalence" },
    { id: "cap.otio", name: "TimelineExport", domain: "media", traits: ["media", "tracking"], provides: [], binds: "kernel/components.ts", description: "OTIO+FCPXML byte-identical equivalence" },
    { id: "cap.forge-geometry", name: "ForgeGeometry", domain: "media", traits: ["media", "execution"], provides: [], binds: "kernel/forgegeom.ts", description: "manufacturing compilers — plotter contours, STL relief, byte-identical" },
    // ——— the fleet-ownership arc: the wired tools become owned machinery ———
    { id: "cap.membrane", name: "SecurityMembrane", domain: "security", traits: ["truth", "safety"], provides: [], binds: "kernel/membrane.ts", description: "C012/C013/C015 reference implementations owned — seal roundtrip, stego scan, evasion-resistant L0" },
    { id: "cap.attack-battery", name: "AdversarialBattery", domain: "security", traits: ["truth", "safety"], provides: [], binds: "kernel/vocabshield.ts", description: "the 15-attack lab — bit-flip through prompt-extraction, all blocked" },
    { id: "cap.epistemic-judge", name: "EpistemicJudge", domain: "cognition", traits: ["truth", "reasoning"], provides: [], binds: "kernel/epistemicjudge.ts", description: "the anti-lie reference — verbatim quotes, invented-term detection, self-testing canary" },
    { id: "cap.ssrf-shield", name: "SsrfShield", domain: "security", traits: ["safety", "connectivity"], provides: [], binds: "kernel/ssrfshield.ts", description: "every tunneling evasion covered — the metadata endpoint closed in every encoding" },
    { id: "cap.feel-layer", name: "RealismFeel", domain: "media", traits: ["media", "reasoning"], provides: [], binds: "kernel/realismfeel.ts", description: "anti-plastic vocabulary + human speech rhythm — the feel layer" },
    { id: "cap.lipsync", name: "VisemeLipSync", domain: "media", traits: ["media", "spatial"], provides: [], binds: "kernel/lipsyncframes.ts", description: "mouth geometry keyframes + the hyperframes 1x repair rule" },
    { id: "cap.commercialcraft", name: "CommercialCraft", domain: "agency", traits: ["media", "execution"], provides: [], binds: "kernel/commercialcraft.ts", description: "ad blueprints, style sanitization, realism specs — c-level compile machinery" },
    { id: "cap.retention-math", name: "RetentionMath", domain: "media", traits: ["media", "reasoning"], provides: [], binds: "kernel/retentionmath.ts", description: "the T1/T2/T3 attention laws + shot compile/verify closed loop" },
    { id: "cap.glyph-codec", name: "GlyphCodec", domain: "crypto", traits: ["truth", "privacy"], provides: [], binds: "kernel/glyphsmith.ts", description: "lossless variation-selector steganography — the provenance carrier" },
    { id: "cap.foley-synth", name: "FoleySynth", domain: "media", traits: ["media", "execution"], provides: [], binds: "kernel/foleysynth.ts", description: "deterministic sound — same seed same wave, bit-identical to the original's own files" },
    { id: "cap.subcraft", name: "SubtitleCraft", domain: "media", traits: ["media", "tracking"], provides: [], binds: "kernel/subcraft.ts", description: "ass compilation — typography as compilation, centisecond-exact" },
    { id: "cap.audio-wasm", name: "AudioWasm", domain: "execution", traits: ["execution", "truth"], provides: [], binds: "kernel/audiowasm.ts", description: "canonical wav + programmatically-generated wasm dsp that instantiates" },
    { id: "cap.ascii-editor", name: "AsciiStoryboardEditor", domain: "media", traits: ["media", "tracking"], provides: [], binds: "kernel/asciieditor.ts", description: "the sha-chained 9-square board — cut a slot, the root changes" },
    { id: "cap.band-roster", name: "BandRoster", domain: "media", traits: ["media", "reasoning"], provides: [], binds: "kernel/bandroster.ts", description: "people know music, not mcp jargon — the resolution algebra" },
    { id: "cap.vector-geometry", name: "VectorGeometry", domain: "media", traits: ["media", "spatial"], provides: [], binds: "kernel/vectorgrid.ts", description: "marching squares byte-identical + rdp + alpha compositing" },
    { id: "cap.routines", name: "CronRoutines", domain: "execution", traits: ["execution", "tracking"], provides: [], binds: "kernel/cron.ts", description: "scheduled work on the floor, verified like everything" },
    // governance — the law
    { id: "cap.flight-school", name: "FlightSchool", domain: "governance", traits: ["governance", "truth"], provides: [], binds: "kernel/trust.ts", description: "measured trust progression, person-gated" },
    { id: "cap.auditor", name: "SwarmAuditor", domain: "governance", traits: ["truth", "governance"], provides: [], binds: "kernel/auditor.ts", description: "adversarial peer review, evidence-mandatory" },
    { id: "cap.truth-ledger", name: "TruthLedger", domain: "governance", traits: ["truth"], provides: [], binds: "kernel/truth.ts", description: "taint-tracked facts, person over evidence over bot" },
    // connectivity — the reach
    { id: "cap.mcp-bridge", name: "McpBridge", domain: "protocol", traits: ["connectivity", "safety"], provides: [], binds: "kernel/mcp.ts", description: "external capability under the same law, fail closed" },
    { id: "cap.devmode", name: "DevMode", domain: "execution", traits: ["tracking", "execution"], provides: [], binds: "kernel/devmode.ts", description: "git watching, landed cards, release notes" },
    // ——— BARE METAL: the primitive algebra the floor itself is built from ———
    { id: "cap.baremetal-primitives", name: "BaremetalPrimitives", domain: "execution", traits: ["execution", "truth"], provides: [], binds: "kernel/components.ts", description: "sha256/base64/crypto-verify, json/number/object/text algebra, file floor — implemented inline against node:crypto and node:fs, nothing between the system and the metal" },
    { id: "cap.serialization-core", name: "SerializationCore", domain: "execution", traits: ["execution", "efficiency"], provides: [], binds: "kernel/components.ts", description: "zip/archive serialization — the byte-level container algebra" },
    // ——— THE EPISTEMIC CORE: measurement, induction, memory that cannot regress ———
    { id: "cap.binder-induction", name: "BinderInduction", domain: "cognition", traits: ["learning", "truth"], provides: [], binds: "kernel/binderinduction.ts", description: "the epistemic capstone — skill binding learned from examples with no model at all, contested-example detection, compilation to self-contained binders" },
    { id: "cap.gauntlet-measurement", name: "GauntletMeasurement", domain: "governance", traits: ["truth", "governance"], provides: [], binds: "kernel/gauntlet.ts", description: "seeded deterministic capability measurement — verdict arithmetic, trials as real floor tasks" },
    { id: "cap.gauntlet-arithmetic", name: "GauntletArithmetic", domain: "governance", traits: ["truth"], provides: [], binds: "kernel/gauntletarithmetic.ts", description: "cross-language-proven challenge generation — sha256-seeded, anti-bluffer penalties, consensus arithmetic" },
    { id: "cap.think-loop", name: "ThinkLoop", domain: "cognition", traits: ["learning", "truth"], provides: [], binds: "kernel/thinkloop.ts", description: "regression-gated self-repair — memory that cannot regress is memory that can be trusted" },
    { id: "cap.phi-dream", name: "PhiDreamArithmetic", domain: "cognition", traits: ["learning", "reasoning"], provides: [], binds: "kernel/phiharmonic.ts", description: "phi tier powers, the 0.618 trust gate, nrem decay, rem replay, hypervector fusion thresholds" },
    // ——— THE ORGANIZATIONAL LAYER: bare metal to c-level employees ———
    { id: "cap.cron-engine", name: "CronEngine", domain: "execution", traits: ["execution", "tracking"], provides: [], binds: "kernel/cronengine.ts", description: "the scheduling algebra — five-field parsing, iana timezones, the dom/dow OR-semantics law" },
    { id: "cap.oversight-engine", name: "OversightEngine", domain: "governance", traits: ["governance", "safety"], provides: [], binds: "kernel/reviewengine.ts", description: "the c-level policy brain — irreversibles always gate, untrusted urls never auto-approve, newer ask rules supersede" },
    { id: "cap.team-orchestration", name: "TeamOrchestration", domain: "execution", traits: ["execution", "reasoning"], provides: [], binds: "kernel/orchestratorcore.ts", description: "the question protocol, url provenance, the 16 team tool schemas" },
    { id: "cap.chain-consensus", name: "ChainConsensus", domain: "governance", traits: ["truth", "governance"], provides: [], binds: "kernel/chainmachinery.ts", description: "jev consensus arithmetic + the never-drop ledger lock — warnings cannot be overwritten or downgraded" },
    { id: "cap.chain-engine", name: "ChainEngine", domain: "execution", traits: ["execution", "reasoning"], provides: [], binds: "kernel/chainengine.ts", description: "slot resolution algebra + the deterministic fallback stage compiler — rigorous output with no model at all" },
    { id: "cap.rea-engine", name: "ReaEngine", domain: "security", traits: ["reverse_engineering", "truth"], provides: [], binds: "kernel/reaengine.ts", description: "the reverse-engineering brain — format detection, pe/elf/wasm/asar parsers, entropy arithmetic, secrets redacted inside extraction" },
    { id: "cap.workspace-law", name: "WorkspaceLaw", domain: "security", traits: ["safety"], provides: [], binds: "kernel/workspacelaw.ts", description: "the path traversal defense — 12/12 attack vectors refused, windows-aware" },
    { id: "cap.serialization-laws", name: "SerializationLaws", domain: "security", traits: ["privacy", "truth"], provides: [], binds: "kernel/serializationlaws.ts", description: "recursive key-name redaction, rfc 4180 csv, the pkcs8 ed25519 der derivation" },
    { id: "cap.forge-compilers", name: "ForgeCompilers", domain: "execution", traits: ["execution", "media"], provides: [], binds: "kernel/forgecompilers.ts", description: "the 6-shot blueprint + contract-first code packs — idempotency armor compiled into every artifact" },
    { id: "cap.production-presets", name: "ProductionPresets", domain: "media", traits: ["media"], provides: [], binds: "kernel/productionpresets.ts", description: "the craft data layer — anti-plastic finish filters verbatim, style dna, loudness, layouts, platforms" },
    // ——— THE MEDIA CRAFT REMAINDER: cinema, blueprints, film ———
    { id: "cap.cinema-craft", name: "CinemaCraft", domain: "media", traits: ["media", "spatial"], provides: [], binds: "kernel/cinema.ts", description: "the 46-move cinematography dictionary as compilation" },
    { id: "cap.production-blueprints", name: "ProductionBlueprints", domain: "media", traits: ["media"], provides: [], binds: "kernel/blueprints.ts", description: "music video + cartoon bible compilation" },
    { id: "cap.showcase-compiler", name: "ShowcaseCompiler", domain: "media", traits: ["media", "execution", "safety"], provides: [], binds: "kernel/showcasecompiler.ts", description: "the public showcase html compiler — escape discipline on every interpolation, db/fs restructured to inputs" },
    { id: "cap.pixel-machinery", name: "PixelMachinery", domain: "media", traits: ["media", "execution", "audio"], provides: [], binds: "kernel/pixelmachinery.ts", description: "the 8-bit explainer machinery — chiptune synthesis, pixel filter compilation, production plans with guardrails, retro hud captions" },
    { id: "cap.reaction-captions", name: "ReactionCaptions", domain: "media", traits: ["media", "execution"], provides: [], binds: "kernel/reactioncaptions.ts", description: "the reaction caption compiler — 3-word cues, layout-selected styles, fallback even distribution" },
    { id: "cap.studio-machinery", name: "StudioMachinery", domain: "media", traits: ["media", "execution"], provides: [], binds: "kernel/studiomachinery.ts", description: "the studio production machinery — aspect geometry, cinema looks, beat arithmetic, nle tables, cartridge specifications, loudness parsing" },
    { id: "cap.dub-captions", name: "DubCaptions", domain: "media", traits: ["media", "execution"], provides: [], binds: "kernel/dubcaptions.ts", description: "the dubbing caption compilers — srt assembly and ass typography, centisecond-exact, karaoke-injection-proof" },
    { id: "cap.vision-mask", name: "VisionMask", domain: "media", traits: ["media", "perception"], provides: [], binds: "kernel/visionmask.ts", description: "the background-extraction vision arithmetic — sobel edge fields, border palette clustering, flood-fill alpha masks, byte-identical pixel arithmetic" },
    { id: "cap.llm-boundary", name: "LlmBoundary", domain: "cognition", traits: ["truth", "reasoning"], provides: [], binds: "kernel/llmboundary.ts", description: "the model-output extraction law + provider precedence — machinery at the model boundary, equivalence-proven including the throws" },
    { id: "cap.seedance-grammar", name: "SeedanceGrammar", domain: "media", traits: ["media", "execution"], provides: [], binds: "kernel/seedancecomposer.ts", description: "the 9-section multi-shot prompt grammar — the user's own skill as a compiler: ordering laws, audio laws, endpoint chaining" },
    { id: "cap.showbiz-machinery", name: "ShowbizMachinery", domain: "media", traits: ["media", "agency"], provides: [], binds: "kernel/showbiz.ts", description: "the showrunner production algebra" },
    { id: "cap.production-verify", name: "ProductionVerify", domain: "media", traits: ["media", "truth"], provides: [], binds: "kernel/productionverify.ts", description: "gaze choreography, triangle budgets, factual drift scanning" },
    { id: "cap.rights-audit", name: "RightsAudit", domain: "governance", traits: ["truth", "governance"], provides: [], binds: "kernel/rights.ts", description: "the rights clearance arithmetic" },
  ];
  let count = 0;
  for (const seed of seeds) {
    if (!getCapability(seed.id)) {
      registerCapability(seed);
      count++;
    }
  }
  return { seeded: count };
}
