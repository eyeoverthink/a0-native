// ————————————————————————————————————————————————————————————————
// glyphsmith.ts — lossless 256-value unicode variation-selector
// steganography, extracted VERBATIM from fraymus-logic-agent/server/
// media/glyphsmith.js. every byte maps onto an invisible variation
// selector: 0..15 to U+FE00..FE0F, 16..255 to the supplement plane.
// a complete hidden payload inside one visible emoji — the provenance
// carrier. the ed25519 signing layer stays exogenous (keys never
// flow through evidence); the codec is pure.
// ————————————————————————————————————————————————————————————————

function byteToVs(b) {
  if (b < 16) return String.fromCodePoint(0xfe00 + b);
  return String.fromCodePoint(0xe0100 + (b - 16));
}

function vsToByte(cp) {
  if (cp >= 0xfe00 && cp <= 0xfe0f) return cp - 0xfe00;
  if (cp >= 0xe0100 && cp <= 0xe01ef) return cp - 0xe0100 + 16;
  return -1;
}

function encodeVariationSelectors(baseEmoji = "🎬", payloadText = "") {
  const bytes = Buffer.from(String(payloadText || ""), "utf8");
  let out = String(baseEmoji || "🎬");
  for (let i = 0; i < bytes.length; i++) {
    out += byteToVs(bytes[i]);
  }
  return out;
}

function decodeVariationSelectors(inputText = "") {
  const bytes = [];
  let visible = "";
  for (const ch of String(inputText || "")) {
    const cp = ch.codePointAt(0);
    const b = vsToByte(cp);
    if (b >= 0) {
      bytes.push(b);
    } else {
      visible += ch;
    }
  }
  const decoded = bytes.length > 0 ? Buffer.from(bytes).toString("utf8") : "";
  return {
    found: bytes.length > 0,
    visible_carrier: visible,
    hidden_bytes: bytes.length,
    payload_text: decoded,
  };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function glyphEncode(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return { ok: true, encoded: encodeVariationSelectors(String(o.emoji ?? "🎬"), String(o.payload ?? o.text ?? "")) };
}
export function glyphDecode(opts: unknown): unknown {
  const o = opts as any;
  return decodeVariationSelectors(String(typeof opts === "string" ? opts : o?.text ?? o?.encoded ?? ""));
}
