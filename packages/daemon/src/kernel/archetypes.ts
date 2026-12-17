// archetypes.ts — the component system at the company level. the user's
// master index, honestly instantiated: every component an immutable data
// record with deterministic tool bindings; every company a roster of
// components; composition is wiring, never duplication.
//
// the doctrine, from the master index itself: "we create full digital
// companies: IP firms, science departments, and research labs." the
// archetype is the C-level instantiation pattern — bare metal to C-level
// means the SAME component model at every altitude: capabilities compose
// employees, employees compose departments, departments compose companies.
//
// the laws:
//
// 1. THE ALIGNMENT NEVER LIES — a canonical component maps to kernel
//    machinery that exists, or to bridged tools the fleet verifiably
//    answers, or it is absent. absence is marked, never papered. the
//    master index is a reference document; this file is the truth of
//    THIS factory
// 2. COMPOSITION WIRES, NEVER DUPLICATES — kernel-aligned components
//    contribute their EXISTING capabilities. bridged components register
//    thin bindings to foreign power. nothing reimplements what exists
// 3. COMPOSING AN ARCHETYPE IS THE PERSON'S — a company is the largest
//    capability grant there is. the person founds; nothing else can
// 4. IDEMPOTENT FOUNDING — the same archetype composed twice is the same
//    company once. entities and divisions merge by name, exactly as the
//    seed's resurrection
// 5. GAPS ARE THE HONEST REPORT — a department missing half its components
//    says so. a company at 60% composition is a 60% company, truthfully,
//    never a rounded-up story

import { factoryDb } from "./factory.ts";
import { registerCapability, getCapability, ensureCapabilitySchema } from "./capabilities.ts";
import { composeEntity, getEntity } from "./entities.ts";
import { createDivision } from "./executive.ts";

function db() {
  return factoryDb();
}

// ———————————————————————————— the canonical alignment ————————————————————————————
// kernel-aligned: the component EXISTS as machinery here, mapped not rebuilt
const KERNEL_ALIGNED: Record<string, { capId: string; note: string }> = {
  C010: { capId: "cap.truth-ledger", note: "append-only ledger, trigger-enforced — hash-chaining honestly absent" },
  C011: { capId: "cap.redaction", note: "kernel redaction, typed placeholders" },
  C017: { capId: "cap.path-jail", note: "symlink-safe realpath jail" },
  C019: { capId: "cap.vault", note: "encrypted secret references, never values" },
  C023: { capId: "cap.crystal", note: "the crystal economy — execution-verified, deeper than the reference binder" },
  C039: { capId: "cap.routines", note: "kernel cron — the pacemaker's schedule" },
  C097: { capId: "cap.floor", note: "acceptance criteria are the floor itself — verification decides, not narration" },
  C005: { capId: "cap.truth-ledger", note: "hash-chained sealing over the append-only ledger — permanence arrives on a cadence, verified never trusted" },
  // ——— closed by the extraction arc 2026-12-17: these were bridge-bound or
  // absent; the deterministic cores are now lattice-native, equivalence-proven ———
  C002: { capId: "cap.merkle", note: "RFC 6962 merkle — extracted from intelligenceLoopEngine, equivalence-proven 282 checks: crypto.merkle-tree/proof/verify" },
  C021: { capId: "cap.cache-doctor", note: "lattice-native now: cache.audit-stability + cache.clean-rules — FIRMX-05's namesake, equivalence-proven" },
  C026: { capId: "cap.token-doctor", note: "lattice-native now: cache.token-doc-audit contradiction detection — equivalence-proven" },
  C051: { capId: "cap.craft-pack", note: "lattice-native now: cinema.craft-pack-compile — continuity compilation, equivalence-proven" },
  C052: { capId: "cap.camera-move", note: "lattice-native now: craft.camera-move — the 46-move dictionary + one-move linter, whole-file equivalence" },
  C053: { capId: "cap.multiangle", note: "lattice-native now: craft.multiangle-edit — markers + Premiere XML, whole-file equivalence" },
  C054: { capId: "cap.converging-cinema", note: "lattice-native now: cinema.converging-compile — the Signal architecture, equivalence-proven" },
  C055: { capId: "cap.cartoon-bible", note: "lattice-native now: blueprint.cartoon-bible — original file as reference, equivalence-proven" },
  C056: { capId: "cap.acting-realism", note: "lattice-native now: craft.acting-realism — whole-file equivalence" },
  C057: { capId: "cap.otio", note: "lattice-native now: media.timeline-export — OTIO+FCPXML byte-identical equivalence" },
  C003: { capId: "cap.ed25519-verify", note: "verification half lattice-native: crypto.ed25519-verify — signing deliberately never a component (keys in evidence would leak)" },
  // ——— closed by the organizational-layer arc 2026-12-18: the policy brain
  // and the orchestrator cores are owned, equivalence-proven, rostered ———
  C020: { capId: "cap.oversight-engine", note: "lattice-native now: review.* — the auto-review policy engine extracted verbatim from team/review.js, equivalence-proven through the mock-db harness. irreversibles always gate; untrusted urls never auto-approve" },
  C100: { capId: "cap.team-orchestration", note: "lattice-native now: team.* + chain.* — the question protocol, 16 tool schemas, slot resolution byte-identical across 30 executions, the deterministic fallback stage compiler. the llm-driven runtime stays runtime-side by honest classification" },
};

