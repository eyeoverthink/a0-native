// ————————————————————————————————————————————————————————————————
// productioncompilers.ts — the remaining production compile layer,
// extracted VERBATIM: pixelExplainerStudio.js (retro-pixel explainer
// plans — curated ideas, palettes, duration-quantized scene counts,
// hud composition), blenderStudio.js (bpy previz script generation —
// lens clamping, frame arithmetic, handheld shake bounds),
// creativeSuite.js (creator dna prompt formatting), cartoonSkillBible.js
// (episode dialogue parsing). the compile layer never ends because
// the studio IS compilers.
// ————————————————————————————————————————————————————————————————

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

function escapeFfmpegSubPath(p) {
  return path
    .resolve(p)
    .replace(/\\/g, "/")
    .replace(/^([A-Za-z]):/, "$1\\:")
    .replace(/'/g, "\\'");
}

function sanitizeAssText(txt) {
  return String(txt || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\\/g, "")
    .trim();
}

function fmtAssTime(sec) {
  const safe = Math.max(0, Number(sec) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

async function detectLocalOllamaPlanner() {
  const baseUrl = (process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/+$/, "");
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(1800) });
    if (!res.ok) return { online: false, model: "", baseUrl };
    const data = await res.json();
    const names = (data?.models || []).map((m) => String(m.name || "")).filter(Boolean);
    const preferred =
      names.find((n) => /^llama3\.1:8b/i.test(n)) ||
      names.find((n) => /^hermes3/i.test(n)) ||
      names.find((n) => /^qwen3:8b/i.test(n)) ||
      names.find((n) => !/embed|nomic|bge|minilm/i.test(n)) ||
      "";
    return { online: Boolean(preferred), model: preferred, baseUrl };
  } catch {
    return { online: false, model: "", baseUrl };
  }
}

// ========================================================================= Pure-Node 8-Bit NES Chiptune WAV Synthesizer
function generateChiptuneBedWav(outWavPath, durationSec = 20, tempoBpm = 128) {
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

  fs.writeFileSync(outWavPath, buf);
  return outWavPath;
}

