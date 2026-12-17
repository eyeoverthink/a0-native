// ————————————————————————————————————————————————————————————————
// pixelmachinery.ts — the 8-bit explainer machinery, extracted from
// fraymus media/pixelExplainerStudio.js. the nes chiptune synthesizer
// verbatim — 25% duty pulse lead, triangle bass, lfsr noise percussion,
// envelope arithmetic — adapted per doctrine to byte return (never a
// file write). the pixel anchor filter compiler — quarter-resolution
// grid geometry with even-rounding, the drawbox layout proportions,
// nearest-neighbor upscale — restructured: the compilation returns,
// the spawn never happens here. the production plan compiler — scene
// count from duration, story-arc windows, anchor prompts — and the
// retro hud caption variant. plus the curated idea and palette tables.
// ————————————————————————————————————————————————————————————————

const CURATED_EXPLAINER_IDEAS = [
  {
    id: "idea-barcode-scanner",
    number: 8,
    category: "Everyday Tech",
    title: "How Does a Supermarket Scanner Recognize Every Product?",
    main_question: "How does a barcode scanner know the exact product and price in a split second?",
    explanation:
      "A red LED or laser sweeps across black bars and white spaces; dark bars absorb light while white spaces reflect it back to a photodiode, turning light pulses into binary digits that query the store's price database.",
    visual_hook:
      "Retro supermarket checkout: red laser sweeps across a cereal box barcode -> glowing blue binary pixel cubes fly into a circuit board -> green CRT flashes PRODUCT IDENTIFIED · $3.99.",
    verified_facts: [
      "Standard retail barcodes (UPC-A / EAN-13) encode a numeric product identifier, not the price or item name.",
      "White spaces reflect far more laser light back to the scanner's optical sensor than dark ink bars.",
      "The photodiode converts reflected light intensity into an electrical waveform decoded into digits and matched against the store POS database.",
    ],
    accuracy_guardrail:
      "IMPORTANT: Never claim the barcode stores the price or ingredients directly. Emphasize that the barcode stores only an ID number that the checkout computer looks up in its database.",
    sources: ["GS1 Barcode Standards", "DENSO WAVE Optical Scanning Guide"],
    hud_label: "SCAN ITEM!",
    reveal_line: "PRODUCT IDENTIFIED · CEREAL · $3.99",
    subject_prop: "retro cereal box with crisp vertical black-and-white UPC barcode and handheld red-laser checkout scanner",
    environment: "cozy 8-bit supermarket checkout lane with glowing CRT register monitor, conveyor belt, and shelf silhouettes",
    mechanism_visual: "vivid red pixel laser beam sweeping horizontally across black-and-white bars, converting reflections into glowing electric-blue binary cubes",
  },
  {
    id: "idea-octopus-camo",
    number: 1,
    category: "Marine Biology",
    title: "How Does an Octopus Change Color in Under a Second?",
    main_question: "How can an octopus match coral rock textures and colors almost instantaneously?",
    explanation:
      "Millions of tiny elastic pigment sacs called chromatophores expand and shrink via microscopic muscles, layered over mirror-like iridophores and white leucophores.",
    visual_hook:
      "8-bit coral reef: pixel octopus approaches checkered seafloor -> microscopic zoom reveals pulsing RGB chromatophore sacs -> instant stealth match HUD.",
    verified_facts: [
      "Octopus skin contains millions of chromatophores—tiny pigment-filled sacs controlled directly by brain-driven radial muscles.",
      "Beneath chromatophores sit iridophores (iridescent reflectors) and leucophores (ambient light matchers).",
      "Octopuses can also reshape skin papillae to mimic 3D rock texture in under 200 milliseconds.",
    ],
    accuracy_guardrail:
      "Do not say octopuses rely on slow hormonal color change; emphasize direct neural muscle control over elastic chromatophore sacs.",
    sources: ["Woods Hole Oceanographic Institution", "Nature Reviews Neuroscience"],
    hud_label: "CAMO MODE!",
    reveal_line: "STEALTH MATCH · 99.4% · 180ms",
    subject_prop: "expressive 8-bit pixel octopus perched beside glowing coral reef and checkerboard ocean rock",
    environment: "deep navy underwater coral reef diorama with floating pixel bubbles and shafts of cyan sunlight",
    mechanism_visual: "zoom-in lens showing expanding orange, yellow, and brown pixel chromatophore pigment sacs firing like LEDs",
  },
  {
    id: "idea-gecko-climb",
    number: 2,
    category: "Physics & Nature",
    title: "How Can a Gecko Walk Upside Down on Glass Without Glue?",
    main_question: "Why can a gecko sprint across smooth glass ceilings without sticky liquid?",
    explanation:
      "Gecko toe pads have millions of microscopic hairs (setae) splitting into billions of nano-tips (spatulae) that get close enough to glass molecules to trigger weak Van der Waals attraction.",
    visual_hook:
      "8-bit glass skyscraper window -> micro-lens zooms into fractal pixel toe hairs locking onto glass atoms -> ZERO GLUE · VAN DER WAALS HUD.",
    verified_facts: [
      "Gecko toes are dry and secrete zero glue or suction fluid.",
      "Each foot has hundreds of thousands of microscopic hairs (setae) branching into billions of nanoscale spatulae.",
      "Combined intermolecular Van der Waals forces across billions of contact points easily support many times the gecko's weight.",
    ],
    accuracy_guardrail:
      "Never describe gecko feet as using suction cups or sticky mucus; emphasize dry nanoscale Van der Waals intermolecular attraction.",
    sources: ["PNAS Gecko Adhesion Study", "Stanford Biomimetics Lab"],
    hud_label: "MICRO ZOOM!",
    reveal_line: "DRY ADHESION · 1B NANO-TIPS",
    subject_prop: "bright lime-green 8-bit gecko gripping a vertical neon-lit glass window pane",
    environment: "nighttime retro pixel city backdrop seen through a sparkling glass pane with grid reflections",
    mechanism_visual: "microscope reticle zooming into branching fractal pixel hairs sparking tiny cyan Van der Waals force bonds",
  },
  {
    id: "idea-black-box",
    number: 3,
    category: "Aerospace Engineering",
    title: "Why Is an Airplane 'Black Box' Actually Bright Orange?",
    main_question: "How does a flight recorder survive crashes, fire, and deep ocean pressure?",
    explanation:
      "Painted fluorescent orange for wreckage visibility, it houses titanium-armored solid-state memory boards and an underwater acoustic beacon that pings for 30+ days.",
    visual_hook:
      "8-bit jet tail section -> cutaway reveals bright orange titanium vault surviving fire/impact -> underwater sonar rings pinging 37.5 kHz.",
    verified_facts: [
      "Flight data recorders (FDR) and cockpit voice recorders (CVR) are painted high-visibility international orange, not black.",
      "Solid-state memory chips sit inside a crash-survivable titanium or stainless-steel shell rated for 3,400 Gs and 1,100°C fire.",
      "An underwater locator beacon activates upon water contact and emits 37.5 kHz acoustic pings for at least 30 days.",
    ],
    accuracy_guardrail:
      "Clarify that modern recorders use crash-hardened solid-state flash memory, not fragile magnetic tape.",
    sources: ["NTSB Flight Data Recorder Handbook", "FAA Technical Standard Order"],
    hud_label: "ARMOR TEST!",
    reveal_line: "DATA INTACT · 3,400G · 37.5kHz",
    subject_prop: "bright international-orange armored flight recorder box inside an 8-bit jet tail cutaway",
    environment: "retro aerospace hangar blueprint grid transitioning to deep ocean sonar waves",
    mechanism_visual: "pixel shield deflecting fire and impact sparks while protected solid-state memory chips emit pulsing cyan sonar rings",
  },
  {
    id: "idea-microwave-oven",
    number: 4,
    category: "Kitchen Physics",
    title: "How Does a Microwave Heat Your Food Without Heating the Air?",
    main_question: "Why does soup boil in 60 seconds while the microwave cavity stays cool?",
    explanation:
      "A magnetron emits 2.45 GHz electromagnetic waves that flip polar water molecules billions of times per second, generating friction heat directly inside moist food.",
    visual_hook:
      "8-bit kitchen microwave -> glowing magenta 2.45 GHz sine waves bounce off metal walls -> pixel water molecules spin rapidly into steam.",
    verified_facts: [
      "Household microwaves operate at 2.45 GHz non-ionizing electromagnetic radio waves generated by a cavity magnetron.",
      "Polar water molecules rotate back and forth billions of times per second to align with the oscillating electric field, creating heat via dielectric heating.",
      "The perforated metal mesh on the door has holes far smaller than the ~12 cm wavelength, reflecting waves safely inside.",
    ],
    accuracy_guardrail:
      "Never say microwaves cook food 'from the inside out' or make food radioactive; they are non-ionizing radio waves penetrating a few centimeters into water-rich regions.",
    sources: ["The Physics Classroom", "FDA Microwave Radiation Safety"],
    hud_label: "2.45 GHz ON!",
    reveal_line: "WATER DIPOLES · 2.45B FLIPS/S",
    subject_prop: "retro pixel microwave oven with glowing soup bowl spinning on glass turntable",
    environment: "dark-navy 8-bit night kitchen counter with warm lamp rim light and pixel timer display",
    mechanism_visual: "oscillating neon waves passing through steam and spinning blue-and-red H2O pixel dipoles faster and faster",
  },
  {
    id: "idea-seawater-fresh",
    number: 5,
    category: "Clean Water Tech",
    title: "How Do We Turn Salty Ocean Water Into Fresh Drinking Water?",
    main_question: "How can a desalination plant strip microscopic salt ions out of seawater?",
    explanation:
      "High-pressure pumps push seawater against semi-permeable reverse osmosis membranes whose pores allow tiny water molecules through while blocking larger salt ions.",
    visual_hook:
      "8-bit ocean intake -> high-pressure piston pushes salt + water sprites at a glowing nano-filter wall -> pure H2O exits while salt bounces back.",
    verified_facts: [
      "Reverse osmosis applies pressure higher than natural osmotic pressure (~60–70 bar for seawater).",
      "Semi-permeable polyamide membranes allow water molecules to pass while rejecting ~99.5% of dissolved sodium and chloride ions.",
      "Modern plants use energy recovery exchangers to reclaim pressure from rejected brine.",
    ],
    accuracy_guardrail:
      "Do not imply ordinary boiling or sand filters alone explain modern large-scale reverse osmosis membranes; show high-pressure selective filtration.",
    sources: ["USGS Water Science School", "International Desalination Association"],
    hud_label: "PRESSURE 65 BAR!",
    reveal_line: "99.5% SALT BLOCKED · PURE H2O",
    subject_prop: "cross-section of an 8-bit high-pressure reverse osmosis water chamber with glowing filter membrane",
    environment: "retro coastal science plant beside deep-blue pixel ocean waves and clear water storage tank",
    mechanism_visual: "tiny glowing cyan water pixels zipping through membrane pores while larger white salt-crystal sprites bounce away",
  },
  {
    id: "idea-earthquake-detect",
    number: 6,
    category: "Earth Science",
    title: "How Can Apps Warn You Seconds Before Earthquake Shaking Hits?",
    main_question: "How can an early-warning alert arrive before you feel the ground shake?",
    explanation:
      "Earthquakes launch fast, weak P-waves ahead of slower, destructive S-waves. Ground sensors detect the P-wave and radio an alert at light speed before the S-wave arrives.",
    visual_hook:
      "8-bit tectonic fault cross-section -> fast cyan P-wave hits sensor -> radio tower flashes phone warning BEFORE big red S-wave reaches city.",
    verified_facts: [
      "Primary (P) seismic waves travel faster (~6 km/s) and cause mild shaking, while Secondary (S) waves travel slower (~3.5 km/s) and cause major damage.",
      "Radio and fiber-optic alerts travel near the speed of light (~300,000 km/s), outrunning seismic waves by seconds to tens of seconds.",
      "Early warning systems detect earthquakes already underway—they do not predict quakes days in advance.",
    ],
    accuracy_guardrail:
      "Explicitly clarify that early warning detects an already-started earthquake via fast P-waves—it is NOT advance earthquake prediction.",
    sources: ["USGS ShakeAlert", "Caltech Seismological Laboratory"],
    hud_label: "P-WAVE DETECTED!",
    reveal_line: "ALERT SENT · S-WAVE IN 12s",
    subject_prop: "8-bit underground cutaway showing fault line, seismic sensor tower, and retro city skyline",
    environment: "layered pixel earth strata beneath a starry night cityscape with glowing radio tower",
    mechanism_visual: "fast cyan P-wave ring triggering a blinking sensor that fires a golden radio lightning bolt ahead of a slower red S-wave",
  },
  {
    id: "idea-plants-breathe",
    number: 7,
    category: "Botany",
    title: "How Do Plants 'Breathe' Without Lungs?",
    main_question: "How does a silent leaf pull CO2 from the air and release oxygen?",
    explanation:
      "The underside of leaves is covered with microscopic pores called stomata, each framed by two guard cells that swell open in sunlight to exchange gases.",
    visual_hook:
      "8-bit sunlit leaf -> microscope zoom reveals pixel mouth-like stomata pores opening -> CO2 bubbles enter, glowing O2 bubbles exit.",
    verified_facts: [
      "Stomata are microscopic pores mostly on the underside of leaves regulated by pairs of bean-shaped guard cells.",
      "When guard cells absorb water and become turgid, the pore opens so CO2 diffuses in for photosynthesis and O2 plus water vapor diffuse out.",
      "In drought or darkness, guard cells deflate to close the pore and conserve water.",
    ],
    accuracy_guardrail:
      "Clarify that plants do not pump air with muscles; gas exchange occurs by passive diffusion through guard-cell-regulated stomata.",
    sources: ["NASA Earth Observatory", "Royal Botanic Gardens Kew"],
    hud_label: "STOMATA OPEN!",
    reveal_line: "CO2 IN -> O2 + GLUCOSE OUT",
    subject_prop: "vibrant emerald 8-bit pixel leaf sparkling under golden sunbeams with circular microscope inset",
    environment: "cozy retro pixel greenhouse window with floating sun dust particles and oxygen bubbles",
    mechanism_visual: "twin green pixel guard cells inflating to open a microscopic pore while blue CO2 sprites swap places with bright cyan O2 bubbles",
  },
  {
    id: "idea-thermal-camera",
    number: 9,
    category: "Optics & Sensors",
    title: "How Does a Thermal Camera See Heat in Pitch Darkness?",
    main_question: "How can an infrared camera paint a bright glowing map in zero visible light?",
    explanation:
      "Every warm object emits invisible long-wave infrared radiation; a microbolometer sensor array measures tiny temperature changes in each pixel and maps them to false-color heat palettes.",
    visual_hook:
      "8-bit dark room -> toggle THERMAL LENS -> cold walls turn deep indigo while a warm coffee mug and hand glow blazing yellow-orange.",
    verified_facts: [
      "All objects above absolute zero emit infrared radiation proportional to their temperature.",
      "Thermal cameras use germanium or chalcogenide lenses (since regular glass blocks long-wave infrared) to focus IR onto a microbolometer grid.",
      "The colors shown (ironbow/rainbow) are false-color maps representing temperature differences, not real visible colors.",
    ],
    accuracy_guardrail:
      "Clarify that thermal cameras cannot see through solid walls or regular glass—they measure surface infrared emission.",
    sources: ["NASA Infrared Science Archive", "FLIR Thermal Imaging Fundamentals"],
    hud_label: "IR SENSOR ON!",
    reveal_line: "LONG-WAVE IR · 8-14 MICRONS",
    subject_prop: "retro handheld thermal camera aimed at a dark room holding a steaming coffee mug",
    environment: "dark pixel hallway splitting into a blazing purple-orange-yellow ironbow thermal HUD view",
    mechanism_visual: "invisible red-amber infrared pixel waves entering a lens and lighting up a gridded microbolometer heat map",
  },
  {
    id: "idea-fiber-internet",
    number: 10,
    category: "Global Infrastructure",
    title: "How Does the Internet Travel Through Hair-Thin Glass Cables?",
    main_question: "How do entire movies cross oceans in milliseconds inside threads of glass?",
    explanation:
      "Lasers flash billions of binary light pulses per second down ultra-pure silica glass cores; total internal reflection bounces every photon around bends with minimal loss.",
    visual_hook:
      "8-bit ocean floor cable -> cutaway shows blazing cyan laser pulses zigzagging via total internal reflection inside glass -> instant video load.",
    verified_facts: [
      "Undersea fiber-optic cables carry over 95% of intercontinental internet traffic across hair-thin glass cores.",
      "Total internal reflection traps light inside the high-refractive-index glass core by reflecting it off the surrounding cladding.",
      "Wavelength-division multiplexing sends dozens of laser colors simultaneously down a single strand.",
    ],
    accuracy_guardrail:
      "Clarify that light inside glass fiber travels at ~200,000 km/s (about two-thirds the vacuum speed of light), not infinitely fast.",
    sources: ["Submarine Cable Map (TeleGeography)", "IEEE Photonics Society"],
    hud_label: "LIGHT SPEED!",
    reveal_line: "TOTAL INTERNAL REFLECTION · 100 Gbps",
    subject_prop: "cross-section of a glowing 8-bit armored subsea fiber-optic glass cable carrying rainbow laser beams",
    environment: "deep indigo ocean floor with retro pixel data servers connecting two glowing continents",
    mechanism_visual: "crisp cyan and magenta laser pixel beams zigzagging cleanly inside a glass tube via total internal reflection",
  },
];

