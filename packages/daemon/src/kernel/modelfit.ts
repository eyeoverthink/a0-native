// modelfit.ts — verbatim mechanical extraction from fraymus-logic-agent
// media/studioV91Engine.js: the local model & render fit recommender
// (Osmantic/ODS pattern). license/region/task constraints meet host facts —
// the evaluation is pure arithmetic over the catalog. the original front-loads
// its io (encoder probe, os memory) into injectable parameters; the extraction
// completes the separation: every host fact arrives as input, the arithmetic
// never reaches for the machine it runs on.

const LOCAL_MODEL_CATALOG: any[] = [
  {
    id: "qwen2.5-7b-q4km",
    name: "Qwen2.5-7B-Instruct-Q4_K_M",
    task_types: ["llm", "planner", "code"],
    min_ram_gb: 8,
    min_vram_gb: 6,
    license: "apache-2.0",
    commercial_allowed: true,
    blocked_regions: [],
    backend: "ollama/llama.cpp",
  },
  {
    id: "llama3.1-8b-q4km",
    name: "Llama-3.1-8B-Instruct-Q4_K_M",
    task_types: ["llm", "planner"],
    min_ram_gb: 10,
    min_vram_gb: 6,
    license: "llama3.1-community",
    commercial_allowed: true,
    blocked_regions: [],
    backend: "ollama/llama.cpp",
  },
  {
    id: "wan2.2-t2v-1.3b-fp8",
    name: "Wan2.2-T2V-1.3B-FP8",
    task_types: ["video", "motion_swap"],
    min_ram_gb: 12,
    min_vram_gb: 8,
    license: "apache-2.0",
    commercial_allowed: true,
    blocked_regions: [],
    backend: "diffusers/comfyui",
  },
  {
    id: "research-swap-nc",
    name: "FaceFusion-Research-NC",
    task_types: ["motion_swap", "video"],
    min_ram_gb: 8,
    min_vram_gb: 4,
    license: "nc-only",
    commercial_allowed: false,
    blocked_regions: ["EU"],
    backend: "onnxruntime",
  },
  {
    id: "whisper-v3-turbo-int8",
    name: "Whisper-large-v3-turbo-int8",
    task_types: ["audio", "stt", "video"],
    min_ram_gb: 4,
    min_vram_gb: 2,
    license: "mit",
    commercial_allowed: true,
    blocked_regions: [],
    backend: "whisper.cpp",
  },
  {
    id: "fraymus-ffmpeg-x264",
    name: "FRAYMUS-BuiltIn-FFmpeg-x264",
    task_types: ["video", "audio", "motion_swap"],
    min_ram_gb: 2,
    min_vram_gb: 0,
    license: "lgpl/gpl-local-cli",
    commercial_allowed: true,
    blocked_regions: [],
    backend: "ffmpeg-async-pool",
  },
];

// the evaluation, verbatim — with the exogenous host facts (ram, vram, encoder,
// cpu count) passed in rather than probed. every branch, every score constant,
// every sort key is the original's own arithmetic.
export function evaluateModelFit(input: {
  task_type?: string;
  target_region?: string;
  license_requirement?: string;
  ram_gb: number;
  vram_gb: number;
  nvenc_available?: boolean;
  hw_accel?: string;
  encoder?: string;
  cpu_cores?: number;
}): unknown {
  const {
    task_type = "video",
    target_region = "US",
    license_requirement = "commercial",
  } = input;
  const hostRamGb = Number(input.ram_gb);
  const nvencUsable = Boolean(input.nvenc_available);
  const hwAccel = input.hw_accel || (nvencUsable ? "cuda/nvenc" : "cpu/libx264");
  const hostVramGb = Number(input.vram_gb);
  const region = String(target_region || "US").trim().toUpperCase();
  const needCommercial = String(license_requirement || "commercial").toLowerCase() === "commercial";
  const wantedTask = String(task_type || "video").toLowerCase();

  const evaluated = LOCAL_MODEL_CATALOG.map((m: any) => {
    const blocks: string[] = [];
    if (needCommercial && !m.commercial_allowed) {
      blocks.push(`License "${m.license}" disallowed for commercial projects`);
    }
    if (m.blocked_regions.includes(region)) {
      blocks.push(`Geo-policy excludes region "${region}"`);
    }
    const taskMatch = m.task_types.includes(wantedTask);
    const ramOk = hostRamGb >= m.min_ram_gb;
    const vramOk = hostVramGb >= m.min_vram_gb;

    let fit = "blocked";
    let score = 0;
    if (blocks.length === 0) {
      if (ramOk && vramOk) {
        fit = "ideal";
        score = 90 + (taskMatch ? 10 : 0);
      } else if (ramOk && m.min_vram_gb <= 4) {
        fit = "cpu_only";
        score = 65 + (taskMatch ? 10 : 0);
      } else if (ramOk) {
        fit = "tight";
        score = 45 + (taskMatch ? 5 : 0);
      } else {
        fit = "insufficient_ram";
        score = 15;
      }
    }

    return {
      ...m,
      task_match: taskMatch,
      fit,
      score,
      blocked_reasons: blocks,
    };
  })
    .filter((m: any) => m.task_match || wantedTask === "all")
    .sort((a: any, b: any) => b.score - a.score);

  const recommended = evaluated.find((m: any) => m.fit === "ideal" || m.fit === "cpu_only") || evaluated[0] || null;

  return {
    ok: true,
    host_profile: {
      ram_gb: hostRamGb,
      vram_gb: hostVramGb,
      cpu_cores: input.cpu_cores ?? 2,
      hw_accel: hwAccel,
      encoder: input.encoder ?? null,
    },
    constraints: {
      task_type: wantedTask,
      target_region: region,
      license_requirement: needCommercial ? "commercial" : "research",
    },
    recommended,
    candidates: evaluated,
  };
}

// the component operation — object in, evaluation out, zero inference
export function modelFitEvaluate(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as Record<string, any>;
  if (typeof o.ram_gb !== "number" || typeof o.vram_gb !== "number") {
    throw Error("model-fit requires host facts as input: ram_gb and vram_gb numbers — the arithmetic never probes the machine it runs on, the floor supplies the facts");
  }
  return evaluateModelFit(o as any);
}
