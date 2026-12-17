// ————————————————————————————————————————————————————————————————
// craftlibrary.ts — the cinema craft library, extracted VERBATIM and
// WHOLE from fraymus-logic-agent/server/media/cinemaCraftLibrary.js.
// certified pure by inspection: no io, no db, no dates, no randomness —
// the file is deterministic compilation end to end. the 46-move
// cinematography dictionary, the multi-angle edit planner with Premiere
// XML, the centisecond SFX compiler, the acting-realism scene compiler,
// the style-block presets — FIRMX-04's craft grammar entire.
// ————————————————————————————————————————————————————————————————

function escapeXml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// =========================================================================
// 1. Complete 46-Move Cinematography Dictionary (7 Categories)
//    4-Part Formula: [move]. Movement: ... Speed: ... Framing: ... End: ...
// =========================================================================
export const CAMERA_MOVEMENT_LIBRARY = [
  // Pan/Tilt (7)
  {
    code: "01",
    id: "static-shot",
    name: "Static shot",
    category: "Pan/Tilt",
    prompt:
      "locked-off static shot. Movement: hold one fixed camera position for the full clip. Speed: still and steady. Framing: keep the same angle, height, lens distance and composition. End: finish with the same framing and camera position.",
  },
  {
    code: "02",
    id: "pan-right",
    name: "Pan right",
    category: "Pan/Tilt",
    prompt:
      "pan right. Movement: rotate the camera horizontally from left to right from one fixed point. Speed: smooth constant rotation. Framing: keep the horizon level while new space enters from the right side of the frame. End: settle on a clear final composition.",
  },
  {
    code: "02B",
    id: "pan-left",
    name: "Pan left",
    category: "Pan/Tilt",
    prompt:
      "pan left. Movement: rotate the camera horizontally from right to left from one fixed point. Speed: smooth constant rotation. Framing: keep the horizon level while new space enters from the left side of the frame. End: settle on a clear final composition.",
  },
  {
    code: "03",
    id: "whip-pan-right",
    name: "Whip pan right",
    category: "Pan/Tilt",
    prompt:
      "whip pan right. Movement: rotate rapidly from the starting direction toward a new target on the right. Speed: fast snap with brief motion blur during the rotation. Framing: begin on one readable composition and land on a second readable target. End: settle into a sharp final frame.",
  },
  {
    code: "03B",
    id: "whip-pan-left",
    name: "Whip pan left",
    category: "Pan/Tilt",
    prompt:
      "whip pan left. Movement: rotate rapidly from the starting direction toward a new target on the left. Speed: fast snap with brief motion blur during the rotation. Framing: begin on one readable composition and land on a second readable target. End: settle into a sharp final frame.",
  },
  {
    code: "04",
    id: "tilt-up",
    name: "Tilt up",
    category: "Pan/Tilt",
    prompt:
      "tilt up. Movement: rotate the camera upward from one fixed point. Speed: smooth constant tilt. Framing: keep the vertical subject or architecture centered as the frame travels upward. End: land on the upper target.",
  },
  {
    code: "04B",
    id: "tilt-down",
    name: "Tilt down",
    category: "Pan/Tilt",
    prompt:
      "tilt down. Movement: rotate the camera downward from one fixed point. Speed: smooth constant tilt. Framing: keep the vertical subject or architecture centered as the frame travels downward. End: land on the lower target.",
  },

  // Zoom/Lens (6)
  {
    code: "05",
    id: "slow-zoom-in",
    name: "Slow zoom in",
    category: "Zoom/Lens",
    prompt:
      "slow zoom in. Movement: slowly increase lens focal length toward a tighter frame. Speed: gradual and even. Framing: keep the main visual target readable as it becomes larger in frame. End: finish on a stable tighter composition.",
  },
  {
    code: "05B",
    id: "slow-zoom-out",
    name: "Slow zoom out",
    category: "Zoom/Lens",
    prompt:
      "slow zoom out. Movement: slowly decrease lens focal length toward a wider frame. Speed: gradual and even. Framing: keep the main visual target readable as more surrounding space appears. End: finish on a stable wider composition.",
  },
  {
    code: "06",
    id: "fast-zoom-in",
    name: "Fast zoom in",
    category: "Zoom/Lens",
    prompt:
      "fast zoom in. Movement: quickly increase lens focal length toward the main visual target. Speed: quick decisive zoom. Framing: keep the target centered or clearly readable during the scale change. End: finish on a stable tighter composition.",
  },
  {
    code: "06B",
    id: "fast-zoom-out",
    name: "Fast zoom out",
    category: "Zoom/Lens",
    prompt:
      "fast zoom out. Movement: quickly decrease lens focal length away from the main visual target. Speed: quick decisive zoom. Framing: keep the target readable as the surrounding space appears. End: finish on a stable wider composition.",
  },
  {
    code: "07A",
    id: "crash-zoom-in",
    name: "Crash zoom in",
    category: "Zoom/Lens",
    prompt:
      "crash zoom in. Movement: snap the lens rapidly toward the main visual target. Speed: very fast and punchy. Framing: keep the target readable through the sudden scale change. End: land on a bold tighter composition.",
  },
  {
    code: "07B",
    id: "crash-zoom-out",
    name: "Crash zoom out",
    category: "Zoom/Lens",
    prompt:
      "crash zoom out. Movement: snap the lens rapidly away from the main visual target. Speed: very fast and punchy. Framing: keep the target readable as the surrounding space appears. End: land on a bold wider composition.",
  },

  // Dolly/Track (9)
  {
    code: "08",
    id: "dolly-in",
    name: "Dolly in",
    category: "Dolly/Track",
    prompt:
      "dolly in. Movement: move the camera physically forward in a straight line toward the main subject. Speed: smooth controlled push. Framing: keep camera height, lens direction and subject position consistent while distance closes. End: finish in a tighter composition.",
  },
  {
    code: "09",
    id: "dolly-out",
    name: "Dolly out",
    category: "Dolly/Track",
    prompt:
      "dolly out. Movement: move the camera physically backward in a straight line away from the main subject. Speed: smooth controlled retreat. Framing: keep lens direction and camera height consistent while more environment enters frame. End: finish in a wider composition.",
  },
  {
    code: "16",
    id: "tracking-shot",
    name: "Tracking shot",
    category: "Dolly/Track",
    prompt:
      "tracking shot. Movement: move through the scene with the main subject. Speed: match the subject's pace. Framing: keep the subject consistently readable while the environment moves around them. End: maintain a clear moving composition.",
  },
  {
    code: "17",
    id: "follow-shot",
    name: "Follow shot / over-the-shoulder",
    category: "Dolly/Track",
    prompt:
      "follow shot from behind. Movement: move behind the subject along their route at shoulder height. Speed: match the subject's pace. Framing: keep the back, shoulder or head as the foreground guide while the route ahead stays readable. End: continue following with the subject leading the frame.",
  },
  {
    code: "18",
    id: "reverse-tracking",
    name: "Reverse tracking / walk-and-talk",
    category: "Dolly/Track",
    prompt:
      "reverse tracking shot. Movement: move backward in front of the walking subject. Speed: match the subject's forward pace. Framing: keep front-facing face and body framing stable as the background moves behind them. End: hold a clear front-facing moving composition.",
  },
  {
    code: "19",
    id: "side-tracking",
    name: "Side tracking",
    category: "Dolly/Track",
    prompt:
      "side tracking shot. Movement: move parallel beside the subject along their direction of travel. Speed: match the subject's motion. Framing: keep the subject in side profile or three-quarter profile at a stable distance. End: continue the parallel movement with clear horizontal motion.",
  },
  {
    code: "20",
    id: "low-tracking",
    name: "Low tracking",
    category: "Dolly/Track",
    prompt:
      "low tracking shot. Movement: move at ground or below-waist height alongside the subject's movement path. Speed: match the subject, footsteps or wheels. Framing: keep the low detail readable while the ground plane moves through frame. End: finish with the low perspective clearly maintained.",
  },
  {
    code: "21",
    id: "vehicle-tracking",
    name: "Vehicle tracking",
    category: "Dolly/Track",
    prompt:
      "vehicle tracking shot. Movement: move with the vehicle along its route. Speed: match the vehicle's pace. Framing: keep the vehicle stable in frame while the road or environment moves past. End: maintain a clear moving vehicle composition.",
  },
  {
    code: "22",
    id: "chase-shot",
    name: "Chase shot",
    category: "Dolly/Track",
    prompt:
      "chase shot. Movement: follow a moving subject quickly along the action route. Speed: fast, reactive and physically close. Framing: keep the subject visible while allowing energetic reframing. End: stay connected to the subject in motion.",
  },

  // Physical Moves (11)
  {
    code: "10",
    id: "truck-right",
    name: "Truck right",
    category: "Physical Moves",
    prompt:
      "truck right. Movement: move the camera physically to the right on a straight horizontal path. Speed: smooth constant lateral travel. Framing: keep the lens facing the same direction while the scene slides across frame. End: finish on a clean lateral composition.",
  },
  {
    code: "10B",
    id: "truck-left",
    name: "Truck left",
    category: "Physical Moves",
    prompt:
      "truck left. Movement: move the camera physically to the left on a straight horizontal path. Speed: smooth constant lateral travel. Framing: keep the lens facing the same direction while the scene slides across frame. End: finish on a clean lateral composition.",
  },
  {
    code: "11A",
    id: "pedestal-up",
    name: "Pedestal up",
    category: "Physical Moves",
    prompt:
      "pedestal up. Movement: move the entire camera vertically upward in a straight line. Speed: smooth constant lift. Framing: keep the lens level and pointed in the same direction during the vertical move. End: finish with the higher framing clearly readable.",
  },
  {
    code: "11B",
    id: "pedestal-down",
    name: "Pedestal down",
    category: "Physical Moves",
    prompt:
      "pedestal down. Movement: move the entire camera vertically downward in a straight line. Speed: smooth constant descent. Framing: keep the lens level and pointed in the same direction during the vertical move. End: finish with the lower framing clearly readable.",
  },
  {
    code: "12",
    id: "slider-right",
    name: "Slider right",
    category: "Physical Moves",
    prompt:
      "slider right. Movement: slide the camera a small distance to the right. Speed: slow controlled constant motion. Framing: keep foreground, subject and background layers readable as parallax shifts. End: finish on a refined composition with the new right-side angle visible.",
  },
  {
    code: "12B",
    id: "slider-left",
    name: "Slider left",
    category: "Physical Moves",
    prompt:
      "slider left. Movement: slide the camera a small distance to the left. Speed: slow controlled constant motion. Framing: keep foreground, subject and background layers readable as parallax shifts. End: finish on a refined composition with the new left-side angle visible.",
  },
  {
    code: "13",
    id: "push-past",
    name: "Push past / pass-by shot",
    category: "Physical Moves",
    prompt:
      "push past. Movement: move forward past a visible foreground object, edge or opening. Speed: smooth forward glide. Framing: let the foreground pass close to the lens while the space beyond becomes clearer. End: arrive inside or beyond the foreground layer.",
  },
  {
    code: "14",
    id: "arc-right",
    name: "Arc right",
    category: "Physical Moves",
    prompt:
      "arc right. Movement: move on a shallow curved path around the main subject toward the right side. Speed: smooth measured curve. Framing: keep distance, height and subject readability consistent while the angle changes. End: finish from a new right-side angle.",
  },
  {
    code: "14B",
    id: "arc-left",
    name: "Arc left",
    category: "Physical Moves",
    prompt:
      "arc left. Movement: move on a shallow curved path around the main subject toward the left side. Speed: smooth measured curve. Framing: keep distance, height and subject readability consistent while the angle changes. End: finish from a new left-side angle.",
  },
  {
    code: "15",
    id: "orbit-clockwise",
    name: "Orbit clockwise",
    category: "Physical Moves",
    prompt:
      "clockwise orbit. Movement: circle clockwise around the main subject at a consistent radius. Speed: smooth controlled orbit. Framing: keep the subject centered while the background rotates around them. End: complete the intended arc or full circle with stable framing.",
  },
  {
    code: "15B",
    id: "orbit-counterclockwise",
    name: "Orbit counterclockwise",
    category: "Physical Moves",
    prompt:
      "counterclockwise orbit. Movement: circle counterclockwise around the main subject at a consistent radius. Speed: smooth controlled orbit. Framing: keep the subject centered while the background rotates around them. End: complete the intended arc or full circle with stable framing.",
  },

  // Human Camera (2)
  {
    code: "23",
    id: "handheld-shot",
    name: "Handheld shot",
    category: "Human Camera",
    prompt:
      "handheld shot. Movement: hold the camera at human operator height with natural body movement. Speed: responsive and organic. Framing: keep the subject readable while the frame has subtle sway and micro-adjustments. End: finish with a natural handheld composition.",
  },
  {
    code: "24",
    id: "snorricam",
    name: "Body-mounted camera / Snorricam",
    category: "Human Camera",
    prompt:
      "body-mounted Snorricam. Movement: keep the camera fixed relative to the subject's torso or face while the subject moves. Speed: match the subject's body motion. Framing: keep the subject close, centered and facing the camera as the background moves around them. End: finish with the subject still locked in frame.",
  },

  // Drone/Crane (5)
  {
    code: "25",
    id: "crane-up",
    name: "Crane up",
    category: "Drone/Crane",
    prompt:
      "crane up. Movement: travel smoothly upward through open space. Speed: slow controlled vertical lift. Framing: keep the subject or location readable as the camera rises. End: finish with the higher scale clearly visible.",
  },
  {
    code: "25B",
    id: "crane-down",
    name: "Crane down",
    category: "Drone/Crane",
    prompt:
      "crane down. Movement: travel smoothly downward through open space. Speed: slow controlled vertical descent. Framing: keep the subject or location readable as the camera descends. End: finish with the lower subject or destination clearly visible.",
  },
  {
    code: "26",
    id: "drone-push-in",
    name: "Drone push in",
    category: "Drone/Crane",
    prompt:
      "drone push in. Movement: fly smoothly forward through open space toward the subject or destination. Speed: controlled aerial glide. Framing: keep the route and destination readable as the camera approaches. End: arrive at a closer aerial composition.",
  },
  {
    code: "26B",
    id: "drone-pull-back",
    name: "Drone pull back",
    category: "Drone/Crane",
    prompt:
      "drone pull back. Movement: fly smoothly backward away from the subject or destination. Speed: controlled aerial retreat. Framing: keep the subject readable as more landscape appears. End: finish on a wider aerial composition.",
  },
  {
    code: "27",
    id: "helicopter-shot",
    name: "Helicopter shot",
    category: "Drone/Crane",
    prompt:
      "helicopter-style aerial shot. Movement: move from high altitude along a broad gradual flight path. Speed: steady controlled aerial motion. Framing: keep the landscape or distant moving subject readable at wide scale. End: finish on a stable high-altitude composition.",
  },

  // Specials (6)
  {
    code: "S1",
    id: "first-person-view",
    name: "First-person view",
    category: "Specials",
    prompt:
      "first-person view. Movement: move forward at human eye height from the character's perspective. Speed: natural walking or reaching pace. Framing: use visible hands, arms or body edges as the viewer's physical reference. End: arrive at the next point of action from the same point of view.",
  },
  {
    code: "S2",
    id: "tilt-shift",
    name: "Tilt-shift",
    category: "Specials",
    prompt:
      "tilt-shift miniature view. Movement: hold or glide from a high angled view over the scene. Speed: small precise movement. Framing: keep a narrow band of sharp focus across the key subject area with soft blur above and below. End: finish with the miniature-scale view intact.",
  },
  {
    code: "S3",
    id: "infinite-zoom",
    name: "Infinite zoom",
    category: "Specials",
    prompt:
      "infinite zoom. Movement: zoom continuously inward toward the exact center target. Speed: smooth accelerating zoom. Framing: keep the circular target centered as it expands. End: finish when the next visual world fills the frame.",
  },
  {
    code: "S4",
    id: "earth-zoom-out",
    name: "Earth zoom out",
    category: "Specials",
    prompt:
      "earth zoom out. Movement: pull upward from the starting point through street, city, landscape and planet scale. Speed: rapid expanding zoom out. Framing: keep the original location centered as scale grows. End: finish on a planet-scale view with the starting point still implied at center.",
  },
  {
    code: "S5",
    id: "time-lapse",
    name: "Time-lapse",
    category: "Specials",
    prompt:
      "locked-camera time-lapse. Movement: hold one fixed camera position while time moves rapidly forward. Speed: fast time compression with a stable camera. Framing: keep the same composition and horizon as motion passes through the frame. End: finish from the same camera angle with visible passage of time.",
  },
  {
    code: "S6",
    id: "pass-through",
    name: "Pass-through objects",
    category: "Specials",
    prompt:
      "pass-through movement. Movement: move forward toward a visible object, surface or barrier and continue into the space beyond. Speed: smooth centered glide. Framing: keep the opening or surface centered as the transition point. End: arrive inside the revealed space beyond.",
  },
];