const RETRO_PALETTES = [
  {
    id: "nes-arcade",
    name: "NES 8-Bit Arcade",
    bgHex: "#0a0f1f",
    accentHex: "#ff2a55",
    hudHex: "#38f8ff",
    crtHex: "#39ff14",
    stylePrompt:
      "authentic 8-bit NES retro pixel art video game scene, crisp pixel grid, dark navy arcade shadows, neon red laser and electric cyan pixel accents, warm pixel highlights",
  },
  {
    id: "snes-science",
    name: "SNES 16-Bit Science Lab",
    bgHex: "#0c162d",
    accentHex: "#f59e0b",
    hudHex: "#60a5fa",
    crtHex: "#4ade80",
    stylePrompt:
      "authentic 16-bit SNES pixel art educational adventure game scene, clean dithering, rich cobalt lab interior, amber tungsten glow, crisp pixel sprites",
  },
  {
    id: "gameboy-crt",
    name: "Handheld Emerald CRT",
    bgHex: "#071a12",
    accentHex: "#4ade80",
    hudHex: "#bbf7d0",
    crtHex: "#86efac",
    stylePrompt:
      "retro handheld emerald monochrome 8-bit pixel art science diorama, 4-tone phosphor green CRT palette, ultra-crisp blocky pixels, classic puzzle game framing",
  },
  {
    id: "cyber-pixel",
    name: "Cyber-Pixel Synthwave",
    bgHex: "#120824",
    accentHex: "#f43f5e",
    hudHex: "#22d3ee",
    crtHex: "#fde047",
    stylePrompt:
      "vibrant cyber-pixel 8-bit retro video game illustration, deep violet night backdrop, electric cyan data cubes, magenta laser beams, glowing pixel HUD readout",
  },
];