// ========================================================================= Procedural 8-Bit Pixel-Art Anchor Frame (Offline / Fallback)
function buildProceduralPixelAnchorPng(outPngPath, { idea, palette, width, height }) {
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

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=${bg}:s=${lowW}x${lowH}:d=1`,
      "-vf",
      drawFilter,
      "-frames:v",
      "1",
      outPngPath,
    ],
    { stdio: "pipe", timeout: 15_000 }
  );
  return { path: outPngPath, provider: "procedural-8bit-pixel-engine", label: idea.hud_label };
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

function generateBlenderPrevizScript({
  sceneId = "podcast-studio",
  cameraRig = "handheld-walkthrough",
  lensMm = 35,
  aspect = "16:9",
  durationSec = 3,
  fps = 24,
  handheldShake = 0.35,
  framesDir = "",
  blendOutPath = "",
  customBpy = "",
  customCameraTrack = null,
} = {}) {
  const dims =
    aspect === "9:16"
      ? { w: 540, h: 960 }
      : aspect === "1:1"
      ? { w: 720, h: 720 }
      : { w: 960, h: 540 };
  const totalFrames = Math.max(24, Math.min(144, Math.round(Number(durationSec || 3) * fps)));
  const safeLens = Math.max(18, Math.min(200, Number(lensMm) || 35));
  const safeShake = Math.max(0, Math.min(1, Number(handheldShake) || 0));
  const hasPhoneTrack = Array.isArray(customCameraTrack) && customCameraTrack.length >= 2;
  const phoneTrackJson = hasPhoneTrack ? JSON.stringify(customCameraTrack.slice(0, 400)) : "[]";

  const normFramesDir = String(framesDir || "./frames").replace(/\\/g, "/");
  const normBlendPath = String(blendOutPath || "").replace(/\\/g, "/");

  if (sceneId === "custom-bpy" && customBpy && customBpy.trim().length > 20) {
    if (process.env.FRAYMUS_ALLOW_CUSTOM_BPY !== "1") {
      const err = new Error(
        "Custom Blender Python execution (custom-bpy) is disabled by default to prevent arbitrary host OS execution. Set FRAYMUS_ALLOW_CUSTOM_BPY=1 to explicitly opt in."
      );
      err.status = 403;
      throw err;
    }
    // Wrap user's custom Claude/Copilot bpy script with deterministic output render config
    return `# FRAYMUS Blender 5.3 Custom Previz Wrapper
import bpy, os

${customBpy.trim()}

s = bpy.context.scene
s.render.engine = 'BLENDER_EEVEE'
s.eevee.taa_render_samples = 8
s.render.resolution_x = ${dims.w}
s.render.resolution_y = ${dims.h}
s.render.fps = ${fps}
s.frame_start = 1
s.frame_end = ${totalFrames}
s.render.image_settings.file_format = 'PNG'
os.makedirs(r"${normFramesDir}", exist_ok=True)
s.render.filepath = r"${normFramesDir}/frame_"
${normBlendPath ? `bpy.ops.wm.save_as_mainfile(filepath=r"${normBlendPath}")` : ""}
bpy.ops.render.render(animation=True)
print("FRAYMUS_BLENDER_OK")
`;
  }

  return `# FRAYMUS Blender 5.3 Headless Low-Poly Color-Coded Previz Script
# Scene: ${sceneId} | Camera: ${cameraRig} (${safeLens}mm) | ${dims.w}x${dims.h} @ ${fps}fps (${totalFrames} frames)
import bpy, math, os

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 8
scene.render.resolution_x = ${dims.w}
scene.render.resolution_y = ${dims.h}
scene.render.resolution_percentage = 100
scene.render.fps = ${fps}
scene.frame_start = 1
scene.frame_end = ${totalFrames}
scene.render.image_settings.file_format = 'PNG'
os.makedirs(r"${normFramesDir}", exist_ok=True)
scene.render.filepath = r"${normFramesDir}/frame_"

# Clean neutral studio world lighting
world = bpy.data.worlds.new("FraymusWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (0.04, 0.05, 0.08, 1.0)
    bg.inputs[1].default_value = 0.65

def make_mat(name, rgba, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = 0.78
        if emit > 0 and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = rgba
            bsdf.inputs["Emission Strength"].default_value = emit
    return m

def add_box(name, loc, scale, mat, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    return obj

def add_cyl(name, loc, r, depth, mat, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj

def add_light(name, kind, loc, energy, color=(1,1,1), size=2.0):
    ld = bpy.data.lights.new(name=name, type=kind)
    ld.energy = energy
    ld.color = color
    if kind == 'AREA':
        ld.size = size
    lo = bpy.data.objects.new(name=name, object_data=ld)
    scene.collection.objects.link(lo)
    lo.location = loc
    return lo

# Shared matte color-coded materials (Dan Kieft rule: clean blocks, zero noisy CG textures)
mat_floor = make_mat("Floor", (0.14, 0.15, 0.18, 1.0))
mat_wall = make_mat("Wall", (0.20, 0.22, 0.26, 1.0))
mat_desk = make_mat("Desk", (0.34, 0.22, 0.14, 1.0))
mat_blue = make_mat("HostBlue", (0.12, 0.48, 0.92, 1.0))
mat_amber = make_mat("GuestAmber", (0.95, 0.62, 0.10, 1.0))
mat_purple = make_mat("HeroPurple", (0.58, 0.24, 0.95, 1.0))
mat_red = make_mat("DroneRed", (0.95, 0.18, 0.24, 1.0), emit=1.5)
mat_cyan = make_mat("NeonCyan", (0.05, 0.88, 0.96, 1.0), emit=2.6)
mat_gold = make_mat("HeroGold", (0.96, 0.72, 0.18, 1.0))
mat_emerald = make_mat("ConsoleGreen", (0.10, 0.85, 0.52, 1.0), emit=1.8)

# Build target location & animated character stand-in blocks
SCENE_ID = "${sceneId}"
target_loc = (0.0, 0.0, 1.35)
alt_target = (1.1, 0.2, 1.35)

if SCENE_ID == "neon-alley-chase":
    add_box("AlleyFloor", (0, 2, -0.05), (6.5, 22.0, 0.1), mat_floor)
    for side in (-1, 1):
        for b in range(5):
            h = 5.0 + (b % 3) * 2.2
            add_box(f"Bldg_{side}_{b}", (side * 3.8, -4 + b * 4.2, h / 2), (2.4, 3.6, h), mat_wall)
            add_box(f"Neon_{side}_{b}", (side * 2.55, -4 + b * 4.2, 2.8 + (b % 2) * 1.1), (0.12, 1.8, 0.45), mat_cyan if b % 2 == 0 else mat_amber)
    # Purple Block Protagonist striding forward along Y
    hero_body = add_box("HeroBody", (0.0, -2.5, 0.85), (0.52, 0.32, 1.35), mat_purple)
    hero_head = add_box("HeroHead", (0.0, -2.5, 1.72), (0.30, 0.30, 0.32), mat_purple)
    drone = add_box("RedDrone", (0.9, 3.5, 2.9), (0.45, 0.45, 0.22), mat_red)
    for f in range(1, ${totalFrames} + 1):
        p = (f - 1) / max(1, ${totalFrames} - 1)
        y_pos = -2.2 + p * 3.4
        bob = abs(math.sin(p * math.pi * 6.0)) * 0.06
        hero_body.location = (0.0, y_pos, 0.85 + bob)
        hero_head.location = (0.0, y_pos, 1.72 + bob)
        hero_body.keyframe_insert("location", frame=f)
        hero_head.keyframe_insert("location", frame=f)
        drone.location = (math.sin(p * 4.2) * 1.3, 3.2 - p * 2.0, 2.7 + math.cos(p * 5.0) * 0.25)
        drone.keyframe_insert("location", frame=f)
    add_light("KeyCyan", 'AREA', (-2.0, 1.5, 3.8), 420, (0.2, 0.85, 1.0), 2.5)
    add_light("RimAmber", 'AREA', (2.2, 6.0, 3.2), 380, (1.0, 0.65, 0.2), 2.5)
    target_loc = (0.0, -0.4, 1.45)
    alt_target = (0.6, 2.0, 2.6)

elif SCENE_ID == "product-hero-stage":
    add_box("StageFloor", (0, 0, -0.05), (14, 14, 0.1), mat_floor)
    add_box("BackWall", (0, 4.5, 3.0), (14, 0.2, 6.0), mat_wall)
    add_cyl("Plinth", (0, 0, 0.45), 0.72, 0.90, mat_wall)
    hero = add_box("GoldHeroProduct", (0, 0, 1.28), (0.55, 0.28, 0.72), mat_gold)
    add_cyl("HaloRing", (0, 1.4, 1.45), 1.45, 0.06, mat_cyan, rot=(math.radians(90), 0, 0))
    for f in range(1, ${totalFrames} + 1):
        p = (f - 1) / max(1, ${totalFrames} - 1)
        hero.rotation_euler = (0.0, 0.0, p * math.radians(65))
        hero.keyframe_insert("rotation_euler", frame=f)
    add_light("KeyWarm", 'AREA', (-2.2, -2.0, 2.8), 460, (1.0, 0.78, 0.45), 2.2)
    add_light("RimCool", 'AREA', (2.4, 1.6, 2.4), 320, (0.35, 0.85, 1.0), 2.0)
    target_loc = (0.0, 0.0, 1.25)
    alt_target = (0.0, 0.0, 1.35)

elif SCENE_ID == "sci-fi-command-deck":
    add_box("DeckFloor", (0, 0, -0.05), (12, 12, 0.1), mat_floor)
    for k in range(-2, 3):
        add_box(f"Pillar_{k}", (k * 2.1, 3.6, 2.2), (0.35, 0.45, 4.4), mat_wall)
    add_cyl("HoloTable", (0, 0.3, 0.55), 1.05, 0.85, mat_desk)
    holo = add_box("HoloCore", (0, 0.3, 1.35), (0.65, 0.65, 0.45), mat_emerald)
    cmd_body = add_box("CmdBody", (-0.8, 1.2, 0.88), (0.52, 0.32, 1.32), mat_blue)
    cmd_head = add_box("CmdHead", (-0.8, 1.2, 1.72), (0.30, 0.30, 0.32), mat_blue)
    for f in range(1, ${totalFrames} + 1):
        p = (f - 1) / max(1, ${totalFrames} - 1)
        holo.rotation_euler = (0.0, 0.0, p * math.radians(120))
        holo.keyframe_insert("rotation_euler", frame=f)
        cmd_head.rotation_euler = (0.0, 0.0, math.sin(p * math.pi) * 0.42)
        cmd_head.keyframe_insert("rotation_euler", frame=f)
    add_light("BridgeKey", 'AREA', (-2.8, -1.8, 3.2), 380, (0.4, 0.85, 1.0), 2.6)
    add_light("BridgeWarm", 'AREA', (2.6, 2.4, 2.8), 320, (1.0, 0.68, 0.32), 2.4)
    target_loc = (-0.25, 0.7, 1.42)
    alt_target = (0.0, 0.3, 1.35)

else:
    # Default: Podcast & Interview Studio (color-coded low-poly blocks)
    add_box("StudioFloor", (0, 0, -0.05), (10, 10, 0.1), mat_floor)
    add_box("BackWall", (0, 3.2, 2.2), (10, 0.2, 4.5), mat_wall)
    for s in range(-4, 5):
        add_box(f"Slat_{s}", (s * 0.9, 3.05, 2.1), (0.14, 0.08, 3.6), mat_desk)
    add_box("PracticalLightBar", (0, 3.0, 2.5), (3.8, 0.08, 0.12), mat_amber)
    add_box("Desk", (0, 0.2, 0.42), (3.2, 1.0, 0.84), mat_desk)
    add_cyl("MicStand", (0.0, 0.1, 1.02), 0.06, 0.36, mat_cyan)
    # Blue Block Host (left-center) & Amber Block Guest (right-center)
    host_body = add_box("HostBody", (-0.65, 0.85, 1.05), (0.56, 0.36, 0.85), mat_blue)
    host_head = add_box("HostHead", (-0.65, 0.85, 1.66), (0.30, 0.30, 0.34), mat_blue)
    guest_body = add_box("GuestBody", (0.85, 0.85, 1.05), (0.54, 0.36, 0.85), mat_amber)
    guest_head = add_box("GuestHead", (0.85, 0.85, 1.66), (0.30, 0.30, 0.34), mat_amber)
    for f in range(1, ${totalFrames} + 1):
        p = (f - 1) / max(1, ${totalFrames} - 1)
        host_head.rotation_euler = (math.sin(p * 6.0) * 0.09, 0.0, math.sin(p * 3.1) * 0.22)
        host_head.keyframe_insert("rotation_euler", frame=f)
        guest_head.rotation_euler = (math.cos(p * 4.5) * 0.07, 0.0, -0.2 + math.sin(p * 2.5) * 0.18)
        guest_head.keyframe_insert("rotation_euler", frame=f)
    add_light("KeyWarm", 'AREA', (-2.4, -2.2, 2.8), 420, (1.0, 0.76, 0.48), 2.5)
    add_light("RimCyan", 'AREA', (2.6, 2.2, 2.5), 260, (0.25, 0.85, 1.0), 2.0)
    target_loc = (-0.55, 0.85, 1.50)
    alt_target = (0.85, 0.85, 1.50)

# Look-At Target Empty + Cinema Camera with Handheld Human Inertia
bpy.ops.object.empty_add(type='PLAIN_AXES', location=target_loc)
look_target = bpy.context.active_object
look_target.name = "CameraTarget"

cam_data = bpy.data.cameras.new("FraymusCinemaCam")
cam_data.lens = ${safeLens}
cam_obj = bpy.data.objects.new("FraymusCinemaCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

PHONE_TRACK = ${phoneTrackJson}

if len(PHONE_TRACK) >= 2:
    # Real recorded human Phone-Cam track (location + XYZ Euler + dynamic lens_mm!)
    cam_obj.rotation_mode = 'XYZ'
    n_src = len(PHONE_TRACK)
    for f in range(1, ${totalFrames} + 1):
        p = (f - 1) / max(1, ${totalFrames} - 1)
        idx_f = p * (n_src - 1)
        i0 = int(math.floor(idx_f))
        i1 = min(n_src - 1, i0 + 1)
        frac = idx_f - i0
        a = PHONE_TRACK[i0]
        b = PHONE_TRACK[i1]
        lerp = lambda k, d=0.0: float(a.get(k, d)) + (float(b.get(k, d)) - float(a.get(k, d))) * frac
        cam_obj.location = (lerp("x", 0.0), lerp("y", -3.6), lerp("z", 1.62))
        cam_obj.rotation_euler = (math.radians(lerp("rx", 88.0)), math.radians(lerp("ry", 0.0)), math.radians(lerp("rz", 0.0)))
        cam_data.lens = max(18.0, min(200.0, lerp("lens_mm", ${safeLens})))
        cam_obj.keyframe_insert("location", frame=f)
        cam_obj.keyframe_insert("rotation_euler", frame=f)
        cam_data.keyframe_insert("lens", frame=f)
else:
    track = cam_obj.constraints.new(type='TRACK_TO')
    track.target = look_target
    track.track_axis = 'TRACK_NEGATIVE_Z'
    track.up_axis = 'UP_Y'

    RIG = "${cameraRig}"
    SHAKE = ${safeShake}

    for f in range(1, ${totalFrames} + 1):
        p = (f - 1) / max(1, ${totalFrames} - 1)
        ease = p * p * (3 - 2 * p)
        sx = (math.sin(p * 11.3) * 0.028 + math.sin(p * 23.7) * 0.011) * SHAKE
        sy = (math.cos(p * 8.7) * 0.022) * SHAKE
        sz = (math.sin(p * 14.1) * 0.032 + math.cos(p * 6.3) * 0.014) * SHAKE

        tx, ty, tz = target_loc
        if RIG == "orbit-dolly":
            ang = math.radians(-55 + ease * 110)
            rad = 3.6
            cx = tx + math.sin(ang) * rad
            cy = ty - math.cos(ang) * rad
            cz = 1.65 + math.sin(p * math.pi) * 0.18
        elif RIG == "dramatic-push-in":
            cx = tx + 0.25 * (1 - ease)
            cy = ty - (4.2 - ease * 1.95)
            cz = 1.62 - ease * 0.08
        elif RIG == "crane-reveal":
            cx = tx - 1.4 + ease * 2.2
            cy = ty - (4.5 - ease * 0.8)
            cz = 0.65 + ease * 2.35
        elif RIG == "whip-pan-two-shot":
            cx = 0.1
            cy = ty - 3.4
            cz = 1.58
            tx = target_loc[0] + (alt_target[0] - target_loc[0]) * ease
            ty = target_loc[1] + (alt_target[1] - target_loc[1]) * ease
            tz = target_loc[2] + (alt_target[2] - target_loc[2]) * ease
        elif RIG == "over-the-shoulder":
            cx = alt_target[0] + 0.55
            cy = alt_target[1] - 1.55
            cz = 1.66
        elif RIG == "first-person-pov":
            cx = tx - 0.15 + math.sin(p * math.pi * 1.5) * 0.35
            cy = ty - (3.8 - ease * 1.6)
            cz = 1.68 + abs(math.sin(p * math.pi * 6.0)) * 0.045
            tx = target_loc[0] + math.sin(p * math.pi * 2.0) * 0.55
        else:
            cx = tx - 0.45 + ease * 0.75
            cy = ty - (4.4 - ease * 1.75)
            cz = 1.62 + abs(math.sin(p * math.pi * 5.0)) * 0.04

        cam_obj.location = (cx + sx, cy + sy, cz + sz)
        look_target.location = (tx + sx * 0.4, ty, tz + sz * 0.4)
        cam_obj.keyframe_insert("location", frame=f)
        look_target.keyframe_insert("location", frame=f)

${normBlendPath ? `bpy.ops.wm.save_as_mainfile(filepath=r"${normBlendPath}")` : ""}
bpy.ops.render.render(animation=True)
print("FRAYMUS_BLENDER_OK")
`;
}

/**
 * Runs headless Blender 5.3 to render a real color-coded low-poly 3D Previz MP4 + 3 Hero Keyframe PNGs!

 */
function formatCreatorDnaPrompt(dna) {
  if (!dna) return "";
  return [
    `Creator Voice: ${dna.voice}`,
    `Target Audience: ${dna.audience}`,
    `Interests & Skills: ${dna.interests} | ${dna.skills}`,
    `Goals: ${dna.goals}`,
    `Camera Comfort: ${dna.on_camera} · Monthly Budget: $${dna.monthly_budget}`,
    `STRICT RED LINES (NEVER VIOLATE): ${dna.red_lines}`,
  ].join("\n");
}

// =========================================================================
// 2. FORGE PITCH ARENA (Competing Agents Pitch -> JEV Scores -> 1-Click Direct)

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

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function compilePixelPlan(opts: unknown): unknown {
  return compileProductionPlanCore((opts && typeof opts === "object" ? opts : {}) as any);
}
export function compileBlenderPreviz(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, script: generateBlenderPrevizScript(o as any) };
}
export function formatCreatorDna(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, prompt: formatCreatorDnaPrompt(o?.dna ?? o) };
}
export function parseEpisodeDialogue(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, lines: parseEpisodeDialogueLines(String(typeof opts === "string" ? opts : o?.script ?? ""), o?.cast) };
}
