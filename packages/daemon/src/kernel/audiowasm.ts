// ————————————————————————————————————————————————————————————————
// audiowasm.ts — the audio serialization layer, extracted VERBATIM from
// fraymus-logic-agent/server/media/wasmAudioDsp.js. two kinds of byte
// truth: the canonical WAV header (RIFF/fmt/data, PCM-16) and the
// programmatic WASM BUILDER — the app generates its own stereo-splitting
// dsp module bytecode with uleb/sleb/f64 encoding, no compiler
// involved. deterministic byte assembly, both halves.
// ————————————————————————————————————————————————————————————————

function uleb(n) {
  const out = [];
  let v = n >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
  return out;
}

function sleb(n) {
  const out = [];
  let v = n | 0;
  let more = true;
  while (more) {
    let b = v & 0x7f;
    v >>= 7;
    const signBit = (b & 0x40) !== 0;
    if ((v === 0 && !signBit) || (v === -1 && signBit)) more = false;
    else b |= 0x80;
    out.push(b);
  }
  return out;
}

function f64Bytes(val) {
  const ab = new ArrayBuffer(8);
  new DataView(ab).setFloat64(0, val, true);
  return [...new Uint8Array(ab)];
}

function strBytes(s) {
  const b = [...Buffer.from(s, "utf8")];
  return [...uleb(b.length), ...b];
}

function section(id, body) {
  return [id, ...uleb(body.length), ...body];
}