function fmtAssTime(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function sanitizeAssText(txt) {
  return String(txt || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .trim();
}

function generateChiptuneBedWav(durationSec = 20, tempoBpm = 128) {
  const sr = 44100;
  const totalSamples = Math.max(sr * 2, Math.floor(sr * Math.max(3, durationSec)));
  const dataBytes = totalSamples * 4; // 16-bit stereo
  const buf = Buffer.alloc(44 + dataBytes);

  // RIFF / WAVE Header
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // Stereo
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  // Classic upbeat NES educational chiptune scale (C major / A minor pentatonic arpeggio)
  const leadNotes = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 523.25];
  const bassNotes = [130.81, 130.81, 164.81, 164.81, 174.61, 174.61, 196.0, 196.0];
  const stepSec = 60 / tempoBpm / 2; // 8th-note steps

  let lfsr = 0x7fff;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const step = Math.floor(t / stepSec);
    const localT = t - step * stepSec;
    const env = Math.max(0.08, Math.exp(-localT * 6.5));

    // Pulse-wave 25% duty lead
    const leadFreq = leadNotes[step % leadNotes.length];
    const leadPhase = (t * leadFreq) % 1;
    const lead = (leadPhase < 0.25 ? 1 : -1) * 0.22 * env;

    // Triangle wave NES bass
    const bassFreq = bassNotes[Math.floor(step / 2) % bassNotes.length];
    const bassPhase = (t * bassFreq) % 1;
    const tri = (4 * Math.abs(bassPhase - 0.5) - 1) * 0.26;

    // Crisp 8-bit LFSR hi-hat/snare tick on off-beats
    if (i % 14 === 0) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
      lfsr = (lfsr >> 1) | (bit << 14);
    }
    const percEnv = step % 2 === 1 && localT < 0.04 ? (1 - localT / 0.04) * 0.1 : 0;
    const noise = ((lfsr & 1) ? 1 : -1) * percEnv;

    // Gentle fade in/out
    const fadeIn = Math.min(1, t / 0.25);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 0.5));
    const master = fadeIn * fadeOut;

    const lSample = Math.max(-1, Math.min(1, (lead * 0.95 + tri + noise * 0.8) * master));
    const rSample = Math.max(-1, Math.min(1, (lead * 0.8 + tri + noise * 1.0) * master));
    buf.writeInt16LE(Math.round(lSample * 24000), 44 + i * 4);
    buf.writeInt16LE(Math.round(rSample * 24000), 44 + i * 4 + 2);
  }

  return buf;
}