// =========================================================================
// 2. Dan Kieft's 4 Tested Style-Block Reference Presets (style-block-prompt.vercel.app)
//    Locks 5 properties (medium, optics/aspect, motivated lighting, palette, grain/grade)
//    Excludes subject, pose, camera move, and framing.
// =========================================================================
export const CINEMA_STYLE_BLOCKS = [
  {
    id: "warm-interior-239",
    code: "01",
    name: "Warm interior",
    aspect: "2.39:1",
    optics: "Anamorphic 2.39:1, vintage glass",
    location_locked: false,
    style_block:
      "Cinematic live-action film still, anamorphic 2.39:1 vintage cinema glass, motivated warm tungsten practicals with soft directional shadow falloff, rich amber-and-umber palette with muted teal shadow pockets, fine 35mm organic film grain and gentle highlight halation, photoreal cinematography, not illustration, not CGI, no glossy render sheen.",
    levers: ["aspect: 2.39:1 / 1.85:1", "temp: warm tungsten / neutral practical", "location: unlocked"],
  },
  {
    id: "night-street-185",
    code: "02",
    name: "Night street",
    aspect: "1.85:1",
    optics: "Spherical 1.85:1, fast cinema prime",
    location_locked: false,
    style_block:
      "Cinematic live-action film still, spherical 1.85:1 fast cinema prime, motivated urban sodium-vapor and neon practical streetlights reflecting off damp surfaces, deep obsidian blacks with cool cyan-and-amber accent pockets, subtle nocturnal film grain and restrained halation, photoreal cinematography, not illustration, not CGI, no glossy render sheen.",
    levers: ["aspect: 1.85:1 / 2.39:1", "temp: sodium-cyan / rain-slick cool", "location: unlocked"],
  },
  {
    id: "diffused-daylight-185",
    code: "03",
    name: "Diffused daylight",
    aspect: "1.85:1",
    optics: "Spherical 1.85:1, natural 35mm cinema lens",
    location_locked: false,
    style_block:
      "Cinematic live-action film still, spherical 1.85:1 natural 35mm cinema optics, soft overcast diffused daylight with clean skin micro-contrast and gentle shadow roll-off, grounded slate-and-sage natural palette with muted terracotta accents, fine Kodak Vision3 film grain, photoreal cinematography, not illustration, not CGI, no glossy render sheen.",
    levers: ["aspect: 1.85:1 / 16:9", "temp: cool overcast / neutral daylight", "location: unlocked"],
  },
  {
    id: "golden-hour-239",
    code: "04",
    name: "Golden hour",
    aspect: "2.39:1",
    optics: "Anamorphic 2.39:1, vintage glass",
    location_locked: false,
    style_block:
      "Cinematic live-action film still, anamorphic 2.39:1 vintage cinema glass, low-angle late-afternoon golden-hour directional sunlight with natural atmospheric falloff and warm rim edges, deep cobalt sky shadow balance with honeyed highlight warmth, fine organic grain, photoreal cinematography, not illustration, not CGI, no glossy render sheen. No signage, no text overlays, no visible logos, no modern devices.",
    levers: ["aspect: 2.39:1 / 1.85:1", "temp: warm golden / desert amber", "exclusions: no signage/logos/modern devices"],
  },
];

