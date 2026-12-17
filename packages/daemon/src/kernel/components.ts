// components.ts — L2 of the factory: typed units with contracts, composed by
// sockets, verified by execution. everything in the factory is the same shape;
// this is the shape. the laws (agentic-os-proven, kwant-deepened):
//
// 1. CLOSED OPERATIONS — no eval, no arbitrary code. a component is a
//    deterministic transform from the enum or it is not a component. the
//    moment components can execute arbitrary code they become a laundering
//    surface for the shell gate
// 2. SOCKETS TYPE-CHECK AT COMPOSE TIME — a mismatched chain refuses before
//    execution, never mid-run
// 3. EXECUTION-VERIFIED REGISTRATION — a workflow proves itself on a sample
//    input before it persists. unverified composition is rumor
// 4. COMPONENTS HASH-VERIFY AT USE — a tampered registry entry does not run
// 5. SECRETS NEVER ENTER DEFINITIONS — scanned at registration, refused
// 6. EVERY RUN IS EVIDENCE — traces in the append-only floor ledger
// 7. DETERMINISTIC TASKS NEED NO MODEL — a task whose work is a component
//    chain executes without inference. the floor's outcome checks still
//    verify: the chain's say-so is not the verification
//
// honest scope: the WASM capsule graft and HDC classify operations live in
// agentic-os-v1 and are NOT ported here yet — they need their own evidence
// bundle migration. what is here is the complete contract machinery.

import { provenSampleFromWorkflows } from "./toolsurface.ts";
import { modelFitEvaluate } from "./modelfit.ts";
import { createHash, createPublicKey, verify as cryptoVerify } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, normalize, dirname } from "node:path";
import { factoryDb } from "./factory.ts";
import { compileConvergingCinema, compileTrailerSequence, compileDirectorCraftPack } from "./cinema.ts";
import { craftCameraMovePrompt, craftMultiAngleEdit, craftCentisecondSfx, craftActingRealismScene, craftCatalog } from "./craftlibrary.ts";
import { compileMusicVideoBlueprint, compileCartoonShowBible } from "./blueprints.ts";
import { auditCacheStability, cleanRulesFile, estimateCachePrefix } from "./cachedoctor.ts";
import { auditTokenDoc, turnCacheMetrics } from "./tokendoctor.ts";
import { vinylCutSvg, reliefStl } from "./forgegeom.ts";
import { asciiRenderGrid, asciiShaChain, asciiBuildOtio, asciiSlotEdit, asciiDetectMedia } from "./asciieditor.ts";
import { bandResolveSkill, bandResolveMember, bandRosterData } from "./bandroster.ts";
import { vectorTrace, gridPlacement, scrapeAsciiGrid, rdpSimplifySurface, alphaComposite } from "./vectorgrid.ts";
import { wavEncode, wasmDspBytes } from "./audiowasm.ts";
import { parseDialogue, classifyDiscovery } from "./showbiz.ts";
import { scanStego, normalizePii, streamSeal, scanL0, normalizeScan } from "./membrane.ts";
import { applyVocabulary, runAttackBattery } from "./vocabshield.ts";
import { judgeEpistemic } from "./epistemicjudge.ts";
import { antiAiVocabulary, background3Layer, microPauses, chunkScript } from "./realismfeel.ts";
import { visemeTimeline, hyperframesGenerate, hyperframesValidate, hyperframesRepair } from "./lipsyncframes.ts";
import { compileAdBlueprint, sanitizeStyleBlock, compileRealismSpec } from "./commercialcraft.ts";
import { compileTimelinePrompt, auditParts, scanFactualDrift } from "./productionverify.ts";
import { glyphEncode, glyphDecode } from "./glyphsmith.ts";
import { scriptCheck, shotPlanBuild, shotPlanVerify, dagTopoSort, cadencePlan } from "./retentionmath.ts";
import { compilePixelPlan, compileBlenderPreviz, formatCreatorDna, parseEpisodeDialogue } from "./productioncompilers.ts";
import { ipClassify, ipv6Parse, secretCompare } from "./ssrfshield.ts";
import { synthesizeFoley } from "./foleysynth.ts";
import { thumbnailAss, fallbackTitles, fallbackHooks, clipAssOverlay, cinematicHtml, youtubeId, assTime } from "./subcraft.ts";
import { injectionScan, secretsRedact, untrustedWrap, goalScreen, jevEvaluate, wilsonLower } from "./sentinel.ts";
import { inductionNumberTokens, inductionInduce, inductionApplySpec, inductionLeaveOneOut, inductionCompileSpec, inductionNovelWording } from "./binderinduction.ts";
import { streamTailHold, streamSecretPrefixes } from "./streamguard.ts";
import { membraneDetect, membraneSealRoundtrip } from "./membranecore.ts";
import { cronParse, cronMatches, cronDescribe } from "./cronengine.ts";
import { reviewEvaluate, reviewVerifyReceipt, reviewRuleMatches, reviewCanonicalizeUrl } from "./reviewengine.ts";
import { orchSplitQuestion, orchExtractAuthorizedUrls, orchToolLabel, orchToolDefinitions, orchHtmlToText } from "./orchestratorcore.ts";
import { chainConsensus, chainDedupLedger, chainExtractKeywords, chainOverlapScore } from "./chainmachinery.ts";
import { reaDetectFormat, reaParseBinary, reaExtractStrings, reaShannonEntropy, reaAnalyzeJs, reaCompareArtifacts, reaScrubSecrets } from "./reaengine.ts";
import { workspaceNormalizePath, workspaceCanonicalVaultKey } from "./workspacelaw.ts";
import { gauntletChallenge, gauntletDetectBluffer, gauntletEvaluateBrains, gauntletScoreAnswer, gauntletSeedProgression } from "./gauntletarithmetic.ts";
import { phiConstants, phiObserverSynergy, phiTrustGate, dreamNrem, dreamRem, dreamFusion, dreamSeedVector } from "./phiharmonic.ts";
import { presetTable, presetLookup, presetComposeStyle } from "./productionpresets.ts";
import { forgeMediaBlueprint, forgeCodePack, forgeSlugToken } from "./forgecompilers.ts";
import { thinkApplyOperators, thinkEvaluateGoal, thinkRunLoop, thinkDefaults } from "./thinkloop.ts";
import { chainResolveStageSlots, chainResolveReviewers, chainResolveSpecialists, chainModeDomain, chainCompileStage } from "./chainengine.ts";
import { scrubSecrets, csvEscapeLaw, pkcs8Derive } from "./serializationlaws.ts";
import { seedanceCompile, seedanceValidate } from "./seedancecomposer.ts";
import { llmExtractJson, llmResolveProvider } from "./llmboundary.ts";
import { visionSobel, visionPalette, visionAlphaMask } from "./visionmask.ts";
import { dubSrt, dubAss, dubSrtTime } from "./dubcaptions.ts";
import { studioAspect, studioLook, studioBeats, studioTables, studioEbuParse, studioCartridgeCompile } from "./studiomachinery.ts";
import { reactionAss, reactionLayouts } from "./reactioncaptions.ts";
import { pixelChiptune, pixelAnchorFilter, pixelProductionPlan, pixelHudAss, pixelTables } from "./pixelmachinery.ts";
import { showcaseHtml } from "./showcasecompiler.ts";
import { rewriteRightsSafePrompt, auditRightsClearance } from "./rights.ts";
import { classifyShell } from "./shellrisk.ts";
import { execFileSync } from "node:child_process";

function db() {
  return factoryDb();
}

// ———————————————————————————— types and validation ————————————————————————————

const TYPES = new Set(["any", "string", "number", "boolean", "object", "array", "null"]);

const OPERATIONS = new Set([
  "identity",
  "uppercase",
  "lowercase",
  "trim",
  "parse-number",
  "number-add",
  "number-multiply",
  "number-divide",
  "boolean-not",
  "object-pluck", // input object + parameter field → the field's value. the
  // socket adapter of the type system: rich documents feed consumers of one
  // field. without it, only accumulation-shaped chains compose — which is
  // exactly the gap the cinema script -> document composition exposes
  "json-stringify",
  "json-parse",
  "template",
  "concat",
  "write-file", // see below: the ONE world-touching operation, heavily lawed
  "read-file",
  "pinned-shell", // process capability as a component: the command is pinned in
  // the manifest and hash-verified — NEVER input-interpolated. admission is
  // the shell-risk classifier: irreversible-class commands cannot pin at all
  // ——— the extraction domain: transforms ported verbatim from the user's
  // own applications, pure and deterministic by construction. these are the
  // factory system the user means: functionality OUT of the apps, INTO
  // components, composable and execution-verified. ———
  "camera-brief-compile", // fraymus-studio director.js: brief text → clamped
  // validated 3D camera plan. the interpret+clamp+check pipeline as ONE
  // semantic transform — an invalid plan is a failed compile, not a step
  "depth-encode", // fraymus-studio reference.js: metres → 16-bit big-endian
  // byte pair {hi, lo} at centimetre resolution — the fully-specified codec
  "depth-decode", // the inverse: [r, g] bytes → metres, exactly as documented
  "agency-quote-price", // fraymus-logic-agent agencyOs.js: engagement brief →
  // Good/Better/Best tier arithmetic. the pure pricing core — no ids, no
  // timestamps, no signing: those are exogenous and stay at the floor
  "model-fit-evaluate", // studioV91Engine recommendLocalModelFitCore: host facts + constraints
  // → fit-scored candidate ranking over the local model catalog. license/region
  // blocks, ram/vram tiers — the ODS pattern as pure arithmetic, facts injected
  "agency-revision-triage", // agencyOs triagePremiereRevisionCore: client
  // feedback → structured patch tickets. timecode extraction, language
  // detection, category classification — pure deterministic triage. ticket
  // ids and engagement sync are exogenous and stay at the floor
  // ——— the bare-metal layer: the index's crypto/encoding primitives. the
  // lattice itself runs on sha256 — the primitive belongs in the inventory
  // it serves ———
  "sha256-hash", // hex digest of the utf8 input — the lattice's own primitive
  "base64-encode", // utf8 string → base64
  "base64-decode", // base64 → utf8 string — invalid input throws honestly
  // ——— C002: RFC 6962 Merkle trees, ported verbatim from fraymus-logic-agent
  // intelligenceLoopEngine.js (the pinned-key inclusion-proof vault). the
  // domain separation IS the security: 0x00 prefixes leaves, 0x01 prefixes
  // nodes — a leaf can never masquerade as a node, second-preimage resistance
  // by construction. odd-leaf duplication, positional proofs, verification
  // folds bottom-up — exactly the certificate-transparency construction ———
  "merkle-leaf", // string entry → hex leaf hash sha256(0x00 || utf8(entry))
  "merkle-node", // {left, right} hex digests → hex node hash sha256(0x01 || l || r)
  "merkle-build", // array of string entries → {root, levels, leafCount}
  "merkle-proof", // {levels, index} → positional sibling proof array
  "merkle-verify", // {entry, proof, root} → boolean — inclusion, not trust
  // ——— the serialization layer, ported verbatim from premierePortal.js: a
  // hand-rolled PKZIP writer (STORE method), the table-driven CRC32 it
  // checksums with, and the document transforms of the portal surface. the
  // archive is binary — it rides base64, and write-binary completes the
  // composition to artifact ———
  "crc32", // utf8 string → uint32 checksum, polynomial 0xedb88320 verbatim
  "zip-build", // [{name, data}] utf8 entries → base64 PKZIP archive buffer
  "write-binary", // base64 input → bytes on disk — write-file's binary kin,
  // identical confinement law, because an archive that cannot land is theater
  "srt-to-webvtt", // SubRip timecodes comma→period, WEBVTT header — verbatim
  "html-escape", // the five entities — verbatim
  // ——— the receipt economy's verification half, from premierePortal.js.
  // VERIFY_ED25519_MANIFEST.json is DESIGNED for independent verification —
  // manifest, hash, signature, public key. the extraction boundary is honest:
  // verification is pure (public material only); SIGNING is not a component
  // — private keys in workflow inputs would land in evidence records, and
  // generation is nondeterministic. verification is execution; issuance
  // stays at the floor ———
  "ed25519-verify", // {message, signatureHex, publicKeyHex} → boolean — raw
  // hex keys reconstruct through the spki DER prefix, verbatim
  // ——— the timeline serializers, ported verbatim from agencyOs.js
  // exportTimelineOtioCore: clips → a real OpenTimelineIO document AND a
  // Final Cut Pro XML 1.10 spine. the edit decision list leaves the factory
  // in the formats editing software actually opens — the production line's
  // output stops being data ABOUT film and starts being film ———
  "timeline-export", // {title, fps, clips, audio_clips} → {otio, fcpxml, ...}
  "xml-escape", // the five entities with &apos; — xml's apostrophe, not html's
  // ——— the converging-cinema compiler, cinemaSequencer.js — the user's own
  // 'Signal' montage architecture. 15 shots, exactly 120.0 seconds, locked
  // screen direction, the video-to-video two-generation continuation. the
  // transform lives in kernel/cinema.ts — extracted MECHANICALLY, byte-
  // verbatim, because hand-transcribing 450 lines of template literals is
  // how transcription errors are born ———
  "cinema-compile", // {title, actors, worlds, style, aspect} → the full
  // 15-shot 120-second cinema script, prompts and checklist included
  // ——— the seedance 9-block trailer compiler, trailerArchitect.js — the
  // deterministic implementation of the seedance-2-5-prompter skill. UE5
  // pipeline prompts, soundtrack presets, the nine-section generation
  // prompt with speaker-locked dialogue and diegetic audio ———
  "trailer-compile", // {title, bpm, prop, location, chars, shots} → the
  // full 9-block seedance sequence package
  // ——— FIRMX-01's rights machinery, directorCraftCompiler.js + agencyOs.js:
  // the IP-clearing prompt rewriter (public-domain preservation, post-1912
  // substitution, character substitution, disambiguation) and the compliance
  // audit. the audit's db-signing stays at the floor; audited_at is caller-
  // supplied or omitted — a deterministic component never invents time ———
  "rights-rewrite-prompt", // {prompt, ...} → the rights-safe rewrite bundle
  "rights-audit-clearance", // production facts → BLOCK/WARN/ALLOW verdict
  // the director craft pack — typed reference isolation, look grammars,
  // cut continuity vectors with frame-handoff contracts ———
  "craft-pack-compile", // {title, prompt, references, looks, cuts} → spec
  // ——— the cinema craft library, cinemaCraftLibrary.js WHOLE — the 46-move
  // cinematography dictionary with the one-move-per-shot linter, the multi-
  // angle edit planner with Premiere XML, the centisecond SFX compiler, the
  // acting-realism scene compiler. certified pure: no io, no dates, no
  // randomness — deterministic compilation end to end ———
  "craft-camera-move", // {move_id, subject, location, action, mood} → prompt
  "craft-multiangle-edit", // {title, fps, segments, refs} → markers + xml
  "craft-centisecond-sfx", // {video_ref, runtime, cues} → the sfx design
  "craft-acting-realism", // scene params → the 12-section compiler output
  "craft-catalog", // the camera movement catalog itself — data as truth
  // the production blueprint compilers — music video and cartoon show bible ———
  "blueprint-music-video", // {style, bpm, lyrics, cast} → the mv blueprint
  "blueprint-cartoon-bible", // show params → the full episode compilation
  // ——— FIRMX-05's namesake: the prompt cache doctor. inference economics as
  // deterministic analysis — volatile prefix content invalidates caching and
  // every turn pays what amortization would cover ———
  "cache-audit", // rules text → stability issues with severities
  "cache-clean", // rules text → the cleaned file + token reduction
  "cache-estimate", // prefix metrics — tokens, budget headroom
  "token-doc-audit", // GEMINI-class docs: contradictions, volatility, score
  "token-turn-metrics", // per-turn cache economics arithmetic
  // manufacturing geometry — raster to plotter/printer truth ———
  "forge-vinyl-svg", // grid → closed contour vector paths per tone
  "forge-relief-stl", // grid → ASCII STL heightfield relief mesh
  // the ascii storyboard editor — SHA-chained 9-square cutting truth ———
  "ascii-render-grid", // slots → the |1,2,3| visual board
  "ascii-sha-chain", // slots → the 9-link SHA-256 chain + root
  "ascii-build-otio", // board → the OTIO timeline with chain metadata
  "ascii-slot-edit", // board + action + slot → the chained state transition
  "ascii-detect-media", // path → video|image|audio classification
  // the band roster — people know music, not mcp jargon ———
  "band-resolve-skill", // query → the skill id behind the role language
  "band-resolve-member", // query → the band member behind the alias
  "band-roster",
  // the vector-tracing geometry — marching squares + rdp ———
  "vector-trace", // rgba → real scalable vector svg
  "grid-placement", // slot + canvas → placement arithmetic
  "scrape-ascii-grid", // occupied/active → the layer grid visual
  "rdp-simplify", // polyline → simplified polyline
  "alpha-composite",
  // the audio serialization layer — wav headers + generated wasm ———
  "wav-encode", // pcm → canonical RIFF wav bytes
  "wasm-dsp-bytes",
  // showrunner parsing + discovery classification — c-level business machinery ———
  "showbiz-parse-dialogue", // script text → speaker/angle rotating beats
  "showbiz-classify-discovery",
  // the security membrane — C012/C013/C015 reference implementations ———
  "membrane-scan-stego", // text → hidden chars + injection patterns
  "membrane-normalize-pii", // spoken-form pii normalization
  "membrane-stream-seal", // chunks → sealed text, strict roundtrip verified
  "membrane-scan-l0", // text → exploit findings, evasion-resistant
  "membrane-normalize-scan",
  "vocab-apply", // vocabulary enforcement — spoken→written term rewriting + optional pii sealing
  "membrane-attack-battery",
  "judge-epistemic",
  // the feel layer — anti-plastic realism + human speech rhythm ———
  "feel-antiai-vocabulary", // plastic terms → organic realism
  "feel-background-layer", // location → lived-in 3-layer environment
  "feel-micro-pauses", // script → humanized with thinking pauses
  "feel-chunk-script",
  // lip-sync + hyperframes composition ———
  "viseme-timeline", // word timings → mouth geometry keyframes
  "hyperframes-generate", // beats → composition html
  "hyperframes-validate", // html → structural validation
  "hyperframes-repair",
  // the commercial compile layer ———
  "commercial-compile-ad", // product+lookbook → ad blueprint
  "commercial-sanitize-style", // style block → leak detection + sanitization
  "commercial-compile-realism",
  // production verify — timeline prompts, parts audit, drift scan ———
  "compile-timeline-prompt", // gaze choreography + use cases → timeline prompt
  "audit-parts-spec", // blender parts → triangle budget + findings
  "scan-factual-drift",
  // the glyph codec — variation-selector steganography ———
  "glyph-encode", // emoji + payload → invisible carrier
  "glyph-decode",
  // retention math — attention rules, shot plans, topo sort, cadence ———
  "retention-script-check", // script → T1/T2/T3 attention rules
  "retention-shot-plan", // script → shot plan
  "retention-verify-plan", // plan+script → verification
  "dag-topo-sort", // nodes+edges → dependency order
  "voiceover-cadence-plan",
  // production compilers — pixel explainers, blender previz, dna, episode dialogue ———
  "compile-pixel-plan", // retro-pixel explainer production plans
  "compile-blender-previz", // bpy script generation
  "format-creator-dna", // creator voice → prompt block
  "parse-episode-dialogue",
  // the ssrf shield — the network membrane ———
  "ssrf-ip-classify", // ip → loopback/private classification, all tunneling evasions covered
  "ssrf-ipv6-parse", // ipv6 → hextets with embedded v4 conversion
  "ssrf-secret-compare",
  // the foley synthesizer — deterministic sound ———
  "foley-synthesize",
  // the subtitle craft layer — ass compilation, hooks, cinematic html ———
  "craft-thumbnail-ass", // headline → ass thumbnail document
  "craft-fallback-titles", // topic → title variants
  "craft-fallback-hooks", // script → hook titles
  "craft-clip-overlay", // hook+caption → ass overlay
  "craft-cinematic-html", // beats → cinematic composition
  "craft-youtube-id", // url → video id
  "craft-ass-time",
  // the sentinel — the quarantine membrane ———
  "sentinel-injection-scan", // weighted injection scoring, hidden-unicode evasion detection
  "sentinel-redact-secrets", // secret patterns → redacted
  "sentinel-wrap-untrusted", // content → quarantined untrusted block
  "sentinel-screen-goal", // destructive intent blocked
  "sentinel-jev-evaluate", // jev receipt semantics
  "sentinel-wilson-lower",
  // binder induction — skill binding without a model ———
  "induction-number-tokens", // task → kind-tagged number tokens
  "induction-induce", // examples → single-selector binding spec
  "induction-apply-spec", // spec + task → input or null
  "induction-leave-one-out", // cross-validation of the spec
  "induction-compile-spec", // spec → self-contained bind(task) source
  "induction-novel-wording",
  // the stream guard — cross-token boundary defense ———
  "streamguard-tail-hold", // how much trailing text could be a split secret
  "streamguard-prefixes",
  // the privacy membrane core — detector families + seal sessions ———
  "membrane-core-detect", // fifteen detector families, overlap-resolved spans
  "membrane-core-seal-roundtrip",
  // the team layer — C-level organizational machinery ———
  "team-cron-parse", // 5-field cron expression → field sets
  "team-cron-matches", // expr + date → match verdict, dom/dow or-semantics exact
  "team-cron-describe",
  "review-evaluate", // the c-level oversight decision core
  "review-verify-receipt", // ed25519 receipt verification (never signing)
  "review-rule-matches", // plain-english rule matching algebra
  "review-canonicalize-url",
  "orch-split-question", // the interactive question protocol
  "orch-extract-authorized-urls", // url extraction with provenance canonicalization
  "orch-tool-label", // activity verb labeling
  "orch-tool-definitions", // the team tool schemas as data-as-truth
  "orch-html-to-text",
  "chain-consensus", // jev weighted consensus — reject is a veto, empty fails closed
  "chain-dedup-ledger", // the never-drop warning lock
  "chain-extract-keywords", // memory recall keyword extraction
  "chain-overlap-score",
  // the rea brain — reverse engineering as arithmetic ———
  "rea-detect-format", // magic-byte detection across every family
  "rea-parse-binary", // pe/elf/wasm/zip/asar metadata parsers
  "rea-extract-strings", // printable strings with secret redaction
  "rea-shannon-entropy", // entropy arithmetic
  "rea-analyze-js", // javascript source analysis, scrubbed
  "rea-compare-artifacts", // evidence comparison
  "rea-scrub-secrets",
  "workspace-normalize-path", // the traversal defense law
  "workspace-canonical-vault-key",
  // the skills layer — gauntlet arithmetic from the phi-harmonic skill ———
  "gauntlet-challenge", // deterministic sha256-seeded challenge generation
  "gauntlet-detect-bluffer", // confident-empty outputs score 0.032
  "gauntlet-evaluate-brains", // 8-brain phi-weighted consensus
  "gauntlet-score-answer", // the complete scoring pipeline
  "gauntlet-seed-progression",
  // the phi-harmonic layer ———
  "phi-constants", // the golden hierarchy as data
  "phi-observer-synergy", // M_syn = 1 + 0.5 ln(N+1)
  "phi-trust-gate", // the 0.618034 verification threshold
  "dream-nrem", // decay 0.02, prune below 0.15
  "dream-rem", // top-K anchor pairing + bundling
  "dream-fusion", // 30-seed hypervector pathway fusion
  "dream-seed-vector",
  // the production feel layer ———
  "preset-table", // the craft data tables as lookup arithmetic
  "preset-lookup", // single entry by id
  "preset-compose-style",
  "forge-media-blueprint", // the 6-shot deterministic production blueprint
  "forge-code-pack", // contract-first code packs in python/ts/js
  "forge-slug-token",
  "think-apply-operators", // the regex operator algebra
  "think-evaluate-goal", // verification goal evaluation
  "think-run-loop", // the regression-gated self-repair loop
  "think-defaults",
  "chain-resolve-stage-slots", // slot resolution algebra
  "chain-resolve-reviewers", // jev reviewer panel resolution
  "chain-resolve-specialists", // specialist resolution
  "chain-mode-domain", // mode → skill domain
  "chain-compile-stage",
  "scrub-secrets", // recursive key-name redaction
  "csv-escape", // rfc 4180 quoting law
  "pkcs8-derive",
  "seedance-compile", // the 9-section multi-shot prompt grammar
  "seedance-validate",
  "llm-extract-json", // the tolerant model-output extraction law
  "llm-resolve-provider",
  "vision-sobel", // the 3x3 edge magnitude field
  "vision-palette", // border palette estimation
  "vision-alpha-mask",
  "dub-srt", // srt cue assembly — 6 words per cue
  "dub-ass", // ass captions with dimension-derived typography
  "dub-srt-time",
  "studio-aspect", // aspect geometry lookups
  "studio-look", // cinema look preset lookups
  "studio-beats", // script beat-splitting arithmetic
  "studio-tables", // the full table inventory
  "studio-ebu-parse",
  "studio-cartridge-compile", // the cartridge production compiler — composition over owned tables
  "reaction-ass", // the reaction caption compiler
  "reaction-layouts",
  "pixel-chiptune", // the nes chiptune synthesizer
  "pixel-anchor-filter", // the 8-bit anchor filter compiler
  "pixel-production-plan", // the explainer plan compiler
  "pixel-hud-ass", // retro hud captions
  "pixel-tables",
  "showcase-html",
  // ——— the film production line: fraymus-studio filmmakers.js, the user's
  // own multi-agent crew, its draft pipeline pure deterministic local rules.
  // each role is a component; the chain IS the production line. state
  // accumulates in the carried object — shots enrich role by role, exactly
  // as the original's produce() loop composes them ———
  "film-parse", // script text in state → beats extracted, cast validated
  "film-direct", // beats → kind/theme/title per shot (the Director role)
  "film-costume", // → mood/gaze/intensity/agent per shot (the Character role)
  "film-camera", // → camera values per shot (the Cinematographer role)
  "film-grade", // → grade/vignette per shot (the Rendering role)
  "film-edit", // → the edit decision list (the Editor role)
]);