function compilePixelAnchorFilter({ idea, palette, width, height }) {
  // Render crisp authentic 8-bit pixel grid at 1/4 resolution, then upscale via nearest-neighbor!
  const bg = (palette.bgHex || "#0a0f1f").replace("#", "0x");
  const acc = (palette.accentHex || "#ff2a55").replace("#", "0x");
  const hud = (palette.hudHex || "#38f8ff").replace("#", "0x");
  const crt = (palette.crtHex || "#39ff14").replace("#", "0x");
  const lowW = Math.max(160, Math.round(width / 4) & ~1);
  const lowH = Math.max(160, Math.round(height / 4) & ~1);

  const bx = Math.round(lowW * 0.12);
  const by = Math.round(lowH * 0.24);
  const bw = Math.round(lowW * 0.76);
  const bh = Math.round(lowH * 0.44);
  const cx = Math.round(lowW * 0.22);
  const cy = Math.round(lowH * 0.32);
  const cw = Math.round(lowW * 0.56);
  const ch = Math.round(lowH * 0.28);

  const drawFilter = [
    `drawgrid=w=16:h=16:t=1:c=0x1e2944@0.45`,
    `drawbox=x=${bx}:y=${by}:w=${bw}:h=${bh}:color=0x111c36@0.95:t=fill`,
    `drawbox=x=${bx}:y=${by}:w=${bw}:h=${bh}:color=${hud}@0.9:t=2`,
    `drawbox=x=${cx}:y=${cy}:w=${cw}:h=${ch}:color=0x060b16@0.95:t=fill`,
    `drawbox=x=${cx}:y=${cy}:w=${cw}:h=${ch}:color=${crt}@0.85:t=2`,
    `drawbox=x=${cx + 8}:y=${Math.round(lowH * 0.44)}:w=${cw - 16}:h=4:color=${acc}@0.95:t=fill`,
    `drawbox=x=${bx + 8}:y=${by + bh + 10}:w=${Math.round(bw * 0.42)}:h=12:color=${hud}@0.35:t=fill`,
    `drawbox=x=${bx + Math.round(bw * 0.54)}:y=${by + bh + 10}:w=${Math.round(bw * 0.42)}:h=12:color=${crt}@0.35:t=fill`,
    `scale=${width}:${height}:flags=neighbor`,
  ].join(",");

  return { drawFilter, input: `color=c=${bg}:s=${lowW}x${lowH}:d=1`, lowW, lowH, width, height, provider: "procedural-8bit-pixel-engine", label: idea.hud_label };
}

