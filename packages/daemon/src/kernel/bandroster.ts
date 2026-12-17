// ————————————————————————————————————————————————————————————————
// bandroster.ts — the band resolution algebra, extracted VERBATIM from
// fraymus-logic-agent/server/media/bandRoster.js. the doctrine: people
// know music, not MCP jargon — talk to band members by role, reassign
// any member's job anytime. the skills table, the roster, the alias
// resolution algebra. the llm jam and tool dispatch stay product-side;
// the resolution of WHO handles WHAT is deterministic.
// ————————————————————————————————————————————————————————————————

const BAND_SKILLS = {
  audio_tape: {
    id: "audio_tape",
    label: "Tape Console, Lazy WASM Stereo Split & Screenshot Trigger",
    mcp_server: "fray-tape-mcp",
    cli: "fray-tape",
    aliases: ["audio_tape", "tape", "audio", "recorder", "loopback", "sound_engineer"],
  },
  stage_visuals: {
    id: "stage_visuals",
    label: "Background Cutouts, Vector SVG & 1-9 Layer Grid",
    mcp_server: "fray-scrape-mcp",
    cli: "fray-scrape",
    aliases: ["stage_visuals", "visuals", "scrape", "cutout", "vector", "stage_designer"],
  },
  rhythm_bpm: {
    id: "rhythm_bpm",
    label: "BPM Beat-Grid, Accelerating Cut Cadence & Timing Lock",
    mcp_server: "fraymus-sva-mcp",
    cli: "fray-band",
    aliases: ["rhythm_bpm", "rhythm", "bpm", "tempo", "beat", "drummer"],
  },
  lyrics_voice: {
    id: "lyrics_voice",
    label: "Suno Lyrics, Dialogue Scripts & Cartoon Show Bibles",
    mcp_server: "fraymus-sva-mcp",
    cli: "fray-band",
    aliases: ["lyrics_voice", "lyrics", "voice", "scripts", "vocalist"],
  },
  ascii_reels: {
    id: "ascii_reels",
    label: "SHA-Chained 9-Square Storyboard, Reusable Clip Library & Rec.709 Stitcher",
    mcp_server: "fray-ascii-mcp",
    cli: "ascii",
    aliases: ["ascii_reels", "ascii", "reels", "storyboard", "manager", "band manager", "editor"],
  },
  bandleader_jam: {
    id: "bandleader_jam",
    label: "Full-Band Cueing & Multi-Member Session Jams",
    mcp_server: "fray-band-mcp",
    cli: "fray-band",
    aliases: ["bandleader_jam", "jam", "bandleader", "producer"],
  },
};

const DEFAULT_BAND_ROSTER = [
  {
    id: "sound_engineer",
    stage_name: "Sound Engineer",
    skill_id: "audio_tape",
    instrument: BAND_SKILLS.audio_tape.label,
    mcp_server: BAND_SKILLS.audio_tape.mcp_server,
    cli: BAND_SKILLS.audio_tape.cli,
    aliases: ["sound engineer", "sound", "mixer", "tape", "tape op", "audio", "recorder", "loopback"],
    say_things_like: [
      "Record a 2-bar loop at 110 BPM and split L/R channels",
      "List my sound card audio inputs",
      "Split takes/jam_stereo.wav into Left and Right stems",
      "Snap a screenshot right now",
    ],
  },
  {
    id: "stage_designer",
    stage_name: "Stage Designer (Lead Visualist)",
    skill_id: "stage_visuals",
    instrument: BAND_SKILLS.stage_visuals.label,
    mcp_server: BAND_SKILLS.stage_visuals.mcp_server,
    cli: BAND_SKILLS.stage_visuals.cli,
    aliases: ["stage designer", "stage", "visualist", "guitarist", "lead guitarist", "guitar", "scrape", "cutout", "vector", "layer", "designer"],
    say_things_like: [
      "Clear the background on *.jpg and trace vector SVGs",
      "Layer hero.jpg onto studio-bg.png at grid position 4",
      "Preview grid slot 4 on a 1920x1080 canvas",
    ],
  },
  {
    id: "drummer",
    stage_name: "Drummer (Timekeeper)",
    skill_id: "rhythm_bpm",
    instrument: BAND_SKILLS.rhythm_bpm.label,
    mcp_server: BAND_SKILLS.rhythm_bpm.mcp_server,
    cli: BAND_SKILLS.rhythm_bpm.cli,
    aliases: ["drummer", "drum player", "drums", "percussion", "timekeeper", "bpm", "tempo", "rhythm", "beat"],
    say_things_like: [
      "Lock a 120-second Signal converging cut cadence",
      "Compute bar timings at 110 BPM",
      "Compile a 110 BPM trailer rhythm blueprint",
    ],
  },
  {
    id: "vocalist",
    stage_name: "Vocalist (Frontman)",
    skill_id: "lyrics_voice",
    instrument: BAND_SKILLS.lyrics_voice.label,
    mcp_server: BAND_SKILLS.lyrics_voice.mcp_server,
    cli: BAND_SKILLS.lyrics_voice.cli,
    aliases: ["vocalist", "singer", "frontman", "voice", "lyrics", "script", "writer", "cartoon"],
    say_things_like: [
      "Write Suno synthwave trailer lyrics for Vice Horizon",
      "Compile a 5-skill cartoon episode bible",
    ],
  },
  {
    id: "manager",
    stage_name: "Band Manager (ASCII Reels & Library)",
    skill_id: "ascii_reels",
    instrument: BAND_SKILLS.ascii_reels.label,
    mcp_server: BAND_SKILLS.ascii_reels.mcp_server,
    cli: BAND_SKILLS.ascii_reels.cli,
    aliases: ["band manager", "manager", "tour manager", "ascii", "storyboard", "reels", "stitch", "cut", "film editor", "editor"],
    say_things_like: [
      "Eval clip.mp4 into 9 SHA-chained squares",
      "Cut slot 4 and insert hero.png into slot 4",
      "Stitch my storyboard into a clean Rec.709 MP4 + OTIO",
    ],
  },
  {
    id: "producer",
    stage_name: "Producer (Bandleader)",
    skill_id: "bandleader_jam",
    instrument: BAND_SKILLS.bandleader_jam.label,
    mcp_server: BAND_SKILLS.bandleader_jam.mcp_server,
    cli: BAND_SKILLS.bandleader_jam.cli,
    aliases: ["producer", "bandleader", "director", "band", "everyone", "all", "jam"],
    say_things_like: [
      "Cue the whole band: lock 110 BPM, record 1 bar + screenshot, and strip its background into a vector SVG!",
    ],
  },
];

