// ————————————————————————————————————————————————————————————————
// foleysynth.ts — the procedural foley synthesizer, extracted VERBATIM
// from fraymus-logic-agent/server/media/audioMastering.js. jet turbine
// spool-ups (compressor whine sweeping 360→1850hz with harmonic
// overtones), cinema riser-booms, stereo cyber-whooshes, neon rain —
// mulberry32 seeded rng, phase accumulation, one-pole low-pass noise
// shaping, stereo field arithmetic. deterministic sound: same seed,
// same wave, every time. doctrine adaptations, marked: the wav
// assembly returns bytes (fs never enters deterministic components);
// the synthesizer composes through it.
// ————————————————————————————————————————————————————————————————

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, Number(n) || 0));
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function encodeStereoWavBuffer(L, R, sampleRate = 44100) {
  const numSamples = Math.min(L.length, R.length);
  const dataBytes = numSamples * 4; // 2ch * 16-bit
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // stereo
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    const lv = Math.max(-1, Math.min(1, L[i]));
    const rv = Math.max(-1, Math.min(1, R[i]));
    buf.writeInt16LE(Math.round(lv * 32767), off);
    buf.writeInt16LE(Math.round(rv * 32767), off + 2);
    off += 4;
  }
  return buf;
}

function synthesizeProceduralFoleyWavCore({ preset_id = "jet-turbine-spool", duration_sec = 8 } = {}) {
  const sr = 44100;
  const dur = clamp(duration_sec, 2, 45);
  const n = Math.floor(sr * dur);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const rng = makeRng(
    preset_id.split("").reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) >>> 0), 1337)
  );

  let lpL = 0;
  let lpR = 0;
  let phase1 = 0;
  let phase2 = 0;
  let phaseSub = 0;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const progress = t / dur;
    const fadeEnv = Math.min(1, t / 0.25) * Math.min(1, (dur - t) / 0.35);
    const wL = rng() * 2 - 1;
    const wR = rng() * 2 - 1;

    if (preset_id === "jet-turbine-spool") {
      // Spool-up compressor whine (360Hz -> 1850Hz) + harmonic overtone + deep exhaust rumble
      const spool = Math.pow(Math.sin(Math.min(1, progress * 1.15) * (Math.PI / 2)), 1.4);
      const whineHz = 360 + spool * 1490;
      const subHz = 54 + spool * 38;
      phase1 += (2 * Math.PI * whineHz) / sr;
      phase2 += (2 * Math.PI * whineHz * 1.997) / sr;
      phaseSub += (2 * Math.PI * subHz) / sr;

      // Low-pass filtered jet exhaust air
      const alpha = 0.04 + spool * 0.14;
      lpL += alpha * (wL - lpL);
      lpR += alpha * (wR - lpR);

      const whine = (Math.sin(phase1) * 0.14 + Math.sin(phase2) * 0.07) * (0.35 + 0.65 * spool);
      const sub = Math.sin(phaseSub) * 0.32 * (0.4 + 0.6 * spool);
      const airL = lpL * (0.28 + 0.38 * spool);
      const airR = lpR * (0.28 + 0.38 * spool);
      L[i] = (whine + sub + airL) * fadeEnv;
      R[i] = (whine * 0.96 + sub + airR) * fadeEnv;
    } else if (preset_id === "cinema-riser-boom") {
      const hitTime = Math.max(1.2, dur * 0.58);
      if (t < hitTime) {
        const rp = t / hitTime;
        const riserHz = 95 + Math.pow(rp, 2.2) * 740;
        phase1 += (2 * Math.PI * riserHz) / sr;
        const alpha = 0.02 + rp * 0.22;
        lpL += alpha * (wL - lpL);
        lpR += alpha * (wR - lpR);
        const swell = Math.pow(rp, 1.8) * 0.52;
        L[i] = (Math.sin(phase1) * 0.18 + lpL * 0.65) * swell * fadeEnv;
        R[i] = (Math.sin(phase1 * 1.003) * 0.18 + lpR * 0.65) * swell * fadeEnv;
      } else {
        const dt = t - hitTime;
        const boomHz = 38 + 82 * Math.exp(-dt * 9);
        phaseSub += (2 * Math.PI * boomHz) / sr;
        const boomEnv = Math.exp(-dt * 1.65);
        lpL += 0.06 * (wL - lpL);
        lpR += 0.06 * (wR - lpR);
        const tail = Math.exp(-dt * 0.9) * 0.24;
        const boom = Math.sin(phaseSub) * 0.72 * boomEnv;
        L[i] = (boom + lpL * tail) * fadeEnv;
        R[i] = (boom + lpR * tail) * fadeEnv;
      }
    } else if (preset_id === "cyber-whoosh-hits") {
      // Rhythmic stereo pan whooshes every ~2.2s + crisp telemetry ping
      const period = 2.2;
      const localT = t % period;
      const center = 0.55;
      const whooshEnv = Math.exp(-Math.pow((localT - center) / 0.22, 2));
      const pan = Math.max(-1, Math.min(1, (localT - center) * 2.4));
      const panL = Math.cos(((pan + 1) * Math.PI) / 4);
      const panR = Math.sin(((pan + 1) * Math.PI) / 4);
      const alpha = 0.06 + whooshEnv * 0.28;
      lpL += alpha * (wL - lpL);
      lpR += alpha * (wR - lpR);
      const pingEnv = localT < 0.12 ? Math.exp(-localT * 38) : 0;
      const ping = Math.sin(2 * Math.PI * 1320 * localT) * 0.22 * pingEnv;
      L[i] = (lpL * 0.68 * whooshEnv * panL + ping) * fadeEnv;
      R[i] = (lpR * 0.68 * whooshEnv * panR + ping * 0.85) * fadeEnv;
    } else if (preset_id === "neon-rain-city") {
      // Gentle pink-like rain hiss + slow distant thunder swell
      lpL += 0.16 * (wL - lpL);
      lpR += 0.16 * (wR - lpR);
      const rainL = (wL - lpL * 0.45) * 0.16;
      const rainR = (wR - lpR * 0.45) * 0.16;
      const thunderEnv = 0.5 + 0.5 * Math.sin(2 * Math.PI * (t / Math.max(3, dur * 0.85)));
      phaseSub += (2 * Math.PI * 52) / sr;
      const rumble = Math.sin(phaseSub) * 0.14 * thunderEnv;
      L[i] = (rainL + rumble) * fadeEnv;
      R[i] = (rainR + rumble * 0.94) * fadeEnv;
    } else {
      // studio-room-ambience
      lpL += 0.05 * (wL - lpL);
      lpR += 0.05 * (wR - lpR);
      const hum = Math.sin(2 * Math.PI * 60 * t) * 0.015;
      L[i] = (lpL * 0.09 + hum) * fadeEnv;
      R[i] = (lpR * 0.09 + hum) * fadeEnv;
    }
  }

  const wav = encodeStereoWavBuffer(L, R, sr);
  return { wav_bytes: wav.length, b64: wav.toString("base64"), duration_sec: dur, preset_id };
}

// ———————————————————————————— the lattice surface ————————————————————————————
export function synthesizeFoley(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return synthesizeProceduralFoleyWavCore({ preset_id: o.preset_id ?? o.preset ?? "jet-turbine-spool", duration_sec: o.duration_sec ?? 8 });
}