function compileProductionPlanCore({
  idea = CURATED_EXPLAINER_IDEAS[0],
  duration_sec = 20,
  aspect = "9:16",
  palette_id = "nes-arcade",
} = {}) {
  const selectedIdea =
    typeof idea === "string"
      ? CURATED_EXPLAINER_IDEAS.find((x) => x.id === idea || String(x.number) === idea) || CURATED_EXPLAINER_IDEAS[0]
      : idea || CURATED_EXPLAINER_IDEAS[0];

  const palette = RETRO_PALETTES.find((p) => p.id === palette_id) || RETRO_PALETTES[0];
  const cleanDur = [10, 20, 30].includes(Number(duration_sec)) ? Number(duration_sec) : 20;
  const sceneCount = Math.max(1, Math.min(3, Math.round(cleanDur / 10)));
  const cleanAspect = aspect === "16:9" ? "16:9" : "9:16";
  const orientationLabel = cleanAspect === "9:16" ? "vertical 9:16 composition" : "widescreen 16:9 composition";

  const anchorImagePrompt = [
    `Create a highly detailed ${palette.stylePrompt} in ${orientationLabel}.`,
    `MAIN SUBJECT: ${selectedIdea.subject_prop}, centered cleanly as an inviting educational video-game diorama.`,
    `DEVICE / PROP DESIGN: Crisp pixel-art micro-details with unmistakable silhouette, iconic retro game readability, glowing status LEDs.`,
    `ENVIRONMENT: ${selectedIdea.environment}, atmospheric dark background for mobile readability.`,
    `COMPOSITION: Balanced ${cleanAspect} framing leaving top 15% and bottom 18% clean for retro pixel HUD overlays ("${selectedIdea.hud_label}", "SCORE: 0140").`,
    `LIGHTING: High-contrast retro arcade key light with ${palette.accentHex} and ${palette.hudHex} rim highlights, crisp 8-bit pixel grid, zero photorealistic blur.`,
  ].join("\n");

  const storyArc = [
    { beat: "1. Mystery Hook", window: "0–2s", description: `Floating pixel "?" icon over ${selectedIdea.subject_prop} posing: "${selectedIdea.main_question}"` },
    { beat: "2. Mechanism / Scan", window: "2–6s", description: selectedIdea.mechanism_visual },
    { beat: "3. Digital / Micro Translation", window: "6–14s", description: selectedIdea.explanation },
    { beat: "4. Retro CRT Reveal", window: `${Math.max(8, cleanDur - 6)}–${cleanDur}s`, description: `Green pixel CRT monitor flashes checkmark + "${selectedIdea.reveal_line}"` },
  ];

  const scenePrompts = [];
  for (let i = 0; i < sceneCount; i++) {
    const sceneNum = i + 1;
    const isFirst = sceneNum === 1;
    const isLast = sceneNum === sceneCount;
    const startNote = isFirst
      ? "Animate the provided starting Anchor Image into an engaging 8-bit educational video-game sequence."
      : `Animate directly from the provided Saved End-Frame of Scene ${sceneNum - 1} with ZERO visual jump cut.`;

    const beatBlocks = isFirst
      ? [
          `0-2 SECONDS: Mystery hook — pixel "?" sprite bobs above ${selectedIdea.subject_prop} as HUD banner "${selectedIdea.hud_label}" blinks on.`,
          `2-4 SECONDS: Primary action begins — ${selectedIdea.mechanism_visual}.`,
          `4-6 SECONDS: Camera pushes smoothly closer in crisp integer pixel steps, revealing the active physics/tech mechanism.`,
          `6-8 SECONDS: Glowing pixel energy particles and data cubes travel across the scene while SCORE increments from 0100 to 0140.`,
          `8-10 SECONDS: Settle cleanly on a stable, crystal-clear handoff frame ready for ${isLast ? "final reveal" : "Scene 2 Last-Frame Chaining"}.`,
        ]
      : sceneNum === 2 && sceneCount === 3
      ? [
          `0-2 SECONDS: Seamless continuation from Scene 1 end-frame — zoom cleanly into the microscopic / internal circuit layer.`,
          `2-4 SECONDS: Highlight key scientific truth: ${selectedIdea.verified_facts[1] || selectedIdea.explanation}`,
          `4-6 SECONDS: Crisp pixel arrows and binary data pulses visualize cause-and-effect in real time.`,
          `6-8 SECONDS: Energy pulses converge toward the retro output monitor as SCORE climbs to 0280.`,
          `8-10 SECONDS: Hold steady framing on the glowing monitor housing for Scene 3 Last-Frame Chaining.`,
        ]
      : [
          `0-2 SECONDS: Seamless continuation from Scene ${sceneNum - 1} end-frame — data stream arrives at the glowing retro CRT terminal.`,
          `2-4 SECONDS: Green phosphor CRT scanline wipes across the display decoding the final scientific result.`,
          `4-6 SECONDS: Big pixel checkmark pops in with arcade chime flash: "${selectedIdea.reveal_line}".`,
          `6-8 SECONDS: Confetti pixel sparkles and SCORE: 0500 victory flash lock in the takeaway fact.`,
          `8-10 SECONDS: Clean hero hold on the completed retro game diorama for seamless loop replay.`,
        ];

    scenePrompts.push({
      scene_number: sceneNum,
      duration_sec: 10,
      input_source: isFirst ? "Anchor Image (T2I)" : `Saved End-Frame from Scene ${sceneNum - 1} (ffmpeg -sseof -0.1)`,
      prompt: [
        `Duration: EXACTLY 10 seconds.`,
        startNote,
        `CONSISTENCY LOCK: Maintain the exact original ${selectedIdea.subject_prop} design, environment, 8-bit pixel density, and ${palette.name} color palette.`,
        ...beatBlocks,
      ].join("\n"),
    });
  }

  const narrationScript = [
    selectedIdea.main_question,
    selectedIdea.explanation,
    selectedIdea.verified_facts[0] || "",
    `Result unlocked: ${selectedIdea.reveal_line}.`,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    schema: "FRAYMUS-8BIT-EXPLAINER-PLAN/1",
    idea: selectedIdea,
    palette,
    duration_sec: cleanDur,
    scene_count: sceneCount,
    aspect: cleanAspect,
    story_arc: storyArc,
    verified_facts: selectedIdea.verified_facts || [],
    accuracy_guardrail: selectedIdea.accuracy_guardrail || "",
    sources: selectedIdea.sources || [],
    narration_script: narrationScript,
    anchor_image_prompt: anchorImagePrompt,
    scene_prompts: scenePrompts,
  };
}