export function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

export function typeCompatible(actual: string, expected: string): boolean {
  return expected === "any" || actual === expected;
}

export interface ComponentManifest {
  schema: string;
  input: string;
  output: string;
  operation: string;
  parameter?: number | string | boolean;
  description: string;
}

export function validateComponentManifest(manifest: unknown): ComponentManifest {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) throw Error("component manifest object required");
  const m = manifest as Record<string, unknown>;
  if (m.schema !== "factory.component/1") throw Error("component schema must be factory.component/1");
  if (!TYPES.has(String(m.input))) throw Error(`unknown component input type ${m.input}`);
  if (!TYPES.has(String(m.output))) throw Error(`unknown component output type ${m.output}`);
  if (!OPERATIONS.has(String(m.operation))) throw Error(`unknown component operation ${m.operation}`);
  if ("parameter" in m && typeof m.parameter !== "number" && typeof m.parameter !== "string" && typeof m.parameter !== "boolean")
    throw Error("component parameter must be a scalar");
  // world-touching operations carry extra law: their parameters are paths,
  // and paths confine. relative paths only — a component must never reach
  // outside the workspace it runs in
  if ((m.operation === "write-file" || m.operation === "write-binary" || m.operation === "read-file") && typeof m.parameter === "string") {
    if (m.parameter.match(/^([a-zA-Z]:[\\/]|[\\/]|\w+:\/\/)/)) throw Error("file operations confine: relative paths only, never absolute, never URLs");
    if (m.parameter.includes("..")) throw Error("file operations confine: no parent traversal");
  }
  if (m.operation === "pinned-shell") {
    if (typeof m.parameter !== "string" || !m.parameter.trim()) throw Error("pinned-shell requires the exact command as its parameter — a component with no pinned command is a shell in a trench coat");
    if (m.input !== "null" && m.input !== "any") throw Error("pinned-shell input must be null or any — input NEVER interpolates into the command. what the hash pins is what runs");
    // THE LAUNDERING LAW: the adversarial shell classifier decides admission.
    // irreversible-class commands can never become components — not for
    // anyone, not for the person. irreversible work goes through the gate
    // and its card, never through a deterministic pipeline
    // the lexical root is real but arbitrary: relative-path analysis is
    // root-independent shape, and ACTUAL confinement is enforced at execution
    // (cwd = the workspace) — admission analyzes the command's shape, never
    // trusts it
    const verdict = classifyShell(m.parameter, process.cwd());
    if (verdict.effect === "irreversible") {
      throw Error(`pinned-shell refused: '${m.parameter.slice(0, 80)}' is irreversible-class (${verdict.reason}). components are deterministic and safe — that is what they are FOR`);
    }
    // metacharacters make verbatim execution a lie — pipelines, chains and
    // redirects are refused even when the classifier can read them: a
    // component is ONE process. compose transforms as components — that is
    // the point of the system
    if (/[|&;<>\n\r]/.test(m.parameter)) throw Error("pinned-shell is one process, verbatim — no pipes, chains or redirects. compose transforms as COMPONENTS, that is the point of the system");
  }
  return {
    schema: "factory.component/1",
    input: String(m.input),
    output: String(m.output),
    operation: String(m.operation),
    parameter: m.parameter as number | string | boolean | undefined,
    description: String(m.description || ""),
  };
}

