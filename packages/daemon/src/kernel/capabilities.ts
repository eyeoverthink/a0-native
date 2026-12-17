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
import { listComponents, seedComponents } from "./components.ts";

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
    // lattice tools exist BY CONSTRUCTION: fc_<component> is a mechanical
    // derivative of the component registry, not a cache — a capability may
    // lawfully provide any component the lattice holds, at any moment,
    // whether or not a loop has refreshed the array yet
    try {
      for (const c of listComponents()) inventory.add("fc_" + c.name.replace(/[^A-Za-z0-9_-]+/g, "_"));
    } catch {
      // no lattice in this home is no lattice tools — honest absence
    }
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
    { id: "cap.merkle", name: "MerkleProofs", domain: "crypto", traits: ["truth", "tracking"], provides: ["fc_crypto_merkle_leaf", "fc_crypto_merkle_node", "fc_crypto_merkle_build", "fc_crypto_merkle_proof", "fc_crypto_merkle_verify"], binds: "kernel/components.ts", description: "RFC 6962 inclusion proofs — equivalence-proven 282 checks" },
    { id: "cap.ed25519-verify", name: "Ed25519Verification", domain: "crypto", traits: ["truth", "tracking"], provides: ["fc_crypto_ed25519-verify"], binds: "kernel/components.ts", description: "receipt verification — the public half only, signing never a component" },
    { id: "cap.cache-doctor", name: "PromptCacheDoctor", domain: "cognition", traits: ["efficiency", "reasoning"], provides: ["fc_cache_audit-stability", "fc_cache_clean-rules", "fc_cache_estimate-prefix"], binds: "kernel/cachedoctor.ts", description: "prefix cache stability — FIRMX-05 namesake, equivalence-proven" },
    { id: "cap.token-doctor", name: "TokenCacheDoctor", domain: "cognition", traits: ["efficiency", "reasoning"], provides: ["fc_cache_token-doc-audit", "fc_cache_turn-metrics"], binds: "kernel/tokendoctor.ts", description: "contradiction detection — rules that fight waste uncached tokens" },
    { id: "cap.craft-pack", name: "DirectorCraftPack", domain: "media", traits: ["media", "reasoning"], provides: ["fc_cinema_craft-pack-compile"], binds: "kernel/cinema.ts", description: "continuity compilation — vectors, look grammars, handoffs" },
    { id: "cap.camera-move", name: "CameraMoveGrammar", domain: "media", traits: ["media", "spatial"], provides: ["fc_craft_camera-move"], binds: "kernel/craftlibrary.ts", description: "the 46-move dictionary + one-move linter — whole-file equivalence" },
    { id: "cap.multiangle", name: "MultiAngleEdit", domain: "media", traits: ["media", "truth"], provides: ["fc_craft_multiangle-edit"], binds: "kernel/craftlibrary.ts", description: "edit planning with Premiere XML — whole-file equivalence" },
    { id: "cap.converging-cinema", name: "ConvergingCinema", domain: "media", traits: ["media", "reasoning"], provides: ["fc_cinema_converging-compile", "fc_cinema_trailer-compile"], binds: "kernel/cinema.ts", description: "the Signal architecture + trailer compiler — equivalence-proven" },
    { id: "cap.cartoon-bible", name: "CartoonShowBible", domain: "media", traits: ["media", "truth"], provides: ["fc_blueprint_music-video", "fc_blueprint_cartoon-bible"], binds: "kernel/blueprints.ts", description: "the show bible compiler — original-file equivalence" },
    { id: "cap.acting-realism", name: "ActingRealism", domain: "media", traits: ["media", "reasoning"], provides: ["fc_craft_acting-realism"], binds: "kernel/craftlibrary.ts", description: "the 12-section scene compiler — whole-file equivalence" },
    { id: "cap.otio", name: "TimelineExport", domain: "media", traits: ["media", "tracking"], provides: ["fc_serialize_timeline-export", "fc_ascii_build-otio"], binds: "kernel/components.ts", description: "OTIO+FCPXML byte-identical equivalence" },
    { id: "cap.forge-geometry", name: "ForgeGeometry", domain: "media", traits: ["media", "execution"], provides: ["fc_forge_vinyl-svg", "fc_forge_relief-stl"], binds: "kernel/forgegeom.ts", description: "manufacturing compilers — plotter contours, STL relief, byte-identical" },
    // ——— the fleet-ownership arc: the wired tools become owned machinery ———
    { id: "cap.membrane", name: "SecurityMembrane", domain: "security", traits: ["truth", "safety"], provides: ["fc_membrane_scan-stego", "fc_membrane_normalize-pii", "fc_membrane_stream-seal", "fc_membrane_scan-l0", "fc_membrane_normalize-scan"], binds: "kernel/membrane.ts", description: "C012/C013/C015 reference implementations owned — seal roundtrip, stego scan, evasion-resistant L0" },
    { id: "cap.attack-battery", name: "AdversarialBattery", domain: "security", traits: ["truth", "safety"], provides: ["fc_vocab_apply", "fc_membrane_attack-battery"], binds: "kernel/vocabshield.ts", description: "the 15-attack lab — bit-flip through prompt-extraction, all blocked" },
    { id: "cap.epistemic-judge", name: "EpistemicJudge", domain: "cognition", traits: ["truth", "reasoning"], provides: ["fc_judge_epistemic"], binds: "kernel/epistemicjudge.ts", description: "the anti-lie reference — verbatim quotes, invented-term detection, self-testing canary" },
    { id: "cap.ssrf-shield", name: "SsrfShield", domain: "security", traits: ["safety", "connectivity"], provides: ["fc_membrane_ip-classify", "fc_membrane_ipv6-parse", "fc_membrane_secret-compare"], binds: "kernel/ssrfshield.ts", description: "every tunneling evasion covered — the metadata endpoint closed in every encoding" },
    { id: "cap.feel-layer", name: "RealismFeel", domain: "media", traits: ["media", "reasoning"], provides: ["fc_feel_antiai-vocabulary", "fc_feel_background-layer", "fc_feel_micro-pauses", "fc_feel_chunk-script"], binds: "kernel/realismfeel.ts", description: "anti-plastic vocabulary + human speech rhythm — the feel layer" },
    { id: "cap.lipsync", name: "VisemeLipSync", domain: "media", traits: ["media", "spatial"], provides: ["fc_lipsync_viseme-timeline", "fc_hyperframes_generate", "fc_hyperframes_validate", "fc_hyperframes_repair"], binds: "kernel/lipsyncframes.ts", description: "mouth geometry keyframes + the hyperframes 1x repair rule" },
    { id: "cap.commercialcraft", name: "CommercialCraft", domain: "agency", traits: ["media", "execution"], provides: ["fc_commercial_compile-ad", "fc_commercial_sanitize-style", "fc_commercial_compile-realism"], binds: "kernel/commercialcraft.ts", description: "ad blueprints, style sanitization, realism specs — c-level compile machinery" },
    { id: "cap.retention-math", name: "RetentionMath", domain: "media", traits: ["media", "reasoning"], provides: ["fc_retention_script-check", "fc_retention_shot-plan", "fc_retention_verify-plan", "fc_dag_topo-sort", "fc_voiceover_cadence-plan"], binds: "kernel/retentionmath.ts", description: "the T1/T2/T3 attention laws + shot compile/verify closed loop" },
    { id: "cap.glyph-codec", name: "GlyphCodec", domain: "crypto", traits: ["truth", "privacy"], provides: ["fc_glyph_encode", "fc_glyph_decode"], binds: "kernel/glyphsmith.ts", description: "lossless variation-selector steganography — the provenance carrier" },
    { id: "cap.foley-synth", name: "FoleySynth", domain: "media", traits: ["media", "execution"], provides: ["fc_audio_foley-synthesize"], binds: "kernel/foleysynth.ts", description: "deterministic sound — same seed same wave, bit-identical to the original's own files" },
    { id: "cap.subcraft", name: "SubtitleCraft", domain: "media", traits: ["media", "tracking"], provides: ["fc_craft_thumbnail-ass", "fc_craft_fallback-titles", "fc_craft_fallback-hooks", "fc_craft_clip-overlay", "fc_craft_cinematic-html", "fc_craft_youtube-id", "fc_craft_ass-time"], binds: "kernel/subcraft.ts", description: "ass compilation — typography as compilation, centisecond-exact" },
    { id: "cap.audio-wasm", name: "AudioWasm", domain: "execution", traits: ["execution", "truth"], provides: ["fc_audio_wav-encode"], binds: "kernel/audiowasm.ts", description: "canonical wav + programmatically-generated wasm dsp that instantiates" },
    { id: "cap.ascii-editor", name: "AsciiStoryboardEditor", domain: "media", traits: ["media", "tracking"], provides: ["fc_ascii_render-grid", "fc_ascii_sha-chain", "fc_ascii_build-otio", "fc_ascii_slot-edit", "fc_ascii_detect-media"], binds: "kernel/asciieditor.ts", description: "the sha-chained 9-square board — cut a slot, the root changes" },
    { id: "cap.band-roster", name: "BandRoster", domain: "media", traits: ["media", "reasoning"], provides: ["fc_band_resolve-skill", "fc_band_resolve-member"], binds: "kernel/bandroster.ts", description: "people know music, not mcp jargon — the resolution algebra" },
    { id: "cap.vector-geometry", name: "VectorGeometry", domain: "media", traits: ["media", "spatial"], provides: ["fc_vector_trace-svg", "fc_vector_grid-placement", "fc_vector_scrape-grid", "fc_vector_rdp-simplify", "fc_vector_alpha-composite"], binds: "kernel/vectorgrid.ts", description: "marching squares byte-identical + rdp + alpha compositing" },
    { id: "cap.routines", name: "CronRoutines", domain: "execution", traits: ["execution", "tracking"], provides: [], binds: "kernel/cron.ts", description: "scheduled work on the floor, verified like everything" },
    // governance — the law
    { id: "cap.flight-school", name: "FlightSchool", domain: "governance", traits: ["governance", "truth"], provides: [], binds: "kernel/trust.ts", description: "measured trust progression, person-gated" },
    { id: "cap.auditor", name: "SwarmAuditor", domain: "governance", traits: ["truth", "governance"], provides: [], binds: "kernel/auditor.ts", description: "adversarial peer review, evidence-mandatory" },
    { id: "cap.truth-ledger", name: "TruthLedger", domain: "governance", traits: ["truth"], provides: [], binds: "kernel/truth.ts", description: "taint-tracked facts, person over evidence over bot" },
    // connectivity — the reach
    { id: "cap.mcp-bridge", name: "McpBridge", domain: "protocol", traits: ["connectivity", "safety"], provides: [], binds: "kernel/mcp.ts", description: "external capability under the same law, fail closed" },
    { id: "cap.devmode", name: "DevMode", domain: "execution", traits: ["tracking", "execution"], provides: [], binds: "kernel/devmode.ts", description: "git watching, landed cards, release notes" },
    // ——— BARE METAL: the primitive algebra the floor itself is built from ———
    { id: "cap.baremetal-primitives", name: "BaremetalPrimitives", domain: "execution", traits: ["execution", "truth"], provides: ["fc_text_identity", "fc_text_uppercase", "fc_text_lowercase", "fc_text_trim", "fc_number_parse", "fc_number_double", "fc_json_parse", "fc_json_stringify", "fc_codec_base64-encode", "fc_codec_base64-decode", "fc_object_pluck", "fc_crypto_sha256", "fc_crypto_crc32", "fc_file_write-output", "fc_file_read-output"], binds: "kernel/components.ts", description: "sha256/base64/crypto-verify, json/number/object/text algebra, file floor — implemented inline against node:crypto and node:fs, nothing between the system and the metal" },
    { id: "cap.serialization-core", name: "SerializationCore", domain: "execution", traits: ["execution", "efficiency"], provides: ["fc_serialize_zip", "fc_serialize_srt-to-webvtt", "fc_serialize_html-escape", "fc_serialize_xml-escape"], binds: "kernel/components.ts", description: "zip/archive serialization — the byte-level container algebra" },
    // ——— THE EPISTEMIC CORE: measurement, induction, memory that cannot regress ———
    { id: "cap.binder-induction", name: "BinderInduction", domain: "cognition", traits: ["learning", "truth"], provides: ["fc_induction_number-tokens", "fc_induction_induce", "fc_induction_apply-spec", "fc_induction_leave-one-out", "fc_induction_compile-spec", "fc_induction_novel-wording"], binds: "kernel/binderinduction.ts", description: "the epistemic capstone — skill binding learned from examples with no model at all, contested-example detection, compilation to self-contained binders" },
    { id: "cap.gauntlet-measurement", name: "GauntletMeasurement", domain: "governance", traits: ["truth", "governance"], provides: [], binds: "kernel/gauntlet.ts", description: "seeded deterministic capability measurement — verdict arithmetic, trials as real floor tasks" },
    { id: "cap.gauntlet-arithmetic", name: "GauntletArithmetic", domain: "governance", traits: ["truth"], provides: ["fc_gauntlet_challenge", "fc_gauntlet_detect-bluffer", "fc_gauntlet_evaluate-brains", "fc_gauntlet_score-answer", "fc_gauntlet_seed-progression"], binds: "kernel/gauntletarithmetic.ts", description: "cross-language-proven challenge generation — sha256-seeded, anti-bluffer penalties, consensus arithmetic" },
    { id: "cap.think-loop", name: "ThinkLoop", domain: "cognition", traits: ["learning", "truth"], provides: ["fc_think_apply-operators", "fc_think_evaluate-goal", "fc_think_run-loop", "fc_think_defaults"], binds: "kernel/thinkloop.ts", description: "regression-gated self-repair — memory that cannot regress is memory that can be trusted" },
    { id: "cap.phi-dream", name: "PhiDreamArithmetic", domain: "cognition", traits: ["learning", "reasoning"], provides: ["fc_phi_constants", "fc_phi_observer-synergy", "fc_phi_trust-gate", "fc_dream_nrem", "fc_dream_rem", "fc_dream_fusion", "fc_dream_seed-vector"], binds: "kernel/phiharmonic.ts", description: "phi tier powers, the 0.618 trust gate, nrem decay, rem replay, hypervector fusion thresholds" },
    // ——— THE ORGANIZATIONAL LAYER: bare metal to c-level employees ———
    { id: "cap.cron-engine", name: "CronEngine", domain: "execution", traits: ["execution", "tracking"], provides: ["fc_team_cron-parse", "fc_team_cron-matches", "fc_team_cron-describe"], binds: "kernel/cronengine.ts", description: "the scheduling algebra — five-field parsing, iana timezones, the dom/dow OR-semantics law" },
    { id: "cap.oversight-engine", name: "OversightEngine", domain: "governance", traits: ["governance", "safety"], provides: ["fc_team_review-evaluate", "fc_team_review-verify-receipt", "fc_team_review-rule-matches", "fc_team_canonicalize-url"], binds: "kernel/reviewengine.ts", description: "the c-level policy brain — irreversibles always gate, untrusted urls never auto-approve, newer ask rules supersede" },
    { id: "cap.team-orchestration", name: "TeamOrchestration", domain: "execution", traits: ["execution", "reasoning"], provides: ["fc_team_split-question", "fc_team_extract-authorized-urls", "fc_team_tool-label", "fc_team_tool-definitions", "fc_team_html-to-text"], binds: "kernel/orchestratorcore.ts", description: "the question protocol, url provenance, the 16 team tool schemas" },
    { id: "cap.chain-consensus", name: "ChainConsensus", domain: "governance", traits: ["truth", "governance"], provides: ["fc_chain_consensus", "fc_chain_dedup-ledger", "fc_chain_extract-keywords", "fc_chain_overlap-score"], binds: "kernel/chainmachinery.ts", description: "jev consensus arithmetic + the never-drop ledger lock — warnings cannot be overwritten or downgraded" },
    { id: "cap.chain-engine", name: "ChainEngine", domain: "execution", traits: ["execution", "reasoning"], provides: ["fc_chain_resolve-stage-slots", "fc_chain_resolve-reviewers", "fc_chain_resolve-specialists", "fc_chain_mode-domain", "fc_chain_compile-stage"], binds: "kernel/chainengine.ts", description: "slot resolution algebra + the deterministic fallback stage compiler — rigorous output with no model at all" },
    { id: "cap.rea-engine", name: "ReaEngine", domain: "security", traits: ["reverse_engineering", "truth"], provides: ["fc_rea_detect-format", "fc_rea_parse-binary", "fc_rea_extract-strings", "fc_rea_shannon-entropy", "fc_rea_analyze-js", "fc_rea_compare-artifacts", "fc_rea_scrub-secrets"], binds: "kernel/reaengine.ts", description: "the reverse-engineering brain — format detection, pe/elf/wasm/asar parsers, entropy arithmetic, secrets redacted inside extraction" },
    { id: "cap.workspace-law", name: "WorkspaceLaw", domain: "security", traits: ["safety"], provides: ["fc_workspace_normalize-path", "fc_workspace_canonical-vault-key"], binds: "kernel/workspacelaw.ts", description: "the path traversal defense — 12/12 attack vectors refused, windows-aware" },
    { id: "cap.serialization-laws", name: "SerializationLaws", domain: "security", traits: ["privacy", "truth"], provides: ["fc_serial_scrub-secrets", "fc_serial_csv-escape", "fc_serial_pkcs8-derive"], binds: "kernel/serializationlaws.ts", description: "recursive key-name redaction, rfc 4180 csv, the pkcs8 ed25519 der derivation" },
    { id: "cap.forge-compilers", name: "ForgeCompilers", domain: "execution", traits: ["execution", "media"], provides: ["fc_forge_media-blueprint", "fc_forge_code-pack", "fc_forge_slug-token"], binds: "kernel/forgecompilers.ts", description: "the 6-shot blueprint + contract-first code packs — idempotency armor compiled into every artifact" },
    { id: "cap.production-presets", name: "ProductionPresets", domain: "media", traits: ["media"], provides: ["fc_production_preset-table", "fc_production_preset-lookup", "fc_production_compose-style"], binds: "kernel/productionpresets.ts", description: "the craft data layer — anti-plastic finish filters verbatim, style dna, loudness, layouts, platforms" },
    // ——— THE MEDIA CRAFT REMAINDER: cinema, blueprints, film ———
    { id: "cap.cinema-craft", name: "CinemaCraft", domain: "media", traits: ["media", "spatial"], provides: ["fc_craft_catalog", "fc_craft_camera-move"], binds: "kernel/cinema.ts", description: "the 46-move cinematography dictionary as compilation" },
    { id: "cap.production-blueprints", name: "ProductionBlueprints", domain: "media", traits: ["media"], provides: ["fc_blueprint_music-video", "fc_blueprint_cartoon-bible"], binds: "kernel/blueprints.ts", description: "music video + cartoon bible compilation" },
    { id: "cap.showcase-compiler", name: "ShowcaseCompiler", domain: "media", traits: ["media", "execution", "safety"], provides: ["fc_showcase_html"], binds: "kernel/showcasecompiler.ts", description: "the public showcase html compiler — escape discipline on every interpolation, db/fs restructured to inputs" },
    { id: "cap.pixel-machinery", name: "PixelMachinery", domain: "media", traits: ["media", "execution", "audio"], provides: ["fc_pixel_chiptune", "fc_pixel_anchor-filter", "fc_pixel_production-plan", "fc_pixel_hud-ass", "fc_pixel_tables"], binds: "kernel/pixelmachinery.ts", description: "the 8-bit explainer machinery — chiptune synthesis, pixel filter compilation, production plans with guardrails, retro hud captions" },
    { id: "cap.reaction-captions", name: "ReactionCaptions", domain: "media", traits: ["media", "execution"], provides: ["fc_reaction_ass", "fc_reaction_layouts"], binds: "kernel/reactioncaptions.ts", description: "the reaction caption compiler — 3-word cues, layout-selected styles, fallback even distribution" },
    { id: "cap.studio-machinery", name: "StudioMachinery", domain: "media", traits: ["media", "execution"], provides: ["fc_studio_aspect", "fc_studio_look", "fc_studio_beats", "fc_studio_tables", "fc_studio_ebu-parse", "fc_studio_cartridge-compile"], binds: "kernel/studiomachinery.ts", description: "the studio production machinery — aspect geometry, cinema looks, beat arithmetic, nle tables, cartridge specifications, loudness parsing" },
    { id: "cap.dub-captions", name: "DubCaptions", domain: "media", traits: ["media", "execution"], provides: ["fc_dub_srt", "fc_dub_ass", "fc_dub_srt-time"], binds: "kernel/dubcaptions.ts", description: "the dubbing caption compilers — srt assembly and ass typography, centisecond-exact, karaoke-injection-proof" },
    { id: "cap.vision-mask", name: "VisionMask", domain: "media", traits: ["media", "perception"], provides: ["fc_vision_sobel", "fc_vision_palette", "fc_vision_alpha-mask"], binds: "kernel/visionmask.ts", description: "the background-extraction vision arithmetic — sobel edge fields, border palette clustering, flood-fill alpha masks, byte-identical pixel arithmetic" },
    { id: "cap.llm-boundary", name: "LlmBoundary", domain: "cognition", traits: ["truth", "reasoning"], provides: ["fc_llm_extract-json", "fc_llm_resolve-provider", "fc_llm_model-fit"], binds: "kernel/llmboundary.ts", description: "the model-output extraction law + provider precedence — machinery at the model boundary, equivalence-proven including the throws" },
    { id: "cap.seedance-grammar", name: "SeedanceGrammar", domain: "media", traits: ["media", "execution"], provides: ["fc_seedance_compile", "fc_seedance_validate"], binds: "kernel/seedancecomposer.ts", description: "the 9-section multi-shot prompt grammar — the user's own skill as a compiler: ordering laws, audio laws, endpoint chaining" },
    { id: "cap.showbiz-machinery", name: "ShowbizMachinery", domain: "media", traits: ["media", "agency"], provides: ["fc_showbiz_parse-dialogue", "fc_showbiz_classify-discovery"], binds: "kernel/showbiz.ts", description: "the showrunner production algebra" },
    { id: "cap.production-verify", name: "ProductionVerify", domain: "media", traits: ["media", "truth"], provides: ["fc_production_compile-timeline-prompt", "fc_production_audit-parts", "fc_production_scan-drift"], binds: "kernel/productionverify.ts", description: "gaze choreography, triangle budgets, factual drift scanning" },
    { id: "cap.rights-audit", name: "RightsAudit", domain: "governance", traits: ["truth", "governance"], provides: ["fc_rights_rewrite-prompt", "fc_rights_audit-clearance"], binds: "kernel/rights.ts", description: "the rights clearance arithmetic" },
  ];
  // the lattice dependency is structural, not ceremonial: fc_* provides validate
  // against the component registry BY CONSTRUCTION, so the registry must exist
  // before the first validation runs. seedComponents is idempotent — pulling
  // the dependency here means no caller can order the seeds wrong
  seedComponents();
  let count = 0;
  for (const seed of seeds) {
    if (!getCapability(seed.id)) {
      registerCapability(seed);
      count++;
    }
  }
  return { seeded: count };
}
