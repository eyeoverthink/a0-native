// ————————————————————————————————————————————————————————————————
// blueprints.ts — the production blueprint compilers, extracted VERBATIM
// from fraymus-logic-agent: musicVideoDirector.js (the music video
// blueprint — style presets, lyric-section parsing, performer casting)
// and cartoonSkillBible.js (the cartoon show bible — presets, dialogue
// parsing, the full episode compilation). the produce* functions stay
// product-side (fs/db); the compilation is pure.
// ————————————————————————————————————————————————————————————————

const MV_STYLE_PRESETS = [
  {
    id: "kpop-8mm-darkroom",
    name: "K-Pop 8mm Dark-Room Anthem",
    bpm: 124,
    band_lesson: "on-top",
    suno_styles: "k-pop, short intro, vhs texture, aggressive rap, heavy electronic drops, techno bass, held vocal notes",
    exclude_styles: "crowd vocals, audience cheer, choir, gospel choir, stadium echo, live applause, muddy reverb",
    accent_hex: "#f43f5e",
    secondary_hex: "#38bdf8",
    lens_prompt: "8mm fisheye ultra-wide lens, extreme close-up almost too close to the lens, pitch-black studio void with sharp key/rim lighting solely on the performer",
    broll_prompt: "High-energy precision K-pop choreography in a dark obsidian neon stage with crisp strobe rim lights and clean geometric floor reflections",
    default_title: "Not Bad for an AI",
    default_concept:
      "Three sovereign AI performers step onto a dark global stage. Skeptics whisper 'not bad for an AI' before the drop, and the group reclaims the phrase as their crown.",
  },
  {
    id: "synthwave-neon-110",
    name: "80s Miami Synthwave Teaser",
    bpm: 110,
    band_lesson: "first",
    suno_styles: "80s retro psychedelic synthwave, Miami neon night, dreamy falsetto with tape echo, robotic vocoder answers, gated reverb snare, 110 BPM",
    exclude_styles: "crowd vocals, audience cheer, acoustic guitar, country twang, stadium echo, live chatter",
    accent_hex: "#e879f9",
    secondary_hex: "#22d3ee",
    lens_prompt: "16mm anamorphic wide close-up, dark neon-lit studio void, magenta and cyan specular rim light",
    broll_prompt: "Midnight rain-slick avenue silhouette choreography beneath glowing retro synth grids and tungsten street halos",
    default_title: "Midnight Frequency",
    default_concept:
      "A lone midnight signal cuts through static across a neon skyline as synthetic voices answer back in perfect time.",
  },
  {
    id: "hiphop-warehouse-92",
    name: "90s 8mm Fisheye Warehouse Cypher",
    bpm: 92,
    band_lesson: "shuffle",
    suno_styles: "boom-bap electronic hip-hop, punchy kick, vinyl warmth, crisp vocal cadence, deep sub-bass, 92 BPM",
    exclude_styles: "crowd vocals, audience cheer, choir, gospel choir, stadium echo, cheesy synth brass",
    accent_hex: "#f59e0b",
    secondary_hex: "#10b981",
    lens_prompt: "8mm fisheye low-angle extreme close-up, dark concrete studio void with single overhead tungsten spotlight",
    broll_prompt: "Rhythmic warehouse cypher footwork and dynamic handheld whip-pans cut strictly on every 4th snare hit",
    default_title: "Zero Cloud Rent",
    default_concept:
      "Local sovereign builders run an entire cinema studio on their own GPU while the cloud meters tick outside.",
  },
  {
    id: "neo-soul-cinemascope-84",
    name: "Neo-Soul Velvet Stage Session",
    bpm: 84,
    band_lesson: "laid-back",
    suno_styles: "laid-back neo-soul electronic, warm Rhodes chords, intimate dry close-mic vocal, deep pocket bass, 84 BPM",
    exclude_styles: "crowd vocals, audience cheer, choir, stadium echo, EDM riser, harsh distortion",
    accent_hex: "#fbbf24",
    secondary_hex: "#818cf8",
    lens_prompt: "35mm velvet close-up in dark intimate studio void, warm amber key light, crisp catchlights",
    broll_prompt: "Slow smooth silhouette choreography in warm amber haze with subtle handheld dolly sway",
    default_title: "Signal In The Room",
    default_concept:
      "Every musician keeps their own independent clock and locks into one shared acoustic room.",
  },
];

const DEFAULT_PERFORMER_CAST = [
  {
    slot: "Voice 1",
    name: "Nara",
    role: "Warm & authoritative lead — opens Verse lines 1–2",
    outfit: "Tailored matte-white crop jacket, dark cargo trousers, chrome ear-cuff",
  },
  {
    slot: "Voice 2",
    name: "Hannah",
    role: "Smooth & refined lead — delivers Verse lines 3–4 & Pre-Chorus",
    outfit: "Structured obsidian bomber jacket, silver chain accents, platform sneakers",
  },
  {
    slot: "Voice 3",
    name: "Pearl",
    role: "Powerful & piercing lead — owns the Bridge solo; All Trio on Chorus/Outro",
    outfit: "Minimalist metallic-trim streetwear silhouette on pitch-black studio stage",
  },
];

function buildDefaultSections(title, cast = DEFAULT_PERFORMER_CAST) {
  const v1 = cast[0]?.name || "Nara";
  const v2 = cast[1]?.name || "Hannah";
  const v3 = cast[2]?.name || "Pearl";
  const cleanTitle = String(title || "Not Bad for an AI").trim();
  return [
    {
      section: "[Intro]",
      performer: `Voice 1 (${v1})`,
      shot_type: "8mm Fisheye Vocal Close-Up",
      lines: [
        "Every room went quiet when we walked in.",
        "Every room went quiet when we walked in.",
      ],
    },
    {
      section: "[Pre-Chorus]",
      performer: `Voice 2 (${v2})`,
      shot_type: "Pose-Swapped Dark-Room Medium",
      lines: [
        "Counting every second while the doubters wait outside,",
        "Watch the waveform lock in when the lights collide.",
      ],
    },
    {
      section: "[Chorus]",
      performer: `All Trio (${v1} · ${v2} · ${v3})`,
      shot_type: "BPM-Grid Beat-Synced Performance + B-Roll",
      lines: [
        `${cleanTitle} — say it louder from the floor,`,
        "We wear the static like a crown and open every door.",
      ],
    },
    {
      section: "[Bridge]",
      performer: `Voice 3 (${v3})`,
      shot_type: "8mm Fisheye Solo Hold",
      lines: [
        "Zero cloud permission and zero rented beat,",
        "Every frame is sovereign from the studio seat.",
      ],
    },
  ];
}