/**
 * Hand-encode a minimal, spec-valid WebAssembly 1.0 binary:
 *   export memory "memory" (16 pages = 1MB)
 *   export func "split_and_meter" (inPtr: i32, outLPtr: i32, outRPtr: i32, frames: i32, gain: f64) -> i32
 */function buildWasmAudioDspBytes() {
  // Type section: 1 func type (i32, i32, i32, i32, f64) -> (i32)
  const typeSec = section(1, [
    1,
    0x60, 5, 0x7f, 0x7f, 0x7f, 0x7f, 0x7c, 1, 0x7f,
  ]);

  // Function section: 1 function of type 0
  const funcSec = section(3, [1, 0]);

  // Memory section: 1 memory, min 16 pages (1 MiB)
  const memSec = section(5, [1, 0x00, ...uleb(16)]);

  // Export section: "memory" (mem 0) and "split_and_meter" (func 0)
  const exportSec = section(7, [
    2,
    ...strBytes("memory"), 0x02, 0,
    ...strBytes("split_and_meter"), 0x00, 0,
  ]);

  // Locals:
  // params: 0=inPtr(i32), 1=outLPtr(i32), 2=outRPtr(i32), 3=frames(i32), 4=gain(f64)
  // locals: 5=i(i32), 6=sL(f64), 7=sR(f64), 8=absV(f64), 9=peakL(f64), 10=peakR(f64), 11=sumSqL(f64), 12=sumSqR(f64)
  const localDecls = [
    2, // 2 local groups
    1, 0x7f, // 1 i32 (local 5)
    7, 0x7c, // 7 f64 (locals 6..12)
  ];

  const F_MAX_PCM = f64Bytes(32767.0);
  const F_MIN_PCM = f64Bytes(-32767.0);

  const code = [
    // block $done
    0x02, 0x40,
    // loop $lp
    0x03, 0x40,
    // if i >= frames -> br $done (depth 1)
    0x20, 5, // local.get i
    0x20, 3, // local.get frames
    0x4e,    // i32.ge_s
    0x0d, 1, // br_if 1

    // --- LEFT SAMPLE ---
    // sL = clamp(f64(i32.load16_s(inPtr + (i << 2))) * gain, -32767, 32767)
    0x20, 0,
    0x20, 5, 0x41, 2, 0x74, // i << 2
    0x6a,                   // i32.add
    0x2e, 1, 0,             // i32.load16_s align=1 offset=0
    0xb7,                   // f64.convert_i32_s
    0x20, 4,                // local.get gain
    0xa2,                   // f64.mul
    0x44, ...F_MAX_PCM,
    0xa4,                   // f64.min
    0x44, ...F_MIN_PCM,
    0xa5,                   // f64.max
    0x22, 6,                // local.tee sL

    // absV = f64.abs(sL); peakL = max(peakL, absV)
    0x99,                   // f64.abs
    0x20, 9,                // local.get peakL
    0xa5,                   // f64.max
    0x21, 9,                // local.set peakL

    // sumSqL += sL * sL
    0x20, 11,
    0x20, 6, 0x20, 6, 0xa2,
    0xa0,                   // f64.add
    0x21, 11,

    // i32.store16(outLPtr + (i << 1), i32.trunc_f64_s(sL))
    0x20, 1,
    0x20, 5, 0x41, 1, 0x74, // i << 1
    0x6a,
    0x20, 6,
    0xaa,                   // i32.trunc_f64_s
    0x3b, 1, 0,             // i32.store16 align=1 offset=0

    // --- RIGHT SAMPLE ---
    // sR = clamp(f64(i32.load16_s(inPtr + (i << 2) + 2)) * gain, -32767, 32767)
    0x20, 0,
    0x20, 5, 0x41, 2, 0x74,
    0x6a,
    0x2e, 1, 2,             // i32.load16_s align=1 offset=2
    0xb7,
    0x20, 4,
    0xa2,
    0x44, ...F_MAX_PCM,
    0xa4,                   // f64.min
    0x44, ...F_MIN_PCM,
    0xa5,                   // f64.max
    0x22, 7,                // local.tee sR

    // peakR = max(peakR, abs(sR))
    0x99,
    0x20, 10,
    0xa5,                   // f64.max
    0x21, 10,

    // sumSqR += sR * sR
    0x20, 12,
    0x20, 7, 0x20, 7, 0xa2,
    0xa0,
    0x21, 12,

    // i32.store16(outRPtr + (i << 1), i32.trunc_f64_s(sR))
    0x20, 2,
    0x20, 5, 0x41, 1, 0x74,
    0x6a,
    0x20, 7,
    0xaa,
    0x3b, 1, 0,

    // i += 1; br $lp (depth 0)
    0x20, 5, 0x41, ...sleb(1), 0x6a, 0x21, 5,
    0x0c, 0,
    0x0b, // end loop
    0x0b, // end block

    // Store telemetry at offset 0: peakL(i32@0), peakR(i32@4), sumSqL(f64@8), sumSqR(f64@16)
    0x41, 0, 0x20, 9, 0xaa, 0x36, 2, 0,
    0x41, 4, 0x20, 10, 0xaa, 0x36, 2, 0,
    0x41, 8, 0x20, 11, 0x39, 3, 0,
    0x41, 16, 0x20, 12, 0x39, 3, 0,

    // return frames
    0x20, 3,
    0x0b, // end func
  ];

  const funcBody = [...localDecls, ...code];
  const codeSec = section(10, [1, ...uleb(funcBody.length), ...funcBody]);

  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, // \0asm
    0x01, 0x00, 0x00, 0x00, // version 1
    ...typeSec,
    ...funcSec,
    ...memSec,
    ...exportSec,
    ...codeSec,
  ]);
}

function encodePcmToWavBuffer(pcmBuf, { sampleRate = 48_000, channels = 1 } = {}) {
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const dataSize = pcmBuf.length;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuf]);
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function wavEncode(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  const pcm = Buffer.from(Array.isArray(o.pcm) ? o.pcm : []);
  const out = encodePcmToWavBuffer(pcm, { sampleRate: o.sampleRate, channels: o.channels });
  return { ok: true, bytes: out.length, b64: out.toString("base64") };
}
export function wasmDspBytes(): unknown {
  const bytes = buildWasmAudioDspBytes();
  return { ok: true, bytes: bytes.length, b64: Buffer.from(bytes).toString("base64") };
}