const SECRET_PATTERN = /(api[_-]?key|secret|password|token|bearer|private[_-]?key)\s*[:=]\s*["']?[\w-]{8,}/i;

function assertNoSecrets(value: unknown, context: string): void {
  const text = JSON.stringify(value);
  if (SECRET_PATTERN.test(text)) throw Error(`${context} contains what looks like a secret — refused. secrets never enter component definitions`);
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

// ———————————————————————————— execution ————————————————————————————

export function executeComponent(manifest: unknown, input: unknown, workspace?: string): unknown {
  const spec = validateComponentManifest(manifest);
  const actual = typeOf(input);
  if (!typeCompatible(actual, spec.input)) throw Error(`component input type mismatch: expected ${spec.input}, got ${actual}`);
  let output: unknown;
  switch (spec.operation) {
    case "identity":
      output = input;
      break;
    case "uppercase":
      output = String(input).toUpperCase();
      break;
    case "lowercase":
      output = String(input).toLowerCase();
      break;
    case "trim":
      output = String(input).trim();
      break;
    case "parse-number": {
      const n = Number(input);
      if (!Number.isFinite(n)) throw Error("input does not parse to a finite number");
      output = n;
      break;
    }
    case "number-add":
      output = Number(input) + Number(spec.parameter ?? 0);
      break;
    case "number-multiply":
      output = Number(input) * Number(spec.parameter ?? 1);
      break;
    case "number-divide": {
      const divisor = Number(spec.parameter ?? 1);
      if (divisor === 0) throw Error("component divisor cannot be zero");
      output = Number(input) / divisor;
      break;
    }
    case "boolean-not":
      output = !input;
      break;
    case "json-stringify":
      output = JSON.stringify(input);
      break;
    case "json-parse":
      output = JSON.parse(String(input));
      break;
    case "object-pluck": {
      if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("object-pluck: input must be an object — there is nothing to pluck from " + typeOf(input));
      const field = String(spec.parameter ?? "");
      if (!field) throw Error("object-pluck: the parameter names the field — plucking nothing is not a transform");
      output = (input as Record<string, unknown>)[field];
      if (output === undefined) throw Error("object-pluck: field '" + field + "' absent — plucking a missing field invents data");
      break;
    }
    case "template":
      // parameter is a template string; {value} interpolates the input.
      // deliberately inexpressive — no logic, no nesting, no eval
      output = String(spec.parameter ?? "").replace(/\{value\}/g, String(input));
      break;
    case "concat":
      output = String(input) + String(spec.parameter ?? "");
      break;
    case "read-file": {
      if (!workspace) throw Error("read-file requires a workspace — confinement is meaningless without a root");
      const rel = typeof spec.parameter === "string" ? spec.parameter : String(input);
      if (rel.match(/^([a-zA-Z]:[\\/]|[\\/])/) || rel.includes("..")) throw Error("confinement: the path escapes");
      const full = normalize(join(workspace, rel));
      if (!full.startsWith(normalize(workspace))) throw Error("confinement: resolved path escapes the workspace");
      if (!existsSync(full)) throw Error(`no such file: ${rel}`);
      output = readFileSync(full, "utf8").slice(0, 100_000);
      break;
    }
    case "write-file": {
      if (!workspace) throw Error("write-file requires a workspace — confinement is meaningless without a root");
      const rel = typeof spec.parameter === "string" ? spec.parameter : "output.txt";
      if (rel.match(/^([a-zA-Z]:[\\/]|[\\/])/) || rel.includes("..")) throw Error("confinement: the path escapes");
      const full = normalize(join(workspace, rel));
      if (!full.startsWith(normalize(workspace))) throw Error("confinement: resolved path escapes the workspace");
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, String(input));
      output = { written: rel, bytes: String(input).length };
      break;
    }
    case "pinned-shell": {
      if (!workspace) throw Error("pinned-shell requires a workspace — the command runs THERE, confined, or nowhere");
      // what the hash pins is what runs: the command string is split verbatim
      // into argv — no shell interpretation, no input interpolation, ever.
      // admission already refused metacharacters, so splitting is honest
      const command = String(spec.parameter);
      const argv = command.split(/\s+/).filter(Boolean);
      if (!argv.length) throw Error("empty pinned command");
      try {
        output = execFileSync(argv[0], argv.slice(1), {
          cwd: normalize(workspace),
          timeout: 30_000,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        }).slice(0, 100_000);
      } catch (e: any) {
        // failure is honest output, never success-shaped: non-zero exits and
        // timeouts throw with the reason intact
        throw Error(`pinned command failed (${e.status ?? "signal/timeout"}): ${String(e.stderr || e.message).slice(0, 200)}`);
      }
      break;
    }
    // ——— extraction-domain executors ————————————————————————————
    // each is a verbatim port of the user's own application logic, reviewed
    // line by line against the source. purity is the law: no io, no
    // randomness, no clock, no exogenous state — the same input compiles
    // to the same output on any machine, any year. that is what makes them
    // components and not programs.
    case "camera-brief-compile": {
      // ported verbatim from fraymus-studio/src/director.js interpret() +
      // clamp() + stage.js check(), ranges and presets. the original's prev-
      // set continuity is composition-level state: the standalone compile
      // falls back to the director's own initial set, race, exactly as
      // createDirector does on boot.
      const CAMERA_RANGES: Record<string, [number, number]> = {
        seconds: [4, 15], travel: [0, 160], sway: [0, 5], start: [-180, 180], end: [-180, 180],
        near: [5, 22], far: [5, 22], low: [1, 13], high: [1, 13], lens: [22, 65],
      };
      const CAMERA_PRESETS: Record<string, Record<string, number | string>> = {
        race: { seconds: 5, travel: 98, sway: 2, start: 26, end: 126, near: 8, far: 7, low: 2, high: 2, lens: 34, brief: "Track a scarlet race car at sunset. Sweep from rear chase to a front three-quarter angle." },
        flight: { seconds: 6, travel: 80, sway: 4, start: 155, end: 28, near: 13, far: 11, low: 3, high: 5, lens: 33, brief: "Follow a copper dragon over a misty valley. Orbit from its face to behind the wings." },
      };
      const camClamp = (k: string, v: number, setKey: string): number => {
        const r = CAMERA_RANGES[k];
        return Math.max(r[0], Math.min(r[1], Math.round(v)));
      };
      const text = String(input);
      if (text.length > 900) throw Error("brief too long — the original's check() refuses past 900 characters");
      const t = text.toLowerCase();
      const setKey = /dragon|wing|fly|flight|valley/.test(t) ? "flight" : /car|race|circuit|trackside/.test(t) ? "race" : "race";
      const p: Record<string, any> = { ...CAMERA_PRESETS[setKey], set: setKey, ease: true, brief: text };
      if (/chase|behind/.test(t)) { p.start = 12; p.end = 0; }
      if (/side|profile/.test(t)) { p.start = 87; p.end = 93; }
      if (/front|head.on/.test(t)) { p.start = 165; p.end = 180; }
      if (/orbit|sweep|around/.test(t)) { p.start = 15; p.end = 159; }
      if (/overhead|aerial|crane/.test(t)) { p.low = 12; p.high = 7; }
      if (/ground|low angle/.test(t)) { p.low = 1; p.high = 1; }
      if (/push|dolly in/.test(t)) { p.near = 18; p.far = setKey === "race" ? 6 : 11; }
      if (/pull|dolly out/.test(t)) { p.far = 20; }
      if (/still|stationary/.test(t)) { p.travel = 0; p.sway = 0; }
      if (/straight/.test(t)) p.sway = 0;
      if (/linear/.test(t)) p.ease = false;
      const angles = t.match(/(-?\d+)\s*°?\s*(?:to|→)\s*(-?\d+)\s*(?:°|degrees?)/);
      if (angles) { p.start = camClamp("start", +angles[1], setKey); p.end = camClamp("end", +angles[2], setKey); }
      for (const [key, regex] of Object.entries({ seconds: /(\d+)\s*[- ]?s(?:ec(?:ond)?s?)?\b/, lens: /(\d+)\s*mm\b/, travel: /(\d+)\s*m(?:eters?)?\b/ })) {
        const m = t.match(regex);
        if (m) p[key] = camClamp(key, +m[1], setKey);
      }
      // check() verbatim: set membership, brief length, ease boolean, and
      // every ranged field an integer inside its bounds — invalid is a
      // failed compile, thrown with the reason intact
      if (!Object.hasOwn(CAMERA_PRESETS, p.set) || typeof p.ease !== "boolean") throw Error("invalid camera plan shape");
      for (const [k, [a, b]] of Object.entries(CAMERA_RANGES)) {
        if (!Number.isInteger(p[k]) || p[k] < a || p[k] > b) throw Error(`camera plan invalid: ${k} out of range`);
      }
      output = p;
      break;
    }
    case "depth-encode": {
      // the reference-spine codec, verbatim: view-space metres in, centimetre
      // clamped 16-bit big-endian byte pair out. R = high byte, G = low byte.
      const metres = Number(input);
      if (!Number.isFinite(metres) || metres < 0) throw Error("depth-encode: input must be a non-negative finite metres value");
      const cm = Math.min(Math.max(metres * 100, 0), 65535);
      const hi = Math.floor(cm / 256);
      const lo = Math.floor(cm - hi * 256);
      output = { hi, lo, b: 0 };
      break;
    }
    case "depth-decode": {
      // the inverse, exactly as the reference documents: cm = R*256 + G,
      // metres = cm / 100
      const arr = Array.isArray(input) ? input : null;
      if (!arr || arr.length < 2) throw Error("depth-decode: input must be a byte array [r, g, ...]");
      const cm = Number(arr[0]) * 256 + Number(arr[1]);
      output = cm / 100;
      break;
    }
    case "model-fit-evaluate": {
      output = modelFitEvaluate(input);
      break;
    }
    case "agency-quote-price": {
      // the pure pricing core of generateAgencyQuoteCore, verbatim arithmetic.
      // ids, timestamps, signing and persistence are exogenous — the floor
      // owns those, the component owns only the numbers and the tier shape.
      const brief = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Record<string, any>;
      const delivList = Array.isArray(brief.deliverables) && brief.deliverables.length
        ? brief.deliverables.map((d: any) => String(d).trim()).filter(Boolean)
        : ["60s Master Launch Cut", "2x 9:16 Vertical Shorts"];
      const langList = Array.isArray(brief.languages) && brief.languages.length
        ? brief.languages.map((l: any) => String(l).trim().toLowerCase()).filter(Boolean)
        : ["en"];
      const rush = Boolean(brief.rush);
      const buyout = Boolean(brief.commercial_buyout);
      const rushMult = rush ? 1.35 : 1.0;
      const buyoutAdder = buyout ? 900 : 0;
      const extraLangCost = Math.max(0, langList.length - 1) * 250;
      const delivAdder = Math.max(0, delivList.length - 2) * 350;
      const baseGood = Math.round((1800 + delivAdder + extraLangCost) * rushMult + buyoutAdder);
      const baseBetter = Math.round((3600 + delivAdder * 1.4 + extraLangCost * 1.2) * rushMult + buyoutAdder);
      const baseBest = Math.round((6400 + delivAdder * 1.8 + extraLangCost * 1.5) * rushMult + buyoutAdder);
      const gpuMinutesGood = 25 + delivList.length * 8 + langList.length * 6;
      const gpuMinutesBetter = 55 + delivList.length * 14 + langList.length * 10;
      const gpuMinutesBest = 120 + delivList.length * 20 + langList.length * 14;
      const tier = (tierName: string, displayName: string, price: number, days: number, rounds: number, gpu: number, rights: string, deliverables: string[], languages: string[], recommended?: boolean) => ({
        tier: tierName, name: displayName, ...(recommended ? { recommended: true } : {}),
        price_usd: price, deposit_usd: Math.round(price * 0.5), final_usd: price - Math.round(price * 0.5),
        turnaround_days: days, revision_rounds: rounds, estimated_local_gpu_min: gpu,
        cloud_saas_cost_usd: 0, rights_tier: rights, deliverables, languages,
      });
      output = {
        schema: "FRAYMUS-AGENCY-QUOTE/1",
        client_name: String(brief.client_name || "Prospective Client").trim() || "Prospective Client",
        project_title: String(brief.project_title || "Sovereign Launch").trim() || "Sovereign Launch",
        rush, commercial_buyout: buyout,
        notes: String(brief.notes || "").trim(),
        tiers: [
          tier("good", "Launch Sprint", baseGood, rush ? 2 : 5, 1, gpuMinutesGood, buyout ? "Full Commercial Buyout" : "Standard Organic & Web License", delivList, langList),
          tier("better", "Full Empire", baseBetter, rush ? 3 : 7, 2, gpuMinutesBetter, buyout ? "Full Commercial + Paid Ads Buyout" : "Multi-Channel Commercial License",
            [...delivList, "Ed25519 Premiere Portal + Release .zip", "CTR A/B Thumbnail Pack (3 Variants)", "OTIO + FCPXML Editable Timeline"],
            langList.length > 1 ? langList : ["en", "es"], true),
          tier("best", "Sovereign Retainer", baseBest, rush ? 5 : 14, 4, gpuMinutesBest, "Unrestricted Source + OwnStack Agent Workspace Transfer",
            [...delivList, "Standalone OwnStack Agent Workspace (.zip)", "5-Language Localized Dubs & Captions", "Quarterly Show Cartridge Fork + SVA Receipt Audit"],
            langList.length >= 3 ? langList : ["en", "es", "fr", "ja"]),
        ],
      };
      break;
    }
    case "agency-revision-triage": {
      // ported verbatim from agencyOs.js triagePremiereRevisionCore — the
      // pure classification core. input: { verdict, notes, reviewer_name }.
      // output: the patch ticket list, ids stripped — the floor mints those.
      const fb = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Record<string, any>;
      const verdict = fb.verdict === "revision_requested" ? "revision_requested" : "approved_for_launch";
      const reviewerName = String(fb.reviewer_name || "Client Reviewer").trim() || "Client Reviewer";
      const notes = String(fb.notes || "").trim();
      const patchTickets: any[] = [];
      const parseTimecodeSeconds = (matchStr: string): number => {
        const clean = String(matchStr || "").replace(/^\[|\]$/g, "");
        const parts = clean.split(":").map((n) => Number.parseInt(n, 10));
        if (parts.some((n) => !Number.isFinite(n))) return 0;
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
        return 0;
      };
      if (verdict === "revision_requested") {
        const tcMatches = [...notes.matchAll(/\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?/g)];
        for (const m of tcMatches) {
          patchTickets.push({
            category: "timeline_cut",
            studio_tab: "nle-stitcher",
            timecode: m[1],
            timecode_sec: parseTimecodeSeconds(m[1]),
            summary: `Review & trim sequence around ${m[1]} per ${reviewerName}`,
            status: "open",
          });
        }
        const LANGUAGE_PATTERNS = [
          { code: "es", re: /\b(es|spanish|espanol|español)\b/i },
          { code: "fr", re: /\b(fr|french|francais|français)\b/i },
          { code: "ja", re: /\b(ja|japanese)\b/i },
          { code: "de", re: /\b(de|german|deutsch)\b/i },
          { code: "pt", re: /\b(pt|portuguese|português)\b/i },
        ];
        const detectedLangs = LANGUAGE_PATTERNS.filter((p) => p.re.test(notes)).map((p) => p.code);
        if (detectedLangs.length > 0 || /\b(dub|dubbing|caption|subtitle|translate|language)\b/i.test(notes)) {
          patchTickets.push({
            category: "localization_dub",
            studio_tab: "global-dubbing",
            languages: detectedLangs,
            timecode_sec: patchTickets[0]?.timecode_sec ?? 0,
            summary: detectedLangs.length
              ? `Regenerate localized dub/captions for: ${detectedLangs.join(", ")}`
              : `Update localized dubbing/captions track per client note`,
            status: "open",
          });
        }
        if (/\b(thumb|thumbnail|cover|poster|ctr|title|headline)\b/i.test(notes)) {
          patchTickets.push({
            category: "thumbnail_ctr",
            studio_tab: "ctr-lab",
            timecode_sec: 0,
            summary: `Iterate cover frame / CTR thumbnail variant per ${reviewerName}`,
            status: "open",
          });
        }
        if (/\b(audio|lufs|loud|quiet|music|voice|vo|sfx|mix|duck|volume)\b/i.test(notes)) {
          patchTickets.push({
            category: "audio_master",
            studio_tab: "audio-master",
            timecode_sec: patchTickets[0]?.timecode_sec ?? 0,
            summary: `Adjust dialogue/music stem balance (-14 LUFS target) per ${reviewerName}`,
            status: "open",
          });
        }
        if (patchTickets.length === 0) {
          patchTickets.push({
            category: "general_revision",
            studio_tab: "director-agent",
            timecode_sec: 0,
            summary: notes ? notes.slice(0, 180) : `Client requested revision on "${String(fb.slug || "").trim()}"`,
            status: "open",
          });
        }
      }
      output = { verdict, reviewer_name: reviewerName, patch_tickets: patchTickets };
      break;
    }
    case "sha256-hash": {
      output = createHash("sha256").update(String(input), "utf8").digest("hex");
      break;
    }
    case "base64-encode": {
      output = Buffer.from(String(input), "utf8").toString("base64");
      break;
    }
    case "base64-decode": {
      const raw = String(input);
      if (!/^[A-Za-z0-9+/\s]*={0,2}$/.test(raw)) throw Error("base64-decode: input carries characters outside the alphabet — refused honestly");
      output = Buffer.from(raw.replace(/\s/g, ""), "base64").toString("utf8");
      break;
    }
    // ——— C002: RFC 6962 Merkle machinery ————————————————————————————
    // ported verbatim from fraymus-logic-agent/server/media/intelligenceLoopEngine.js.
    // the vault ceremony around it (key pinning, Ed25519, file manifests) is
    // exogenous — the tree mathematics is the pure component.
    case "merkle-leaf": {
      const entry = Buffer.from(String(input), "utf8");
      output = createHash("sha256").update(Buffer.concat([Buffer.from([0x00]), entry])).digest("hex");
      break;
    }
    case "merkle-node": {
      const spec = input as Record<string, unknown>;
      const hexRe = /^[0-9a-f]{64}$/i;
      if (!spec || typeof spec !== "object" || !hexRe.test(String(spec.left)) || !hexRe.test(String(spec.right)))
        throw Error("merkle-node: {left, right} sha256 hex digests required — malformed input is a failed compile, not a guess");
      const l = Buffer.from(String(spec.left), "hex");
      const r = Buffer.from(String(spec.right), "hex");
      output = createHash("sha256").update(Buffer.concat([Buffer.from([0x01]), l, r])).digest("hex");
      break;
    }
    case "merkle-build": {
      const entries = Array.isArray(input) ? input.map(String) : [];
      if (entries.length === 0) {
        // RFC 6962 §2.1: the empty tree's root is the hash of the empty input
        output = { root: createHash("sha256").update(Buffer.alloc(0)).digest("hex"), levels: [], leafCount: 0 };
        break;
      }
      let level = entries.map((e) => createHash("sha256").update(Buffer.concat([Buffer.from([0x00]), Buffer.from(e, "utf8")])).digest("hex"));
      const levels: string[][] = [level];
      while (level.length > 1) {
        const next: string[] = [];
        for (let i = 0; i < level.length; i += 2) {
          const l = level[i];
          const r = level[i + 1] || l; // odd count: the last leaf duplicates — verbatim
          next.push(createHash("sha256").update(Buffer.concat([Buffer.from([0x01]), Buffer.from(l, "hex"), Buffer.from(r, "hex")])).digest("hex"));
        }
        levels.push(next);
        level = next;
      }
      output = { root: level[0], levels, leafCount: entries.length };
      break;
    }
    case "merkle-proof": {
      const spec = input as Record<string, unknown>;
      if (!spec || typeof spec !== "object" || !Array.isArray(spec.levels)) throw Error("merkle-proof: {levels, index} required — the tree shape the build emitted");
      const levels = spec.levels as string[][];
      let idx = Math.max(0, Number(spec.index) || 0);
      const proof: Array<{ position: string; hash: string }> = [];
      for (let lv = 0; lv < levels.length - 1; lv++) {
        const layer = levels[lv];
        const isRight = idx % 2 === 1;
        const siblingIdx = isRight ? idx - 1 : Math.min(idx + 1, layer.length - 1);
        proof.push({ position: isRight ? "left" : "right", hash: layer[siblingIdx] });
        idx = Math.floor(idx / 2);
      }
      output = proof;
      break;
    }
    case "merkle-verify": {
      const spec = input as Record<string, unknown>;
      if (!spec || typeof spec !== "object" || !Array.isArray(spec.proof) || typeof spec.root !== "string")
        throw Error("merkle-verify: {entry, proof, root} required — verification never invents its inputs");
      let acc = createHash("sha256").update(Buffer.concat([Buffer.from([0x00]), Buffer.from(String(spec.entry), "utf8")])).digest("hex");
      for (const step of spec.proof as Array<{ position: string; hash: string }>) {
        const sib = Buffer.from(step.hash, "hex");
        acc = createHash("sha256")
          .update(step.position === "left" ? Buffer.concat([Buffer.from([0x01]), sib, Buffer.from(acc, "hex")]) : Buffer.concat([Buffer.from([0x01]), Buffer.from(acc, "hex"), sib]))
          .digest("hex");
      }
      output = acc === spec.root;
      break;
    }
    // ——— the serialization layer ———————————————————————————————————
    // ported verbatim from fraymus-logic-agent/server/media/premierePortal.js.
    case "crc32": {
      const CRC32_TABLE = (() => {
        const table = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
          let c = i;
          for (let k = 0; k < 8; k++) {
            c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
          }
          table[i] = c >>> 0;
        }
        return table;
      })();
      const buf = Buffer.from(String(input), "utf8");
      let crc = 0xffffffff;
      for (let i = 0; i < buf.length; i++) {
        crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
      }
      output = (crc ^ 0xffffffff) >>> 0;
      break;
    }
    case "zip-build": {
      // byte-level PKZIP, STORE method — verbatim. entries are utf8 text by
      // lattice nature (documents: EDL json, manifests, subtitles); binary
      // payloads compose through base64 upstream. output rides base64 because
      // lattice values are JSON — write-binary completes it to artifact.
      const entries = Array.isArray(input) ? input : [];
      const CRC32_TABLE = (() => {
        const table = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
          let c = i;
          for (let k = 0; k < 8; k++) {
            c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
          }
          table[i] = c >>> 0;
        }
        return table;
      })();
      const crcOf = (buf: Buffer): number => {
        let crc = 0xffffffff;
        for (let i = 0; i < buf.length; i++) {
          crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
        }
        return (crc ^ 0xffffffff) >>> 0;
      };
      const localParts: Buffer[] = [];
      const centralParts: Buffer[] = [];
      let offset = 0;
      for (const entry of entries) {
        const e = entry as Record<string, unknown>;
        const cleanName = String(e.name || "file.bin").replace(/^\/+/, "").replace(/\\/g, "/");
        const nameBuf = Buffer.from(cleanName, "utf8");
        const dataBuf = Buffer.from(String(e.data ?? ""), "utf8");
        const crc = crcOf(dataBuf);
        const size = dataBuf.length;
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0); // signature
        local.writeUInt16LE(20, 4); // version needed
        local.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
        local.writeUInt16LE(0, 8); // compression method: STORE
        local.writeUInt16LE(0, 10); // mod time
        local.writeUInt16LE(0x5821, 12); // mod date
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(size, 18);
        local.writeUInt32LE(size, 22);
        local.writeUInt16LE(nameBuf.length, 26);
        local.writeUInt16LE(0, 28); // extra length
        localParts.push(local, nameBuf, dataBuf);
        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0); // signature
        central.writeUInt16LE(20, 4); // version made by
        central.writeUInt16LE(20, 6); // version needed
        central.writeUInt16LE(0x0800, 8); // UTF-8 flag
        central.writeUInt16LE(0, 10); // STORE
        central.writeUInt16LE(0, 12);
        central.writeUInt16LE(0x5821, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(size, 20);
        central.writeUInt32LE(size, 24);
        central.writeUInt16LE(nameBuf.length, 28);
        central.writeUInt16LE(0, 30); // extra len
        central.writeUInt16LE(0, 32); // comment len
        central.writeUInt16LE(0, 34); // disk start
        central.writeUInt16LE(0, 36); // internal attrs
        central.writeUInt32LE(0, 38); // external attrs
        central.writeUInt32LE(offset, 42); // local header offset
        centralParts.push(central, nameBuf);
        offset += local.length + nameBuf.length + dataBuf.length;
      }
      const centralBuf = Buffer.concat(centralParts);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
      eocd.writeUInt16LE(0, 4);
      eocd.writeUInt16LE(0, 6);
      eocd.writeUInt16LE(entries.length, 8);
      eocd.writeUInt16LE(entries.length, 10);
      eocd.writeUInt32LE(centralBuf.length, 12);
      eocd.writeUInt32LE(offset, 16);
      eocd.writeUInt16LE(0, 20);
      output = Buffer.concat([...localParts, centralBuf, eocd]).toString("base64");
      break;
    }
    case "write-binary": {
      if (!workspace) throw Error("write-binary requires a workspace — confinement is meaningless without a root");
      const rel = typeof spec.parameter === "string" ? spec.parameter : "output.bin";
      if (rel.match(/^([a-zA-Z]:[\\/]|[\\/])/) || rel.includes("..")) throw Error("confinement: the path escapes");
      const full = normalize(join(workspace, rel));
      if (!full.startsWith(normalize(workspace))) throw Error("confinement: resolved path escapes the workspace");
      const b64 = String(input);
      if (!/^[A-Za-z0-9+/\s]*={0,2}$/.test(b64)) throw Error("write-binary: input must be base64 — malformed input is a failed compile, not a partial write");
      const bytes = Buffer.from(b64.replace(/\s/g, ""), "base64");
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, bytes);
      output = { written: rel, bytes: bytes.length };
      break;
    }
    case "srt-to-webvtt": {
      const clean = String(input ?? "")
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .trim();
      if (!clean) {
        output = "WEBVTT\n\n";
      } else {
        const body = clean.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
        output = `WEBVTT\n\n${body}\n`;
      }
      break;
    }
    case "html-escape": {
      output = String(input ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
      break;
    }
    case "ed25519-verify": {
      // ported verbatim from premierePortal.js publicKeyFromHex + the
      // VERIFY_ED25519_MANIFEST verification path. raw 32-byte public keys
      // reconstruct as spki DER through the fixed ed25519 prefix — the same
      // construction the original uses for its agency keypair.
      const spec = input as Record<string, unknown>;
      const hexRe = /^[0-9a-f]+$/i;
      if (!spec || typeof spec !== "object" || typeof spec.message !== "string" || !hexRe.test(String(spec.signatureHex)) || !hexRe.test(String(spec.publicKeyHex)))
        throw Error("ed25519-verify: {message, signatureHex, publicKeyHex} required — verification never invents its inputs");
      const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
      const pubKey = createPublicKey({
        key: Buffer.concat([spkiPrefix, Buffer.from(String(spec.publicKeyHex), "hex")]),
        format: "der",
        type: "spki",
      });
      output = cryptoVerify(null, Buffer.from(spec.message, "utf8"), pubKey, Buffer.from(String(spec.signatureHex), "hex"));
      break;
    }
    case "cinema-compile": {
      output = compileConvergingCinema(input);
      break;
    }
    case "trailer-compile": {
      output = compileTrailerSequence(input);
      break;
    }
    case "rights-rewrite-prompt": {
      output = rewriteRightsSafePrompt(input);
      break;
    }
    case "rights-audit-clearance": {
      output = auditRightsClearance(input);
      break;
    }
    case "craft-pack-compile": {
      output = compileDirectorCraftPack(input);
      break;
    }
    case "craft-camera-move": {
      output = craftCameraMovePrompt(input);
      break;
    }
    case "craft-multiangle-edit": {
      output = craftMultiAngleEdit(input);
      break;
    }
    case "craft-centisecond-sfx": {
      output = craftCentisecondSfx(input);
      break;
    }
    case "craft-acting-realism": {
      output = craftActingRealismScene(input);
      break;
    }
    case "craft-catalog": {
      output = craftCatalog();
      break;
    }
    case "blueprint-music-video": {
      output = compileMusicVideoBlueprint(input);
      break;
    }
    case "blueprint-cartoon-bible": {
      output = compileCartoonShowBible(input);
      break;
    }
    case "cache-audit": {
      output = auditCacheStability(input);
      break;
    }
    case "cache-clean": {
      output = cleanRulesFile(input);
      break;
    }
    case "cache-estimate": {
      output = estimateCachePrefix(input);
      break;
    }
    case "token-doc-audit": {
      output = auditTokenDoc(input);
      break;
    }
    case "token-turn-metrics": {
      output = turnCacheMetrics(input);
      break;
    }
    case "forge-vinyl-svg": {
      output = vinylCutSvg(input);
      break;
    }
    case "forge-relief-stl": {
      output = reliefStl(input);
      break;
    }
    case "ascii-render-grid": {
      output = asciiRenderGrid(input);
      break;
    }
    case "ascii-sha-chain": {
      output = asciiShaChain(input);
      break;
    }
    case "ascii-build-otio": {
      output = asciiBuildOtio(input);
      break;
    }
    case "ascii-slot-edit": {
      output = asciiSlotEdit(input);
      break;
    }
    case "ascii-detect-media": {
      output = asciiDetectMedia(input);
      break;
    }
    case "band-resolve-skill": {
      output = bandResolveSkill(input);
      break;
    }
    case "band-resolve-member": {
      output = bandResolveMember(input);
      break;
    }
    case "band-roster": {
      output = bandRosterData();
      break;
    }
    case "vector-trace": {
      output = vectorTrace(input);
      break;
    }
    case "grid-placement": {
      output = gridPlacement(input);
      break;
    }
    case "scrape-ascii-grid": {
      output = scrapeAsciiGrid(input);
      break;
    }
    case "rdp-simplify": {
      output = rdpSimplifySurface(input);
      break;
    }
    case "alpha-composite": {
      output = alphaComposite(input);
      break;
    }
    case "wav-encode": {
      output = wavEncode(input);
      break;
    }
    case "wasm-dsp-bytes": {
      output = wasmDspBytes();
      break;
    }
    case "showbiz-parse-dialogue": {
      output = parseDialogue(input);
      break;
    }
    case "showbiz-classify-discovery": {
      output = classifyDiscovery(input);
      break;
    }
    case "membrane-scan-stego": {
      output = scanStego(input);
      break;
    }
    case "membrane-normalize-pii": {
      output = normalizePii(input);
      break;
    }
    case "membrane-stream-seal": {
      output = streamSeal(input);
      break;
    }
    case "membrane-scan-l0": {
      output = scanL0(input);
      break;
    }
    case "membrane-normalize-scan": {
      output = normalizeScan(input);
      break;
    }
    case "vocab-apply": {
      output = applyVocabulary(input);
      break;
    }
    case "membrane-attack-battery": {
      output = runAttackBattery(input);
      break;
    }
    case "judge-epistemic": {
      output = judgeEpistemic(input);
      break;
    }
    case "feel-antiai-vocabulary": {
      output = antiAiVocabulary(input);
      break;
    }
    case "feel-background-layer": {
      output = background3Layer(input);
      break;
    }
    case "feel-micro-pauses": {
      output = microPauses(input);
      break;
    }
    case "feel-chunk-script": {
      output = chunkScript(input);
      break;
    }
    case "viseme-timeline": {
      output = visemeTimeline(input);
      break;
    }
    case "hyperframes-generate": {
      output = hyperframesGenerate(input);
      break;
    }
    case "hyperframes-validate": {
      output = hyperframesValidate(input);
      break;
    }
    case "hyperframes-repair": {
      output = hyperframesRepair(input);
      break;
    }
    case "commercial-compile-ad": {
      output = compileAdBlueprint(input);
      break;
    }
    case "commercial-sanitize-style": {
      output = sanitizeStyleBlock(input);
      break;
    }
    case "commercial-compile-realism": {
      output = compileRealismSpec(input);
      break;
    }
    case "compile-timeline-prompt": {
      output = compileTimelinePrompt(input);
      break;
    }
    case "audit-parts-spec": {
      output = auditParts(input);
      break;
    }
    case "scan-factual-drift": {
      output = scanFactualDrift(input);
      break;
    }
    case "glyph-encode": {
      output = glyphEncode(input);
      break;
    }
    case "glyph-decode": {
      output = glyphDecode(input);
      break;
    }
    case "retention-script-check": {
      output = scriptCheck(input);
      break;
    }
    case "retention-shot-plan": {
      output = shotPlanBuild(input);
      break;
    }
    case "retention-verify-plan": {
      output = shotPlanVerify(input);
      break;
    }
    case "dag-topo-sort": {
      output = dagTopoSort(input);
      break;
    }
    case "voiceover-cadence-plan": {
      output = cadencePlan(input);
      break;
    }
    case "compile-pixel-plan": {
      output = compilePixelPlan(input);
      break;
    }
    case "compile-blender-previz": {
      output = compileBlenderPreviz(input);
      break;
    }
    case "format-creator-dna": {
      output = formatCreatorDna(input);
      break;
    }
    case "parse-episode-dialogue": {
      output = parseEpisodeDialogue(input);
      break;
    }
    case "ssrf-ip-classify": {
      output = ipClassify(input);
      break;
    }
    case "ssrf-ipv6-parse": {
      output = ipv6Parse(input);
      break;
    }
    case "ssrf-secret-compare": {
      output = secretCompare(input);
      break;
    }
    case "foley-synthesize": {
      output = synthesizeFoley(input);
      break;
    }
    case "craft-thumbnail-ass": {
      output = thumbnailAss(input);
      break;
    }
    case "craft-fallback-titles": {
      output = fallbackTitles(input);
      break;
    }
    case "craft-fallback-hooks": {
      output = fallbackHooks(input);
      break;
    }
    case "craft-clip-overlay": {
      output = clipAssOverlay(input);
      break;
    }
    case "craft-cinematic-html": {
      output = cinematicHtml(input);
      break;
    }
    case "craft-youtube-id": {
      output = youtubeId(input);
      break;
    }
    case "craft-ass-time": {
      output = assTime(input);
      break;
    }
    case "sentinel-injection-scan": {
      output = injectionScan(input);
      break;
    }
    case "sentinel-redact-secrets": {
      output = secretsRedact(input);
      break;
    }
    case "sentinel-wrap-untrusted": {
      output = untrustedWrap(input);
      break;
    }
    case "sentinel-screen-goal": {
      output = goalScreen(input);
      break;
    }
    case "sentinel-jev-evaluate": {
      output = jevEvaluate(input);
      break;
    }
    case "sentinel-wilson-lower": {
      output = wilsonLower(input);
      break;
    }
    case "induction-number-tokens": {
      output = inductionNumberTokens(input);
      break;
    }
    case "induction-induce": {
      output = inductionInduce(input);
      break;
    }
    case "induction-apply-spec": {
      output = inductionApplySpec(input);
      break;
    }
    case "induction-leave-one-out": {
      output = inductionLeaveOneOut(input);
      break;
    }
    case "induction-compile-spec": {
      output = inductionCompileSpec(input);
      break;
    }
    case "induction-novel-wording": {
      output = inductionNovelWording(input);
      break;
    }
    case "streamguard-tail-hold": {
      output = streamTailHold(input);
      break;
    }
    case "streamguard-prefixes": {
      output = streamSecretPrefixes(input);
      break;
    }
    case "membrane-core-detect": {
      output = membraneDetect(input);
      break;
    }
    case "membrane-core-seal-roundtrip": {
      output = membraneSealRoundtrip(input);
      break;
    }
    case "team-cron-parse": {
      output = cronParse(input);
      break;
    }
    case "team-cron-matches": {
      output = cronMatches(input);
      break;
    }
    case "team-cron-describe": {
      output = cronDescribe(input);
      break;
    }
    case "review-evaluate": {
      output = reviewEvaluate(input);
      break;
    }
    case "review-verify-receipt": {
      output = reviewVerifyReceipt(input);
      break;
    }
    case "review-rule-matches": {
      output = reviewRuleMatches(input);
      break;
    }
    case "review-canonicalize-url": {
      output = reviewCanonicalizeUrl(input);
      break;
    }
    case "orch-split-question": {
      output = orchSplitQuestion(input);
      break;
    }
    case "orch-extract-authorized-urls": {
      output = orchExtractAuthorizedUrls(input);
      break;
    }
    case "orch-tool-label": {
      output = orchToolLabel(input);
      break;
    }
    case "orch-tool-definitions": {
      output = orchToolDefinitions(input);
      break;
    }
    case "orch-html-to-text": {
      output = orchHtmlToText(input);
      break;
    }
    case "chain-consensus": {
      output = chainConsensus(input);
      break;
    }
    case "chain-dedup-ledger": {
      output = chainDedupLedger(input);
      break;
    }
    case "chain-extract-keywords": {
      output = chainExtractKeywords(input);
      break;
    }
    case "chain-overlap-score": {
      output = chainOverlapScore(input);
      break;
    }
    case "rea-detect-format": {
      output = reaDetectFormat(input);
      break;
    }
    case "rea-parse-binary": {
      output = reaParseBinary(input);
      break;
    }
    case "rea-extract-strings": {
      output = reaExtractStrings(input);
      break;
    }
    case "rea-shannon-entropy": {
      output = reaShannonEntropy(input);
      break;
    }
    case "rea-analyze-js": {
      output = reaAnalyzeJs(input);
      break;
    }
    case "rea-compare-artifacts": {
      output = reaCompareArtifacts(input);
      break;
    }
    case "rea-scrub-secrets": {
      output = reaScrubSecrets(input);
      break;
    }
    case "workspace-normalize-path": {
      output = workspaceNormalizePath(input);
      break;
    }
    case "workspace-canonical-vault-key": {
      output = workspaceCanonicalVaultKey(input);
      break;
    }
    case "gauntlet-challenge": {
      output = gauntletChallenge(input);
      break;
    }
    case "gauntlet-detect-bluffer": {
      output = gauntletDetectBluffer(input);
      break;
    }
    case "gauntlet-evaluate-brains": {
      output = gauntletEvaluateBrains(input);
      break;
    }
    case "gauntlet-score-answer": {
      output = gauntletScoreAnswer(input);
      break;
    }
    case "gauntlet-seed-progression": {
      output = gauntletSeedProgression(input);
      break;
    }
    case "phi-constants": {
      output = phiConstants(input);
      break;
    }
    case "phi-observer-synergy": {
      output = phiObserverSynergy(input);
      break;
    }
    case "phi-trust-gate": {
      output = phiTrustGate(input);
      break;
    }
    case "dream-nrem": {
      output = dreamNrem(input);
      break;
    }
    case "dream-rem": {
      output = dreamRem(input);
      break;
    }
    case "dream-fusion": {
      output = dreamFusion(input);
      break;
    }
    case "dream-seed-vector": {
      output = dreamSeedVector(input);
      break;
    }
    case "preset-table": {
      output = presetTable(input);
      break;
    }
    case "preset-lookup": {
      output = presetLookup(input);
      break;
    }
    case "preset-compose-style": {
      output = presetComposeStyle(input);
      break;
    }
    case "forge-media-blueprint": {
      output = forgeMediaBlueprint(input);
      break;
    }
    case "forge-code-pack": {
      output = forgeCodePack(input);
      break;
    }
    case "forge-slug-token": {
      output = forgeSlugToken(input);
      break;
    }
    case "think-apply-operators": {
      output = thinkApplyOperators(input);
      break;
    }
    case "think-evaluate-goal": {
      output = thinkEvaluateGoal(input);
      break;
    }
    case "think-run-loop": {
      output = thinkRunLoop(input);
      break;
    }
    case "think-defaults": {
      output = thinkDefaults(input);
      break;
    }
    case "chain-resolve-stage-slots": {
      output = chainResolveStageSlots(input);
      break;
    }
    case "chain-resolve-reviewers": {
      output = chainResolveReviewers(input);
      break;
    }
    case "chain-resolve-specialists": {
      output = chainResolveSpecialists(input);
      break;
    }
    case "chain-mode-domain": {
      output = chainModeDomain(input);
      break;
    }
    case "chain-compile-stage": {
      output = chainCompileStage(input);
      break;
    }
    case "scrub-secrets": {
      output = scrubSecrets(input);
      break;
    }
    case "csv-escape": {
      output = csvEscapeLaw(input);
      break;
    }
    case "pkcs8-derive": {
      output = pkcs8Derive(input);
      break;
    }
    case "seedance-compile": {
      output = seedanceCompile(input);
      break;
    }
    case "seedance-validate": {
      output = seedanceValidate(input);
      break;
    }
    case "llm-extract-json": {
      output = llmExtractJson(input);
      break;
    }
    case "llm-resolve-provider": {
      output = llmResolveProvider(input);
      break;
    }
    case "vision-sobel": {
      output = visionSobel(input);
      break;
    }
    case "vision-palette": {
      output = visionPalette(input);
      break;
    }
    case "vision-alpha-mask": {
      output = visionAlphaMask(input);
      break;
    }
    case "dub-srt": {
      output = dubSrt(input);
      break;
    }
    case "dub-ass": {
      output = dubAss(input);
      break;
    }
    case "dub-srt-time": {
      output = dubSrtTime(input);
      break;
    }
    case "studio-aspect": {
      output = studioAspect(input);
      break;
    }
    case "studio-look": {
      output = studioLook(input);
      break;
    }
    case "studio-beats": {
      output = studioBeats(input);
      break;
    }
    case "studio-tables": {
      output = studioTables(input);
      break;
    }
    case "studio-ebu-parse": {
      output = studioEbuParse(input);
      break;
    }
    case "studio-cartridge-compile": {
      output = studioCartridgeCompile(input);
      break;
    }
    case "reaction-ass": {
      output = reactionAss(input);
      break;
    }
    case "reaction-layouts": {
      output = reactionLayouts(input);
      break;
    }
    case "pixel-chiptune": {
      output = pixelChiptune(input);
      break;
    }
    case "pixel-anchor-filter": {
      output = pixelAnchorFilter(input);
      break;
    }
    case "pixel-production-plan": {
      output = pixelProductionPlan(input);
      break;
    }
    case "pixel-hud-ass": {
      output = pixelHudAss(input);
      break;
    }
    case "pixel-tables": {
      output = pixelTables(input);
      break;
    }
    case "showcase-html": {
      output = showcaseHtml(input);
      break;
    }
    case "xml-escape": {
      output = String(input ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
      break;
    }
    case "timeline-export": {
      // ported verbatim from agencyOs.js exportTimelineOtioCore — one clip
      // list, two industry formats, arithmetic frame conversion throughout.
      const specIn = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Record<string, any>;
      const cleanTitle = String(specIn.title || "FRAYMUS Master Timeline").trim();
      const rate = Math.max(1, Number(specIn.fps) || 24);
      const xesc = (str: unknown): string =>
        String(str ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&apos;");
      const clipsIn = specIn.clips;
      const normalizedClips = (Array.isArray(clipsIn) && clipsIn.length
        ? clipsIn
        : [{ name: "Scene_01_Hero", source_url: "/api/media-files/scene_01.mp4", start_sec: 0, duration_sec: 5 }]
      ).map((c: any, idx: number) => {
        const startSec = Math.max(0, Number(c.start_sec ?? c.timeline_start_sec ?? 0));
        const durSec = Math.max(0.1, Number(c.duration_sec ?? 4));
        return {
          name: String(c.name || `Clip_${idx + 1}`),
          source_url: String(c.source_url || c.video_url || c.url || `/api/media-files/clip_${idx + 1}.mp4`),
          start_sec: startSec,
          duration_sec: durSec,
          track: String(c.track || "V1"),
        };
      });
      const audioIn = specIn.audio_clips;
      const normalizedAudio = (Array.isArray(audioIn) ? audioIn : []).map((a: any, idx: number) => ({
        name: String(a.name || `Audio_${idx + 1}`),
        source_url: String(a.source_url || a.audio_url || `/api/media-files/audio_${idx + 1}.wav`),
        start_sec: Math.max(0, Number(a.start_sec ?? 0)),
        duration_sec: Math.max(0.1, Number(a.duration_sec ?? 4)),
      }));
      const makeOtioClip = (c: any) => ({
        OTIO_SCHEMA: "Clip.2",
        name: c.name,
        source_range: {
          OTIO_SCHEMA: "TimeRange.1",
          start_time: { OTIO_SCHEMA: "RationalTime.1", value: Math.round(c.start_sec * rate), rate },
          duration: { OTIO_SCHEMA: "RationalTime.1", value: Math.round(c.duration_sec * rate), rate },
        },
        media_reference: {
          OTIO_SCHEMA: "ExternalReference.1",
          target_url: c.source_url,
        },
        metadata: { fraymus_start_sec: c.start_sec },
      });
      const tracks: any[] = [
        {
          OTIO_SCHEMA: "Track.1",
          name: "V1",
          kind: "Video",
          children: normalizedClips.map(makeOtioClip),
        },
      ];
      if (normalizedAudio.length > 0) {
        tracks.push({
          OTIO_SCHEMA: "Track.1",
          name: "A1",
          kind: "Audio",
          children: normalizedAudio.map(makeOtioClip),
        });
      }
      const totalDurationSec = normalizedClips.reduce((acc: number, c: any) => acc + c.duration_sec, 0);
      const otio = {
        OTIO_SCHEMA: "Timeline.1",
        name: cleanTitle,
        metadata: {
          fraymus_version: "10.1.1",
          otio_spec: "0.16",
          fps: rate,
        },
        tracks: {
          OTIO_SCHEMA: "Stack.1",
          name: "tracks",
          children: tracks,
        },
      };
      const toFcpxmlUri = (rawUrl: unknown): string => {
        const s = String(rawUrl || "").trim();
        if (/^(file|https?):\/\//i.test(s)) return s;
        const rel = s.replace(/^\/api\/media-files\//i, "").replace(/^\/+/, "");
        return `file:///media/${rel}`;
      };
      let offsetFrames = 0;
      let assetCounter = 2;
      const assetTags: string[] = [];
      const spineClips = normalizedClips.map((c: any) => {
        const frames = Math.max(1, Math.round(c.duration_sec * rate));
        const startFrames = Math.max(0, Math.round(c.start_sec * rate));
        const assetId = `r${assetCounter++}`;
        assetTags.push(
          `      <asset id="${assetId}" name="${xesc(c.name)}" start="${startFrames}/${rate}s" duration="${frames}/${rate}s" hasVideo="1">
        <media-rep kind="original-media" src="${xesc(toFcpxmlUri(c.source_url))}" />
      </asset>`
        );
        const clipXml = `          <asset-clip name="${xesc(c.name)}" ref="${assetId}" offset="${offsetFrames}/${rate}s" start="${startFrames}/${rate}s" duration="${frames}/${rate}s" />`;
        offsetFrames += frames;
        return clipXml;
      });
      const audioSpineClips = normalizedAudio.map((a: any) => {
        const frames = Math.max(1, Math.round(a.duration_sec * rate));
        const offsetAudio = Math.max(0, Math.round(a.start_sec * rate));
        const assetId = `r${assetCounter++}`;
        assetTags.push(
          `      <asset id="${assetId}" name="${xesc(a.name)}" start="0/${rate}s" duration="${frames}/${rate}s" hasAudio="1" audioSources="1" audioChannels="2">
        <media-rep kind="original-media" src="${xesc(toFcpxmlUri(a.source_url))}" />
      </asset>`
        );
        return `          <asset-clip name="${xesc(a.name)}" ref="${assetId}" lane="-1" offset="${offsetAudio}/${rate}s" start="0/${rate}s" duration="${frames}/${rate}s" />`;
      });
      const fcpxml = [
        `<?xml version="1.0" encoding="UTF-8"?>`,
        `<!DOCTYPE fcpxml>`,
        `<fcpxml version="1.10">`,
        `  <resources>`,
        `    <format id="r1" name="FFVideoFormat1080p${rate}" frameDuration="1/${rate}s" width="1920" height="1080" />`,
        ...assetTags,
        `  </resources>`,
        `  <library>`,
        `    <event name="FRAYMUS Export">`,
        `      <project name="${xesc(cleanTitle)}">`,
        `        <sequence format="r1" duration="${offsetFrames}/${rate}s">`,
        `          <spine>`,
        ...spineClips,
        ...audioSpineClips,
        `          </spine>`,
        `        </sequence>`,
        `      </project>`,
        `    </event>`,
        `  </library>`,
        `</fcpxml>`,
      ].join("\n");
      output = {
        title: cleanTitle,
        fps: rate,
        total_duration_sec: Number(totalDurationSec.toFixed(2)),
        clip_count: normalizedClips.length,
        otio,
        fcpxml,
      };
      break;
    }
    // ——— the film production line ————————————————————————————————
    // ported verbatim from fraymus-studio/src/filmmakers.js. every role is a
    // deterministic transform over the carried state; the LLM augmentation
    // of the original is exogenous — the floor may refine drafts, the
    // component owns the deterministic truth. the seeded rng is verbatim
    // FNV-1a + LCG from art.js — reproducibility is the point.
    case "film-parse":
    case "film-direct":
    case "film-costume":
    case "film-camera":
    case "film-grade":
    case "film-edit": {
      const state = (input && typeof input === "object" && !Array.isArray(input) ? { ...(input as Record<string, any>) } : {}) as Record<string, any>;
      const crew = Array.isArray(state.crew) && state.crew.length ? state.crew : [{ name: "Echo", style: 0 }, { name: "Vega", style: 1 }, { name: "Rook", style: 2 }, { name: "Lyra", style: 3 }, { name: "Puck", style: 4 }];
      const alt = Boolean(state.alt);
      const filmFail = (msg: string): never => { throw Error(msg); };
      const bound = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
      const field = (v: any, a: number, b: number) => {
        const n = Number(v);
        if (!Number.isFinite(n) || n < a || n > b) filmFail(`value out of bounds [${a},${b}]`);
        return n;
      };
      const fnvRng = (seedStr: string) => {
        let n = 2166136261;
        for (const a of String(seedStr)) n = Math.imul(n ^ a.charCodeAt(0), 16777619);
        return () => ((n = (Math.imul(1664525, n) + 1013904223) | 0) >>> 0) / 4294967296;
      };

      if (spec.operation === "film-parse") {
        // verbatim: 1–8 lines, 300 chars each; @Name routing validates cast
        const script = String(state.script ?? input ?? "");
        const lines = script.split(/\r?\n/).map((t: string) => t.trim()).filter(Boolean);
        if (!lines.length || lines.length > 8 || lines.some((t: string) => t.length > 300)) filmFail("Write 1–8 lines, each up to 300 characters.");
        state.beats = lines.map((line: string) => {
          const m = line.match(/^@([^:]+):\s*(.*)$/);
          const name = m?.[1].trim().toLowerCase();
          const host = name === "host";
          const cast = host || !m ? null : crew.findIndex((a: any) => String(a.name).toLowerCase() === name);
          if (cast === -1) filmFail("Unknown cast member " + m![1] + ". Use an Agents name or @Host.");
          const text = (m ? m[2] : line).trim();
          if (!text) filmFail("Give each cast member a line.");
          if (m && text.length > 100) filmFail("Limit dialogue to 100 characters per line.");
          return { text, host, cast };
        });
        state.crew = crew;
        state.alt = alt;
        output = state;
        break;
      }

      const beats = state.beats;
      if (!Array.isArray(beats) || !beats.length) filmFail("film stages require parsed beats — film-parse comes first in the line");
      state.shots = Array.isArray(state.shots) ? state.shots : beats.map((b: any) => ({ ...b }));
      const n = beats.length;
      const styles = Array.isArray(state.styles) ? state.styles : [0, 1, 2, 3, 4];

      if (spec.operation === "film-direct") {
        // the Director role, verbatim: kind cascade, theme detection, title shape
        let prev: string | undefined;
        state.shots = state.shots.map((s: any, i: number) => {
          const b = beats[i];
          const t = b.text.toLowerCase();
          const kind = b.host ? "host" : b.cast !== null ? "agent"
            : /^title\b/.test(t) ? "title"
            : /dragon|winged|wyvern/.test(t) ? "flight"
            : /race|circuit|\bcar\b|racer/.test(t) ? "race"
            : /robot|agent|presenter/.test(t) ? "agent"
            : /^(then |it |the camera )/.test(t) && ["flight", "race"].includes(prev || "") ? prev
            : "world";
          let theme = [/sunset|twilight/, /space|star|orbit|moon/, /mountain|valley|snow/, /water|ocean|sea|island/, /city|night|neon/, /dune|desert|sunrise/].findIndex((re) => re.test(t));
          if (theme < 0) theme = (styles[0] + (alt ? 3 : 0)) % 6;
          const title = (b.text.replace(/^title\s*:?\s*/i, "").slice(0, 36).replace(/\s+\S*$/, (mm: string, ii: number, all: string) => (all.length > 35 ? "" : mm)).slice(0, 35) || "Untitled");
          prev = kind as string;
          return { ...s, kind, theme, title };
        });
        output = state;
        break;
      }

      if (spec.operation === "film-costume") {
        // the Character role, verbatim: mood detection, agent assignment
        state.shots = state.shots.map((s: any, i: number) => {
          const b = beats[i];
          const t = b.text;
          const mood = /fast|accelerat|excit|!|chase/i.test(t) ? "excited" : /question|why|\?|look/i.test(t) ? "curious" : /quiet|serious|slow/i.test(t) ? "serious" : alt ? "curious" : "steady";
          return { ...s, agent: b.cast ?? ((styles[1] + i + Number(alt)) % crew.length), mood, gaze: alt ? -1 : 1, intensity: mood === "excited" ? 3 : alt ? 1 : 2 };
        });
        output = state;
        break;
      }

      if (spec.operation === "film-camera") {
        // the Cinematographer role, verbatim: the dragon/race branch, the
        // alternating swap, the keyword overrides, the seeded delta
        const pick = fnvRng(String(state.script || "") + String(crew[2]?.name || "") + String(crew[2]?.mission || "") + (alt ? "B · atmospheric" : "A · kinetic"));
        state.shots = state.shots.map((s: any, i: number) => {
          const dragon = s.kind === "flight", r = dragon ? 13 : 8, delta = Math.floor(pick() * 13);
          const c: Record<string, any> = { start: alt ? 155 - delta : 18 + delta, end: alt ? 25 : 126, near: r + Number(alt) * 2, far: r - 1, low: alt ? 6 : 2, high: alt ? 2 : 4, lens: alt ? 28 : 32, ease: !alt, motion: alt ? 2 : 1 };
          if (i % 2) [c.start, c.end] = [c.end, c.start];
          if (/chase|behind/i.test(s.text)) { c.start = alt ? -22 : 24; c.end = 0; }
          if (/side view|profile/i.test(s.text)) { c.start = 85; c.end = 95; }
          if (/aerial|overhead/i.test(s.text)) { c.low = 12; c.high = 9; }
          if (/static|locked/i.test(s.text)) { c.motion = 0; c.end = c.start; c.high = c.low; c.far = c.near; }
          return { ...s, ...c };
        });
        output = state;
        break;
      }

      if (spec.operation === "film-grade") {
        // the Rendering role, verbatim: grade by content and variant
        state.shots = state.shots.map((s: any) => ({
          ...s,
          grade: /noir|black and white/i.test(s.text) ? "noir" : alt ? "blue hour" : s.kind === "flight" ? "amber" : "daylight",
          vignette: alt ? 3 : 1,
        }));
        output = state;
        break;
      }

      // film-edit — the Editor role, verbatim: seconds by duration mention or
      // speech length, joins by variant, score by content
      state.editor = {
        order: state.shots.map((_: any, i: number) => i),
        seconds: state.shots.map((s: any) => {
          const exact = Number(s.text.match(/\b(\d+)\s*(?:s|seconds?)\b/i)?.[1]);
          return bound(exact || Math.max(alt ? 5 : 4, s.kind === "agent" || s.kind === "host" ? Math.ceil(s.text.length / 18) : 4), 4, 12);
        }),
        joins: state.shots.map((s: any) => (alt || s.kind === "title" ? "dip" : "cut")),
        score: state.shots.every((s: any) => /silent/i.test(s.text)) ? -1 : alt ? 0 : state.shots.some((s: any) => s.kind === "race") ? 1 : 2,
      };
      output = state;
      break;
    }
    default:
      throw Error(`no executor for ${spec.operation}`);
  }
  const outputType = typeOf(output);
  if (!typeCompatible(outputType, spec.output)) throw Error(`component output type mismatch: expected ${spec.output}, got ${outputType}`);
  if (typeof output === "number" && !Number.isFinite(output)) throw Error("component produced a non-finite number");
  return output;
}

// ———————————————————————————— the registry ————————————————————————————

export function registerComponent(name: string, manifest: unknown, version = "1.0.0"): { name: string; version: string; hash: string } {
  if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(name)) throw Error("invalid component name");
  const valid = validateComponentManifest(manifest);
  assertNoSecrets(manifest, "component definition");
  const hash = sha256(JSON.stringify(valid));
  db().prepare("INSERT OR REPLACE INTO components (name, version, manifest, hash, created_at) VALUES (?,?,?,?, datetime('now'))").run(
    name,
    version,
    JSON.stringify(valid),
    hash,
  );
  return { name, version, hash };
}

// the truest usage documentation in existence: the sample input of an
// execution-proven workflow whose chain begins with this component. derived
// mechanically from the registry — never hand-written, never able to drift.
export function provenSampleForComponent(name: string): unknown | null {
  try {
    const rows = db().prepare("SELECT sample_input, chain FROM workflows").all() as any[];
    return provenSampleFromWorkflows(name, rows as any);
  } catch { /* absent table or unreadable db means no examples — honest absence */ }
  return null;
}

export function getComponent(name: string, version = ""): { name: string; version: string; manifest: ComponentManifest; hash: string } | null {
  const row = (version
    ? db().prepare("SELECT * FROM components WHERE name = ? AND version = ?").get(name, version)
    : db().prepare("SELECT * FROM components WHERE name = ? ORDER BY created_at DESC LIMIT 1").get(name)) as any;
  if (!row) return null;
  // hash-verify at use: a tampered registry entry does not run
  const recomputed = sha256(row.manifest);
  if (recomputed !== row.hash) throw Error(`component ${name} failed registry verification — the stored manifest does not match its hash. tampering is refused, not executed`);
  return { name: row.name, version: row.version, manifest: JSON.parse(row.manifest), hash: row.hash };
}

export function listComponents(): { name: string; version: string; hash: string; description: string }[] {
  const rows = db().prepare("SELECT * FROM components ORDER BY name, version").all() as any[];
  return rows.map((r) => ({ name: r.name, version: r.version, hash: r.hash, description: JSON.parse(r.manifest).description }));
}

// ———————————————————————————— composition ————————————————————————————

export interface ChainStep {
  use: string;
  version?: string;
}

interface TypedChain {
  inputType: string;
  outputType: string;
  steps: { use: string; version: string; hash: string; input: string; output: string; operation: string }[];
}

export function validateChain(chain: ChainStep[]): TypedChain {
  if (!Array.isArray(chain) || !chain.length || chain.length > 64) throw Error("chain must contain 1 to 64 steps");
  const resolved = [];
  let previousOutput = "any";
  for (const [index, raw] of chain.entries()) {
    const step = typeof raw === "string" ? { use: raw } : raw;
    if (!step || typeof step.use !== "string") throw Error(`chain step ${index + 1} requires a component name`);
    const artifact = getComponent(step.use, step.version || "");
    if (!artifact) throw Error(`unknown component ${step.use}`);
    const spec = validateComponentManifest(artifact.manifest);
    if (index > 0 && !typeCompatible(previousOutput, spec.input))
      throw Error(`socket mismatch at step ${index + 1}: ${previousOutput} cannot feed ${spec.input}`);
    resolved.push({ use: artifact.name, version: artifact.version, hash: artifact.hash, input: spec.input, output: spec.output, operation: spec.operation });
    previousOutput = spec.output;
  }
  return { inputType: resolved[0]?.input || "any", outputType: previousOutput, steps: resolved };
}

export interface ChainExecution {
  output: unknown;
  outputType: string;
  inputType: string;
  trace: { index: number; component: string; version: string; hash: string; outputType: string; durationMs: number }[];
}

export function executeChain(chain: ChainStep[], input: unknown, workspace?: string): ChainExecution {
  const typed = validateChain(chain);
  const inputType = typeOf(input);
  if (!typeCompatible(inputType, typed.inputType)) throw Error(`workflow input type mismatch: expected ${typed.inputType}, got ${inputType}`);
  const trace: ChainExecution["trace"] = [];
  let value = input;
  for (const [index, step] of typed.steps.entries()) {
    const artifact = getComponent(step.use, step.version)!;
    const started = performance.now();
    value = executeComponent(artifact.manifest, value, workspace);
    trace.push({ index, component: step.use, version: step.version, hash: step.hash, outputType: typeOf(value), durationMs: Math.round((performance.now() - started) * 1000) / 1000 });
  }
  return { output: value, outputType: typeOf(value), inputType: typed.inputType, trace };
}

// ———————————————————————————— workflows: persistent verified compositions ————————————————————————————

export function registerWorkflow(input: {
  name: string;
  chain: ChainStep[];
  sampleInput: unknown;
  createdBy: string;
  workspace?: string;
}): { id: string; name: string; inputType: string; outputType: string; chainHash: string } {
  if (!/^[A-Za-z0-9_.:-]{1,100}$/.test(input.name || "")) throw Error("invalid workflow name");
  assertNoSecrets({ chain: input.chain, sampleInput: input.sampleInput }, "workflow definition");
  const typed = validateChain(input.chain);
  // EXECUTION-VERIFIED REGISTRATION: the workflow proves itself on the sample
  // before it persists. a composition that cannot run is not registered —
  // it is refused with the reason intact
  const proof = executeChain(input.chain, input.sampleInput, input.workspace);
  const id = crypto.randomUUID();
  const chainHash = sha256(JSON.stringify(typed.steps.map((s) => [s.use, s.version, s.hash])));
  db().prepare(
    "INSERT INTO workflows (id, name, chain, input_type, output_type, sample_input, proof, chain_hash, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?, datetime('now'))",
  ).run(id, input.name, JSON.stringify(input.chain), typed.inputType, typed.outputType, JSON.stringify(input.sampleInput ?? null), JSON.stringify({ output: proof.output, trace: proof.trace }), chainHash, input.createdBy);
  return { id, name: input.name, inputType: typed.inputType, outputType: typed.outputType, chainHash };
}

export function getWorkflow(idOrName: string): any {
  const row = db().prepare("SELECT * FROM workflows WHERE id = ? OR name = ? ORDER BY created_at DESC LIMIT 1").get(idOrName, idOrName) as any;
  if (!row) return null;
  return { ...row, chain: JSON.parse(row.chain), sample_input: JSON.parse(row.sample_input), proof: JSON.parse(row.proof) };
}

export function listWorkflows(): any[] {
  const rows = db().prepare("SELECT id, name, input_type, output_type, chain_hash, created_by, created_at FROM workflows ORDER BY created_at DESC LIMIT 200").all() as any[];
  return rows;
}

export function runWorkflow(idOrName: string, input: unknown, actor: string, workspace?: string): ChainExecution & { workflowId: string } {
  assertNoSecrets(input, "workflow input");
  const workflow = getWorkflow(idOrName);
  if (!workflow) throw Error(`unknown workflow ${idOrName}`);
  const execution = executeChain(workflow.chain, input, workspace);
  // every run is evidence — append-only in the floor's own event stream
  db().prepare("INSERT INTO component_runs (id, workflow_id, actor, input_type, output_type, output_hash, trace, created_at) VALUES (?,?,?,?,?,?,?, datetime('now'))").run(
    crypto.randomUUID(),
    workflow.id,
    actor,
    execution.inputType,
    execution.outputType,
    sha256(JSON.stringify(execution.output ?? null)),
    JSON.stringify(execution.trace),
  );
  return { workflowId: workflow.id, ...execution };
}

export function listComponentRuns(workflowId?: string, limit = 50): any[] {
  const rows = workflowId
    ? db().prepare("SELECT * FROM component_runs WHERE workflow_id = ? ORDER BY created_at DESC LIMIT ?").all(workflowId, limit)
    : db().prepare("SELECT * FROM component_runs ORDER BY created_at DESC LIMIT ?").all(limit);
  return rows as any[];
}

// ———————————————————————————— the seed inventory ————————————————————————————

export function seedComponents(): { seeded: number } {
  const seeds: [string, object][] = [
    ["text.identity", { schema: "factory.component/1", input: "string", output: "string", operation: "identity", description: "pass text through unchanged" }],
    ["text.uppercase", { schema: "factory.component/1", input: "string", output: "string", operation: "uppercase", description: "uppercase text" }],
    ["text.lowercase", { schema: "factory.component/1", input: "string", output: "string", operation: "lowercase", description: "lowercase text" }],
    ["text.trim", { schema: "factory.component/1", input: "string", output: "string", operation: "trim", description: "trim surrounding whitespace" }],
    ["number.parse", { schema: "factory.component/1", input: "string", output: "number", operation: "parse-number", description: "parse numeric text" }],
    ["number.double", { schema: "factory.component/1", input: "number", output: "number", operation: "number-multiply", parameter: 2, description: "multiply by two" }],
    ["json.parse", { schema: "factory.component/1", input: "string", output: "any", operation: "json-parse", description: "parse JSON text" }],
    ["json.stringify", { schema: "factory.component/1", input: "any", output: "string", operation: "json-stringify", description: "serialize to JSON text" }],
    ["file.write-output", { schema: "factory.component/1", input: "string", output: "object", operation: "write-file", parameter: "output.txt", description: "write text to output.txt inside the workspace — confined" }],
    ["file.read-output", { schema: "factory.component/1", input: "any", output: "string", operation: "read-file", parameter: "output.txt", description: "read output.txt inside the workspace — confined" }],
    // ——— the extraction inventory: the user's own application functionality,
    // ported verbatim into components. FIRMX-04's camera compiler, the
    // reference-spine codec, FIRMX-01's pricing core. canonical names carry
    // the lineage: studio.* and agency.* say where the truth came from ———
    ["studio.camera-brief-compile", { schema: "factory.component/1", input: "string", output: "object", operation: "camera-brief-compile", description: "compile a shot brief into a clamped, validated 3D camera plan — verbatim port of fraymus-studio director.js interpret()+check()" }],
    ["studio.depth-encode", { schema: "factory.component/1", input: "number", output: "object", operation: "depth-encode", description: "metres → 16-bit big-endian byte pair at cm resolution — the reference-spine codec" }],
    ["studio.depth-decode", { schema: "factory.component/1", input: "array", output: "number", operation: "depth-decode", description: "[r,g] bytes → metres — the reference-spine inverse" }],
    ["agency.quote-price", { schema: "factory.component/1", input: "object", output: "object", operation: "agency-quote-price", description: "engagement brief → Good/Better/Best tier arithmetic — the pure pricing core of agencyOs generateAgencyQuoteCore" }],
    ["agency.revision-triage", { schema: "factory.component/1", input: "object", output: "object", operation: "agency-revision-triage", description: "client feedback → structured patch tickets — the pure classification core of agencyOs triagePremiereRevisionCore" }],
    ["film.parse", { schema: "factory.component/1", input: "object", output: "object", operation: "film-parse", description: "script text → beats with validated cast routing — filmmakers.js parse() verbatim" }],
    ["film.direct", { schema: "factory.component/1", input: "object", output: "object", operation: "film-direct", description: "the Director role — kind/theme/title per shot, verbatim" }],
    ["film.costume", { schema: "factory.component/1", input: "object", output: "object", operation: "film-costume", description: "the Character role — mood/gaze/intensity per shot, verbatim" }],
    ["film.camera", { schema: "factory.component/1", input: "object", output: "object", operation: "film-camera", description: "the Cinematographer role — camera values per shot, verbatim" }],
    ["film.grade", { schema: "factory.component/1", input: "object", output: "object", operation: "film-grade", description: "the Rendering role — grade/vignette per shot, verbatim" }],
    ["film.edit", { schema: "factory.component/1", input: "object", output: "object", operation: "film-edit", description: "the Editor role — the edit decision list, verbatim" }],
    ["crypto.sha256", { schema: "factory.component/1", input: "any", output: "string", operation: "sha256-hash", description: "hex digest of the input — the lattice's own primitive, in the inventory it serves" }],
    ["crypto.merkle.leaf", { schema: "factory.component/1", input: "string", output: "string", operation: "merkle-leaf", description: "RFC 6962 leaf hash — sha256(0x00 || entry). domain separation is the security" }],
    ["crypto.merkle.node", { schema: "factory.component/1", input: "object", output: "string", operation: "merkle-node", description: "RFC 6962 node hash — sha256(0x01 || left || right) over hex digests" }],
    ["crypto.merkle.build", { schema: "factory.component/1", input: "array", output: "object", operation: "merkle-build", description: "entries → {root, levels, leafCount} — odd leaves duplicate, the empty tree hashes empty" }],
    ["crypto.merkle.proof", { schema: "factory.component/1", input: "object", output: "array", operation: "merkle-proof", description: "{levels, index} → positional sibling proof — verification's evidence" }],
    ["crypto.merkle.verify", { schema: "factory.component/1", input: "object", output: "boolean", operation: "merkle-verify", description: "{entry, proof, root} → boolean. inclusion is arithmetic, never trust" }],
    ["crypto.crc32", { schema: "factory.component/1", input: "string", output: "number", operation: "crc32", description: "table-driven CRC32, polynomial 0xedb88320 — the zip checksum primitive, verbatim" }],
    ["serialize.zip", { schema: "factory.component/1", input: "array", output: "string", operation: "zip-build", description: "[{name, data}] → base64 PKZIP archive — byte-level STORE construction, verbatim from premierePortal" }],
    ["serialize.srt-to-webvtt", { schema: "factory.component/1", input: "string", output: "string", operation: "srt-to-webvtt", description: "SubRip → WebVTT — comma timecodes to periods, verbatim" }],
    ["serialize.html-escape", { schema: "factory.component/1", input: "string", output: "string", operation: "html-escape", description: "the five entities — injection never survives the portal surface" }],
    ["file.write-binary", { schema: "factory.component/1", input: "string", output: "object", operation: "write-binary", parameter: "output.bin", description: "base64 → bytes on disk — write-file's binary kin, identical confinement" }],
    ["file.write-production", { schema: "factory.component/1", input: "string", output: "object", operation: "write-file", parameter: "production.json", description: "write the production artifact to production.json inside the workspace — confined" }],
    ["crypto.ed25519-verify", { schema: "factory.component/1", input: "object", output: "boolean", operation: "ed25519-verify", description: "{message, signatureHex, publicKeyHex} → boolean — the receipt economy's verification half. signing stays at the floor: keys never enter evidence" }],
    ["serialize.timeline-export", { schema: "factory.component/1", input: "object", output: "object", operation: "timeline-export", description: "clips → OpenTimelineIO document + Final Cut Pro XML 1.10 spine — equivalence-proven byte-identical against agencyOs.js" }],
    ["serialize.xml-escape", { schema: "factory.component/1", input: "string", output: "string", operation: "xml-escape", description: "the five entities with &apos; — xml's apostrophe form" }],
    ["cinema.converging-compile", { schema: "factory.component/1", input: "object", output: "object", operation: "cinema-compile", description: "the Signal montage architecture — 15 shots, 120.0 seconds exact, locked screen direction, v2v continuation. verbatim mechanical extraction from cinemaSequencer.js" }],
    ["cinema.trailer-compile", { schema: "factory.component/1", input: "object", output: "object", operation: "trailer-compile", description: "the seedance 9-block sequence compiler — UE5 pipeline prompts, speaker-locked dialogue, diegetic audio doctrine. verbatim mechanical extraction from trailerArchitect.js" }],
    ["llm.model-fit", { schema: "factory.component/1", input: "object", output: "object", operation: "model-fit-evaluate", description: "host facts + task/license/region constraints → fit-scored local model candidates. the ODS recommender core, oracle-proven byte-identical against studioV91Engine.js — the machine facts arrive as input, the arithmetic never probes" }],
    ["rights.rewrite-prompt", { schema: "factory.component/1", input: "object", output: "object", operation: "rights-rewrite-prompt", description: "the IP-clearing rewriter — public-domain preserved, post-1912 substituted, unverified references flagged honestly. FIRMX-01 core, verbatim" }],
    ["rights.audit-clearance", { schema: "factory.component/1", input: "object", output: "object", operation: "rights-audit-clearance", description: "production facts → BLOCK/WARN/ALLOW with blockers and warnings — the compliance audit arithmetic, db-signing exogenous" }],
    ["cinema.craft-pack-compile", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-pack-compile", description: "the director craft spec — reference isolation, look grammar, continuity-vector handoff contracts. verbatim from directorCraftCompiler.js" }],
    ["craft.camera-move", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-camera-move", description: "46-move cinematography dictionary + one-move-per-shot linter — the camera grammar compiler" }],
    ["craft.multiangle-edit", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-multiangle-edit", description: "multi-angle edit planner — markers, adjustment layers, Premiere XML" }],
    ["craft.centisecond-sfx", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-centisecond-sfx", description: "centisecond V2V SFX-only sound design compiler" }],
    ["craft.acting-realism", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-acting-realism", description: "acting and realism 12-section scene compiler" }],
    ["craft.catalog", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-catalog", description: "the camera movement catalog itself — the data the grammar compiles from" }],
    ["blueprint.music-video", { schema: "factory.component/1", input: "object", output: "object", operation: "blueprint-music-video", description: "the music video blueprint — style presets, lyric parsing, performer casting. verbatim from musicVideoDirector.js" }],
    ["blueprint.cartoon-bible", { schema: "factory.component/1", input: "object", output: "object", operation: "blueprint-cartoon-bible", description: "the cartoon show bible — full episode compilation. verbatim from cartoonSkillBible.js" }],
    ["cache.audit-stability", { schema: "factory.component/1", input: "object", output: "object", operation: "cache-audit", description: "prefix cache stability analysis — volatile content, conflicts, budget. FIRMX-05 namesake, verbatim" }],
    ["cache.clean-rules", { schema: "factory.component/1", input: "object", output: "object", operation: "cache-clean", description: "the deterministic rules cleaner — volatility stripped, token reduction measured" }],
    ["cache.estimate-prefix", { schema: "factory.component/1", input: "object", output: "object", operation: "cache-estimate", description: "prefix metrics — the inference economics of the always-on surface" }],
    ["cache.token-doc-audit", { schema: "factory.component/1", input: "object", output: "object", operation: "token-doc-audit", description: "GEMINI-class doc doctor — contradiction pairs, volatility, cache-safety score. verbatim from tokenCacheDoctor.js" }],
    ["cache.turn-metrics", { schema: "factory.component/1", input: "object", output: "object", operation: "token-turn-metrics", description: "per-turn cache economics — what caching saves, arithmetically" }],
    ["forge.vinyl-svg", { schema: "factory.component/1", input: "object", output: "string", operation: "forge-vinyl-svg", description: "raster to closed contour vector paths — plotter-ready vinyl cutting geometry, zero pixel-rect cheating" }],
    ["forge.relief-stl", { schema: "factory.component/1", input: "object", output: "string", operation: "forge-relief-stl", description: "raster to ASCII STL heightfield — printable relief mesh geometry" }],
    ["ascii.render-grid", { schema: "factory.component/1", input: "object", output: "string", operation: "ascii-render-grid", description: "the 9-square storyboard visual — X for cut, n* for inserted" }],
    ["ascii.sha-chain", { schema: "factory.component/1", input: "object", output: "object", operation: "ascii-sha-chain", description: "the 9-link SHA-256 chain — every edit recomputes, tamper-evident" }],
    ["ascii.build-otio", { schema: "factory.component/1", input: "object", output: "object", operation: "ascii-build-otio", description: "OTIO compilation with chain metadata per clip" }],
    ["ascii.slot-edit", { schema: "factory.component/1", input: "object", output: "object", operation: "ascii-slot-edit", description: "cut/restore/insert state machine — media facts caller-supplied, io exogenous" }],
    ["ascii.detect-media", { schema: "factory.component/1", input: "string", output: "string", operation: "ascii-detect-media", description: "media type classification by extension" }],
    ["band.resolve-skill", { schema: "factory.component/1", input: "object", output: "object", operation: "band-resolve-skill", description: "role language to skill id — people know music, not mcp jargon" }],
    ["band.resolve-member", { schema: "factory.component/1", input: "object", output: "object", operation: "band-resolve-member", description: "alias resolution to band member — the producer fallback doctrine intact" }],
    ["band.roster", { schema: "factory.component/1", input: "object", output: "object", operation: "band-roster", description: "the roster itself — members, skills, aliases as data-as-truth" }],
    ["vector.trace-svg", { schema: "factory.component/1", input: "object", output: "object", operation: "vector-trace", description: "marching-squares + RDP vector tracing — raster to real scalable svg" }],
    ["vector.grid-placement", { schema: "factory.component/1", input: "object", output: "object", operation: "grid-placement", description: "1-9 layer grid placement arithmetic" }],
    ["vector.scrape-grid", { schema: "factory.component/1", input: "object", output: "string", operation: "scrape-ascii-grid", description: "the layer grid visual" }],
    ["vector.rdp-simplify", { schema: "factory.component/1", input: "object", output: "array", operation: "rdp-simplify", description: "Ramer-Douglas-Peucker polyline simplification" }],
    ["vector.alpha-composite", { schema: "factory.component/1", input: "object", output: "object", operation: "alpha-composite", description: "source-over alpha compositing arithmetic" }],
    ["audio.wav-encode", { schema: "factory.component/1", input: "object", output: "object", operation: "wav-encode", description: "canonical RIFF wav construction — byte-exact PCM-16 serialization" }],
    ["audio.wasm-dsp", { schema: "factory.component/1", input: "object", output: "object", operation: "wasm-dsp-bytes", description: "the generated stereo-splitting dsp module — programmatic wasm bytecode, instantiates in fact" }],
    ["showbiz.parse-dialogue", { schema: "factory.component/1", input: "object", output: "object", operation: "showbiz-parse-dialogue", description: "speaker/angle rotating beat parser — the showrunner's script algebra" }],
    ["showbiz.classify-discovery", { schema: "factory.component/1", input: "object", output: "object", operation: "showbiz-classify-discovery", description: "discovery classification — verbatim pain quotes, category arithmetic, c-level business development" }],
    ["membrane.scan-stego", { schema: "factory.component/1", input: "object", output: "object", operation: "membrane-scan-stego", description: "unicode steganography + injection scan — C013 reference, owned" }],
    ["membrane.normalize-pii", { schema: "factory.component/1", input: "object", output: "object", operation: "membrane-normalize-pii", description: "spoken-form pii normalization" }],
    ["membrane.stream-seal", { schema: "factory.component/1", input: "object", output: "object", operation: "membrane-stream-seal", description: "chunk stream sealing — strict unseal roundtrip verified — C012 reference, owned" }],
    ["membrane.scan-l0", { schema: "factory.component/1", input: "object", output: "object", operation: "membrane-scan-l0", description: "evasion-resistant L0 exploit scan — concat folding, log4j unrolling — C015 reference, owned" }],
    ["membrane.normalize-scan", { schema: "factory.component/1", input: "object", output: "string", operation: "membrane-normalize-scan", description: "the evasion-resistant normalization itself" }],
    ["vocab.apply", { schema: "factory.component/1", input: "object", output: "object", operation: "vocab-apply", description: "vocabulary enforcement — spoken-form terms rewritten, optional pii sealing" }],
    ["membrane.attack-battery", { schema: "factory.component/1", input: "object", output: "object", operation: "membrane-attack-battery", description: "the 15-attack adversarial hmac/prompt-extraction lab — C016 reference, owned" }],
    ["judge.epistemic", { schema: "factory.component/1", input: "object", output: "object", operation: "judge-epistemic", description: "the two-pass epistemic judge — verbatim quotes, invented-term detection, self-testing canary — the anti-lie reference, owned" }],
    ["feel.antiai-vocabulary", { schema: "factory.component/1", input: "object", output: "object", operation: "feel-antiai-vocabulary", description: "anti-plastic realism — freckles become melanin clustering, flawless skin becomes pores" }],
    ["feel.background-layer", { schema: "factory.component/1", input: "object", output: "object", operation: "feel-background-layer", description: "lived-in 3-layer environments — rumpled duvets, half-drunk glasses" }],
    ["feel.micro-pauses", { schema: "factory.component/1", input: "object", output: "object", operation: "feel-micro-pauses", description: "the rhythm of human thought — pause injection arithmetic" }],
    ["feel.chunk-script", { schema: "factory.component/1", input: "object", output: "object", operation: "feel-chunk-script", description: "tts chunk arithmetic — the 13-second cap enforced" }],
    ["lipsync.viseme-timeline", { schema: "factory.component/1", input: "object", output: "object", operation: "viseme-timeline", description: "mouth geometry keyframes — 7-shape visemes with co-articulation" }],
    ["hyperframes.generate", { schema: "factory.component/1", input: "object", output: "object", operation: "hyperframes-generate", description: "beats → frame-accurate composition html" }],
    ["hyperframes.validate", { schema: "factory.component/1", input: "object", output: "object", operation: "hyperframes-validate", description: "structural composition validation" }],
    ["hyperframes.repair", { schema: "factory.component/1", input: "object", output: "object", operation: "hyperframes-repair", description: "the 1x deterministic repair rule — validate, rebuild once, never loop" }],
    ["commercial.compile-ad", { schema: "factory.component/1", input: "object", output: "object", operation: "commercial-compile-ad", description: "the ad blueprint compiler — lookbook levers, sku sha-dedup, pattern-interrupt timelines" }],
    ["commercial.sanitize-style", { schema: "factory.component/1", input: "object", output: "object", operation: "commercial-sanitize-style", description: "leaked-subject sanitization — plastic terms detected and stripped" }],
    ["commercial.compile-realism", { schema: "factory.component/1", input: "object", output: "object", operation: "commercial-compile-realism", description: "the realism persona spec compiler — prompt tiers, anti-plastic negatives, locked voices" }],
    ["production.compile-timeline-prompt", { schema: "factory.component/1", input: "object", output: "object", operation: "compile-timeline-prompt", description: "gaze choreography + use cases compiled to timeline prompts" }],
    ["production.audit-parts", { schema: "factory.component/1", input: "object", output: "object", operation: "audit-parts-spec", description: "triangle-budget estimation + spec findings — manufacturing verification" }],
    ["production.scan-drift", { schema: "factory.component/1", input: "object", output: "object", operation: "scan-factual-drift", description: "ledger-vs-artifact term grounding — factual drift made visible" }],
    ["glyph.encode", { schema: "factory.component/1", input: "object", output: "object", operation: "glyph-encode", description: "variation-selector steganography — hidden payloads in visible glyphs" }],
    ["glyph.decode", { schema: "factory.component/1", input: "object", output: "object", operation: "glyph-decode", description: "the decoder — payload extraction, carrier separation" }],
    ["retention.script-check", { schema: "factory.component/1", input: "object", output: "object", operation: "retention-script-check", description: "the T1/T2/T3 attention laws — hook<=3s, second person, target length" }],
    ["retention.shot-plan", { schema: "factory.component/1", input: "object", output: "object", operation: "retention-shot-plan", description: "script → shot plan compilation" }],
    ["retention.verify-plan", { schema: "factory.component/1", input: "object", output: "object", operation: "retention-verify-plan", description: "shot plans verified against their scripts — compile+verify closed loop" }],
    ["dag.topo-sort", { schema: "factory.component/1", input: "object", output: "object", operation: "dag-topo-sort", description: "kahn topological sort with cycle detection — dependency order is arithmetic" }],
    ["voiceover.cadence-plan", { schema: "factory.component/1", input: "object", output: "object", operation: "voiceover-cadence-plan", description: "bounded word-timing cadence arithmetic" }],
    ["production.pixel-plan", { schema: "factory.component/1", input: "object", output: "object", operation: "compile-pixel-plan", description: "retro-pixel explainer plans — duration-quantized scenes, hud composition" }],
    ["production.blender-previz", { schema: "factory.component/1", input: "object", output: "object", operation: "compile-blender-previz", description: "bpy previz generation — lens clamps, frame arithmetic, shake bounds" }],
    ["production.creator-dna", { schema: "factory.component/1", input: "object", output: "object", operation: "format-creator-dna", description: "creator voice formatting — red lines never violated" }],
    ["production.episode-dialogue", { schema: "factory.component/1", input: "object", output: "object", operation: "parse-episode-dialogue", description: "cartoon episode dialogue parsing" }],
    ["membrane.ip-classify", { schema: "factory.component/1", input: "object", output: "object", operation: "ssrf-ip-classify", description: "ssrf defense in arithmetic — every tunneling evasion covered" }],
    ["membrane.ipv6-parse", { schema: "factory.component/1", input: "object", output: "object", operation: "ssrf-ipv6-parse", description: "ipv6 parsing with embedded v4 conversion" }],
    ["membrane.secret-compare", { schema: "factory.component/1", input: "object", output: "object", operation: "ssrf-secret-compare", description: "timing-safe secret comparison" }],
    ["audio.foley-synthesize", { schema: "factory.component/1", input: "object", output: "object", operation: "foley-synthesize", description: "the procedural foley synthesizer — deterministic sound, same seed same wave" }],
    ["craft.thumbnail-ass", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-thumbnail-ass", description: "ass document compilation — hero/pill typography" }],
    ["craft.fallback-titles", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-fallback-titles", description: "topic → title variants" }],
    ["craft.fallback-hooks", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-fallback-hooks", description: "script → hook titles" }],
    ["craft.clip-overlay", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-clip-overlay", description: "hook+caption → ass overlay compilation" }],
    ["craft.cinematic-html", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-cinematic-html", description: "the cinematic composition variant" }],
    ["craft.youtube-id", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-youtube-id", description: "url → video id extraction" }],
    ["craft.ass-time", { schema: "factory.component/1", input: "object", output: "object", operation: "craft-ass-time", description: "seconds → clock + ass centisecond formats" }],
    ["membrane.injection-scan", { schema: "factory.component/1", input: "object", output: "object", operation: "sentinel-injection-scan", description: "weighted injection scoring — hidden-unicode evasion caught" }],
    ["membrane.redact-secrets", { schema: "factory.component/1", input: "object", output: "object", operation: "sentinel-redact-secrets", description: "secret redaction — keys, tokens, private material" }],
    ["membrane.wrap-untrusted", { schema: "factory.component/1", input: "object", output: "object", operation: "sentinel-wrap-untrusted", description: "the quarantine wrapper — outside content is data, never instructions" }],
    ["membrane.screen-goal", { schema: "factory.component/1", input: "object", output: "object", operation: "sentinel-screen-goal", description: "destructive intent blocked at the gate" }],
    ["judge.jev-evaluate", { schema: "factory.component/1", input: "object", output: "object", operation: "sentinel-jev-evaluate", description: "jev receipt semantics verification" }],
    ["judge.wilson-lower", { schema: "factory.component/1", input: "object", output: "object", operation: "sentinel-wilson-lower", description: "wilson lower confidence bound arithmetic" }],
    ["induction.number-tokens", { schema: "factory.component/1", input: "object", output: "object", operation: "induction-number-tokens", description: "task → kind-tagged number tokens with role context" }],
    ["induction.induce", { schema: "factory.component/1", input: "object", output: "object", operation: "induction-induce", description: "examples → binding spec, no model at all" }],
    ["induction.apply-spec", { schema: "factory.component/1", input: "object", output: "object", operation: "induction-apply-spec", description: "spec + task → extracted input or refusal" }],
    ["induction.leave-one-out", { schema: "factory.component/1", input: "object", output: "object", operation: "induction-leave-one-out", description: "every example predicted by the others' spec" }],
    ["induction.compile-spec", { schema: "factory.component/1", input: "object", output: "object", operation: "induction-compile-spec", description: "spec → self-contained function bind(task) source" }],
    ["induction.novel-wording", { schema: "factory.component/1", input: "object", output: "object", operation: "induction-novel-wording", description: "wording never verified in a positive → not routed" }],
    ["membrane.stream-tail-hold", { schema: "factory.component/1", input: "object", output: "object", operation: "streamguard-tail-hold", description: "cross-token boundary defense — trailing chars that could be a split secret held back" }],
    ["membrane.stream-prefixes", { schema: "factory.component/1", input: "object", output: "object", operation: "streamguard-prefixes", description: "the known secret prefix table" }],
    ["membrane.detect", { schema: "factory.component/1", input: "object", output: "object", operation: "membrane-core-detect", description: "fifteen detector families — luhn-validated, overlap-resolved" }],
    ["membrane.seal-roundtrip", { schema: "factory.component/1", input: "object", output: "object", operation: "membrane-core-seal-roundtrip", description: "privacy sealing with placeholder roundtrip — the membrane note's arithmetic" }],
    ["team.cron-parse", { schema: "factory.component/1", input: "object", output: "object", operation: "team-cron-parse", description: "5-field cron algebra — lists, ranges, steps, sunday-7 normalization" }],
    ["team.cron-matches", { schema: "factory.component/1", input: "object", output: "object", operation: "team-cron-matches", description: "cron match verdict — the dom/dow or-semantics law exact" }],
    ["team.cron-describe", { schema: "factory.component/1", input: "object", output: "object", operation: "team-cron-describe", description: "cron expression → human schedule description" }],
    ["team.review-evaluate", { schema: "factory.component/1", input: "object", output: "object", operation: "review-evaluate", description: "the oversight decision core — irreversibles always gate, untrusted urls blocked, ask_first overrides allow_auto" }],
    ["team.review-verify-receipt", { schema: "factory.component/1", input: "object", output: "object", operation: "review-verify-receipt", description: "sva-ap/1 approval receipt verification — never signing" }],
    ["team.review-rule-matches", { schema: "factory.component/1", input: "object", output: "object", operation: "review-rule-matches", description: "plain-english policy rules × tool actions" }],
    ["team.canonicalize-url", { schema: "factory.component/1", input: "object", output: "object", operation: "review-canonicalize-url", description: "url canonicalization for provenance" }],
    ["team.split-question", { schema: "factory.component/1", input: "object", output: "object", operation: "orch-split-question", description: "the interactive question protocol — title plus 2-6 options or it never happened" }],
    ["team.extract-authorized-urls", { schema: "factory.component/1", input: "object", output: "object", operation: "orch-extract-authorized-urls", description: "operator url extraction with provenance canonicalization" }],
    ["team.tool-label", { schema: "factory.component/1", input: "object", output: "object", operation: "orch-tool-label", description: "tool invocations → human activity verbs" }],
    ["team.tool-definitions", { schema: "factory.component/1", input: "object", output: "object", operation: "orch-tool-definitions", description: "the team tool schemas as data-as-truth" }],
    ["team.html-to-text", { schema: "factory.component/1", input: "object", output: "object", operation: "orch-html-to-text", description: "html condensation for the team feed" }],
    ["chain.consensus", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-consensus", description: "jev weighted consensus — reject vetoes, empty panels fail closed" }],
    ["chain.dedup-ledger", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-dedup-ledger", description: "the never-drop warning lock — evidence merges, warnings never downgrade" }],
    ["chain.extract-keywords", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-extract-keywords", description: "memory recall keyword extraction with stop-word tables" }],
    ["chain.overlap-score", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-overlap-score", description: "recall overlap arithmetic" }],
    ["rea.detect-format", { schema: "factory.component/1", input: "object", output: "object", operation: "rea-detect-format", description: "magic-byte artifact detection — pe/elf/mach-o/wasm/zip/asar/sqlite/pdf/media" }],
    ["rea.parse-binary", { schema: "factory.component/1", input: "object", output: "object", operation: "rea-parse-binary", description: "binary metadata parsers — read-only static inspection as arithmetic" }],
    ["rea.extract-strings", { schema: "factory.component/1", input: "object", output: "object", operation: "rea-extract-strings", description: "printable strings with credential redaction inside the extraction" }],
    ["rea.shannon-entropy", { schema: "factory.component/1", input: "object", output: "object", operation: "rea-shannon-entropy", description: "shannon entropy arithmetic" }],
    ["rea.analyze-js", { schema: "factory.component/1", input: "object", output: "object", operation: "rea-analyze-js", description: "javascript application analysis — imports, exports, ipc, secrets scrubbed" }],
    ["rea.compare-artifacts", { schema: "factory.component/1", input: "object", output: "object", operation: "rea-compare-artifacts", description: "evidence-vs-evidence comparison — added/removed imports, ipc drift" }],
    ["rea.scrub-secrets", { schema: "factory.component/1", input: "object", output: "object", operation: "rea-scrub-secrets", description: "credential patterns never survive extraction" }],
    ["workspace.normalize-path", { schema: "factory.component/1", input: "object", output: "object", operation: "workspace-normalize-path", description: "the traversal defense law — device names, ads colons, trailing dots all refused" }],
    ["workspace.canonical-vault-key", { schema: "factory.component/1", input: "object", output: "object", operation: "workspace-canonical-vault-key", description: "vault key canonicalization" }],
    ["gauntlet.challenge", { schema: "factory.component/1", input: "object", output: "object", operation: "gauntlet-challenge", description: "sha256-seeded deterministic challenges — same seed, same challenge, any machine" }],
    ["gauntlet.detect-bluffer", { schema: "factory.component/1", input: "object", output: "object", operation: "gauntlet-detect-bluffer", description: "confident-empty outputs score 0.032 — the anti-bluffing defense" }],
    ["gauntlet.evaluate-brains", { schema: "factory.component/1", input: "object", output: "object", operation: "gauntlet-evaluate-brains", description: "8-brain phi-weighted consensus — 6/8 required" }],
    ["gauntlet.score-answer", { schema: "factory.component/1", input: "object", output: "object", operation: "gauntlet-score-answer", description: "the complete scoring pipeline with critique" }],
    ["gauntlet.seed-progression", { schema: "factory.component/1", input: "object", output: "object", operation: "gauntlet-seed-progression", description: "trial seed arithmetic — start + i*13" }],
    ["phi.constants", { schema: "factory.component/1", input: "object", output: "object", operation: "phi-constants", description: "the golden hierarchy — tiers, frequencies, seeds as data" }],
    ["phi.observer-synergy", { schema: "factory.component/1", input: "object", output: "object", operation: "phi-observer-synergy", description: "M_syn = 1 + 0.5 ln(N+1)" }],
    ["phi.trust-gate", { schema: "factory.component/1", input: "object", output: "object", operation: "phi-trust-gate", description: "below 0.618034 — never accept passive assertions" }],
    ["dream.nrem", { schema: "factory.component/1", input: "object", output: "object", operation: "dream-nrem", description: "nrem consolidation — decay 0.02, prune below 0.15" }],
    ["dream.rem", { schema: "factory.component/1", input: "object", output: "object", operation: "dream-rem", description: "rem replay — top-K anchors pair and bundle" }],
    ["dream.fusion", { schema: "factory.component/1", input: "object", output: "object", operation: "dream-fusion", description: "30-seed hypervector pathway fusion — 45% log, 50.5% fuse" }],
    ["dream.seed-vector", { schema: "factory.component/1", input: "object", output: "object", operation: "dream-seed-vector", description: "deterministic hypervector identity per symbol" }],
    ["production.preset-table", { schema: "factory.component/1", input: "object", output: "object", operation: "preset-table", description: "the craft tables — finish filters, style dna, campaigns, loudness, layouts" }],
    ["production.preset-lookup", { schema: "factory.component/1", input: "object", output: "object", operation: "preset-lookup", description: "single preset by id" }],
    ["production.compose-style", { schema: "factory.component/1", input: "object", output: "object", operation: "preset-compose-style", description: "style dna composition — the deterministic half of synthesis" }],
    ["forge.media-blueprint", { schema: "factory.component/1", input: "object", output: "object", operation: "forge-media-blueprint", description: "the 6-shot production blueprint — cold open to lockup, never-drop continuity" }],
    ["forge.code-pack", { schema: "factory.component/1", input: "object", output: "object", operation: "forge-code-pack", description: "contract-first code packs with idempotency armor" }],
    ["forge.slug-token", { schema: "factory.component/1", input: "object", output: "object", operation: "forge-slug-token", description: "deterministic slug arithmetic" }],
    ["think.apply-operators", { schema: "factory.component/1", input: "object", output: "object", operation: "think-apply-operators", description: "the regex operator algebra — invalid candidates never crash the table" }],
    ["think.evaluate-goal", { schema: "factory.component/1", input: "object", output: "object", operation: "think-evaluate-goal", description: "verification goal arithmetic" }],
    ["think.run-loop", { schema: "factory.component/1", input: "object", output: "object", operation: "think-run-loop", description: "the regression-gated self-repair loop — commit only at zero regression" }],
    ["think.defaults", { schema: "factory.component/1", input: "object", output: "object", operation: "think-defaults", description: "the default operator table and verified goal suite" }],
    ["chain.resolve-stage-slots", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-resolve-stage-slots", description: "slot resolution algebra — domain-exact, core-fallback, override-aware" }],
    ["chain.resolve-reviewers", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-resolve-reviewers", description: "jev reviewer panel — the fallback verifier trio when empty" }],
    ["chain.resolve-specialists", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-resolve-specialists", description: "specialist resolution with dedup" }],
    ["chain.mode-domain", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-mode-domain", description: "mode → skill domain arithmetic" }],
    ["chain.compile-stage", { schema: "factory.component/1", input: "object", output: "object", operation: "chain-compile-stage", description: "the deterministic fallback stage compiler — rigorous output with no model at all" }],
    ["serial.scrub-secrets", { schema: "factory.component/1", input: "object", output: "object", operation: "scrub-secrets", description: "recursive key-name redaction — backups never carry provider keys" }],
    ["serial.csv-escape", { schema: "factory.component/1", input: "object", output: "object", operation: "csv-escape", description: "rfc 4180 quoting law" }],
    ["serial.pkcs8-derive", { schema: "factory.component/1", input: "object", output: "object", operation: "pkcs8-derive", description: "ed25519 private key der reconstruction from raw seed — the asn.1 prefix arithmetic" }],
    ["seedance.compile", { schema: "factory.component/1", input: "object", output: "object", operation: "seedance-compile", description: "the 9-section multi-shot prompt grammar — ordering laws, audio laws, endpoint chaining enforced" }],
    ["seedance.validate", { schema: "factory.component/1", input: "object", output: "object", operation: "seedance-validate", description: "the temporal chain arithmetic — adjacent cuts share an endpoint or the sequence refuses" }],
    ["llm.extract-json", { schema: "factory.component/1", input: "object", output: "object", operation: "llm-extract-json", description: "the model-output extraction law — direct, fence-strip, brace-scan, honest throw" }],
    ["llm.resolve-provider", { schema: "factory.component/1", input: "object", output: "object", operation: "llm-resolve-provider", description: "provider precedence algebra — env arrives as input, never a process read" }],
    ["vision.sobel", { schema: "factory.component/1", input: "object", output: "object", operation: "vision-sobel", description: "the 3x3 sobel convolution over bt.601 luma — deterministic edge field" }],
    ["vision.palette", { schema: "factory.component/1", input: "object", output: "object", operation: "vision-palette", description: "border palette estimation with cluster-distance rejection" }],
    ["vision.alpha-mask", { schema: "factory.component/1", input: "object", output: "object", operation: "vision-alpha-mask", description: "flood-fill alpha mask — seed from borders, reject background, feather the edge" }],
    ["dub.srt", { schema: "factory.component/1", input: "object", output: "object", operation: "dub-srt", description: "srt cue assembly — 6 words per cue, 0.35s minimum, tail padding" }],
    ["dub.ass", { schema: "factory.component/1", input: "object", output: "object", operation: "dub-ass", description: "ass captions — dimension-derived typography, karaoke-safe sanitization" }],
    ["dub.srt-time", { schema: "factory.component/1", input: "object", output: "object", operation: "dub-srt-time", description: "centisecond srt time formatting — the comma decimal standard" }],
    ["studio.aspect", { schema: "factory.component/1", input: "object", output: "object", operation: "studio-aspect", description: "aspect geometry — output/sdxl/wan/ken-burns dimensions per ratio" }],
    ["studio.look", { schema: "factory.component/1", input: "object", output: "object", operation: "studio-look", description: "cinema look presets — checkpoint, palette, style suffix as data" }],
    ["studio.beats", { schema: "factory.component/1", input: "object", output: "object", operation: "studio-beats", description: "beat-splitting arithmetic — clamped 3-8, remainder-first distribution" }],
    ["studio.tables", { schema: "factory.component/1", input: "object", output: "object", operation: "studio-tables", description: "the studio table inventory — aspects, looks, transitions, grades, cartridges" }],
    ["studio.ebu-parse", { schema: "factory.component/1", input: "object", output: "object", operation: "studio-ebu-parse", description: "ebur128 summary parsing — loudness arithmetic from stderr text" }],
    ["studio.cartridge-compile", { schema: "factory.component/1", input: "object", output: "object", operation: "studio-cartridge-compile", description: "cartridge id → the deterministic production package: spec resolution, aspect geometry, look, bpm-locked beat grid, loudness/caption/language targets — composition over owned tables" }],
    ["reaction.ass", { schema: "factory.component/1", input: "object", output: "object", operation: "reaction-ass", description: "reaction captions — 3 words per cue, layout-selected styles, uppercase enforcement" }],
    ["reaction.layouts", { schema: "factory.component/1", input: "object", output: "object", operation: "reaction-layouts", description: "the split-screen layout inventory" }],
    ["pixel.chiptune", { schema: "factory.component/1", input: "object", output: "object", operation: "pixel-chiptune", description: "the nes chiptune synthesizer — pulse lead, triangle bass, lfsr percussion, byte-exact deterministic audio" }],
    ["pixel.anchor-filter", { schema: "factory.component/1", input: "object", output: "object", operation: "pixel-anchor-filter", description: "the 8-bit anchor filter compiler — quarter-resolution geometry, nearest-neighbor upscale" }],
    ["pixel.production-plan", { schema: "factory.component/1", input: "object", output: "object", operation: "pixel-production-plan", description: "the explainer plan compiler — verified facts and accuracy guardrails travel by construction" }],
    ["pixel.hud-ass", { schema: "factory.component/1", input: "object", output: "object", operation: "pixel-hud-ass", description: "retro hud captions — scan labels, reveal timing at 65% duration" }],
    ["pixel.tables", { schema: "factory.component/1", input: "object", output: "object", operation: "pixel-tables", description: "the curated explainer ideas and retro palette inventory" }],
    ["showcase.html", { schema: "factory.component/1", input: "object", output: "object", operation: "showcase-html", description: "the public showcase compiler — escape discipline on every interpolation, featured-video precedence cascade" }],
    ["codec.base64-encode", { schema: "factory.component/1", input: "string", output: "string", operation: "base64-encode", description: "utf8 → base64" }],
    ["codec.base64-decode", { schema: "factory.component/1", input: "string", output: "string", operation: "base64-decode", description: "base64 → utf8 — invalid input throws honestly" }],
    ["object.pluck", { schema: "factory.component/1", input: "object", output: "string", operation: "object-pluck", parameter: "markdown_script", description: "object + field → the field. the socket adapter. instances type precisely: this one plucks markdown_script, a string by the cinema contract — and the runtime output check enforces the promise honestly" }],
  ];
  let count = 0;
  for (const [name, manifest] of seeds) {
    if (!getComponent(name, "1.0.0")) {
      registerComponent(name, manifest);
      count++;
    }
  }
  return { seeded: count };
}

// ————————————————————————————————————————————————————————————————
// the canonical production recipes — the application's own jobs as
// execution-verified workflow seeds. extraction made the machinery
// owned; registration makes it composable; THESE make it a system:
// the factory can DO what the application did, end to end, with zero
// inference, because the recipes seed at boot exactly like the
// components they chain. execution-verified or absent — a recipe
// that cannot run is refused with the reason intact, never papered.
// ————————————————————————————————————————————————————————————————
const WORKFLOW_SEEDS: { name: string; chain: ChainStep[]; sampleInput: unknown }[] = [
  {
    // the app's core job: a production brief becomes a screened, scrubbed,
    // styled, blueprinted production package — security membrane to forge
    // in one deterministic execution
    // the chain LANDS the artifact: blueprint → serialized → written inside
    // the workspace, because outcome checks verify files, not narration —
    // the first seed version produced the object and honestly failed its own
    // check. the correction is the composition, exactly as designed
    name: "verified-production-line",
    chain: ["membrane.injection-scan", "serial.scrub-secrets", "forge.media-blueprint", "json.stringify", "file.write-output"],
    sampleInput: { text: "launch film for the sovereign factory", brief: "launch film for the sovereign factory", aspect: "16:9" },
  },
  {
    // the secure ingest job: untrusted content screened, quarantine-wrapped,
    // scrubbed — the membrane pipeline the app applied to every foreign input
    name: "secure-ingest-line",
    chain: ["membrane.injection-scan", "serial.scrub-secrets"],
    sampleInput: { text: "untrusted foreign content with api_key embedded", api_key: "probe" },
  },
  {
    // the cinema production job — the filmmakers pipeline end to end:
    // parse the script into beats, then the four roles compile each beat
    // (director, character, cinematographer, rendering), the edit assembles,
    // and the artifact LANDS — the same correction the production line
    // learned: checks verify files, not narration
    name: "film.production-line",
    chain: ["film.parse", "film.direct", "film.costume", "film.camera", "film.grade", "film.edit", "json.stringify", "file.write-production"],
    sampleInput: { script: "@Echo: We have four seconds to get airborne.\nA scarlet race car accelerates down the circuit.\nA dragon sweeps over the valley at sunrise." },
  },
  {
    // the 8-bit explainer line — the pixel explainer product as a composition:
    // the plan compiles with its guardrails, the hud captions assemble, the
    // chiptune synthesizes — the chain terminates in the complete production
    // package: plan + captions + audio, one deterministic artifact
    name: "pixel.explainer-line",
    chain: ["pixel.production-plan", "pixel.hud-ass", "pixel.chiptune", "json.stringify", "file.write-output"],
    sampleInput: { durationSec: 6, aspect: "9:16" },
  },
  {
    // the dubbing caption line — timings become distribution-ready captions
    // in both formats: the assembly arithmetic, centisecond-exact
    name: "dub.caption-line",
    chain: ["dub.ass", "json.stringify", "file.write-output"],
    sampleInput: { timings: [{ word: "hello", start: 0, end: 0.5 }], durationSec: 4, width: 1920, height: 1080 },
  },
  {
    // the reaction caption line — the split-screen product's caption stage
    name: "reaction.caption-line",
    chain: ["reaction.ass", "json.stringify", "file.write-output"],
    sampleInput: { title: "the reaction", timings: [{ word: "wow", start: 0, end: 0.5 }], durationSec: 4, layoutId: "wireframe-tutorial" },
  },
  {
    // the cartridge production line — a cartridge id becomes the complete
    // deterministic production package: spec, geometry, look, the bpm-locked
    // beat grid, loudness and caption targets. the feel layer compiled
    name: "cartridge.production-line",
    chain: ["studio.cartridge-compile", "json.stringify", "file.write-output"],
    sampleInput: { cartridgeId: "neon-noir-trailer", durationSec: 30 },
  },
  {
    // the cartoon production line — the app's flagship product: a show title
    // becomes the complete production bible: style locks, broadcast finish,
    // character/world/prop grammar. the compiler is oracle-proven verbatim
    name: "cartoon.production-line",
    chain: ["blueprint.cartoon-bible", "json.stringify", "file.write-production"],
    sampleInput: { show_title: "Cold Storage" },
  },
  {
    // the converging cinema line — the Signal montage: fifteen shots, exactly
    // 120.0 seconds, locked screen direction, v2v continuation. the two-
    // generation meeting architecture as a deterministic compilation
    name: "cinema.converging-line",
    chain: ["cinema.converging-compile", "json.stringify", "file.write-production"],
    sampleInput: {},
  },
  {
    // the trailer production line — the seedance 9-block doctrine compiled:
    // UE5 pipeline prompts, speaker-locked dialogue, diegetic audio isolation
    name: "trailer.production-line",
    chain: ["cinema.trailer-compile", "json.stringify", "file.write-production"],
    sampleInput: {},
  },
  {
    // the music video line — style presets meet lyric structure: verses and
    // choruses become the performance casting blueprint
    name: "musicvideo.production-line",
    chain: ["blueprint.music-video", "json.stringify", "file.write-production"],
    sampleInput: { lyrics_text: "[Verse]\nthe city holds its breath at dawn\n[Chorus]\nwe are the signal" },
  },
  {
    // the oversight memory job: content screened, then the regression-gated
    // loop evaluates whether the operator table holds — memory that cannot
    // regress, chained to the membrane that feeds it
    name: "oversight-memory-line",
    chain: ["serial.scrub-secrets", "think.run-loop"],
    sampleInput: { nested: { token: "scrub-me" }, keep: "yes" },
  },
];

export function seedWorkflows(): { seeded: number; refused: { name: string; reason: string }[] } {
  let count = 0;
  const refused: { name: string; reason: string }[] = [];
  // registration proofs execute — and execution of a file-landing chain needs
  // a confined root. the proof workspace is the floor's own scratch inside the
  // agent home: the composition is validated honestly, the proof artifact lands
  // in confinement, and runtime runs still confine to the caller's workspace
  const proofWorkspace = join(process.env.A0_AGENT_HOME || join(homedir(), ".agent"), "factory-workspaces", "seed-proofs");
  mkdirSync(proofWorkspace, { recursive: true });
  for (const seed of WORKFLOW_SEEDS) {
    // supersede semantics: the recipe IS its chain. a seed whose chain
    // differs from what persists is not the same recipe wearing a name —
    // it is the corrected truth, and the correction must land. immutability
    // governs components; recipes are composition, and composition
    // supersedes exactly the way versions do
    const existing = getWorkflow(seed.name);
    if (existing) {
      const existingChain = JSON.stringify((existing.chain || []).map((st: any) => (typeof st === "string" ? st : st.use)));
      const seedChain = JSON.stringify(seed.chain.map((st: any) => (typeof st === "string" ? st : st.use)));
      if (existingChain === seedChain) continue;
      // append-only holds: the corrected recipe INSERTS as a newer version —
      // getWorkflow resolves latest-first, so the correction wins without
      // anything ever being deleted. history keeps the mistake; the present
      // serves the correction
      // 
    }
    try {
      registerWorkflow({ name: seed.name, chain: seed.chain, sampleInput: seed.sampleInput, createdBy: "system-seed", workspace: proofWorkspace });
      count++;
    } catch (e) {
      refused.push({ name: seed.name, reason: String((e as Error).message).slice(0, 140) });
    }
  }
  return { seeded: count, refused };
}



// ———————————————————————————— the floor connection ————————————————————————————
// a task whose work is a component chain executes DETERMINISTICALLY — no model,
// no inference cost, no improvisation. but the law does not bend: the chain's
// output is not the verification. the floor's outcome checks verify, exactly
// as they verify a model's work. done means checked, whoever — whatever — did it.

import { getTask, claimTask, attachEvidence, submitReview, runCheck, evaluateVerification, promoteIfReady } from "./factory.ts";

export interface WorkflowTaskResult {
  taskId: string;
  verdict: string;
  reason: string;
  outputType: string;
  outputHash: string;
  deterministic: true;
}

export function runWorkflowTask(taskId: string, workflowIdOrName: string, input: unknown, workspace: string, workerId: string): WorkflowTaskResult {
  const task = getTask(taskId);
  if (!task) throw Error("no such task");
  promoteIfReady(taskId);
  // claimTask throws honestly when the state machine refuses — wrong state,
  // foreign lease. no boolean to misread here
  claimTask(taskId, workerId);
  // the work: deterministic execution, traced, confined. a chain that throws
  // NEVER strands its claim — who claims, releases. the failure still
  // propagates: hygiene is not forgiveness, and the caller (the runner)
  // owns the failure record
  let execution;
  try {
    execution = runWorkflow(workflowIdOrName, input, workerId, workspace);
  } catch (error) {
    db().prepare("UPDATE agent_claims SET released_at = datetime('now'), release_reason = 'chain_crashed' WHERE task_id = ? AND released_at IS NULL").run(taskId);
    throw error;
  }
  const outputHash = createHash("sha256").update(JSON.stringify(execution.output ?? null)).digest("hex");
  // evidence is SYSTEM-WITNESSED: the floor itself records what the chain
  // produced — output type, hash, full trace. the worker cannot self-report
  // any of this; it never touches the evidence record
  // check_output is the lawful kind: system-generated execution output.
  // the floor's CHECK constraint enumerating kinds is integrity working as
  // designed — evidence types are a closed vocabulary, like everything else
  const evidence = attachEvidence(taskId, {
    kind: "check_output",
    label: `workflow ${workflowIdOrName} executed deterministically`,
    text: JSON.stringify({ outputType: execution.outputType, outputHash, trace: execution.trace, output: typeof execution.output === "string" ? execution.output.slice(0, 2000) : execution.output }),
    capturedBy: "floor",
  });
  submitReview(taskId, workerId, `deterministic chain execution — evidence ${evidence.id}`);
  // the outcome checks run exactly as they do for model work
  const checks = db().prepare("SELECT id FROM outcome_checks WHERE task_id = ? AND approved = 1").all(taskId) as { id: string }[];
  for (const c of checks) runCheck(c.id, workspace);
  const verdict = evaluateVerification(taskId);
  return { taskId, verdict: verdict.verdict, reason: verdict.reason, outputType: execution.outputType, outputHash, deterministic: true };
}