function buildRetroHudAss({ plan, timings, durationSec, width, height, includeHud = true }) {
  const dur = Math.max(3, Number(durationSec) || 10);
  const events = [];

  if (includeHud) {
    const hudLabel = sanitizeAssText(plan.idea?.hud_label || "SCAN ITEM!");
    const revealLine = sanitizeAssText(plan.idea?.reveal_line || "MYSTERY SOLVED!");
    const revealStart = Math.max(1.5, dur * 0.65);

    events.push(`Dialogue: 1,${fmtAssTime(0)},${fmtAssTime(dur)},HudTop,,0,0,0,,[ ${hudLabel} ]  ·  8-BIT SCIENCE`);
    events.push(`Dialogue: 1,${fmtAssTime(0)},${fmtAssTime(dur * 0.5)},HudScore,,0,0,0,,SCORE: 0140   LV.1`);
    events.push(`Dialogue: 1,${fmtAssTime(dur * 0.5)},${fmtAssTime(dur)},HudScore,,0,0,0,,SCORE: 0500   CLEAR!`);
    events.push(`Dialogue: 2,${fmtAssTime(revealStart)},${fmtAssTime(dur)},CrtReveal,,0,0,0,,✓ ${revealLine}`);
  }

  // Word-synced kinetic subtitles
  if (Array.isArray(timings) && timings.length > 0) {
    for (let i = 0; i < timings.length; i += 4) {
      const slice = timings.slice(i, i + 4);
      const st = Number(slice[0]?.start) || 0;
      const en = Math.min(dur, Math.max(st + 0.35, Number(slice[slice.length - 1]?.end) || st + 1.0));
      const txt = sanitizeAssText(slice.map((w) => w.word).join(" "));
      if (txt) {
        events.push(`Dialogue: 3,${fmtAssTime(st)},${fmtAssTime(en)},RetroCap,,0,0,0,,${txt}`);
      }
    }
  } else {
    const words = sanitizeAssText(plan.narration_script || plan.idea?.title || "").split(/\s+/).filter(Boolean);
    const chunks = [];
    for (let i = 0; i < words.length; i += 4) chunks.push(words.slice(i, i + 4).join(" "));
    const step = dur / Math.max(1, chunks.length);
    chunks.forEach((c, idx) => {
      events.push(`Dialogue: 3,${fmtAssTime(idx * step)},${fmtAssTime(Math.min(dur, (idx + 1) * step))},RetroCap,,0,0,0,,${c}`);
    });
  }

  const isVertical = height > width;
  const topMargin = isVertical ? 88 : 40;
  const capMargin = isVertical ? 195 : 88;
  const revealMargin = isVertical ? 305 : 155;
  const fontSize = isVertical ? 40 : 34;

  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: HudTop,Consolas,${Math.round(fontSize * 0.72)},&H00FFFF38,&H00FFFFFF,&H000A0F1F,&HC00A0F1F,-1,0,0,0,100,100,1,0,3,5,0,8,30,30,${topMargin},1`,
    `Style: HudScore,Consolas,${Math.round(fontSize * 0.68)},&H0038FF39,&H00FFFFFF,&H000A0F1F,&HC00A0F1F,-1,0,0,0,100,100,1,0,3,4,0,1,30,30,44,1`,
    `Style: CrtReveal,Consolas,${Math.round(fontSize * 0.8)},&H0039FF14,&H00FFFFFF,&H00051608,&HD0051608,-1,0,0,0,100,100,1,0,3,6,0,2,36,36,${revealMargin},1`,
    `Style: RetroCap,Segoe UI,${fontSize},&H00FFFFFF,&H0000D4FF,&H00050814,&HA0050814,-1,0,0,0,100,100,0,0,1,4,2,2,42,42,${capMargin},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...events,
    "",
  ].join("\n");
}