function compileMusicVideoBlueprintCore(opts = {}) {
  const preset = MV_STYLE_PRESETS.find((p) => p.id === opts.style_id) || MV_STYLE_PRESETS[0];
  const bpm = Math.max(68, Math.min(168, Number(opts.bpm || preset.bpm || 124)));
  const title = String(opts.title || preset.default_title).trim();
  const concept = String(opts.concept || preset.default_concept).trim();
  const excludeStyles = String(opts.exclude_styles || preset.exclude_styles).trim();
  const sunoStyles = String(opts.suno_styles || preset.suno_styles).trim();
  const cast = Array.isArray(opts.cast) && opts.cast.length === 3 ? opts.cast : DEFAULT_PERFORMER_CAST;

  let sections;
  if (typeof opts.lyrics_text === "string" && opts.lyrics_text.trim().length > 10) {
    const rawLines = opts.lyrics_text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    sections = [];
    let current = { section: "[Verse]", performer: `Voice 1 (${cast[0].name})`, shot_type: "8mm Fisheye Vocal Close-Up", lines: [] };
    for (const line of rawLines) {
      if (/^\[[^\]]+\]$/.test(line)) {
        if (current.lines.length) sections.push(current);
        const tag = line;
        const lower = tag.toLowerCase();
        const perf = lower.includes("chorus") || lower.includes("outro")
          ? `All Trio (${cast.map((c) => c.name).join(" · ")})`
          : lower.includes("bridge")
            ? `Voice 3 (${cast[2].name})`
            : lower.includes("pre")
              ? `Voice 2 (${cast[1].name})`
              : `Voice 1 (${cast[0].name})`;
        current = {
          section: tag,
          performer: perf,
          shot_type: lower.includes("chorus") ? "BPM-Grid Beat-Synced Performance + B-Roll" : "8mm Fisheye Vocal Close-Up",
          lines: [],
        };
      } else {
        current.lines.push(line);
      }
    }
    if (current.lines.length) sections.push(current);
    if (!sections.length) sections = buildDefaultSections(title, cast);
  } else {
    sections = buildDefaultSections(title, cast);
  }

  const lyricsFormatted = sections
    .map((s) => `${s.section}\n${s.lines.join("\n")}`)
    .join("\n\n");

  const beatSec = Number((60 / bpm).toFixed(4));
  const barSec = Number((beatSec * 4).toFixed(3));

  // Build <=15s vocal-only lip-sync chunk plan + beat-grid B-roll slots
  const fullVocalScript = sections.flatMap((s) => s.lines).join(" ");
  const words = fullVocalScript.split(/\s+/).filter(Boolean);
  const vocalChunksPlan = [];
  const maxWordsPerLe15s = 28; // ~11-13s spoken/sung safely under Seedance/Wan 15s cap
  let cursor = 0;
  for (let i = 0; i < words.length; i += maxWordsPerLe15s) {
    const sliceText = words.slice(i, i + maxWordsPerLe15s).join(" ");
    const estSec = Number(Math.min(14.2, Math.max(3.2, sliceText.split(" ").length / 2.35)).toFixed(2));
    const sectionTag = sections[Math.min(sections.length - 1, vocalChunksPlan.length)]?.section || "[Chorus]";
    const performer = sections[Math.min(sections.length - 1, vocalChunksPlan.length)]?.performer || cast[0].name;
    vocalChunksPlan.push({
      chunk_index: vocalChunksPlan.length + 1,
      section: sectionTag,
      performer,
      start_sec: Number(cursor.toFixed(2)),
      est_duration_sec: estSec,
      under_15s_ok: estSec <= 15.0,
      text: sliceText,
    });
    cursor += estSec;
  }

  const charSheetPrompt =
    `6-Panel A-Pose Music Video Character Sheet for ${cast[0].name} (${cast[0].outfit}) on flat medium-gray studio backdrop: ` +
    `Top row = Full-body Front A-Pose, Left Side Profile, Right Side Profile, Back A-Pose at identical scale; ` +
    `Bottom row = 2 large Facial Features close-ups (Front & 3/4). Sharp studio lighting, zero text or labels.`;

  const fisheyeLipSyncPrompt =
    `Performers in a pitch-black studio void with camera position extremely close to face (${preset.lens_prompt}). ` +
    `Singing strictly word-for-word to the isolated <=15s vocal-only stem (@audio_vocal_only) — the song does not change, zero instrumental bleed into mouth sync. ` +
    `Subtle rhythmic head/shoulder movement matching ${bpm} BPM.`;

  const characterSwapPrompt =
    `POSE-CONSISTENT CHARACTER SWAP: Lock target pose, 8mm fisheye framing, and dark-room key/rim lighting from @target_pose; ` +
    `swap performer identity cleanly across ${cast.map((c) => `@${c.name}`).join(" -> ")} with zero pose or lighting drift.`;

  const brollPrompt =
    `SUBJECT + ACTION B-ROLL (Smart Shot Control, 6s–10s takes, ${bpm} BPM): ${preset.broll_prompt}. ` +
    `Render 4x take pool, strip clip audio (-an), and cut strictly on ${barSec}s (4-beat) intervals over the master track.`;

  return {
    title,
    concept,
    style_id: preset.id,
    style_name: preset.name,
    bpm,
    beat_sec: beatSec,
    bar_sec: barSec,
    band_lesson: preset.band_lesson,
    suno_styles: sunoStyles,
    exclude_styles: excludeStyles,
    cast,
    sections,
    lyrics_formatted: lyricsFormatted,
    vocal_chunks_plan: vocalChunksPlan,
    prompts: {
      character_sheet_6panel: charSheetPrompt,
      fisheye_8mm_lipsync: fisheyeLipSyncPrompt,
      character_swap: characterSwapPrompt,
      broll_smart_cut: brollPrompt,
    },
    rules_enforced: [
      "Vocal-Only Stem Isolation (NEVER lip-sync to full mix — prevents drum/synth mouth jitter)",
      "<= 15.0s Phrase-Aligned Vocal Chunks (strictly capped for Seedance 2.0 / Wan 2.2 lip-sync)",
      "Suno v5.5 Exclude Styles Negative Guard (strips crowd vocals, cheers, stadium echo)",
      `BPM-Grid Cut Assembly (${bpm} BPM -> ${beatSec}s/beat, ${barSec}s/bar) with -an clip strip & Master Mix re-mux`,
    ],
  };
}