// bridge-bound: the component exists as foreign power in the user's fleet,
// wired as thin capability bindings — each provides exactly the tools the
// component binds, per the master index's deterministic tool bindings
const BRIDGE_BOUND: {
  cnum: string;
  capId: string;
  name: string;
  domain: string;
  traits: string[];
  provides: string[];
  description: string;
}[] = [
  { cnum: "C012", capId: "cap.c012-stream-seal", name: "StreamSealGuard", domain: "security", traits: ["safety", "privacy", "connectivity"], provides: ["mcp__sva__sva_seal_stream"], description: "chunk stream sealer — foreign power, tier-governed" },
  { cnum: "C013", capId: "cap.c013-stego-shield", name: "UnicodeStegoShield", domain: "security", traits: ["safety", "truth"], provides: ["mcp__sva__sva_scan_unicode_stego"], description: "unicode steganography scan" },
  { cnum: "C014", capId: "cap.c014-voice-shield", name: "VoiceTranscriptShield", domain: "security", traits: ["safety", "privacy"], provides: ["mcp__sva__sva_voice_shield"], description: "whisper transcript sanitizer" },
  { cnum: "C015", capId: "cap.c015-l0-filter", name: "L0ExploitFilter", domain: "security", traits: ["safety", "execution"], provides: ["mcp__sva__sva_scan_l0_exploits"], description: "L0 exploit scan" },
  { cnum: "C016", capId: "cap.c016-adversarial-probe", name: "AdversarialVectorProbe", domain: "security", traits: ["safety", "reasoning"], provides: ["mcp__sva__sva_run_14_attacks"], description: "the 14-attack battery" },
  { cnum: "C020", capId: "cap.c020-auto-review", name: "AutoReviewPolicy", domain: "security", traits: ["safety", "governance"], provides: ["mcp__sva__fraymus_evaluate_auto_review"], description: "auto-review policy evaluation" },
  { cnum: "C022", capId: "cap.c022-epistemic-judge", name: "EpistemicJudge", domain: "cognition", traits: ["truth", "reasoning"], provides: ["mcp__sva__sva_epistemic_judge"], description: "the anti-lie judge — claims carry evidence or carry doubt" },
  { cnum: "C021", capId: "cap.c021-prompt-cache", name: "PromptPrefixCache", domain: "cognition", traits: ["efficiency", "reasoning"], provides: ["mcp__sva__fraymus_audit_prompt_cache_doctor"], description: "prompt cache audit" },
  { cnum: "C024", capId: "cap.c024-task-dag", name: "TaskDagScheduler", domain: "cognition", traits: ["execution", "connectivity"], provides: ["mcp__sva__fraymus_compile_task_dag"], description: "task DAG compilation" },
  { cnum: "C025", capId: "cap.c025-model-tier", name: "ModelTierSelector", domain: "cognition", traits: ["efficiency"], provides: ["mcp__sva__fraymus_recommend_model_fit"], description: "model fit recommendation" },
  { cnum: "C026", capId: "cap.c026-rules-auditor", name: "RulesBudgetAuditor", domain: "cognition", traits: ["efficiency", "reasoning"], provides: ["mcp__sva__fraymus_audit_gemini_md"], description: "rules-file budget audit" },
  { cnum: "C027", capId: "cap.c027-domain-vocab", name: "DomainVocabulary", domain: "cognition", traits: ["truth", "safety"], provides: ["mcp__sva__fraymus_apply_custom_vocab"], description: "domain vocabulary enforcement" },
  { cnum: "C034", capId: "cap.c034-p2p-router", name: "P2PMessageRouter", domain: "protocol", traits: ["connectivity", "execution"], provides: ["mcp__sva__fraymus_ask_team_agent"], description: "team agent messaging, DFS-guarded" },
  { cnum: "C051", capId: "cap.c051-director-craft", name: "DirectorCraftCompiler", domain: "media", traits: ["media", "reasoning"], provides: ["mcp__sva__fraymus_compile_director_craft"], description: "director craft compilation" },
  { cnum: "C052", capId: "cap.c052-camera-move", name: "CameraMoveTrajectory", domain: "media", traits: ["media", "spatial"], provides: ["mcp__sva__fraymus_build_camera_move_prompt"], description: "camera move prompting" },
  { cnum: "C053", capId: "cap.c053-multiangle", name: "MultiAngleEditPlan", domain: "media", traits: ["media", "truth"], provides: ["mcp__sva__fraymus_plan_multi_angle_edit"], description: "multi-angle edit planning" },
  { cnum: "C054", capId: "cap.c054-converging-cinema", name: "ConvergingCinemaMontage", domain: "media", traits: ["media", "reasoning"], provides: ["mcp__sva__fraymus_compile_converging_cinema_script"], description: "converging cinema scripts — the 120-second two-generation form" },
  { cnum: "C055", capId: "cap.c055-cartoon-bible", name: "CartoonShowBible", domain: "media", traits: ["media", "truth"], provides: ["mcp__sva__fraymus_compile_cartoon_show_bible"], description: "cartoon show bible compilation" },
  { cnum: "C056", capId: "cap.c056-acting-realism", name: "ActingRealismScene", domain: "media", traits: ["media", "reasoning"], provides: ["mcp__sva__fraymus_compile_acting_realism_scene"], description: "acting realism scenes" },
  { cnum: "C057", capId: "cap.c057-otio", name: "OpenTimelineIoTrack", domain: "media", traits: ["media", "tracking"], provides: ["mcp__sva__fraymus_export_otio"], description: "OTIO timeline export" },
  { cnum: "C058", capId: "cap.c058-bg-mask", name: "ImageBackgroundMask", domain: "media", traits: ["media", "perception"], provides: ["mcp__sva__fraymus_extract_image_background"], description: "image background extraction" },
  { cnum: "C060", capId: "cap.c060-ascii-video", name: "AsciiVideoSlot", domain: "media", traits: ["media", "efficiency"], provides: ["mcp__fray-ascii__ascii_eval_video", "mcp__fray-ascii__ascii_edit_slot", "mcp__fray-ascii__ascii_stitch_board", "mcp__fray-ascii__ascii_list_library", "mcp__fray-ascii__ascii_verify_chain"], description: "terminal ascii video — the luminance matrix slot" },
  { cnum: "C061", capId: "cap.c061-audio-loop", name: "AudioLoopBuffer", domain: "audio", traits: ["audio", "execution"], provides: ["mcp__fray-tape__fray_tape_record_loop"], description: "circular loop recording" },
  { cnum: "C062", capId: "cap.c062-stereo-matrix", name: "StereoMatrixSplitter", domain: "audio", traits: ["audio", "physics"], provides: ["mcp__fray-tape__fray_tape_split_stereo"], description: "mid/side stereo matrix" },
  { cnum: "C064", capId: "cap.c064-device-capture", name: "DeviceCapturePort", domain: "audio", traits: ["audio", "connectivity"], provides: ["mcp__fray-tape__fray_tape_list_devices"], description: "capture device enumeration" },
  { cnum: "C070", capId: "cap.c070-beat-clock", name: "BeatClockSync", domain: "audio", traits: ["audio", "tracking"], provides: ["mcp__fray-band__band_meet_members", "mcp__fray-band__band_assign_role", "mcp__fray-band__band_tell_member", "mcp__fray-band__band_run_jam"], description: "the jam pulse — collaborative session orchestration" },
  { cnum: "C071", capId: "cap.c071-byte-entropy", name: "ByteEntropyProfile", domain: "rea", traits: ["reverse_engineering", "truth"], provides: ["mcp__sva__fraymus_rea_byte_entropy"], description: "byte entropy profiling" },
  { cnum: "C072", capId: "cap.c072-header-inspector", name: "BinaryHeaderInspector", domain: "rea", traits: ["reverse_engineering", "safety"], provides: ["mcp__sva__fraymus_rea_inspect_artifact"], description: "artifact header inspection" },
  { cnum: "C073", capId: "cap.c073-js-ast", name: "JavaScriptAstScanner", domain: "rea", traits: ["reverse_engineering", "safety"], provides: ["mcp__sva__fraymus_rea_analyze_javascript"], description: "javascript AST analysis" },
  { cnum: "C091", capId: "cap.c091-client-intake", name: "ClientDiscoveryBrief", domain: "agency", traits: ["agency", "reasoning"], provides: ["mcp__sva__fraymus_intake_lead"], description: "client lead intake" },
  { cnum: "C092", capId: "cap.c092-quote-calc", name: "AgencyQuoteCalculator", domain: "agency", traits: ["agency", "truth"], provides: ["mcp__sva__fraymus_generate_quote"], description: "quote generation" },
  { cnum: "C093", capId: "cap.c093-premiere-portal", name: "PremiereReviewPortal", domain: "agency", traits: ["agency", "connectivity"], provides: ["mcp__sva__fraymus_list_premieres", "mcp__sva__fraymus_verify_premiere"], description: "premiere review portal" },
  { cnum: "C094", capId: "cap.c094-revision-triage", name: "TimelineRevisionTriage", domain: "agency", traits: ["agency", "truth"], provides: ["mcp__sva__fraymus_triage_revision"], description: "revision triage" },
  { cnum: "C095", capId: "cap.c095-rights-clearance", name: "RightsClearanceAudit", domain: "agency", traits: ["agency", "safety"], provides: ["mcp__sva__fraymus_check_rights_clearance"], description: "rights clearance audit" },
  { cnum: "C096", capId: "cap.c096-brand-safe", name: "BrandSafePromptRewriter", domain: "agency", traits: ["agency", "safety"], provides: ["mcp__sva__fraymus_rewrite_rights_safe_prompt"], description: "rights-safe prompt rewriting" },
  { cnum: "C098", capId: "cap.c098-telemetry-sanitizer", name: "TelemetrySanitizer", domain: "agency", traits: ["agency", "safety"], provides: ["mcp__sva__fraymus_build_redacted_error_report"], description: "redacted error reporting" },
  { cnum: "C100", capId: "cap.c100-team-orchestrator", name: "AutonomousTeamOrchestrator", domain: "agency", traits: ["agency", "execution", "connectivity"], provides: ["mcp__sva__fraymus_run_logic_chain", "mcp__sva__fraymus_list_agents", "mcp__sva__fraymus_health_summary"], description: "the logic-chain engine — team orchestration" },
  { cnum: "C001", capId: "cap.c001-ed25519-identity", name: "Ed25519Identity", domain: "crypto", traits: ["truth", "tracking", "connectivity"], provides: ["mcp__sva-gate__sva_mint_receipt"], description: "receipt minting — cryptographic identity for work product" },
  { cnum: "C003", capId: "cap.c003-receipt-proof", name: "ReceiptProof", domain: "crypto", traits: ["truth", "tracking"], provides: ["mcp__sva-gate__sva_verify_receipt"], description: "offline receipt verification — proof that does not phone home" },
  { cnum: "C004", capId: "cap.c004-opeg-gate", name: "OpegGate", domain: "crypto", traits: ["truth", "safety"], provides: ["mcp__sva-gate__sva_opeg_check"], description: "the S0-S4 gate — commitment envelopes" },
];

