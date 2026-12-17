// ————————————————————————————————————————————————————————————————
// cinema.ts — the converging-cinema compiler, extracted VERBATIM from
// fraymus-logic-agent/server/media/cinemaSequencer.js (lines 1484-1971).
// mechanical extraction, zero hand-transcription: the bytes came from the
// source file itself. the "Signal" architecture — 15 shots, 16+ generation
// prompts, exactly 120.0 seconds, locked screen direction, the two-
// generation video-to-video continuation — is pure deterministic template
// compilation, and it is FIRMX-04's cinema sequencing machinery exactly.
// ————————————————————————————————————————————————————————————————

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