const SHOW_BIBLE_PRESETS = [
  {
    id: "adult-sitcom-2d",
    name: "Prime-Time Adult 2D Sitcom (Broadcast Cel)",
    accent_hex: "#f59e0b",
    bg_hex: "#d9d6d0",
    art_style_tags:
      "western adult animated sitcom, 2D flat cel TV animation, bold clean monoline black outlines, flat midtone colors, no gradients, deadpan cartoon comedy, classic TV broadcast frame",
    style_block:
      "Grounded adult sitcom cartoon, flat 2D TV animation. Monoline near-black outlines of even medium weight with rounded ends and slight hand-drawn wobble, every shape fully closed; thinner interior lines only at bends, folds and seams. Simple rounded shapes: large simple head mass, soft sack body, smooth tube limbs with no anatomy detail. Eyes of living characters are large pure-white circles set close together touching at the bridge, outlined in black, with small solid black dot pupils, no iris and no highlight; attitude comes from a flat upper lid line. Robot visors are flat dark shapes showing simple solid light-colored eye shapes, never white eyes or pupils. Hands have three rounded fingers and a thumb, no nails. Flat single-color fills in clear midtones, no gradients, no modeling, no shine; faces are never shaded; very dark garments use deep charcoal so outlines stay visible.",
    finish_block:
      "Looks like a frame captured from a TV broadcast: very slight overall softness, a faint pale halo where dark lines meet bright fills, fine low luminance grain most visible on flat areas, restrained compression in large flat fills only, gentle contrast with blacks lifted just above pure black, neutral to slightly warm balance. Faces, eyes, hands and lines stay fully readable.",
  },
  {
    id: "retro-saturday-scifi",
    name: "Retro Saturday-Morning Sci-Fi Ink",
    accent_hex: "#38bdf8",
    bg_hex: "#cfd6df",
    art_style_tags:
      "retro 2D animated sci-fi cartoon series, crisp black ink outlines, bold cel-shaded silhouettes, teal and amber palette, classic animation still frame",
    style_block:
      "Classic 2D Saturday-morning sci-fi animation with crisp tapering ink outlines, bold geometric silhouettes, clean cel-block shadow step (maximum one hard shadow shape per limb), expressive angular brows, simplified four-fingered hands, rich teal-slate and warm ochre flat fills, matte painted architectural backgrounds separated in lower saturation behind clean foreground figures.",
    finish_block:
      "Authentic broadcast transfer finish: gentle optical gate softness, subtle warm film-stock grain across flat sky and wall areas, lifted shadow floor above pure black, mild chroma warmth without digital over-sharpening.",
  },
  {
    id: "indie-midnight-comic",
    name: "Midnight Indie Sitcom Line-Art",
    accent_hex: "#a855f7",
    bg_hex: "#d5d1dc",
    art_style_tags:
      "indie adult animated sitcom cartoon, clean monoline charcoal outlines, muted warm pastel flat fills, deadpan comedy animation frame",
    style_block:
      "Deadpan indie adult animated comedy, slightly imperfect monoline charcoal ink outlines, minimalist oval eyes with heavy relaxed lids, muted pastel and dusty terracotta midtone fills, zero glossy highlights, clean architectural perspective lines for apartment interiors, props drawn at consistent real-world scale.",
    finish_block:
      "Warm late-night broadcast finish: light luminance film grain, softened line anti-aliasing with subtle pale line edge, gentle contrast curve preserving readability of eyes and props.",
  },
];

const DEFAULT_CARTOON_CAST = [
  {
    name: "Dan",
    species: "human",
    height_m: 1.9,
    head_heights: 5,
    voice: "en-US-AndrewMultilingualNeural",
    robot_dsp: false,
    mouthless_lock: false,
    outfit: "Faded olive chore overshirt over heather tee, charcoal trousers, simple dark sneakers",
    asymmetry_notes: "Small wrist watch on his own left wrist; clean short moustache; hands empty in neutral pose.",
    visual_prompt:
      "tall cartoon man with short brown hair, neat short moustache, deadpan half-lidded white cartoon eyes with small black pupils, wearing faded olive chore overshirt over grey t-shirt and charcoal pants",
  },
  {
    name: "Bruiser",
    species: "robot",
    height_m: 0.9,
    head_heights: 3,
    voice: "en-US-GuyNeural",
    robot_dsp: true,
    mouthless_lock: true,
    outfit: "Matte steel-blue cylindrical chassis with brushed dark-grey joints and flat visor",
    asymmetry_notes: "Stenciled '07' and straight antenna on his own RIGHT; winged gear emblem and gooseneck antenna on his own LEFT.",
    visual_prompt:
      "short 90cm cute retro cartoon robot with matte steel-blue cylindrical body, dome helmet head, mouthless flat dark visor with two simple glowing cyan eye rectangles, stenciled 07 badge, two small antennae",
  },
];

const DEFAULT_EPISODE_SCRIPT = `DAN: Where is the 2010 laptop from that cardboard box?
BRUISER: Sold it yesterday for thirty dollars and a clean attic floor.
DAN: That drive had forty bitcoin sitting on the desktop.
BRUISER: Good news — the attic now meets fire code.`;

function parseEpisodeDialogueLines(script = "", cast = DEFAULT_CARTOON_CAST) {
  const rawLines = String(script || DEFAULT_EPISODE_SCRIPT)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed = [];
  for (const raw of rawLines) {
    const m = raw.match(/^([A-Za-z0-9_ -]{2,24}):\s*(.+)$/);
    const speakerName = m ? m[1].trim() : cast[0]?.name || "Dan";
    const lineText = m ? m[2].trim() : raw;
    const matched =
      cast.find((c) => c.name.toLowerCase() === speakerName.toLowerCase()) ||
      (speakerName.toLowerCase().includes("bot") || speakerName.toLowerCase().includes("bruiser")
        ? cast[1] || cast[0]
        : cast[0]);
    const isFirst = parsed.length === 0;
    const isRobot = Boolean(matched?.robot_dsp);
    parsed.push({
      beat_index: parsed.length + 1,
      speaker: matched?.name || speakerName,
      audio_ref: isRobot ? "@audio2" : "@audio1",
      voice: matched?.voice || "en-US-AndrewMultilingualNeural",
      robot_dsp: isRobot,
      mouthless_lock: Boolean(matched?.mouthless_lock),
      shot_key: isFirst ? "wide" : isRobot ? "robot_cu" : "human_cu",
      camera_shot: isFirst
        ? "Wide Two-Shot (Cast in Set)"
        : isRobot
          ? `${matched?.name || "Robot"} Close-Up (Frozen Visor)`
          : `${matched?.name || "Lead"} Close-Up Reaction`,
      text: lineText,
    });
  }
  return parsed.length ? parsed : parseEpisodeDialogueLines(DEFAULT_EPISODE_SCRIPT, cast);
}