// honestly absent: canonical components with no machinery here yet. marked,
// never papered — the master index is the map, absence is the territory's truth
const ABSENT: Record<string, string> = {
  C008: "SignerQuorum — no threshold signature machinery",
  C036: "SkillVotingQuorum — skills are crystallized, not yet voted",
  C030: "ReflectionLedger — outcome checks exist in embryo; the full pre/post ledger is absent",
};

// the resolution: component number → capability id, whatever the binding kind
export function resolveComponent(cnum: string): { capId: string | null; kind: "kernel" | "bridge" | "absent"; note: string } {
  if (KERNEL_ALIGNED[cnum]) return { capId: KERNEL_ALIGNED[cnum].capId, kind: "kernel", note: KERNEL_ALIGNED[cnum].note };
  const bridged = BRIDGE_BOUND.find((b) => b.cnum === cnum);
  if (bridged) return { capId: bridged.capId, kind: "bridge", note: bridged.description };
  if (ABSENT[cnum]) return { capId: null, kind: "absent", note: ABSENT[cnum] };
  return { capId: null, kind: "absent", note: `${cnum} is outside the factory alignment — domain components (physics, iOS) are not the factory's machinery` };
}

// seed the bridge-bound capabilities — idempotent, exactly as the kernel seeds.
// a component whose server is unregistered REFUSES at the law gate and is
// reported, never forced — the fleet's wiring is the person's gesture
export function seedComponentCapabilities(): { seeded: number; refused: { cnum: string; reason: string }[] } {
  ensureCapabilitySchema();
  let seeded = 0;
  const refused: { cnum: string; reason: string }[] = [];
  for (const comp of BRIDGE_BOUND) {
    if (getCapability(comp.capId)) continue;
    try {
      registerCapability({
        id: comp.capId,
        name: comp.name,
        domain: comp.domain,
        traits: comp.traits,
        provides: comp.provides,
        binds: `canonical:${comp.cnum}`,
        description: comp.description,
      });
      seeded++;
    } catch (e: any) {
      refused.push({ cnum: comp.cnum, reason: String(e.message || e) });
    }
  }
  return { seeded, refused };
}