const CONFLICTING_MOVE_PROBES = [
  { id: "orbit", re: /\b(?:orbit|circle\s+around|360\s+spin)\b/i },
  { id: "zoom", re: /\b(?:zoom\s+in|zoom\s+out|crash\s+zoom|push\s+zoom|infinite\s+zoom)\b/i },
  { id: "whip-pan", re: /\bwhip\s+pan\b/i },
  { id: "pan", re: /\bpan\s+(?:left|right)\b/i },
  { id: "tilt", re: /\btilt\s+(?:up|down)\b/i },
  { id: "dolly", re: /\bdolly\s+(?:in|out)\b/i },
  { id: "crane", re: /\bcrane\s+(?:up|down)\b/i },
  { id: "drone", re: /\bdrone\s+(?:push|pull|fly)\b/i },
  { id: "handheld", re: /\bhandheld\b/i },
  { id: "tracking", re: /\b(?:tracking\s+shot|follow\s+shot|chase\s+shot)\b/i },
];

export function findCameraMove(moveIdOrName = "") {
  const key = String(moveIdOrName || "").trim().toLowerCase();
  if (!key) return CAMERA_MOVEMENT_LIBRARY[0];
  return (
    CAMERA_MOVEMENT_LIBRARY.find(
      (m) =>
        m.id.toLowerCase() === key ||
        m.code.toLowerCase() === key ||
        m.name.toLowerCase() === key ||
        m.name.toLowerCase().includes(key)
    ) || CAMERA_MOVEMENT_LIBRARY[0]
  );
}