// ———————————————————————————— the lattice surfaces ————————————————————————————
export function pixelChiptune(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const buf = generateChiptuneBedWav(Number(o?.durationSec ?? 20), Number(o?.tempoBpm ?? 128));
  // forward the package: everything this stage received plus its own synthesis —
  // the chain terminates in a complete production manifest
  const forward: any = { ok: true, wavBase64: Buffer.from(buf).toString("base64"), bytes: buf.length };
  if (o?.plan) forward.plan = o.plan;
  if (o?.ass) forward.ass = o.ass;
  if (o?.durationSec) forward.durationSec = o.durationSec;
  return forward;
}
export function pixelAnchorFilter(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const idea = o?.idea && typeof o.idea === "object" ? o.idea : (CURATED_EXPLAINER_IDEAS as any[])[0];
  const palette = (RETRO_PALETTES as any[]).find((p) => p.id === o?.paletteId) ?? (RETRO_PALETTES as any[])[0];
  return { ok: true, plan: compilePixelAnchorFilter({ idea, palette, width: Number(o?.width ?? 720), height: Number(o?.height ?? 1280) }) };
}
export function pixelProductionPlan(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const durationSec = Number(o?.durationSec ?? 20);
  const plan = compileProductionPlanCore({ idea: o?.idea, duration_sec: durationSec, aspect: String(o?.aspect ?? "9:16"), palette_id: String(o?.paletteId ?? "nes-arcade") });
  // chain composition: inputs forward so downstream stages inherit the configuration
  return { ok: true, plan, durationSec, aspect: String(o?.aspect ?? "9:16"), width: o?.width, height: o?.height };
}
export function pixelHudAss(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  // the plan arrives as input or compiles from the idea — composition inside the surface
  const plan = o?.plan && typeof o.plan === "object" ? o.plan : compileProductionPlanCore({ idea: o?.idea, duration_sec: Number(o?.durationSec ?? 20), aspect: String(o?.aspect ?? "9:16"), palette_id: String(o?.paletteId ?? "nes-arcade") });
  const durationSec = Number(o?.durationSec ?? (plan as any)?.duration_sec ?? 20);
  const ass = buildRetroHudAss({ plan, timings: Array.isArray(o?.timings) ? o.timings : [], durationSec, width: Number(o?.width ?? 720), height: Number(o?.height ?? 1280), includeHud: o?.includeHud !== false } as any);
  // forward everything downstream needs — the chain is the composition
  return { ok: true, ass, plan, durationSec };
}
export function pixelTables(opts: unknown): unknown {
  return { ok: true, ideas: (CURATED_EXPLAINER_IDEAS as any[]).map((x) => x.id), palettes: (RETRO_PALETTES as any[]).map((p) => p.id) };
}