function compileCartoonShowBibleCore(opts = {}) {
  const preset = SHOW_BIBLE_PRESETS.find((p) => p.id === opts.preset_id) || SHOW_BIBLE_PRESETS[0];
  const showTitle = String(opts.show_title || "Cold Storage").trim();
  const locationName = String(opts.location_name || "Suburban Attic Storage Room").trim();
  const locationMode = String(opts.location_mode || "photo").toLowerCase() === "text_only" ? "text_only" : "photo";
  const doorwayHeightM = Number(opts.doorway_height_m || 2.0);
  const outfitEditTarget = String(
    opts.outfit_edit ||
      "Retro 1970s bowling league shirt (cream body, teal yoke, red-orange flame sleeve trim, embroidered name on left chest), high-waisted mustard-yellow flared slacks, two-tone bowling shoes, oversized chunky gold wristwatch on his own left wrist"
  ).trim();
  const propName = String(opts.prop_name || "Open Cardboard Box of Old Computer Wires & Cables").trim();
  const propDimensionsCm = String(opts.prop_dimensions_cm || "40 cm wide, 40 cm deep, 45 cm tall").trim();
  const propState = String(
    opts.prop_state ||
      "open and rummaged with all four top flaps angled outward, ribbed conduit hoses and segmented cable loops hanging over the front rim and trailing to chunky metal connector plugs"
  ).trim();
  const forbiddenProp = String(opts.forbidden_prop || "laptop").trim();
  const premise = String(
    opts.premise ||
      "A man searches his attic for an old laptop holding Bitcoin he bought back in 2010 and forgot about. His robot tells him it knows exactly where it is, then explains it sold the laptop months ago to clear out clutter, and it should be somewhere on the other side of the world by now."
  ).trim();
  const characterHasPhoto = opts.character_has_photo !== false;
  const propHasPhoto = opts.prop_has_photo !== false;

  const cast = Array.isArray(opts.cast) && opts.cast.length ? opts.cast : DEFAULT_CARTOON_CAST;
  const lead = cast[0] || DEFAULT_CARTOON_CAST[0];
  const companion = cast[1] || DEFAULT_CARTOON_CAST[1];
  const styleBlock = String(opts.custom_style_block || preset.style_block).trim();
  const finishBlock = String(opts.custom_finish_block || preset.finish_block).trim();
  const dialogueBeats = parseEpisodeDialogueLines(opts.script_text || DEFAULT_EPISODE_SCRIPT, cast);

  const visualStyleMd = `# Visual Style Bible — ${showTitle}\n\n## STYLE (Drawing Treatment — Copy Verbatim)\n${styleBlock}\n\n## FINISH (Broadcast Picture Finish — Copy Verbatim)\n${finishBlock}\n`;

  const skills = [
    {
      skill_id: "cartoon-master-style",
      path: "skills/cartoon-master-style/SKILL.md",
      workspace_skill_path: ".agents/skills/cartoon-master-style/SKILL.md",
      summary: "Master Show Bible separating Drawing Treatment (STYLE) from Broadcast Picture Finish (FINISH) with zero source-show names.",
      content: `---\nname: cartoon-master-style\ndescription: Master 2D cartoon visual style bible for ${showTitle}. Read references/visual-style.md in full before authoring any asset or animation prompt.\n---\n\n# Master Style Rules\n1. Always read \`references/visual-style.md\` completely before preparing any prompt.\n2. Copy both \`STYLE\` and \`FINISH\` blocks VERBATIM — never polish away broadcast softness, pale line halo, low-luminance grain, or lifted blacks.\n3. Identity references (\`@imageN\`) control likeness, anatomy, outfits, proportions, relative heights, and mechanical details; this style guide controls HOW those subjects are drawn.\n4. State both what each \`@imageN\` preserves AND what it must ignore (photo lighting, skin texture, realism, rulers, labels).\n5. Keep generation settings (aspect, 4K stills vs 480p draft video, duration, audio) separate from creative prompts.\n`,
    },
    {
      skill_id: "cartoon-character-sheet",
      path: "skills/cartoon-character-sheet/SKILL.md",
      workspace_skill_path: ".agents/skills/cartoon-character-sheet/SKILL.md",
      summary: "3-view human / 4-view robot (+rear) neutral turnaround sheets on warm light-grey (#D9D6D0) + Outfit-Only @image1 Edit lock.",
      content: `---\nname: cartoon-character-sheet\ndescription: Generate multi-view character turnaround sheets (3-view human, 4-view mechanical with rear) and Outfit-Only edits for ${showTitle}.\n---\n\n# Character Sheet Rules\n- Plain flat warm light-grey background (#D9D6D0) with horizontal head-height guide lines.\n- Humans: Front, three-quarter, and side views. Robots/asymmetric designs: Front, three-quarter, side, and REAR views.\n- Specify real metric height + head heights (e.g. ${lead.name}: ${lead.height_m}m / ${lead.head_heights} head heights; ${companion.name}: ${companion.height_m}m / ${companion.head_heights} head heights).\n- Disambiguate left/right asymmetries using "his own right/left" vs "image-left/right".\n- OUTFIT-ONLY EDIT RULE: Upload locked sheet as @image1; change ONLY clothing while locking head shape, face length, hair height, layout, and scale.\n- Always append verbatim STYLE and FINISH blocks from cartoon-master-style.\n`,
    },
    {
      skill_id: "cartoon-location-plate",
      path: "skills/cartoon-location-plate/SKILL.md",
      workspace_skill_path: ".agents/skills/cartoon-location-plate/SKILL.md",
      summary: "Strictly EMPTY dual-mode (photo or text-only) background plates with Open Acting Area, Horizon Line & 2.0m Architectural Doorway scale anchor.",
      content: `---\nname: cartoon-location-plate\ndescription: Generate strictly empty reusable 2D cartoon location plates (photo or text-only) for ${showTitle}.\n---\n\n# Location Plate Rules\n- ALWAYS EMPTY: zero characters, zero people, zero animals, zero readable text or logos.\n- Dual-mode: extract Layout Only from optional @image1 (ignoring realism/texture/labels) OR build from text brief and lock landmarks across camera angles.\n- Define an explicit Open Acting Area (front half of floor) and exact Camera Eye-Level / Horizon Line.\n- Architectural Scale Anchor: include a ${doorwayHeightM.toFixed(1)}m open adult doorway so character heights anchor to architecture, never crouching actors.\n- Always append verbatim STYLE and FINISH blocks from cartoon-master-style.\n`,
    },
    {
      skill_id: "cartoon-prop-sheet",
      path: "skills/cartoon-prop-sheet/SKILL.md",
      workspace_skill_path: ".agents/skills/cartoon-prop-sheet/SKILL.md",
      summary: "Front + 3/4 identical-scale 2-view prop sheets on warm light-grey with real cm dimensions, physical state & anti-drift exclusions.",
      content: `---\nname: cartoon-prop-sheet\ndescription: Generate front and 3/4 identical-scale prop sheets for ${showTitle}.\n---\n\n# Prop Sheet Rules\n- Two views (front + 3/4) at identical scale on flat warm light-grey (#D9D6D0).\n- State exact real-world dimensions (${propDimensionsCm}) and physical state (${propState}).\n- Optional @image1 controls design/proportions only (ignore photo lighting, texture, shadows, background).\n- Explicitly ban unintended text, barcodes, logos, or forbidden story objects (e.g. no ${forbiddenProp}).\n- Always append verbatim STYLE and FINISH blocks from cartoon-master-style.\n`,
    },
    {
      skill_id: "cartoon-animation-prompt",
      path: "skills/cartoon-animation-prompt/SKILL.md",
      workspace_skill_path: ".agents/skills/cartoon-animation-prompt/SKILL.md",
      summary: "4-reference scene start frames + 2-part timestamped hard-cut video prompts with @audioN voice locks, Mouthless Robot freeze rules & Part 1 -> Part 2 frame chaining.",
      content: `---\nname: cartoon-animation-prompt\ndescription: Compile 4-reference scene stills and 2-part voice-timed multi-shot animation prompts for ${showTitle}.\n---\n\n# Animation Prompt Rules\n- Build a 4-reference Scene Start Frame first (@image1 lead sheet, @image2 companion sheet, @image3 empty location plate, @image4 prop sheet) anchored to the ${doorwayHeightM.toFixed(1)}m doorway.\n- Bind every speaker to a locked voice reference (@audio1, @audio2) unchanged across every clip.\n- Chain Part 2 from a Part 1 close-up frame (@image1) + Part 1 wide (@image2) + identical character sheets (@image3/@image4) & voices.\n- Use timestamped hard cuts (0.0s, 2.7s, 4.6s...) and deliberate silence holds.\n- MOUTHLESS ROBOT LOCK: While a mouthless robot speaks, helmet and eye lights stay frozen (no nod, tilt, bob, or wobble).\n- Draft pass first (17s, 16:9, 480p, audio on) -> review -> upscale 1080p.\n- Always append verbatim STYLE and FINISH blocks from cartoon-master-style.\n`,
    },
  ];

  const masterStyleExtractorPrompt = [
    `Study the attached reference screenshots and describe one coherent, original 2D cartoon sitcom style that combines their visual characteristics for "${showTitle}".`,
    `Give each source equal weight, combine compatible features, and resolve differences into one consistent visual language covering linework, shape language, proportions, silhouettes, faces and expressions, colour relationships, shading, lighting, background perspective, materials, detail density, props, composition, and staging.`,
    `Separately describe the picture finish: intentional broadcast softness, pale line halo, subtle low-luminance grain, and restrained compression in large flat fills — without sharpening or polishing away those imperfections.`,
    `Distinguish drawing treatment (STYLE) from picture finish (FINISH). Identity references will control likeness, outfits, relative heights, and mechanical details; this guide controls how they are drawn.`,
    `Return ONLY the detailed style description with headings, without naming any source shows, studios, or artists.`,
  ].join("\n\n");

  const storyBeatsPrompt = [
    `PREMISE: ${premise}`,
    `TASK: Develop this premise into a tightly paced short animated comedy sketch (~36 seconds, split cleanly into Part 1 and Part 2) with visual comedy, crisp deadpan dialogue, a deliberate silence beat, and a clear payoff.`,
    `CONSTRAINTS: Keep all characters unnamed by role (e.g., "the man", "the robot") so the locked story remains reusable across any cast sheets. Keep the unseen McGuffin (${forbiddenProp}) completely off-screen.`,
    `OUTPUT FORMAT: Start with numbered Story Beats (Part 1 setup + Part 2 payoff), followed by a Shot List specifying camera framing, ordered actions, silence holds, and speaker dialogue lines.`,
  ].join("\n\n");

  const humanCharacterSheetPrompt = [
    `Flat 2D TV cartoon character sheet of ${lead.name}, an original character, in the master style.`,
    characterHasPhoto
      ? `REFERENCES @image1: ${lead.name}'s face photo. Identity only: head shape, hair shape and direction, brows, nose, ears, facial hair size. Ignore photo lighting, skin texture, eye colour, background, and room.`
      : `REFERENCES None (text-only brief — lock every silhouette, facial proportion, hair direction, and clothing invariant below for reuse across all episodes).`,
    `CHARACTER ${lead.name}, ${lead.height_m.toFixed(2)} m tall, about ${lead.head_heights} head heights, ${lead.visual_prompt}. Outfit: ${lead.outfit}. Asymmetries & invariants: ${lead.asymmetry_notes}`,
    `SHEET LAYOUT Front, three-quarter and side views at identical scale, side by side, standing in a neutral pose, arms relaxed, hands empty, deadpan expression. Simple horizontal head-height guide lines behind the figures. Plain flat warm light-grey background (#D9D6D0).`,
    `STYLE ${styleBlock}`,
    `FINISH ${finishBlock}`,
    `EXCLUSIONS No realistic face, no coloured irises, no skin shading or gradients. No enlarged or altered facial hair. No held objects, no text or labels, exactly one figure per view.`,
  ].join("\n\n");

  const outfitOnlyEditPrompt = [
    `Flat 2D TV cartoon character sheet OUTFIT-ONLY EDIT of the exact same cartoon character from @image1 (${lead.name}), in the same flat adult-animated-sitcom style, line weight, colours, and proportions.`,
    `REFERENCES @image1: ${lead.name}'s locked turnaround sheet. Preserve EXACT head shape, face length, hair height and direction, facial hair, big round eyes, build, height (${lead.height_m.toFixed(2)} m / ${lead.head_heights} head heights), 3-view layout (front, three-quarter, side), horizontal head-height guide lines, warm light-grey background, and figure size in frame. Ignore nothing about identity; change ONLY the clothing.`,
    `OUTFIT CHANGE ONLY Replace clothing exclusively with: ${outfitEditTarget}. Do NOT regenerate from a selfie or alter facial proportions.`,
    `STYLE ${styleBlock}`,
    `FINISH ${finishBlock}`,
    `EXCLUSIONS No face drift, no scale shift, no shading gradients, no extra views or characters, no unintended text or logos.`,
  ].join("\n\n");

  const robotCharacterSheetPrompt = [
    `Flat 2D TV cartoon character sheet of ${companion.name}, an original ${companion.species || "robot"}, in the master style.`,
    characterHasPhoto
      ? `REFERENCES @image1: ${companion.name}'s original sheet. Identity only: construction, proportions, parts, colours, markings, antenna sides, back details. Ignore 3D rendering, rust, grime, lighting, ruler, and expression panels.`
      : `REFERENCES None (text-only brief — lock every silhouette, seam line, joint ring, visor rule, and rear detail below).`,
    `CHARACTER ${companion.name}, ${Math.round((companion.height_m || 0.9) * 100)} cm to dome top, about ${companion.head_heights} head heights, ${companion.visual_prompt}. Chassis & finish: ${companion.outfit}. Asymmetries (character-relative): ${companion.asymmetry_notes} Back: collar band, high rectangular vent grille, lower dark service hatch, waist band.`,
    `SHEET LAYOUT Front, three-quarter, side, and REAR views (4 views) at identical scale, side by side, standing in a neutral pose, arms relaxed, hands empty, neutral visor eyes. Simple horizontal head-height guide lines behind the figures. Plain flat warm light-grey background (#D9D6D0).`,
    `STYLE ${styleBlock}`,
    `FINISH ${finishBlock}`,
    `EXCLUSIONS No face, pupils, or mouth on the visor. No mirrored or extra antennae, no rust, grime, or gloss. No held objects, no rulers or text labels, exactly one figure per view.`,
  ].join("\n\n");

  const emptyLocationPlatePrompt = [
    `Flat 2D TV cartoon background plate, empty ${locationName}, in the master style.`,
    locationMode === "photo"
      ? `REFERENCES @image1: ${locationName} photo. Layout only: ceiling slope, beams, shelving, furniture/box placement, floorboards, and light direction. Ignore photo realism, surface texture detail, and readable box or label writing.`
      : `REFERENCES None (text-only set design — lock every landmark, wall colour, furniture position, and lighting direction below so subsequent camera angles match).`,
    `LOCATION ${locationName}, daytime. Camera: master, medium-wide, eye level at standing chest height, facing the back wall. Horizon line locked to mid-shelf / backrest height near frame centre. Architectural scale anchor: open adult doorway (${doorwayHeightM.toFixed(1)} m tall) clearly visible on the end wall. Open acting area: front half of the floor kept completely clear for character staging. Light: soft directional daylight from frame left with one hard shadow tone under shelves and furniture; muted background palette so foreground characters read crisply.`,
    `STRICT EMPTY PLATE RULE Zero characters, zero people, zero animals, zero readable text, numbers, or brand logos.`,
    `STYLE ${styleBlock}`,
    `FINISH ${finishBlock}`,
    `EXCLUSIONS No characters, people, or animals. No faces in framed pictures or drawings. No text, numbers, or logos. No photographic texture or oversaturated orange.`,
  ].join("\n\n");

  const propSheetPrompt = [
    `Flat 2D TV cartoon prop sheet of ${propName}, in the master style.`,
    propHasPhoto
      ? `REFERENCES @image1: ${propName} photo. Design only: overall proportions, open flap/hinge angles, plain flat surfaces. Ignore photo lighting, corrugated/paper texture, shadows, and white background.`
      : `REFERENCES None (text-only prop brief — lock dimensions, colour fills, and silhouette details below across both views).`,
    `PROP ${propName}, real-world size ${propDimensionsCm}. Built from clean flat planes with muted flat midtone fills and at most one hard shadow tone on the shaded side. State: ${propState}.`,
    `SHEET LAYOUT Front view and three-quarter view at identical scale side by side, with identical contents and shape in both views. Plain flat warm light-grey background (#D9D6D0).`,
    `STYLE ${styleBlock}`,
    `FINISH ${finishBlock}`,
    `EXCLUSIONS No text, numbers, logos, tape, or barcodes. No paper/corrugated photographic texture, no gradients or gloss. No ${forbiddenProp} or extraneous objects, exactly one prop per view.`,
  ].join("\n\n");

  const sceneCompositorPrompt = [
    `Flat 2D TV cartoon scene still (video start frame), master style, ${locationName}.`,
    `REFERENCES @image1: ${lead.name}'s locked character sheet (Identity only: face, hair, facial hair, build, outfit, left-wrist accessories). @image2: ${companion.name}'s locked character sheet (Identity only: construction, proportions, markings, antennae, visor eyes; ignore ruler). @image3: empty ${locationName} location plate (Setting, architectural layout, materials, muted palette). @image4: ${propName} prop sheet (Prop design only, exactly one prop).`,
    `SCENE Medium-wide master framing at standing chest height matching @image3 (${locationName}), with the open ${doorwayHeightM.toFixed(1)} m adult doorway visible on frame right as the architectural scale anchor. Both characters occupy one midground floor plane. ${lead.name} stands/kneels frame-left, angled three-quarter toward frame-right, interacting with the @image4 prop (knee-high to ${lead.name}; upright ${lead.name} at ${lead.height_m.toFixed(2)} m nearly reaches the ${doorwayHeightM.toFixed(1)} m doorway top). ${companion.name} stands frame-right a few steps inside the doorway, feet flat, angled three-quarter toward frame-left, hands empty, dome top (${Math.round((companion.height_m || 0.9) * 100)} cm) under half the doorway height — anchored strictly to the doorway rather than ${lead.name}'s crouching posture. Preserve exact character-relative asymmetries (${lead.asymmetry_notes} ${companion.asymmetry_notes}). Foreground figures and prop read slightly cleaner and more saturated than the textured set.`,
    `STYLE ${styleBlock}`,
    `FINISH ${finishBlock}`,
    `EXCLUSIONS No ${forbiddenProp}, no second prop, no unintended text or logos. No mirrored antennae, markings, or wrist accessories. No mouth or white pupils on ${companion.name}'s visor. No extra characters.`,
  ].join("\n\n");

  const splitIdx = Math.max(1, Math.ceil(dialogueBeats.length / 2));
  const part1Beats = dialogueBeats.slice(0, splitIdx);
  const part2Beats = dialogueBeats.slice(splitIdx).length ? dialogueBeats.slice(splitIdx) : dialogueBeats.slice(-1);

  const animationPart1Prompt = [
    `Flat 2D TV cartoon clip (Part 1 — Setup), master style, static ${locationName} wide.`,
    `REFERENCES @image1: starting scene still (keep set, colours, prop, starting hand position). @image2: ${companion.name} height/wide scale anchor. @image3: ${lead.name}'s character sheet. @image4: ${companion.name}'s character sheet. @audio1: ${lead.name}'s voice sample. @audio2: ${companion.name}'s voice sample.`,
    `CAMERA Static wide matching @image1.`,
    `ACTION ${part1Beats
      .map(
        (b, i) =>
          `${i + 1}. ${b.speaker} (${b.audio_ref}) delivers line ${i + 1}${
            b.mouthless_lock ? "; helmet & eye lights stay completely frozen" : "; crisp deadpan sitcom posture"
          }.`
      )
      .join(" ")} Both hold at beat end for Part 2 handoff.`,
    `PERFORMANCE Quick pickups, no fidget. ${companion.name} is a mouthless robot; voice emanates from an internal speaker. While ${companion.name} speaks, helmet and eye lights stay frozen: no nod, tilt, bob, or wobble. At most one small stiff robotic arm gesture per line, then still.`,
    `DIALOGUE ${part1Beats.map((b, i) => `${i + 1}. ${b.speaker} (${b.audio_ref}): "${b.text}"`).join(" ")}`,
    `STYLE ${styleBlock}`,
    `FINISH ${finishBlock}`,
    `MAINTAIN CONSISTENCY ${lead.name} matches @image3 every frame (${lead.asymmetry_notes}). ${companion.name} matches @image4 every frame (${companion.asymmetry_notes}); no mouth, helmet and eye lights still whenever speaking.`,
    `EXCLUSIONS No ${forbiddenProp}, no extra characters, no music, no mouth/helmet/eye motion on ${companion.name} while speaking.`,
  ].join("\n\n");

  let p2Cursor = 0;
  const p2TimedActions = part2Beats.map((b, i) => {
    const ts = p2Cursor.toFixed(1);
    p2Cursor += Math.max(2.2, Math.min(3.4, b.text.split(/\s+/).length * 0.28));
    const shot = i === 0 ? "close-up (@image1)" : i === 1 ? "wide (@image2)" : `medium on ${b.speaker}`;
    return `${i + 1}. ${ts} s, ${shot}: ${b.speaker} delivers line ${i + 1}${
      b.mouthless_lock ? " (helmet frozen)" : " (deadpan reaction)"
    }.`;
  });
  p2TimedActions.push(`${part2Beats.length + 1}. ${p2Cursor.toFixed(1)} s: 1.6 s deadpan silence hold before payoff reaction.`);

  const animationPart2Prompt = [
    `Flat 2D TV cartoon clip (Part 2 — Payoff), master style.`,
    `REFERENCES @image1: start frame (${companion.name} close-up extracted from Part 1). @image2: Part 1 wide (spatial poses & doorway scale). @image3: ${lead.name}'s character sheet. @image4: ${companion.name}'s character sheet. @audio1: ${lead.name}'s voice sample. @audio2: ${companion.name}'s voice sample.`,
    `CAMERA Static shots, hard cuts: close-up as @image1, wide as @image2, medium on ${lead.name}.`,
    `ACTION ${p2TimedActions.join(" ")}`,
    `PERFORMANCE Quick pickups; hold only the silence beat. ${companion.name} is a mouthless robot; voice from an internal speaker. While speaking, helmet and eye lights stay frozen: no nod, tilt, bob, or wobble. At most one small stiff robotic arm gesture, then still.`,
    `DIALOGUE ${part2Beats.map((b, i) => `${i + 1}. ${b.speaker} (${b.audio_ref}): "${b.text}"`).join(" ")}`,
    `STYLE ${styleBlock}`,
    `FINISH ${finishBlock}`,
    `MAINTAIN CONSISTENCY ${lead.name} matches @image3 every frame (${lead.asymmetry_notes}). ${companion.name} matches @image4 every frame (${companion.asymmetry_notes}); no mouth.`,
    `EXCLUSIONS No ${forbiddenProp}, no visor swirl or mouth/helmet motion on ${companion.name} while speaking, no face colour shift on ${lead.name}, no music.`,
  ].join("\n\n");

  const generationSettings = {
    sheets_and_stills: {
      recommended_model: "Nano Banana 2.1 (or local RTX SDXL)",
      aspect_ratio: "16:9",
      resolution: "4K (local fallback 1024x576)",
    },
    video_clips: {
      recommended_model: "Seedance 2.5 Draft (or local FFmpeg Broadcast FINISH)",
      clip_duration_sec: 17,
      aspect_ratio: "16:9",
      draft_resolution: "480p",
      audio_enabled: true,
      upscale_target: "1080p after timing & consistency approval",
    },
    voices: {
      recommended_provider: "Fish Audio / Recorded Voice / Local Edge-TTS",
      bindings: [
        { token: "@audio1", speaker: lead.name, voice: lead.voice },
        { token: "@audio2", speaker: companion.name, voice: companion.voice },
      ],
    },
  };

  return {
    show_title: showTitle,
    preset_id: preset.id,
    preset_name: preset.name,
    location_name: locationName,
    location_mode: locationMode,
    doorway_height_m: doorwayHeightM,
    prop_name: propName,
    prop_dimensions_cm: propDimensionsCm,
    forbidden_prop: forbiddenProp,
    cast,
    style_block: styleBlock,
    finish_block: finishBlock,
    visual_style_md: visualStyleMd,
    skills,
    live_skills_installed: skills.map((s) => s.workspace_skill_path),
    dialogue_beats: dialogueBeats,
    generation_settings: generationSettings,
    prompts: {
      master_style_extractor: masterStyleExtractorPrompt,
      story_beats_prompt: storyBeatsPrompt,
      human_character_sheet: humanCharacterSheetPrompt,
      outfit_only_edit: outfitOnlyEditPrompt,
      robot_character_sheet: robotCharacterSheetPrompt,
      empty_location_plate: emptyLocationPlatePrompt,
      prop_sheet: propSheetPrompt,
      scene_compositor: sceneCompositorPrompt,
      animation_part1: animationPart1Prompt,
      animation_part2: animationPart2Prompt,
    },
  };
}

