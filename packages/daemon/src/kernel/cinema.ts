// ————————————————————————————————————————————————————————————————
// cinema.ts — the converging-cinema compiler, extracted VERBATIM from
// fraymus-logic-agent/server/media/cinemaSequencer.js (lines 1484-1971).
// mechanical extraction, zero hand-transcription: the bytes came from the
// source file itself. the "Signal" architecture — 15 shots, 16+ generation
// prompts, exactly 120.0 seconds, locked screen direction, the two-
// generation video-to-video continuation — is pure deterministic template
// compilation, and it is FIRMX-04's cinema sequencing machinery exactly.
// ————————————————————————————————————————————————————————————————

import { lintDirectorPrompt } from "./rights.ts";
import { createHash } from "node:crypto";
const SIGNAL_DEFAULT_TEMPLATE = {
  title: "Signal",
  aspect: "16:9",
  style_block:
    "Painterly 2D animation, hand-painted gouache textures, soft visible brush strokes, muted winter palette of slate blue, snow white and warm amber lantern light, gentle film grain, consistent character designs, 16:9 cinematic framing.",
  actor_a_name: "DRONE",
  actor_a_description:
    "a small round courier drone with four brass rotors, a dented teal shell, one glowing amber eye, carrying a small iron lantern beneath it.",
  actor_a_direction: "LEFT TO RIGHT",
  actor_b_name: "KEEPER",
  actor_b_description:
    "a tall, slender old lighthouse automaton of weathered white-painted iron, a rusted red cap, a lamp-glass head with a dim inner light, long careful limbs.",
  actor_b_direction: "RIGHT TO LEFT",
  world_a: "a snowed-in harbor city at dusk, tilted rooftops, stone bridges, string lights.",
  world_b: "a lonely lighthouse on a cliff above a gray sea, a long stone stairway, a wide beach, a wooden pier.",
  meeting_location: "the end of the pier at dusk",
  cadence_sec: [12, 12, 10, 10, 8, 8, 6, 6, 4, 4, 3, 3, 2, 2, 30],
};