/**
 * Compiles a clean Scene + Camera prompt using Dan Kieft's 4-part camera formula
 * and enforces the "One Move Per Shot" guardrail.
 */
export function buildCameraMovePromptCore({
  move_id = "dolly-in",
  subject = "A lone mechanic inspecting a matte-slate motorcycle",
  location = "a sunlit coastal concrete garage",
  action = "wipes grease from his hands and turns toward the open bay door",
  mood_style = "grounded 35mm cinema daylight, natural practical shadows",
  reference_image_context = "",
  style_block_id = "",
  first_frame_lock = true,
} = {}) {
  const move = findCameraMove(move_id);
  const stylePreset = style_block_id
    ? CINEMA_STYLE_BLOCKS.find((s) => s.id === style_block_id || s.code === style_block_id) || null
    : null;

  const sceneText = `${String(subject || "").trim()} in ${String(location || "").trim()}. ${String(action || "").trim()}`.trim();
  const moodText = stylePreset ? `${stylePreset.style_block} ${String(mood_style || "").trim()}`.trim() : String(mood_style || "").trim();

  // One-Move-Per-Shot Linter: detect secondary camera moves smuggled into subject/action/mood
  const combinedUserText = `${sceneText} ${moodText}`;
  const secondaryMoves = [];
  for (const probe of CONFLICTING_MOVE_PROBES) {
    if (probe.re.test(combinedUserText) && !move.id.includes(probe.id) && !move.name.toLowerCase().includes(probe.id)) {
      secondaryMoves.push(probe.id);
    }
  }
  const oneMoveViolations = secondaryMoves.map(
    (m) => `Conflicting secondary camera move "${m}" detected inside scene text while "${move.name}" is selected; keep strictly ONE camera move per shot.`
  );

  const simpleSeparatedPrompt = [
    `${sceneText}${moodText ? ` ${moodText}` : ""}`.trim(),
    `Camera: ${move.prompt}`,
  ].join("\n");

  const builderParts = [
    `Camera movement: ${move.prompt}`,
    reference_image_context ? `Reference image context: ${String(reference_image_context).trim()}.` : null,
    `Scene action: ${sceneText}.`,
    moodText ? `Mood and style: ${moodText}.` : null,
    first_frame_lock
      ? "Model notes: Use the uploaded image as the first frame when available. Preserve the subject, framing, lighting, depth, lens feel and screen direction from that image while applying only the selected camera movement."
      : null,
  ].filter(Boolean);

  return {
    ok: true,
    move,
    style_preset: stylePreset ? { id: stylePreset.id, name: stylePreset.name, aspect: stylePreset.aspect } : null,
    one_move_per_shot_ok: oneMoveViolations.length === 0,
    one_move_warnings: oneMoveViolations,
    separated_prompt: simpleSeparatedPrompt,
    prompt_builder_output: builderParts.join(" "),
  };
}