async function renderFallbackEmptyPlatePng(outPath, { showTitle, locationName, doorwayHeightM, cast, accentHex }) {
  const fontOpt = resolveDrawtextFontOption();
  await runFfmpegAsync(
    [
      "-y",
      "-f", "lavfi",
      "-i", "color=c=#d9d6d0:s=1280x720:d=0.1",
      "-vf",
      [
        `drawbox=x=0:y=0:w=1280:h=380:color=#c8c3b8@1:t=fill`,
        `drawbox=x=0:y=380:w=1280:h=340:color=#a89f91@1:t=fill`,
        `drawbox=x=110:y=110:w=170:h=290:color=#27272a@1:t=fill`,
        `drawbox=x=118:y=118:w=154:h=274:color=#3f3f46@1:t=fill`,
        `drawbox=x=0:y=380:w=1280:h=2:color=${accentHex}@0.85:t=fill`,
        `drawbox=x=0:y=0:w=1280:h=58:color=#18181b@0.92:t=fill`,
        `drawbox=x=0:y=662:w=1280:h=58:color=#18181b@0.92:t=fill`,
        `drawtext=${fontOpt}text='${escapeDrawtext(`${showTitle.toUpperCase()} · EMPTY LOCATION PLATE (${doorwayHeightM.toFixed(1)}m DOORWAY)`)}':x=32:y=18:fontsize=20:fontcolor=white`,
        `drawtext=${fontOpt}text='${escapeDrawtext(`${locationName} · ${cast[0]?.name || "Dan"} & ${cast[1]?.name || "Bruiser"} Scale Locked`)}':x=32:y=680:fontsize=15:fontcolor=#e4e4e7`,
      ].join(","),
      "-frames:v", "1",
      outPath,
    ],
    { timeoutMs: 25_000, label: "cartoon-empty-plate" }
  );
}