const BAND_ROSTER = DEFAULT_BAND_ROSTER;

function hydrateMember(baseMember, override = null) {
  const skillId = override?.skill_id && BAND_SKILLS[override.skill_id] ? override.skill_id : baseMember.skill_id;
  const skill = BAND_SKILLS[skillId] || BAND_SKILLS.bandleader_jam;
  const extraAliases = Array.isArray(override?.extra_aliases) ? override.extra_aliases.filter(Boolean) : [];
  const customAliases = Array.isArray(override?.aliases) && override.aliases.length ? override.aliases : null;
  return {
    ...baseMember,
    stage_name: override?.stage_name ? String(override.stage_name).trim() : baseMember.stage_name,
    skill_id: skill.id,
    instrument: override?.instrument ? String(override.instrument).trim() : skill.label,
    mcp_server: skill.mcp_server,
    cli: skill.cli,
    aliases: customAliases || [...new Set([...baseMember.aliases, ...extraAliases])],
    customized: Boolean(override && (override.skill_id !== baseMember.skill_id || override.stage_name || extraAliases.length)),
  };
}

function resolveSkillId(skillOrRole = "", roster = DEFAULT_BAND_ROSTER) {
  const q = String(skillOrRole || "").trim().toLowerCase();
  if (!q) return "";
  if (BAND_SKILLS[q]) return q;
  for (const sk of Object.values(BAND_SKILLS)) {
    if (sk.aliases.some((a) => a === q)) return sk.id;
  }
  const matchedMember = resolveBandMember(q, roster);
  if (matchedMember && (matchedMember.id === q || matchedMember.aliases.some((a) => new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(q)))) {
    return matchedMember.skill_id;
  }
  return "";
}

function resolveBandMember(
  query = "",
  roster = DEFAULT_BAND_ROSTER,
  { fallbackToProducer = false } = {}
) {
  const q = String(query || "").trim().toLowerCase();
  const producer = roster.find((m) => m.id === "producer") || roster[roster.length - 1];
  if (!q) return fallbackToProducer ? producer : null;
  for (const m of roster) {
    if (m.id === q || m.stage_name.toLowerCase() === q) return m;
  }
  for (const m of roster) {
    if (
      m.aliases.some((al) => {
        const escaped = al.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`\\b${escaped}\\b`, "i").test(q);
      })
    ) {
      return m;
    }
  }
  return fallbackToProducer ? producer : null;
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function bandResolveSkill(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const roster = Array.isArray(o.roster) && o.roster.length ? o.roster : DEFAULT_BAND_ROSTER;
  return { ok: true, query: o.query ?? "", skill_id: resolveSkillId(String(o.query ?? ""), roster) };
}
export function bandResolveMember(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const roster = Array.isArray(o.roster) && o.roster.length ? o.roster : DEFAULT_BAND_ROSTER;
  const m = resolveBandMember(String(o.query ?? ""), roster, { fallbackToProducer: !!o.fallback });
  return { ok: true, query: o.query ?? "", member: m ? { id: m.id, stage_name: m.stage_name, skill_id: m.skill_id } : null };
}
export function bandRosterData(): unknown {
  return {
    ok: true,
    member_count: DEFAULT_BAND_ROSTER.length,
    members: DEFAULT_BAND_ROSTER.map((m: any) => ({ id: m.id, stage_name: m.stage_name, skill_id: m.skill_id, aliases: m.aliases })),
    skills: Object.values(BAND_SKILLS).map((s: any) => ({ id: s.id, label: s.label, aliases: s.aliases })),
  };
}