// =========================================================================
// 3. Multi-Angle B-Cam/C-Cam Edit Planner + Premiere Pro XML + V2V Prompts
//    & Centisecond SFX-Only Compiler (master-ai-video-editing.vercel.app)
// =========================================================================
const EDITOR_INSTRUCTION_RE =
  /\b(?:show\s+(?:this|the|website|screen|clip|chart|slide|diagram|prompt)|show\s+[a-z0-9_-]+\s+first|cut\s+to|put\s+(?:this|that)\s+on\s+screen|zoom\s+in\s+here|add\s+(?:b-?roll|graphic|text)|leave\s+this\s+in|editor\s+note|note\s+to\s+editor|blur\s+this|highlight\s+this)\b/i;

function summarizeEditorInstruction(text = "") {
  const words = String(text || "")
    .replace(/[^\w\s-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  if (words.length < 2) return "Editor Note";
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}

function buildAlternateCameraPrompt({ angle, markerNum, durationSec, isMasterAnchor, masterRefTag, roomRefs }) {
  const wholeDuration = Math.max(4, Math.ceil(Number(durationSec) || 5));
  const refsList = roomRefs.length > 0 ? roomRefs.join(", ") : "@Image1, @Image2";
  const angleParagraph =
    angle === "B-Cam"
      ? "Place the fixed camera at eye level, positioned 45 degrees toward the person's left from the original camera, so their left cheek and shoulder are closer to the lens in a slightly tighter medium close-up."
      : "Place the fixed camera near desk height, slightly toward the person's right, looking gently upward in a natural medium shot framing head, shoulders, and upper torso with normal lens perspective.";

  const consistencyClause = isMasterAnchor
    ? `MASTER ANGLE ANCHOR (Marker ${String(markerNum).padStart(2, "0")}): Generate this first ${angle} clip alone, extract its clean first frame for operator approval, and lock it as the reference frame for all subsequent ${angle} markers.`
    : `Match the fixed camera position, height, lens perspective, framing, and background perspective in ${masterRefTag} throughout. Use it only as a camera reference, not a forced starting frame. Follow the current @Video1 for the person's movement, expression, gaze, dialogue, and timing.`;

  return [
    `Replace @Video1 with a clearly different, fixed ${angle} viewpoint for the entire video, beginning on the very first frame.`,
    angleParagraph,
    `Use ${refsList} only as references for the room's layout, objects, and spatial relationships.`,
    consistencyClause,
    "The person maintains their original head orientation and looks toward the original camera position. They do not turn to face the new camera.",
    `Preserve the original dialogue, voice, timing, breaths, and lip sync. Play the complete reference performance at its original speed (${wholeDuration}s generation window; hold naturally after final syllable if extra frames remain).`,
    "Hold this alternate viewpoint throughout. No original frontal shot, digital crop standing in for an angle change, camera movement, transition, or return to the original angle.",
  ].join(" ");
}

export function planMultiAngleEditCore({
  title = "Talking-Head Master Cut",
  fps = 30,
  segments = [],
  room_reference_tags = ["@Image1", "@Image2"],
} = {}) {
  const rate = Math.max(24, Number(fps) || 30);
  const roomRefs = Array.isArray(room_reference_tags) && room_reference_tags.length > 0
    ? room_reference_tags.map((r) => String(r || "").trim()).filter(Boolean)
    : ["@Image1", "@Image2"];

  // Normalize segments (supports explicit [{ start_sec, end_sec, text }] or default demo)
  const rawSegments =
    Array.isArray(segments) && segments.length > 0
      ? segments
      : [
          { start_sec: 0, end_sec: 5.2, text: "Most AI video edits look robotic because people cut on random silence instead of speech rhythm." },
          { start_sec: 5.3, end_sec: 8.1, text: "Show website first right here while I explain the three camera angles." },
          { start_sec: 8.2, end_sec: 14.0, text: "When you place B-cam forty-five degrees left at eye level, the cut feels like a real two-camera studio shoot." },
          { start_sec: 14.1, end_sec: 19.6, text: "Leave clear A-cam breathing room between alternate angles so the viewer resets their spatial anchor." },
          { start_sec: 19.7, end_sec: 25.4, text: "Then drop a subtle C-cam near desk height looking slightly upward for one high-impact emphasis beat." },
          { start_sec: 25.5, end_sec: 31.2, text: "Lock the very first approved B-cam frame so every future cut matches exact lens height and room perspective." },
          { start_sec: 31.3, end_sec: 37.5, text: "Finally, drop every rendered angle onto V2 directly above your A-roll while keeping original audio untouched." },
        ];

  const normalized = rawSegments.map((s, idx) => {
    const startSec = Number(s.start_sec ?? idx * 5);
    const endSec = Math.max(startSec + 0.5, Number(s.end_sec ?? startSec + 5));
    const text = String(s.text || "").trim();
    const isEditorInstruction = Boolean(s.is_editor_instruction) || EDITOR_INSTRUCTION_RE.test(text);
    return {
      index: idx,
      start_sec: Number(startSec.toFixed(2)),
      end_sec: Number(endSec.toFixed(2)),
      duration_sec: Number((endSec - startSec).toFixed(2)),
      text,
      is_editor_instruction: isEditorInstruction,
    };
  });

  // 1. Preserve Editor Instructions as 2-8 word Adjustment Layers (NEVER cut them out!)
  const adjustmentLayers = normalized
    .filter((s) => s.is_editor_instruction)
    .map((s, idx) => ({
      id: `adj_${idx + 1}`,
      label: summarizeEditorInstruction(s.text),
      start_sec: s.start_sec,
      end_sec: s.end_sec,
      duration_sec: s.duration_sec,
      original_text: s.text,
      rule: "Keep intact on timeline; place labeled Adjustment Layer above clip.",
    }));

  // 2. Place non-overlapping Potential B Cam (~80%) & Potential C Cam (~20%) markers
  //    Rules: minimum 4.0s full sentence, never on editor instructions, leave A-cam gaps between markers,
  //    higher density in first 30-60s and sporadic after 60s.
  const markers = [];
  let lastMarkerEnd = -999;
  let lastWasMarker = false;
  let candidateCounter = 0;

  for (let i = 0; i < normalized.length; i += 1) {
    const seg = normalized[i];
    if (seg.is_editor_instruction) {
      lastWasMarker = false;
      continue;
    }
    if (lastWasMarker) {
      // Leave clear A-cam stretch between alternate-angle markers
      lastWasMarker = false;
      continue;
    }

    // Enforce minimum 4.0s (extend cleanly to next complete non-instruction sentence if needed)
    let endSec = seg.end_sec;
    let combinedText = seg.text;
    let endIdx = i;
    while (endSec - seg.start_sec < 4.0 && endIdx + 1 < normalized.length && !normalized[endIdx + 1].is_editor_instruction) {
      endIdx += 1;
      endSec = normalized[endIdx].end_sec;
      combinedText = `${combinedText} ${normalized[endIdx].text}`.trim();
    }
    const dur = Number((endSec - seg.start_sec).toFixed(2));
    if (dur < 4.0) continue;

    // Higher density in first 60s; sporadic (>= 12s A-cam cooldown) after 60s
    const minGap = seg.start_sec >= 60 ? 12.0 : 2.0;
    if (seg.start_sec - lastMarkerEnd < minGap) continue;

    candidateCounter += 1;
    // ~80% B-Cam, ~20% C-Cam (every 5th marker or 3rd marker if >=3 total ensures balanced C-cam presence)
    const isCCam = candidateCounter % 5 === 0 || candidateCounter === 3;
    const angle = isCCam ? "C-Cam" : "B-Cam";
    const markerNum = markers.length + 1;
    const isFirstForAngle = !markers.some((m) => m.angle === angle);
    const clipName = `Marker ${String(markerNum).padStart(2, "0")} - ${angle.replace("-", " ")}.mp4`;

    markers.push({
      marker_num: markerNum,
      label: angle === "B-Cam" ? "Potential B Cam" : "Potential C Cam",
      angle,
      clip_export_name: clipName,
      start_sec: seg.start_sec,
      end_sec: endSec,
      duration_sec: dur,
      frame_count: Math.round(dur * rate),
      generation_seconds: Math.ceil(dur),
      is_master_angle_anchor: isFirstForAngle,
      dialogue: combinedText,
      seedance_v2v_prompt: buildAlternateCameraPrompt({
        angle,
        markerNum,
        durationSec: dur,
        isMasterAnchor: isFirstForAngle,
        masterRefTag: angle === "B-Cam" ? "@Image_Master_BCam" : "@Image_Master_CCam",
        roomRefs,
      }),
    });

    lastMarkerEnd = endSec;
    lastWasMarker = true;
    i = endIdx;
  }

  const totalDurSec = normalized.length > 0 ? normalized[normalized.length - 1].end_sec : 0;
  const totalFrames = Math.max(rate, Math.round(totalDurSec * rate));

  // 3. Export Premiere Pro / Final Cut XML (.xml) with A-roll, markers, and Adjustment Layers
  const markerXml = markers
    .map(
      (m) => `      <marker>
        <name>${escapeXml(m.label)} (${String(m.marker_num).padStart(2, "0")})</name>
        <comment>${escapeXml(m.clip_export_name)} | ${m.duration_sec}s | ${m.is_master_angle_anchor ? "MASTER ANGLE ANCHOR" : "LOCKED TO MASTER FRAME"}</comment>
        <in>${Math.round(m.start_sec * rate)}</in>
        <out>${Math.round(m.end_sec * rate)}</out>
      </marker>`
    )
    .join("\n");

  const adjClipXml = adjustmentLayers
    .map(
      (a, idx) => `          <clipitem id="adj-item-${idx + 1}">
            <name>${escapeXml(a.label)}</name>
            <start>${Math.round(a.start_sec * rate)}</start>
            <end>${Math.round(a.end_sec * rate)}</end>
            <comments><mastercomment1>${escapeXml(a.original_text)}</mastercomment1></comments>
          </clipitem>`
    )
    .join("\n");

  const premiereXml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<xmeml version="4">`,
    `  <sequence id="fraymus-multi-angle-seq">`,
    `    <name>${escapeXml(title)}</name>`,
    `    <duration>${totalFrames}</duration>`,
    `    <rate><timebase>${rate}</timebase><ntsc>FALSE</ntsc></rate>`,
    markerXml,
    `    <media>`,
    `      <video>`,
    `        <track>`,
    `          <clipitem id="aroll-1"><name>trimmed footage 001.mp4</name><start>0</start><end>${totalFrames}</end></clipitem>`,
    `        </track>`,
    `        <track>`,
    adjClipXml || `          <!-- No editor instruction adjustment layers -->`,
    `        </track>`,
    `      </video>`,
    `    </media>`,
    `  </sequence>`,
    `</xmeml>`,
  ].join("\n");

  const bCount = markers.filter((m) => m.angle === "B-Cam").length;
  const cCount = markers.filter((m) => m.angle === "C-Cam").length;

  return {
    ok: true,
    title,
    fps: rate,
    total_duration_sec: Number(totalDurSec.toFixed(2)),
    cut_rules: {
      dead_space_frames: 1,
      min_marker_duration_sec: 4.0,
      target_b_cam_ratio: 0.8,
      target_c_cam_ratio: 0.2,
      preserve_original_audio_track: true,
      consistency_lock_protocol: "Generate Marker 01 B-Cam & Marker 01 C-Cam first -> approve first frame -> pass as fixed camera ref to remaining clips.",
    },
    stats: {
      segments_count: normalized.length,
      editor_adjustment_layers: adjustmentLayers.length,
      total_markers: markers.length,
      b_cam_count: bCount,
      c_cam_count: cCount,
    },
    adjustment_layers: adjustmentLayers,
    markers,
    premiere_xml: premiereXml,
  };
}

/**
 * Compiles Dan Kieft's frame-accurate Centisecond SFX-Only V2V Sound Design Prompt.
 */
export function compileCentisecondSfxPromptCore({
  video_ref = "@Video 1",
  runtime_sec = 5.0,
  cues = [],
} = {}) {
  const safeRuntime = Math.max(0.5, Number(runtime_sec) || 5.0);
  const normalizedCues =
    Array.isArray(cues) && cues.length > 0
      ? cues
      : [
          { start_sec: 0.0, end_sec: 0.17, description: "crisp UI glass tap with light mechanical click" },
          { start_sec: 1.54, end_sec: 1.59, description: "tight magnetic snap lock on card reveal" },
          { start_sec: 3.1, end_sec: 3.65, description: "clean directional air whoosh settling into soft chime tail" },
        ];

  const cueLines = normalizedCues.map((c) => {
    const s = Number(c.start_sec || 0).toFixed(2);
    const e = Number(c.end_sec ?? Number(c.start_sec || 0) + 0.2).toFixed(2);
    return `- ${s}-${e}s: ${String(c.description || "subtle tactile micro-impact").trim()}`;
  });

  const prompt = [
    `SFX-ONLY AUDIO REPLACEMENT FOR ${String(video_ref || "@Video 1").trim()} (preserve exact visual frames & ${safeRuntime.toFixed(2)}s runtime):`,
    "",
    "SOUND CHARACTER",
    "- Crisp, tactile, high-definition foley and UI micro-sounds engineered for immediate audibility even on small phone speakers.",
    "- Strictly NO music, NO speech, NO background drone, and NO ambient filler hum.",
    "",
    "SYNCHRONIZED CUE SEQUENCE",
    ...cueLines,
    "",
    "MIX AND TIMING",
    "- Center primary clicks, impacts, and lock-in hits; apply subtle stereo width only on transitions and whooshes.",
    `- Match exact source visual runtime (${safeRuntime.toFixed(2)}s) with frame-accurate transient alignment.`,
  ].join("\n");

  return {
    ok: true,
    video_ref: String(video_ref || "@Video 1").trim(),
    runtime_sec: safeRuntime,
    cue_count: cueLines.length,
    prompt,
  };
}

// =========================================================================
// 4. Acting & Realism 12-Section Scene Compiler (realism-site.vercel.app)
//    Enforces: want / obstacle / reaction, anti-twin-sync, plate hazard linting,
//    3:1 neck-cropped scratch character sheet rules, and 50% split-frame V2V graphics.
// =========================================================================
const PLATE_HAZARD_RULES = [
  {
    id: "BANNED_SUNBEAMS",
    re: /\b(?:sunbeams?|god\s*rays?|dramatic\s+light\s+rays?|lens\s+flare)\b/i,
    fix: "Remove sunbeams/god rays from location plates — video generators lock dramatic light rays permanently into every shot.",
  },
  {
    id: "BANNED_RAIN",
    re: /\b(?:heavy\s+rain|pouring\s+rain|raindrops\s+on\s+lens)\b/i,
    fix: "Avoid baked-in rain on base plates unless required for every shot; add weather dynamically per shot instead.",
  },
  {
    id: "BANNED_OVEREXPOSURE",
    re: /\b(?:overexposed|blown[- ]?out\s+highlights?|pure\s+white\s+background)\b/i,
    fix: "Never use pure white or overexposed backgrounds on character/location plates (white bounces studio light into scenes); use flat medium/18% neutral gray.",
  },
];

export function compileActingRealismSceneCore({
  scene_title = "Summit Commercial Spot",
  location_ref = "@loc_mountain",
  location_description = "Three-quarter angle exterior mountain ridge trail under crisp natural overcast daylight, two visual planes visible with clean snow texture.",
  characters = [],
  camera_move_id = "dolly-in",
  style_block_id = "diffused-daylight-185",
  lens = "35mm Kodak Vision3 cinema prime, f/2.8 natural depth",
  split_frame_v2v_graphics = false,
  split_frame_side = "right",
  split_frame_percent = 50,
  beats = [],
} = {}) {
  const move = findCameraMove(camera_move_id);
  const stylePreset =
    CINEMA_STYLE_BLOCKS.find((s) => s.id === style_block_id || s.code === style_block_id) ||
    CINEMA_STYLE_BLOCKS[2];

  // 1. Audit location description for realism plate hazards
  const plateWarnings = PLATE_HAZARD_RULES.filter((r) => r.re.test(String(location_description || ""))).map((r) => ({
    id: r.id,
    remediation: r.fix,
  }));

  // 2. Normalize characters with mandatory Want / Obstacle / Reaction & Anti-Twin-Sync check
  const defaultChars = [
    {
      ref: "@char_dan",
      name: "Dan",
      want: "reach the summit marker before the weather window closes",
      obstacle: "heavy alpine wind tugging at his jacket zipper and fogged sunglasses",
      reaction: "squints briefly, adjusts collar with right hand, exhales a dry half-laugh",
      dialogue: "We are two minutes from the ridge—keep moving.",
    },
    {
      ref: "@char_dave",
      name: "Dave",
      want: "catch his breath without admitting he is exhausted",
      obstacle: "steep snowbank slipping under his boot heel",
      reaction: "plants trekking pole firmly, glances sideways with raised eyebrow, nods once",
      dialogue: "Easy for you to say, you didn't carry the tripod.",
    },
  ];
  const cast = Array.isArray(characters) && characters.length > 0
    ? characters.map((c, idx) => ({
        ref: String(c.ref || `@char_${idx + 1}`).trim(),
        name: String(c.name || `Character ${idx + 1}`).trim(),
        want: String(c.want || "complete the immediate physical objective in the scene").trim(),
        obstacle: String(c.obstacle || "subtle environmental or social friction resisting the goal").trim(),
        reaction: String(c.reaction || "grounded micro-adjustment with natural blink cadence").trim(),
        dialogue: String(c.dialogue || "").trim(),
      }))
    : defaultChars;

  // Anti-Twin-Sync guard: detect if >=2 characters share identical reactions
  const reactionMap = new Set();
  let twinSyncDetected = false;
  for (const c of cast) {
    const key = c.reaction.toLowerCase();
    if (reactionMap.has(key)) twinSyncDetected = true;
    reactionMap.add(key);
  }

  const normalizedBeats =
    Array.isArray(beats) && beats.length > 0
      ? beats
      : [
          { t_start: "0.0", t_end: "2.5", action: `${cast[0].name} (${cast[0].ref}) pushes forward against the incline while checking horizon.` },
          { t_start: "2.5", t_end: "5.5", action: `HARD CUT. ${cast[cast.length - 1].name} (${cast[cast.length - 1].ref}) responds with contrasting physical timing.` },
        ];

  const splitReserve = split_frame_v2v_graphics
    ? `Reserve the ${split_frame_side} ${Math.min(60, Math.max(35, Number(split_frame_percent) || 50))}% of the frame as clean, uncluttered background texture for downstream V2V phone/motion-graphics compositing; keep subjects locked to the opposite half.`
    : "Use balanced cinematic rule-of-thirds blocking across the full frame with unobstructed foreground sightlines.";

  const compiledPrompt = [
    `SCENE CONTEXT`,
    `${scene_title}. Grounded live-action commercial production. Draft in 480p first before 1080p upscale.`,
    "",
    `ACTIVE REFERENCES`,
    `- ${location_ref}: environment geometry & natural light direction only.`,
    ...cast.map(
      (c) =>
        `- ${c.ref} (${c.name}): identity, wardrobe, and voice only — strip source neutral-gray studio lighting and background completely.`
    ),
    "",
    `LOCATION MAP AND FRAME LAYOUT`,
    `${String(location_description || "").trim()} ${splitReserve}`,
    "",
    `OPTICS`,
    `${lens}; ${stylePreset.optics}.`,
    "",
    `CAMERA`,
    move.prompt,
    "",
    `ACTION TIMING`,
    ...normalizedBeats.map((b) => `- ${b.t_start}s-${b.t_end}s: ${String(b.action || "").trim()}`),
    "",
    `DIALOGUE`,
    ...(cast.filter((c) => c.dialogue).length > 0
      ? cast.filter((c) => c.dialogue).map((c) => `- ${c.name} (${c.ref}): "${c.dialogue}"`)
      : ["- Natural non-verbal breath and ambient delivery only."]),
    "",
    `ACTING TASK`,
    ...cast.map(
      (c) =>
        `- ${c.name} (${c.ref}) — WANT: ${c.want} | OBSTACLE: ${c.obstacle} | REACTION: ${c.reaction}`
    ),
    "- Anti-Twin-Sync Rule: characters execute staggered, physically distinct reactions (never mirror gestures simultaneously); maintain natural blink cadence and eliminate glassy staring.",
    "",
    `PHYSICS`,
    "Authentic cloth inertia, grounded footwear weight transfer, realistic hair/wind interaction, zero floating props.",
    "",
    `LIGHTING`,
    "Motivated single-world lighting inherited strictly from the location plate; zero studio key-light bleed from character sheets.",
    "",
    `AUDIO`,
    "Diegetic location ambience, clothing rustle, natural footsteps, clean unclipped dialogue; no stock music swell unless explicitly scored.",
    "",
    `STYLE AND QUALITY`,
    stylePreset.style_block,
    "",
    `POSITIVE CONSTRAINTS`,
    "Maintain identity lock, screen direction, natural human skin texture, and clean 3:1 neck-cropped reference discipline throughout.",
  ].join("\n");

  return {
    ok: true,
    scene_title,
    camera_move: { code: move.code, id: move.id, name: move.name, category: move.category },
    style_preset: { id: stylePreset.id, name: stylePreset.name, aspect: stylePreset.aspect },
    plate_clean: plateWarnings.length === 0,
    plate_warnings: plateWarnings,
    anti_twin_sync_ok: !twinSyncDetected,
    split_frame_v2v_reserved: Boolean(split_frame_v2v_graphics),
    character_sheet_guidelines: {
      background: "Flat medium-gray / 18% neutral gray (never pure white)",
      scratch_character_layout: "3:1 3-panel sheet where Panels 2 & 3 are cropped at the neck (no head/face/hat) so video generation copies face solely from Panel 1",
      model_selection: "Seedream 5.5 for identity-locked character sheets & edits; Soul Cinema for fresh faces/locations; Seedance 2.5 Draft 480p -> 1080p upscale",
    },
    compiled_prompt: compiledPrompt,
  };
}

export function getCinemaCraftCatalogCore() {
  const categories = [...new Set(CAMERA_MOVEMENT_LIBRARY.map((m) => m.category))];
  return {
    ok: true,
    total_camera_moves: CAMERA_MOVEMENT_LIBRARY.length,
    categories: categories.map((cat) => ({
      category: cat,
      count: CAMERA_MOVEMENT_LIBRARY.filter((m) => m.category === cat).length,
    })),
    camera_moves: CAMERA_MOVEMENT_LIBRARY,
    style_blocks: CINEMA_STYLE_BLOCKS,
    rules: {
      camera_rule: "Strictly ONE camera move per shot using the 4-part formula (Movement, Speed, Framing, End).",
      multi_angle_rule: "80% B-Cam / 20% C-Cam, >=4s full-sentence markers, preserve Editor Instructions as Adjustment Layers, lock Marker 01 first frame before batch rendering.",
      acting_rule: "Every character needs Want + Obstacle + Reaction + staggered Anti-Twin-Sync timing; ban sunbeams/rain/white-bg on base plates.",
    },
  };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
const asInput = (opts: unknown): any => (opts && typeof opts === "object" && !Array.isArray(opts) ? opts : {}) as Record<string, unknown>;

export function craftCameraMovePrompt(opts: unknown): unknown {
  return buildCameraMovePromptCore(asInput(opts));
}
export function craftMultiAngleEdit(opts: unknown): unknown {
  return planMultiAngleEditCore(asInput(opts));
}
export function craftCentisecondSfx(opts: unknown): unknown {
  return compileCentisecondSfxPromptCore(asInput(opts));
}
export function craftActingRealismScene(opts: unknown): unknown {
  return compileActingRealismSceneCore(asInput(opts));
}
export function craftCatalog(): unknown {
  return getCinemaCraftCatalogCore();
}