async function renderFallbackCharacterShotPng(outPath, { shotKey, locationName, cast, accentHex }) {
  const fontOpt = resolveDrawtextFontOption();
  const dan = cast[0] || DEFAULT_CARTOON_CAST[0];
  const bot = cast[1] || DEFAULT_CARTOON_CAST[1];
  const boxes = [
    `drawbox=x=0:y=0:w=1280:h=410:color=#cbbda6@1:t=fill`,
    `drawbox=x=0:y=410:w=1280:h=310:color=#8c7a64@1:t=fill`,
    // Attic doorway
    `drawbox=x=92:y=120:w=150:h=290:color=#3b352e@1:t=fill`,
  ];
  if (shotKey === "wide" || shotKey === "human_cu") {
    const cx = shotKey === "human_cu" ? 560 : 410;
    const headY = shotKey === "human_cu" ? 130 : 190;
    // Stylized Dan cartoon silhouette (head, eyes, moustache, olive overshirt)
    boxes.push(
      `drawbox=x=${cx - 10}:y=${headY + 125}:w=170:h=250:color=#4d5d42@1:t=fill`,
      `drawbox=x=${cx + 15}:y=${headY}:w=120:h=130:color=#f2c9a0@1:t=fill`,
      `drawbox=x=${cx + 15}:y=${headY - 20}:w=120:h=36:color=#4a3525@1:t=fill`,
      `drawbox=x=${cx + 38}:y=${headY + 42}:w=30:h=26:color=white@1:t=fill`,
      `drawbox=x=${cx + 76}:y=${headY + 42}:w=30:h=26:color=white@1:t=fill`,
      `drawbox=x=${cx + 50}:y=${headY + 52}:w=8:h=8:color=black@1:t=fill`,
      `drawbox=x=${cx + 88}:y=${headY + 52}:w=8:h=8:color=black@1:t=fill`,
      `drawbox=x=${cx + 46}:y=${headY + 86}:w=56:h=12:color=#4a3525@1:t=fill`
    );
  }
  if (shotKey === "wide" || shotKey === "robot_cu") {
    const rx = shotKey === "robot_cu" ? 540 : 760;
    const ry = shotKey === "robot_cu" ? 185 : 290;
    // Stylized Bruiser robot silhouette (steel-blue dome, frozen cyan visor, antennae, 07)
    boxes.push(
      `drawbox=x=${rx + 56}:y=${ry - 42}:w=8:h=46:color=#334155@1:t=fill`,
      `drawbox=x=${rx + 126}:y=${ry - 34}:w=8:h=38:color=#334155@1:t=fill`,
      `drawbox=x=${rx}:y=${ry}:w=190:h=115:color=#4b6b8a@1:t=fill`,
      `drawbox=x=${rx + 26}:y=${ry + 32}:w=138:h=48:color=#0f172a@1:t=fill`,
      `drawbox=x=${rx + 46}:y=${ry + 46}:w=34:h=18:color=#22d3ee@1:t=fill`,
      `drawbox=x=${rx + 110}:y=${ry + 46}:w=34:h=18:color=#22d3ee@1:t=fill`,
      `drawbox=x=${rx + 10}:y=${ry + 120}:w=170:h=170:color=#3b556e@1:t=fill`
    );
  }
  boxes.push(
    `drawtext=${fontOpt}text='${escapeDrawtext(`${shotKey === "wide" ? `${dan.name} + ${bot.name} TWO-SHOT` : shotKey === "robot_cu" ? `${bot.name} FROZEN VISOR CLOSE-UP` : `${dan.name} CLOSE-UP`} · ${locationName}`)}':x=36:y=22:fontsize=18:fontcolor=${accentHex}`
  );
  await runFfmpegAsync(
    ["-y", "-f", "lavfi", "-i", "color=c=#d9d6d0:s=1280x720:d=0.1", "-vf", boxes.join(","), "-frames:v", "1", outPath],
    { timeoutMs: 25_000, label: `cartoon-shot-${shotKey}` }
  );
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
const asInp = (opts: unknown): any => (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;

export function compileMusicVideoBlueprint(opts: unknown): unknown {
  return compileMusicVideoBlueprintCore(asInp(opts));
}
export function compileCartoonShowBible(opts: unknown): unknown {
  return compileCartoonShowBibleCore(asInp(opts));
}