// ———————————————————————————— the five archetypes ————————————————————————————

export interface Archetype {
  id: string;
  name: string;
  mission: string;
  departments: { name: string; components: string[] }[];
}

export const ARCHETYPES: Archetype[] = [
  {
    id: "FIRMX-01",
    name: "Sovereign IP & Patent Foundry",
    mission: "legal-tech agency auditing code ASTs, verifying rights clearances, and minting signed patent disclosures",
    departments: [
      { name: "Legal Discovery", components: ["C022", "C027", "C091"] },
      { name: "Rights & IP Clearance", components: ["C095", "C096", "C073"] },
      { name: "Verification & Notarization", components: ["C001", "C002", "C003", "C097"] },
    ],
  },
  {
    id: "FIRMX-02",
    name: "Deep Science & Vulnerability Laboratory",
    mission: "air-gapped firmware and binary reverse engineering laboratory diagnosing zero-days, byte entropy, and memory corruption",
    departments: [
      { name: "Static Binary Analysis", components: ["C071", "C072", "C073"] },
      { name: "Decompilation & AST", components: ["C073", "C024"] },
      { name: "Exploit Defense & Gate", components: ["C001", "C004", "C015", "C017"] },
    ],
  },
  {
    id: "FIRMX-04",
    name: "Converging Cinema & Autonomous VFX Studio",
    mission: "film production company orchestrating converging narratives, OTIO pipelines, centisecond audio, and client portals",
    departments: [
      { name: "Direction & Screenwriting", components: ["C051", "C054", "C056", "C055"] },
      { name: "Camera & Multi-Angle Edit", components: ["C052", "C053", "C057"] },
      { name: "Sound Design & Portals", components: ["C061", "C062", "C093", "C094"] },
    ],
  },
  {
    id: "FIRMX-05",
    name: "Autonomous Software Factory & Skill Swarm",
    mission: "self-healing agent swarm crystallizing verified skills, auditing prompt caches, and compiling zero-inference extractors",
    departments: [
      { name: "Skill Induction & Voting", components: ["C023", "C036", "C020"] },
      { name: "Prompt & Cache Doctor", components: ["C021", "C026", "C025"] },
      { name: "Swarm Orchestrator & Mesh", components: ["C100", "C034", "C004", "C008"] },
    ],
  },
  {
    id: "FIRMX-03",
    name: "Edge Enclave Mobile Intelligence Group",
    mission: "on-device sovereign agent network — honestly out of the factory's reach: iOS enclave components are domain machinery, marked absent",
    departments: [
      { name: "Secure Enclave Crypto", components: ["C001", "C009"] },
      { name: "Acoustic Shield & STT", components: ["C011", "C012", "C014"] },
      { name: "Edge Mesh & Intents", components: ["C088", "C090"] },
    ],
  },
];