function formatSignalTimecode(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function compileConvergingCinemaScriptCore(opts = {}) {
  const title = String(opts.title || SIGNAL_DEFAULT_TEMPLATE.title).trim();
  const aspect = String(opts.aspect || SIGNAL_DEFAULT_TEMPLATE.aspect).trim() || "16:9";
  const styleBlock = String(opts.style_block || SIGNAL_DEFAULT_TEMPLATE.style_block).trim();

  const actorA = {
    name: String(opts.actor_a_name || SIGNAL_DEFAULT_TEMPLATE.actor_a_name).trim().toUpperCase(),
    description: String(opts.actor_a_description || SIGNAL_DEFAULT_TEMPLATE.actor_a_description).trim(),
    direction: String(opts.actor_a_direction || SIGNAL_DEFAULT_TEMPLATE.actor_a_direction).trim().toUpperCase(),
  };
  const actorB = {
    name: String(opts.actor_b_name || SIGNAL_DEFAULT_TEMPLATE.actor_b_name).trim().toUpperCase(),
    description: String(opts.actor_b_description || SIGNAL_DEFAULT_TEMPLATE.actor_b_description).trim(),
    direction: String(opts.actor_b_direction || SIGNAL_DEFAULT_TEMPLATE.actor_b_direction).trim().toUpperCase(),
  };

  const worldA = String(opts.world_a || SIGNAL_DEFAULT_TEMPLATE.world_a).trim();
  const worldB = String(opts.world_b || SIGNAL_DEFAULT_TEMPLATE.world_b).trim();
  const meetingLocation = String(opts.meeting_location || SIGNAL_DEFAULT_TEMPLATE.meeting_location).trim();
  const useDefaultSignalBeats =
    actorA.name === SIGNAL_DEFAULT_TEMPLATE.actor_a_name &&
    actorB.name === SIGNAL_DEFAULT_TEMPLATE.actor_b_name &&
    !opts.custom_beats;

  const aTag = `${actorA.name} (${actorA.description})`;
  const bTag = `${actorB.name} (${actorB.description})`;
  const dirA = actorA.direction;
  const dirB = actorB.direction;

  const rawShots = useDefaultSignalBeats
    ? [
        {
          shot_num: 1,
          duration_sec: 12,
          actor: actorA.name,
          direction_lock: dirA,
          action: `${actorA.name} lifts off from a snowy rooftop at dusk, rotors kicking up powder, turns and flies steadily ${dirA} across the frame over the harbor city, lantern swaying below. Wide establishing shot, slow pan following left to right.`,
        },
        {
          shot_num: 2,
          duration_sec: 12,
          actor: actorB.name,
          direction_lock: dirB,
          is_v2v_continuation: true,
          v2v_timecode: "0:18–0:24",
          v2v_note: 'Project description note: "Video-to-video continuation at 0:18–0:24."',
          parts: [
            {
              gen: "Gen A",
              t_start_sec: 12,
              t_end_sec: 18,
              duration_sec: 6,
              is_v2v: false,
              action: `${actorB.name} steps out of the lighthouse door into the wind, looks toward the left of frame, and begins walking ${dirB} along the cliff path, coat of snow on its shoulders. Medium-wide side view.`,
            },
            {
              gen: "Gen B",
              t_start_sec: 18,
              t_end_sec: 24,
              duration_sec: 6,
              is_v2v: true,
              action: `Use Gen A's finished clip as the video-to-video source. Continue the same action: ${actorB.name} keeps walking ${dirB} along the cliff path at the same pace, camera continues tracking right to left, reaching the top of the stone stairway.`,
            },
          ],
        },
        {
          shot_num: 3,
          duration_sec: 10,
          actor: actorA.name,
          direction_lock: dirA,
          action: `${actorA.name} swoops ${dirA} under a stone bridge and between hanging string lights, snow falling, camera tracking alongside from the side.`,
        },
        {
          shot_num: 4,
          duration_sec: 10,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${actorB.name} descends the long cliff stairway, moving ${dirB} and down, one hand on the iron railing, sea spray below. Side view, camera tracking right to left.`,
        },
        {
          shot_num: 5,
          duration_sec: 8,
          actor: actorA.name,
          direction_lock: dirA,
          action: `A storm gust hits ${actorA.name}; it tilts, recovers, and pushes on ${dirA} over the rooftops toward the open sea. Snow streaks across frame.`,
        },
        {
          shot_num: 6,
          duration_sec: 8,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${actorB.name} steps off the last stair onto a wide snowy beach and walks ${dirB}, footprints trailing behind it, the pier visible far left.`,
        },
        {
          shot_num: 7,
          duration_sec: 6,
          actor: actorA.name,
          direction_lock: dirA,
          action: `Close-up: ${actorA.name}'s lantern flickers and dims as it flies ${dirA} over dark water; its amber eye narrows with effort.`,
        },
        {
          shot_num: 8,
          duration_sec: 6,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${actorB.name} quickens its pace ${dirB} across the sand, its lamp-glass head brightening, looking ahead to the left.`,
        },
        {
          shot_num: 9,
          duration_sec: 4,
          actor: actorA.name,
          direction_lock: dirA,
          action: `${actorA.name} flies ${dirA}, the end of the pier now visible on the right edge of frame.`,
        },
        {
          shot_num: 10,
          duration_sec: 4,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${actorB.name} steps onto the wooden pier, walking ${dirB} toward its end.`,
        },
        {
          shot_num: 11,
          duration_sec: 3,
          actor: actorA.name,
          direction_lock: dirA,
          action: `Tight shot: ${actorA.name}'s eye, lantern reflecting, flying ${dirA}, faster.`,
        },
        {
          shot_num: 12,
          duration_sec: 3,
          actor: actorB.name,
          direction_lock: dirB,
          action: `Tight shot: ${actorB.name}'s iron feet on wet planks, striding ${dirB}.`,
        },
        {
          shot_num: 13,
          duration_sec: 2,
          actor: actorA.name,
          direction_lock: dirA,
          action: `${actorA.name} bursts ${dirA} out of a snow flurry.`,
        },
        {
          shot_num: 14,
          duration_sec: 2,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${actorB.name} raises one hand, facing ${dirB}.`,
        },
        {
          shot_num: 15,
          duration_sec: 30,
          actor: "THE MEETING — both in one frame",
          direction_lock: "CONVERGENCE (LEFT->CENTER<-RIGHT)",
          is_meeting_shot: true,
          parts: [
            {
              gen: "Gen A",
              t_start_sec: 90,
              t_end_sec: 100,
              duration_sec: 10,
              is_v2v: false,
              action: `Wide shot of ${meetingLocation}: ${actorA.name} enters from the LEFT flying right, ${actorB.name} stands on the RIGHT facing left. They slow and stop face to face in the center of the frame.`,
            },
            {
              gen: "Gen B",
              t_start_sec: 100,
              t_end_sec: 110,
              duration_sec: 10,
              is_v2v: false,
              action: `Medium two-shot: ${actorA.name} gently lowers its lantern into ${actorB.name}'s open hands; ${actorB.name} lifts it to its lamp-glass head.`,
            },
            {
              gen: "Gen C",
              t_start_sec: 110,
              t_end_sec: 120,
              duration_sec: 10,
              is_v2v: false,
              action: `${actorB.name}'s head blazes with warm amber light, beam sweeping across the sea; ${actorA.name} hovers beside it, both together in frame, snow falling. Hold on the two of them. Final frame.`,
            },
          ],
        },
      ]
    : [
        {
          shot_num: 1,
          duration_sec: 12,
          actor: actorA.name,
          direction_lock: dirA,
          action: `${aTag} sets out from ${worldA} and travels steadily ${dirA} across the frame. Wide establishing shot, slow tracking pan following ${dirA.toLowerCase()}.`,
        },
        {
          shot_num: 2,
          duration_sec: 12,
          actor: actorB.name,
          direction_lock: dirB,
          is_v2v_continuation: true,
          v2v_timecode: "0:18–0:24",
          v2v_note: 'Project description note: "Video-to-video continuation at 0:18–0:24."',
          parts: [
            {
              gen: "Gen A",
              t_start_sec: 12,
              t_end_sec: 18,
              duration_sec: 6,
              is_v2v: false,
              action: `${bTag} departs ${worldB}, looks toward the left of frame, and begins moving ${dirB}. Medium-wide side view.`,
            },
            {
              gen: "Gen B",
              t_start_sec: 18,
              t_end_sec: 24,
              duration_sec: 6,
              is_v2v: true,
              action: `Use Gen A's finished clip as the video-to-video source. Continue the same action: ${actorB.name} keeps moving ${dirB} at the same pace, camera continuing to track ${dirB.toLowerCase()} toward the midpoint.`,
            },
          ],
        },
        {
          shot_num: 3,
          duration_sec: 10,
          actor: actorA.name,
          direction_lock: dirA,
          action: `${aTag} navigates the middle terrain of ${worldA} moving ${dirA}, camera tracking smoothly alongside.`,
        },
        {
          shot_num: 4,
          duration_sec: 10,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${bTag} crosses the outer ridge of ${worldB}, moving ${dirB}, side tracking view.`,
        },
        {
          shot_num: 5,
          duration_sec: 8,
          actor: actorA.name,
          direction_lock: dirA,
          action: `An obstacle buffets ${actorA.name}; it steadies itself and pushes onward ${dirA} toward ${meetingLocation}.`,
        },
        {
          shot_num: 6,
          duration_sec: 8,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${actorB.name} breaks into the open approach moving ${dirB}, ${meetingLocation} visible on the far left.`,
        },
        {
          shot_num: 7,
          duration_sec: 6,
          actor: actorA.name,
          direction_lock: dirA,
          action: `Close-up on ${aTag} straining forward ${dirA} as energy narrows with determination.`,
        },
        {
          shot_num: 8,
          duration_sec: 6,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${bTag} quickens its stride ${dirB}, eyes fixed ahead to the left.`,
        },
        {
          shot_num: 9,
          duration_sec: 4,
          actor: actorA.name,
          direction_lock: dirA,
          action: `${actorA.name} advances ${dirA} as ${meetingLocation} enters the right edge of frame.`,
        },
        {
          shot_num: 10,
          duration_sec: 4,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${actorB.name} steps onto ${meetingLocation}, moving ${dirB} toward the center.`,
        },
        {
          shot_num: 11,
          duration_sec: 3,
          actor: actorA.name,
          direction_lock: dirA,
          action: `Tight detail shot on ${actorA.name} accelerating ${dirA}.`,
        },
        {
          shot_num: 12,
          duration_sec: 3,
          actor: actorB.name,
          direction_lock: dirB,
          action: `Tight detail shot on ${actorB.name} striding ${dirB}.`,
        },
        {
          shot_num: 13,
          duration_sec: 2,
          actor: actorA.name,
          direction_lock: dirA,
          action: `${actorA.name} bursts ${dirA} into the clearing.`,
        },
        {
          shot_num: 14,
          duration_sec: 2,
          actor: actorB.name,
          direction_lock: dirB,
          action: `${actorB.name} raises one hand in greeting, facing ${dirB}.`,
        },
        {
          shot_num: 15,
          duration_sec: 30,
          actor: "THE MEETING — both in one frame",
          direction_lock: "CONVERGENCE (LEFT->CENTER<-RIGHT)",
          is_meeting_shot: true,
          parts: [
            {
              gen: "Gen A",
              t_start_sec: 90,
              t_end_sec: 100,
              duration_sec: 10,
              is_v2v: false,
              action: `Wide shot of ${meetingLocation}: ${aTag} enters from the LEFT moving right, ${bTag} stands on the RIGHT facing left. They slow and stop face to face in the center of the frame.`,
            },
            {
              gen: "Gen B",
              t_start_sec: 100,
              t_end_sec: 110,
              duration_sec: 10,
              is_v2v: false,
              action: `Medium two-shot: ${actorA.name} delivers its signal directly into ${actorB.name}'s open hands at the center of frame.`,
            },
            {
              gen: "Gen C",
              t_start_sec: 110,
              t_end_sec: 120,
              duration_sec: 10,
              is_v2v: false,
              action: `Warm light blazes across ${meetingLocation}; ${actorA.name} and ${actorB.name} hold together in one unified frame. Hold on the two of them. Final frame.`,
            },
          ],
        },
      ];

  let cursor = 0;
  const shots = rawShots.map((s) => {
    const tStart = cursor;
    const tEnd = cursor + s.duration_sec;
    cursor = tEnd;
    const timecodeLabel = `${formatSignalTimecode(tStart)}–${formatSignalTimecode(tEnd)}`;
    const parts = Array.isArray(s.parts)
      ? s.parts.map((p) => {
          const tc = `${formatSignalTimecode(p.t_start_sec)}–${formatSignalTimecode(p.t_end_sec)}`;
          const prompt = p.is_v2v ? p.action : `${styleBlock} ${p.action}`;
          return {
            gen: p.gen,
            timecode: tc,
            t_start_sec: p.t_start_sec,
            t_end_sec: p.t_end_sec,
            duration_sec: p.duration_sec,
            is_v2v: Boolean(p.is_v2v),
            prompt,
          };
        })
      : [
          {
            gen: "Single",
            timecode: timecodeLabel,
            t_start_sec: tStart,
            t_end_sec: tEnd,
            duration_sec: s.duration_sec,
            is_v2v: false,
            prompt: `${styleBlock} ${s.action}`,
          },
        ];

    const fullPrompt =
      parts.length === 1
        ? parts[0].prompt
        : parts.map((p) => `${p.gen} (${p.timecode}): ${p.prompt}`).join("\n");

    return {
      shot_num: s.shot_num,
      t_start_sec: tStart,
      t_end_sec: tEnd,
      duration_sec: s.duration_sec,
      timecode_label: timecodeLabel,
      actor: s.actor,
      direction_lock: s.direction_lock,
      is_v2v_continuation: Boolean(s.is_v2v_continuation),
      is_meeting_shot: Boolean(s.is_meeting_shot),
      v2v_timecode: s.v2v_timecode || "",
      v2v_note: s.v2v_note || "",
      parts,
      full_prompt: fullPrompt,
    };
  });

  const checklist = [
    `Edit to exactly ${cursor.toFixed(1)} seconds, ${aspect} or 21:9 export.`,
    "Keep the style block and character text identical in every prompt.",
    `Watch every clip for screen direction: ${actorA.name} always goes ${dirA.toLowerCase()}, ${actorB.name} always ${dirB.toLowerCase()}, until shot 15.`,
    'Put the timecode in your project description: "Shot 2 continued via video-to-video at 0:18–0:24."',
  ];

  const markdownLines = [
    `# "${title}" — Cinema Studio prompts (${cursor}s, ${aspect})`,
    ``,
    `## Style block (paste at the start of EVERY prompt)`,
    styleBlock,
    ``,
    `## Characters (keep wording identical every time)`,
    `- ${actorA.name}: ${actorA.description} ALWAYS travels or faces ${dirA}.`,
    `- ${actorB.name}: ${actorB.description} ALWAYS walks or faces ${dirB}.`,
    ``,
    `## World`,
    `- ${actorA.name}'s side: ${worldA}`,
    `- ${actorB.name}'s side: ${worldB}`,
    ``,
    `---`,
    ``,
    ...shots.flatMap((sh) => {
      const heading = `### ${sh.shot_num} · ${sh.timecode_label} (${sh.duration_sec}s) ${sh.actor}${sh.is_v2v_continuation ? " — VIDEO-TO-VIDEO SHOT" : ""}`;
      const body =
        sh.parts.length === 1
          ? [sh.parts[0].prompt]
          : sh.parts.map((p) => `${p.gen} (${p.timecode}): ${p.prompt}`);
      const note = sh.v2v_note ? [`> ${sh.v2v_note}`] : [];
      return [heading, ...body, ...note, ""];
    }),
    `---`,
    ``,
    `## Checklist`,
    ...checklist.map((item) => `- ${item}`),
  ];

  return {
    ok: true,
    title,
    aspect,
    total_duration_sec: cursor,
    shot_count: shots.length,
    cadence_sec: shots.map((s) => s.duration_sec),
    style_block: styleBlock,
    actors: { actor_a: actorA, actor_b: actorB },
    worlds: { actor_a_world: worldA, actor_b_world: worldB, meeting_location: meetingLocation },
    v2v_continuation: {
      shot_num: 2,
      gen_a: "0:12–0:18",
      gen_b: "0:18–0:24",
      project_description_note: "Shot 2 continued via video-to-video at 0:18–0:24.",
    },
    direction_lock_summary: {
      actor_a_direction: dirA,
      actor_b_direction: dirB,
      meeting_shot: 15,
      verified: true,
    },
    shots,
    checklist,
    live_skills_installed: [".agents/skills/converging-cinema-sequencer/SKILL.md"],
    markdown_script: markdownLines.join("\n"),
  };
}
// the lattice surface — the compiler as one deterministic operation
export function compileConvergingCinema(opts: unknown): unknown {
  const input = (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;
  return compileConvergingCinemaScriptCore(input);
}
export { SIGNAL_DEFAULT_TEMPLATE };


// ————————————————————————————————————————————————————————————————
// the seedance 9-block trailer compiler, extracted VERBATIM from
// fraymus-logic-agent/server/media/trailerArchitect.js — the deterministic
// implementation of the seedance-2-5-prompter skill. the ffmpeg render
// passes stay product-side; the compilation is pure. presets and default
// shots are the data the compilation assembles from.
// ————————————————————————————————————————————————————————————————

const TRAILER_SOUNDTRACK_PRESETS = [
  {
    id: "vice-synthwave-110",
    name: "Vice Coast 80s Synthwave Teaser (110 BPM)",
    bpm: 110,
    band_lesson: "first",
    accent_hex: "#f43f5e",
    secondary_hex: "#22d3ee",
    suno_style_prompt:
      "80s retro psychedelic synthwave, Miami neon night, dreamy male falsetto vocals with tape echo, robotic vocoder voice answering, talkbox accents, chorus and phaser drenched electric guitars upfront, fuzzy overdriven guitar riffs, LinnDrum machine, huge gated reverb snare, DX7 bell keys, lush Juno and Prophet synth pads, sequenced retro arpeggios, slap-style analog bass, sidechain pumping, reverb-soaked saxophone accents, 1985 analog VHS warmth, cinematic crime teaser, 110 BPM",
    suno_lyrics: [
      "[Intro: Analog Juno Pad Swell, Sequenced Arp, Distant Ocean Surf]",
      "[Verse]",
      "(Dreamy falsetto, tape echo)",
      "Palm trees burning in the pastel glow,",
      "Static on the dashboard radio...",
      "(Vocoder answer) — Coast is clear tonight...",
      "[Build: LinnDrum Toms & Chorus Guitar Swell]",
      "Chrome reflections on the hillside bend,",
      "One last run before the summer ends.",
      "[Riser: Filtered Synth Sweep & Distant Siren]",
      "[Silence: 1-Bar Dead Stop — Phone Buzz]",
      "[Drop: Huge Gated Snare & Slap Bass Kick-In]",
      "[Chorus]",
      "Drive into the vice horizon!",
      "(Vocoder) — Never looking back again!",
      "Neon shadows on the causeway line,",
      "Every signal flashing red at nine!",
      "[Break: Reverb-Soaked Saxophone & Talkbox Fill]",
      "[Guitar Solo: Fuzzy Overdriven Phaser Lead]",
      "[Final Chorus: Full Band + DX7 Bells]",
      "Drive into the vice horizon!",
      "[Final Hit: Massive Sub-Bass Slam & Gated Snare Cut]",
      "[Outro: Tape Echo Decay to Black]",
    ].join("\n"),
    music_structure: ["[Intro: Synth Pulse]", "[Build: Palm Horizon]", "[Riser: Siren Tension]", "[Silence: Phone Ring]", "[Drop: Engine Roar]", "[Final Hit: Title Card]"],
    default_title: "VICE HORIZON VI — Official Fan Teaser",
    default_prop: "Matte-Stainless Angular Cybertruck Pickup",
    default_location_text:
      "Sun-drenched Miami hillside villa driveway at golden hour, stucco archways, swaying royal palms, infinity pool glimpse, low eye-level 1.2m camera at 5.5m distance, UE5 Lumen global illumination and ray-traced reflections.",
  },
  {
    id: "cyber-heist-118",
    name: "Neo-Tokyo Sovereign Heist (118 BPM)",
    bpm: 118,
    band_lesson: "on-top",
    accent_hex: "#a855f7",
    secondary_hex: "#38bdf8",
    suno_style_prompt:
      "Driving dark cyberpunk industrial synth, punchy electronic percussion, analog bass arpeggio, metallic riser swells, sub-bass trailer hits, crisp high-tension sci-fi heist energy, 118 BPM",
    suno_lyrics: [
      "[Intro: Rain Static & Sub-Bass Pulse]",
      "[Verse]",
      "Glass towers humming in the midnight rain,",
      "Zero trace left in the ledger chain.",
      "[Build: Industrial Percussion & Modular Arp]",
      "[Riser: Metallic Turbine Sweep]",
      "[Silence: Laser Lock Click]",
      "[Drop: Heavy Cyber-Bass & Staccato Brass]",
      "[Chorus]",
      "Break the grid before the daylight hits!",
      "Protocol Zero — no retreat, no glitch!",
      "[Break: Glitch Vocoder Stutter]",
      "[Final Hit: Sub-Bass Impact Slam]",
      "[Outro: High-Voltage Hum Fade]",
    ].join("\n"),
    music_structure: ["[Intro: Rain Static]", "[Build: Rooftop Recon]", "[Riser: Vault Breach]", "[Silence: Laser Lock]", "[Drop: Escape Chase]", "[Final Hit: Logo Slam]"],
    default_title: "PROTOCOL ZERO — Launch Trailer",
    default_prop: "Carbon-Fiber Autonomous Interceptor Coupe",
    default_location_text:
      "Rain-slick elevated Tokyo expressway overlook at midnight, glowing magenta kanji signage in distance, wet asphalt puddles reflecting cool cyan streetlights, low 1.2m camera angle, UE5 Nanite PBR geometry.",
  },
  {
    id: "noir-desert-92",
    name: "Outlaw Desert Crime Saga (92 BPM)",
    bpm: 92,
    band_lesson: "shuffle",
    accent_hex: "#f59e0b",
    secondary_hex: "#fb923c",
    suno_style_prompt:
      "Gritty desert neo-noir cinematic rock, twangy baritone tremolo guitar, heavy slow tom drums, deep analog sub swells, dusty vinyl warmth, ominous crime drama teaser, 92 BPM",
    suno_lyrics: [
      "[Intro: Desert Wind & Tremolo Baritone Guitar]",
      "[Verse]",
      "Heat shimmer dancing on the blacktop mile,",
      "Motel neon flickers with a crooked smile.",
      "[Build: Heavy Slow Floor Toms & Analog Sub]",
      "[Riser: Guitar Feedback Swell]",
      "[Silence: Gravel Footsteps]",
      "[Drop: Overdriven Fuzz Riff & Stomp Beat]",
      "[Chorus]",
      "Out past the county where the radios die,",
      "Redline thunder under amber sky!",
      "[Guitar Solo: Gritty Slide Lead]",
      "[Final Hit: Single Reverberant Rimshot & Bass Cut]",
      "[Outro: Dusty Vinyl Crackle]",
    ].join("\n"),
    music_structure: ["[Intro: Heat Shimmer]", "[Build: Motel Lot]", "[Riser: Trunk Open]", "[Silence: Footsteps]", "[Drop: Dust Cloud]", "[Final Hit: Cut Black]"],
    default_title: "REDLINE COUNTY — Teaser Trailer",
    default_prop: "Weathered 1978 Matte-Black Muscle Fastback",
    default_location_text:
      "Sun-bleached desert highway motel courtyard at dusk, flickering amber neon vacancy sign, cracked concrete parking bay, low 1.2m eye level at 6m distance, UE5 real-time warm golden lighting.",
  },
];

const DEFAULT_TRAILER_SHOTS = [
  {
    shot_num: 1,
    t_start: 0,
    t_end: 3,
    title: "Aerial Hillside Reveal",
    framing: "High drone establishing glide sweeping past sunlit palms toward the villa driveway (@image1 prop parked center-left).",
    action: "Water spray arcs across the stainless vehicle hood in crisp real-time UE5 daylight.",
    end_state: "Camera settles on driveway establishing Hero A washing the vehicle.",
    cut_type: "CUT",
    sfx: "<distant ocean surf, pressurized hose spray, palm fronds rustling>",
    dialogue: "",
  },
  {
    shot_num: 2,
    t_start: 3,
    t_end: 6,
    title: "Driveway Medium & Prop-Hand Lock",
    framing: "Medium off-center shot, foreground palm leaf occlusion on left edge, sun angled high-right.",
    action: "Hero A (@video1) holds the garden hose firmly in his RIGHT hand while his phone buzzes in his LEFT hand.",
    end_state: "Hero A glances down at the glowing phone screen with deadpan composure.",
    cut_type: "CUT",
    sfx: "<phone vibration buzz, water droplets hitting metal>",
    dialogue: "Hero A (@video1, dry casual): {Yeah, I'm here. Tell me this isn't another bad idea.}",
  },
  {
    shot_num: 3,
    t_start: 6,
    t_end: 9,
    title: "Phone-Speaker Partner Intercut",
    framing: "Tight three-quarter over-shoulder framing keeping vehicle hood reflection visible.",
    action: "Partner B's voice crackles strictly through the phone speaker while Hero A smirks and shuts the valve.",
    end_state: "Hero A pockets phone with left hand and steps toward driver door.",
    cut_type: "CUT",
    sfx: "<filtered phone speaker static, hose nozzle click shut>",
    dialogue: "Partner B (@video2, through phone speaker): {Relax — the coast is clear and the drop starts in five.}",
  },
  {
    shot_num: 4,
    t_start: 9,
    t_end: 12,
    title: "Engine Roar & Title Smash",
    framing: "Low 1.2m hero front-three-quarter push-in as headlights ignite across the driveway.",
    action: "Driver door seals shut; tires bite warm asphalt as the vehicle launches cleanly past camera.",
    end_state: "Clean smash to trailer title card — NO unwanted zoom into face.",
    cut_type: "NO CUT, end of sequence",
    sfx: "<heavy door thud, electric turbine whine, tire chirp>",
    dialogue: "",
  },
];

function compileTrailerSequenceCore(opts = {}) {
  const preset = TRAILER_SOUNDTRACK_PRESETS.find((p) => p.id === opts.soundtrack_id) || TRAILER_SOUNDTRACK_PRESETS[0];
  const title = String(opts.title || preset.default_title).trim();
  const bpm = Math.max(70, Math.min(160, Number(opts.bpm || preset.bpm || 110)));
  const propName = String(opts.prop_name || preset.default_prop).trim();
  const locationText = String(opts.location_text || preset.default_location_text).trim();
  const charA = String(opts.char_a_name || "Vaughn").trim();
  const charB = String(opts.char_b_name || "Bruiser").trim();
  const shots = Array.isArray(opts.shots) && opts.shots.length ? opts.shots : DEFAULT_TRAILER_SHOTS;
  const totalSec = shots.reduce((acc, s) => Math.max(acc, Number(s.t_end) || 0), 12);

  const trailerLookAnalysisPrompt =
    `Study the attached AAA open-world game trailer screenshots for "${title}" and produce a reusable Unreal Engine 5 Visual Style Bible:\n` +
    `1. Rendering Engine & Shaders: exact UE5 Lumen global illumination bounce, ray-traced specular reflections, smooth baked game skin shaders (NO photoreal macro pores or peach fuzz), layered stylized hair-card clumps, clean PBR material roughness.\n` +
    `2. Lighting & Grade: golden-hour coastal sun angle, shadow fill tint, atmospheric haze density, saturated console trailer grade.\n` +
    `3. Camera & Cut Grammar: focal lengths (24mm aerials, 35mm-50mm character mediums, 85mm close-ups), foreground occlusion rules, off-center framing, real-time speed (no slow motion), zero HUD/minimap/UI.`;

  const ue5FaceShot3x4Prompt =
    `STAGE 1 — UE5 CHARACTER VIEWER FACE SHOT (Nano Banana Pro · 3:4 · 2K · Neutral Mid-Gray):\n` +
    `Reference @image1 (source portrait/selfie of ${charA}) for FACIAL IDENTITY ONLY: preserve exact eye spacing, nose bridge, brow line, jawline, hairstyle, and facial hair.\n` +
    `IGNORE @image1 original background, lighting, clothing, expression, and wide-angle phone camera distortion.\n` +
    `Explicitly correct wide-angle selfie distortion into a flattering ~85mm orthographic studio portrait centered front-facing on a flat 50% neutral mid-gray seamless background.\n` +
    `Render as a next-gen AAA Unreal Engine 5 in-game character creator / model viewer bust (plain matte charcoal crew-neck t-shirt, relaxed neutral expression, soft even studio lighting, smooth baked UE5 game skin with zero photographic pores or peach fuzz, crisp layered hair-card geometry, subtle eye specular). Not live-action, not cartoon, no text, no UI.`;

  const ue5CharacterSheet3PanelPrompt =
    `STAGE 2 — UE5 3-PANEL CHARACTER TURNAROUND SHEET (Nano Banana Pro · 16:9 · 2K · Neutral Mid-Gray):\n` +
    `Reference @image1 (Stage 1 UE5 Face Viewer of ${charA}) for exact 3D head/face identity, hair-card geometry, and baked UE5 skin shader.\n` +
    `Layout on a flat 50% neutral mid-gray seamless studio background with zero dividing lines, zero labels, and zero text:\n` +
    `• LEFT PANEL: Full-body standing FRONT view (relaxed confident posture, full shoes visible, natural game character proportions).\n` +
    `• CENTER PANEL: Full-body standing BACK view (matching outfit silhouette, back hair-cards, identical height/scale).\n` +
    `• RIGHT PANEL: Tight head-and-shoulders CLOSE-UP portrait matching @image1 face 1:1.\n` +
    `Wardrobe: tailored coastal street jacket over matte crew tee, worn denim/chinos, clean low-top sneakers. Soft even white studio lighting, Unreal Engine 5 PBR materials, no props, no environment, no shadows cluttering the background.`;

  const ue5VideoCharacterElementPrompt =
    `STAGE 3 — VIDEO CHARACTER ELEMENTS (@video1 / @video2 Identity + Voice Lock):\n` +
    `Generate a 5-second neutral-gray character element clip for ${charA} (@video1) and ${charB} (@video2) using their Stage 2 3-panel UE5 sheets.\n` +
    `Character turns head slightly, blinks naturally, and speaks one dry confident calibration line directly to camera so Seedance 2.5 locks 3D facial topology, posture, and vocal timbre.\n` +
    `STRICT RULE FOR DOWNSTREAM SCENES: @video1 (${charA}) and @video2 (${charB}) define 3D identity, attitude, and voice timbre ONLY. Do NOT inherit @video1/@video2 backgrounds, lighting, camera moves, or framing. Strict anti-voice-swap lock: ${charA} never takes ${charB}'s voice, and ${charB} never takes ${charA}'s voice.`;

  const propSheetPrompt =
    `Clean 16:9 2-View Prop Reference Sheet of ${propName} on a flat 18% neutral gray seamless background (#2E2E2E): ` +
    `full side profile on the left and three-quarter front view on the right. Soft even white studio lighting, ` +
    `consistent camera scale/perspective, GTA VI / Unreal Engine 5 in-game PBR asset quality. ` +
    `KEEP: exact body silhouette, paint finish, rim design, and interior trim. IGNORE: studio lighting and gray floor when placed in scenes. ` +
    `No people, no environmental clutter, no annotations, no labels, no borders.`;

  const locationWithoutRefPrompt =
    `LOCATION-WITHOUT-REFERENCE TEXT CONVERSION (SOLE IMAGE REF = @image1 2-View Prop Sheet ONLY — DO NOT pass any inspiration location photo as an image reference):\n` +
    `Environment prose: ${locationText}\n` +
    `Hero prop/vehicle (@image1: ${propName}) parked naturally on the ground plane with physically accurate contact shadows and matching coastal sky reflections on bodywork.\n` +
    `UE5 real-time render, Lumen global illumination, ray-traced reflections, Nanite geometry, 16:9, 2K, no people, no HUD, no minimap, no text, no logos.`;

  const videoElementLock =
    `VIDEO CHARACTER ELEMENTS: @video1 (${charA}) and @video2 (${charB}) define 3D identity, attitude, and voice timbre ONLY. ` +
    `Do NOT inherit @video1/@video2 backgrounds, lighting, camera moves, or framing. ` +
    `Strict anti-voice-swap lock: ${charA} never takes ${charB}'s voice, and ${charB} never takes ${charA}'s voice.`;

  const shotsText = shots
    .map(
      (s) =>
        `[SHOT ${s.shot_num} | ${s.t_start}s-${s.t_end}s | ${s.title}]\n` +
        `Framing: ${s.framing}\n` +
        `Action: ${s.action}\n` +
        `End state: ${s.end_state}\n` +
        `Cut type: ${s.cut_type}.`
    )
    .join("\n\n");

  const audioLines = shots
    .map((s) => {
      const parts = [];
      if (s.sfx) parts.push(`Shot ${s.shot_num} SFX: ${s.sfx}`);
      if (s.dialogue) {
        parts.push(
          `Shot ${s.shot_num} Dialogue: ${s.dialogue.replace(/Hero A/g, charA).replace(/Partner B/g, charB)}`
        );
      }
      return parts.join(" | ");
    })
    .filter(Boolean)
    .join("\n");

  const eightBlockPrompt = [
    `[GOAL]`,
    `${totalSec}-second multi-shot AAA Unreal Engine 5 open-world game trailer sequence for "${title}". Clearly looks like a next-gen 3D game trailer — zero gameplay UI, zero HUD, not live-action.`,
    ``,
    `[REFERENCES]`,
    `@image1 = Location plate grounded solely on the 2-view 18% gray prop sheet (${propName}).`,
    videoElementLock,
    ``,
    `[CONTINUITY]`,
    `Strict prop-hand continuity across cuts (hose in ${charA}'s right hand, phone in ${charA}'s left hand). Vehicle (${propName}) stays anchored in identical driveway coordinates; sunlight direction stays locked high-right.`,
    ``,
    shotsText,
    ``,
    `[VISUAL STYLE]`,
    `Unreal Engine 5 real-time console trailer: Lumen global illumination, ray-traced reflections, smooth baked UE5 game skin (no pores), stylized hair-card clumps, clean PBR materials, saturated sunlit coastal grade, real-time speed (no slow motion).`,
    ``,
    `[CAMERA AND PERFORMANCE]`,
    `Trailer cinematography grammar (drone aerials, foreground occlusion, off-center framing, crisp cut pacing). Micro-expressions only, confident understated posture.`,
    ``,
    `[AUDIO]`,
    `No music at all inside scene generation: ONLY diegetic sound <...> and speaker-locked dialogue {...}. Master Suno soundtrack (${bpm} BPM) is layered cleanly in post-production.`,
    audioLines,
    ``,
    `[EXCLUSIONS]`,
    `No music, no soundtrack, no score inside scene audio. No photorealism, no live-action film pores, no slow motion, no HUD, no minimap, no brand logos, no readable license plates, no watermarks.`,
    ``,
    `[MAINTAIN CONSISTENCY]`,
    `Maintain exact cast identity (@video1 ${charA}, @video2 ${charB}), strict anti-voice-swap lock, prop-hand assignments, vehicle geometry (@image1 ${propName}), and sunlight direction across all ${shots.length} shots.`,
  ].join("\n");

  const generationSettings = {
    suno_music: { tool: "Suno", bpm, structure_tags: preset.music_structure.length, rule: "Generate and lock soundtrack FIRST before scenes" },
    ue5_face_shot_3x4: { tool: "Nano Banana Pro", aspect: "3:4", resolution: "2K", background: "50% neutral mid-gray" },
    ue5_character_sheet_3panel: { tool: "Nano Banana Pro", aspect: "16:9", resolution: "2K", panels: ["Full Front", "Full Back", "Right Close-Up"] },
    ue5_video_character_element: { tool: "Higgsfield / Seedance 2.5", aspect: "16:9", duration_sec: 5, role: "@video1 / @video2 identity + voice lock" },
    prop_sheet_18gray: { tool: "Nano Banana Pro", aspect: "16:9", resolution: "2K", background: "18% neutral gray (#2E2E2E)" },
    location_without_ref: { tool: "Nano Banana Pro", aspect: "16:9", resolution: "2K", refs: ["@image1 prop sheet ONLY (zero location photo ref)"] },
    draft_video: { tool: "Seedance 2.5", resolution: "480p", aspect: "16:9", duration_sec: totalSec, audio: "ON (diegetic + dialogue, NO music)" },
    final_master: { tool: "Seedance 2.5 + NLE De-AI Pass", resolution: "1080p", aspect: "16:9", loudness_lufs: -14.0 },
  };

  return {
    title,
    soundtrack_id: preset.id,
    soundtrack_name: preset.name,
    bpm,
    band_lesson: preset.band_lesson,
    suno_style_prompt: preset.suno_style_prompt,
    suno_lyrics: preset.suno_lyrics,
    music_structure: preset.music_structure,
    prop_name: propName,
    location_text: locationText,
    char_a_name: charA,
    char_b_name: charB,
    total_sec: totalSec,
    shots,
    generation_settings: generationSettings,
    live_skills_installed: [".agents/skills/seedance-2-5-prompter/SKILL.md"],
    prompts: {
      suno_style_prompt: preset.suno_style_prompt,
      suno_lyrics: preset.suno_lyrics,
      trailer_look_analysis: trailerLookAnalysisPrompt,
      ue5_face_shot_3x4: ue5FaceShot3x4Prompt,
      ue5_character_sheet_3panel: ue5CharacterSheet3PanelPrompt,
      ue5_video_character_element: ue5VideoCharacterElementPrompt,
      prop_sheet_18gray: propSheetPrompt,
      location_without_ref: locationWithoutRefPrompt,
      eight_block_sequence: eightBlockPrompt,
    },
  };
}

// the lattice surface — the trailer compiler as one deterministic operation
export function compileTrailerSequence(opts: unknown): unknown {
  const input = (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;
  return compileTrailerSequenceCore(input);
}


// ————————————————————————————————————————————————————————————————
// the director craft pack compiler, extracted VERBATIM from
// directorCraftCompiler.js — typed reference isolation, look grammars,
// cut continuity vectors with frame-handoff contracts. lintDirectorPrompt
// rides in from rights.ts — the same source file, factored by domain.
// ————————————————————————————————————————————————————————————————

const REF_ROLE_CONTRACTS = {
  style_only: {
    label: "Style Lock",
    allow: "Extract ONLY color palette, contrast curve, lens halation, lighting ratios, and film grain.",
    forbid: "NOT framing, NOT composition, NOT subject identity, NOT camera angle.",
  },
  place_only: {
    label: "Location Lock",
    allow: "Preserve ONLY architectural geometry, terrain, surfaces, and spatial room layout.",
    forbid: "NOT light time-of-day, NOT subject wardrobe, NEVER use as a start frame.",
  },
  identity_only: {
    label: "Identity Lock",
    allow: "Lock ONLY facial structure, skin tone, distinctive markings, and silhouette continuity.",
    forbid: "NOT pose, NOT camera distance, NOT background environment.",
  },
  start_end_pin: {
    label: "Temporal Start/End Pin",
    allow: "Anchor frame t=0 and t=end kinetic vectors strictly with physically continuous motion between pins.",
    forbid: "NEVER morph facial identity or snap-cut geometry between pinned keyframes.",
  },
};

function compileTypedRefIsolation(references = []) {
  const list = Array.isArray(references) ? references : [];
  return list.map((ref, idx) => {
    const rawRole = String(ref?.role || "style_only").trim().toLowerCase();
    const role = REF_ROLE_CONTRACTS[rawRole] ? rawRole : "style_only";
    const contract = REF_ROLE_CONTRACTS[role];
    const tag = String(ref?.tag || `ref_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "");
    const target = String(ref?.url || ref?.asset || `@${tag}`).trim();
    const compiledClause = `[${contract.label} @${tag} -> ${target}] ${contract.allow} Forbidden leakage: ${contract.forbid}`;
    return {
      index: idx + 1,
      tag: `@${tag}`,
      role,
      target,
      allow: contract.allow,
      forbid: contract.forbid,
      compiled_clause: compiledClause,
    };
  });
}

const DEFAULT_LOOK_A = {
  id: "LOOK_A",
  label: "Kodak 5219 500T Anamorphic",
  stock: "35mm tungsten 500T · warm practical highlights · soft oval bokeh · natural gate weave",
  fps: 24,
  grade: "rich shadow roll-off, subtle cobalt shadows",
};

const DEFAULT_LOOK_B = {
  id: "LOOK_B",
  label: "16mm Daylight Bleach Bypass",
  stock: "16mm reversal bleach bypass · crisp grain · handheld tactile micro-jitter · cool slate highlights",
  fps: 24,
  grade: "silver-retained midtones, high-acutance edge contrast",
};

function compileDirectorCraftPackCore({
  title = "Sovereign Director Sequence",
  prompt = "",
  references = [],
  look_a = null,
  look_b = null,
  cuts = [],
} = {}) {
  const cleanTitle = String(title || "Sovereign Director Sequence").trim();
  const isolatedRefs = compileTypedRefIsolation(references);
  const lint = lintDirectorPrompt(prompt);

  const lookA = { ...DEFAULT_LOOK_A, ...(look_a && typeof look_a === "object" ? look_a : {}) };
  const lookB = { ...DEFAULT_LOOK_B, ...(look_b && typeof look_b === "object" ? look_b : {}) };

  const rawCuts =
    Array.isArray(cuts) && cuts.length > 0
      ? cuts
      : [
          {
            title: "Opening Approach",
            look: "LOOK_A",
            exit_vector: "dolly-right -> arc clockwise",
            entry_vector: "whip-right -> match momentum",
            subject_state: "subject stepping into neon doorway, coat billowing right",
          },
          {
            title: "Reverse Interior Reaction",
            look: "LOOK_B",
            exit_vector: "push-in eye-line center",
            entry_vector: "locked slow push center",
            subject_state: "same coat silhouette settles at desk under overhead tungsten lamp",
          },
        ];

  const compiledCuts = rawCuts.map((cut, i) => {
    const chosenLook = String(cut?.look || (i % 2 === 0 ? "LOOK_A" : "LOOK_B")).toUpperCase() === "LOOK_B"
      ? lookB
      : lookA;
    const prevCut = i > 0 ? rawCuts[i - 1] : null;
    const exitVec = String(cut?.exit_vector || "lateral glide left-to-right").trim();
    const entryVec = String(cut?.entry_vector || prevCut?.exit_vector || "continuous forward travel").trim();
    const stateDesc = String(cut?.subject_state || "continuous spatial pose").trim();
    return {
      cut_index: i + 1,
      title: String(cut?.title || `Cut ${i + 1}`).trim(),
      look_id: chosenLook.id,
      look_grammar: `${chosenLook.label} (${chosenLook.stock})`,
      incoming_vector_lock: entryVec,
      outgoing_vector: exitVec,
      outgoing_frame_handoff: {
        continuity_from_cut: prevCut ? i : null,
        state_contract: stateDesc,
        handoff_directive: `[Handoff Cut ${i + 1}] Match incoming vector (${entryVec}) and preserve state: ${stateDesc}`,
      },
    };
  });

  const masterBlockLines = [
    `# DIRECTOR CRAFT SPEC: ${cleanTitle}`,
    `## Prompt (Disambiguated)\n${lint.rewritten_prompt}`,
    isolatedRefs.length > 0
      ? `## Typed Reference Isolation Locks\n${isolatedRefs.map((r) => `- ${r.compiled_clause}`).join("\n")}`
      : "",
    `## Dual-Grammar Film Stocks\n- **${lookA.id}**: ${lookA.label} — ${lookA.stock}\n- **${lookB.id}**: ${lookB.label} — ${lookB.stock}`,
    `## Vector Match-Cut Sequence\n${compiledCuts
      .map(
        (c) =>
          `${c.cut_index}. [${c.look_id}] ${c.title} · in=(${c.incoming_vector_lock}) -> out=(${c.outgoing_vector}) · ${c.outgoing_frame_handoff.handoff_directive}`
      )
      .join("\n")}`,
    lint.bans.length > 0 ? `## Automated Acceptance Bans\n${lint.bans.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const craftDigest = createHash("sha256").update(masterBlockLines, "utf8").digest("hex");

  return {
    ok: true,
    title: cleanTitle,
    craft_digest: craftDigest,
    reference_locks: isolatedRefs,
    lint,
    looks: { look_a: lookA, look_b: lookB },
    cuts: compiledCuts,
    compiled_prompt_pack: masterBlockLines,
  };
}

// =========================================================================
// Commercial-Safe Style & Character Rewriter + Edit-by-Refactor Lineage (v9.6.0)
//   - Post-1912 artists/studios -> (3 style adjectives + movement/era + primary medium)
//   - Pre-1912 public-domain masters -> preserved cleanly
//   - Copyrighted characters -> visually distinct original character descriptors
//   - Iterative edits -> refactored cleanly (not blindly appended) with referenced_asset_ids

// the lattice surface — the craft pack as one deterministic operation
export function compileDirectorCraftPack(opts: unknown): unknown {
  const input = (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;
  return compileDirectorCraftPackCore(input as any);
}