export function getArchetype(id: string): Archetype | null {
  return ARCHETYPES.find((a) => a.id === id) || null;
}

// ———————————————————————————— the founding ————————————————————————————

export interface FoundingReport {
  ok: boolean;
  reason: string;
  archetype?: string;
  divisions: { name: string; entity: string | null; componentsWired: string[]; gaps: { cnum: string; note: string }[] }[];
  compositionPercent: number;
  alreadyFounded?: boolean;
}

export function foundArchetype(archetypeId: string, actor: string): FoundingReport {
  const empty = (reason: string): FoundingReport => ({ ok: false, reason, divisions: [], compositionPercent: 0 });
  if (actor !== "person") return empty("only the person founds a company — it is the largest capability grant there is");
  const archetype = getArchetype(archetypeId);
  if (!archetype) return empty(`unknown archetype '${archetypeId}' — the five are: ${ARCHETYPES.map((a) => a.id).join(", ")}`);

  // the wiring pass first: component capabilities seed where their servers
  // stand. refusals are the honest report of unwired power
  const seeding = seedComponentCapabilities();

  const divisions: FoundingReport["divisions"] = [];
  let wired = 0;
  let total = 0;
  let allExisting = true;

  for (const dept of archetype.departments) {
    const divisionName = `${archetype.id} ${dept.name}`;
    const entityName = `${archetype.id.toLowerCase()}-${dept.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")}`;
    const roster: string[] = [];
    const gaps: { cnum: string; note: string }[] = [];
    for (const cnum of dept.components) {
      total++;
      const resolution = resolveComponent(cnum);
      if (resolution.kind === "absent" || !resolution.capId) {
        gaps.push({ cnum, note: resolution.note });
        continue;
      }
      const cap = getCapability(resolution.capId);
      if (!cap || cap.status !== "available") {
        // kernel caps always exist post-seed; bridge caps may have refused — find out why
        const refusal = seeding.refused.find((r) => r.cnum === cnum);
        gaps.push({ cnum, note: refusal ? `unwired: ${refusal.reason}` : `${resolution.capId} is not available` });
        continue;
      }
      roster.push(resolution.capId);
      wired++;
    }

    // division + entity, merging by name — founding twice is the same company once
    let divisionId: string | null = null;
    const existingDivision = (db().prepare("SELECT id FROM divisions WHERE name = ?").get(divisionName) as any)?.id;
    if (existingDivision) {
      divisionId = existingDivision;
    } else {
      try {
        divisionId = createDivision(divisionName, archetype.mission, entityName);
        allExisting = false;
      } catch {
        divisionId = (db().prepare("SELECT id FROM divisions WHERE name = ?").get(divisionName) as any)?.id || null;
      }
    }

    let entityId: string | null = null;
    const existing = getEntity(entityName);
    if (existing) {
      entityId = existing.id;
      // honest staleness: the entity stands as founded — composition is a
      // grant MOMENT, and re-founding never retro-grants silently. but when
      // the wiring has since grown, the report must SAY so: newly wireable
      // components are visible, and amending the grant is the person's
      // separate, deliberate gesture — never an accident of re-founding
      const missing = roster.filter((c) => !(existing.roster || []).includes(c));
      if (missing.length) {
        gaps.push({ cnum: "◌", note: `${entityName} stands as founded — ${missing.join(", ")} became wireable since. amending the grant is your deliberate gesture, never a side effect` });
      }
    } else if (roster.length) {
      try {
        const entity = composeEntity({
          name: entityName,
          role: "lead",
          roster,
          covers: [dept.name.toLowerCase()],
          createdBy: actor,
        });
        entityId = entity.id;
        allExisting = false;
      } catch (e: any) {
        gaps.push({ cnum: "—", note: `entity composition refused: ${String(e.message || e)}` });
      }
    }

    divisions.push({
      name: dept.name,
      entity: entityId ? entityName : null,
      componentsWired: roster,
      gaps,
    });
  }

  const percent = total ? Math.round((wired / total) * 100) : 0;
  const refusalNote = seeding.refused.length ? ` ${seeding.refused.length} component binding(s) refused — their servers are unregistered.` : "";
  return {
    ok: wired > 0,
    reason: allExisting
      ? `${archetype.name} already stands — founding is idempotent, the same company once`
      : `${archetype.name} founded at ${percent}% composition — ${wired} of ${total} components wired.${refusalNote} gaps are the honest report, never the rounding`,
    archetype: archetype.id,
    divisions,
    compositionPercent: percent,
    alreadyFounded: allExisting,
  };
}

// the surface: what WOULD founding produce — visibility before the gesture,
// exactly as the scan before the crystal and the preview before the seed
function serverRegistered(name: string): boolean {
  try {
    return !!db().prepare("SELECT 1 FROM mcp_servers WHERE name = ? AND enabled = 1").get(name);
  } catch {
    return false; // no mcp schema yet is no servers yet — honestly absent
  }
}

// is the component composable IN FACT — kernel machinery exists always,
// bridged power only when its server is registered. the survey must answer
// the truth of THIS home, not the best case
function componentComposable(cnum: string): boolean {
  const resolution = resolveComponent(cnum);
  if (resolution.kind === "absent" || !resolution.capId) return false;
  if (resolution.kind === "kernel") return true;
  const bridged = BRIDGE_BOUND.find((b) => b.cnum === cnum);
  if (!bridged) return false;
  const servers = new Set(bridged.provides.map((p) => p.match(/^mcp__([\w-]+)__/)?.[1]).filter(Boolean));
  return [...servers].every((s) => serverRegistered(s as string));
}

export function archetypeSurvey(): { archetypes: { id: string; name: string; mission: string; departments: { name: string; wired: string[]; gaps: string[] }[]; compositionPercent: number }[] } {
  return {
    archetypes: ARCHETYPES.map((a) => {
      let wiredCount = 0;
      let total = 0;
      const departments = a.departments.map((dept) => {
        const wired: string[] = [];
        const gaps: string[] = [];
        for (const cnum of dept.components) {
          total++;
          if (componentComposable(cnum)) {
            wired.push(cnum);
            wiredCount++;
          } else {
            gaps.push(cnum);
          }
        }
        return { name: dept.name, wired, gaps };
      });
      return {
        id: a.id,
        name: a.name,
        mission: a.mission,
        departments,
        compositionPercent: total ? Math.round((wiredCount / total) * 100) : 0,
      };
    }),
  };
}
