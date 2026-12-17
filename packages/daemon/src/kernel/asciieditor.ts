// ————————————————————————————————————————————————————————————————
// ascii editor.ts — the deterministic heart of the SHA-chained 9-square
// ASCII storyboard editor, extracted VERBATIM from fraymus-logic-agent
// server/media/asciiVideoEditor.js. the grid rendering, the 9-link
// SHA-256 chain arithmetic, the OTIO compilation, media classification,
// and the slot-edit state machine. the ffmpeg mezzanine normalization
// and disk re-hashing stay product-side — pixel processing is product;
// the board's truth is data.
// ————————————————————————————————————————————————————————————————

import { createHash } from "node:crypto";
import path from "node:path";

const GENESIS_HASH = "0".repeat(64);
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".bmp"]);
const AUDIO_EXTS = new Set([".wav", ".mp3", ".flac", ".m4a", ".aac", ".ogg"]);
const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".webm", ".avi"]);

function sha256Str(str) {
  return createHash("sha256").update(str, "utf8").digest("hex");
}

function renderAsciiBoardGrid(slots = []) {
  const byNum = new Map(slots.map((s) => [Number(s.slot), s]));
  const cell = (n) => {
    const item = byNum.get(n);
    if (!item) return String(n);
    if (item.status === "cut") return "X";
    if (item.status === "inserted") return `${n}*`;
    return String(n);
  };
  return [
    `|${cell(1)}, ${cell(2)}, ${cell(3)}|`,
    `|${cell(4)}, ${cell(5)}, ${cell(6)}|`,
    `|${cell(7)}, ${cell(8)}, ${cell(9)}|`,
  ].join("\n");
}

/**
 * Compute deterministic 9-link SHA-256 hash chain over every slot in sequence.
 */
function computeBoardShaChain(slots = []) {
  let prev = GENESIS_HASH;
  const updated = slots.map((s) => {
    const payload = `${prev}|${s.slot}|${s.status}|${s.status === "cut" ? "0" : s.clip_sha256 || "0"}`;
    const linkHash = sha256Str(payload);
    const next = { ...s, prev_chain_hash: prev, chain_hash: linkHash };
    prev = linkHash;
    return next;
  });
  return { slots: updated, chain_root: prev };
}

function buildOtioForBoard(board, stitchedRelPath) {
  const fps = board.fps || 24;
  const activeSlots = board.slots.filter((s) => s.status !== "cut");
  const buildClipItems = (kind) =>
    activeSlots.map((s) => ({
      OTIO_SCHEMA: "Clip.1",
      name: `Slot ${s.slot} (${kind === "Audio" ? "A1" : s.media_type} · ${s.clip_sha_short})`,
      media_reference: {
        OTIO_SCHEMA: "ExternalReference.1",
        target_url: s.clip_rel_path,
      },
      source_range: {
        OTIO_SCHEMA: "TimeRange.1",
        start_time: { OTIO_SCHEMA: "RationalTime.1", value: 0, rate: fps },
        duration: {
          OTIO_SCHEMA: "RationalTime.1",
          value: Math.max(1, Math.round((s.duration_sec || 1) * fps)),
          rate: fps,
        },
      },
      metadata: {
        slot: s.slot,
        clip_sha256: s.clip_sha256,
        chain_hash: s.chain_hash,
      },
    }));
  return {
    OTIO_SCHEMA: "Timeline.1",
    name: `ASCII Storyboard ${board.board_id} (SHA ${board.chain_root.slice(0, 12)})`,
    metadata: {
      fraymus_version: "10.1.1",
      board_id: board.board_id,
      chain_root: board.chain_root,
      stitched_output: stitchedRelPath,
    },
    tracks: {
      OTIO_SCHEMA: "Stack.1",
      name: "tracks",
      children: [
        {
          OTIO_SCHEMA: "Track.1",
          name: "V1 · ASCII 9-Square Storyboard",
          kind: "Video",
          children: buildClipItems("Video"),
        },
        {
          OTIO_SCHEMA: "Track.1",
          name: "A1 · ASCII 9-Square Audio",
          kind: "Audio",
          children: buildClipItems("Audio"),
        },
      ],
    },
  };
}

function detectMediaType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (IMAGE_EXTS.has(ext)) return "image";
  if (AUDIO_EXTS.has(ext)) return "audio";
  if (VIDEO_EXTS.has(ext)) return "video";
  throw new Error(`Unsupported media file extension "${ext}". Supported: video, image, or audio.`);
}

// ———————————————————————————— the slot-edit state machine ————————————————————————————
// distilled verbatim semantics from editAsciiGridSlotCore: validation, action
// normalization, and status transitions. the io (media normalization, disk
// existence, library banking) is exogenous — clip facts arrive caller-supplied.
export function applySlotEdit(board: any, action: unknown, slot: unknown, clipInfo: any = null): any {
  const slotNum = Number(slot);
  if (!Number.isInteger(slotNum) || slotNum < 1 || slotNum > 9) {
    throw new Error(`Invalid slot "${slot}". Choose an integer 1..9.`);
  }
  const idx = board.slots.findIndex((s: any) => Number(s.slot) === slotNum);
  if (idx < 0) throw new Error(`Slot ${slotNum} missing from board ${board.board_id}`);
  const safeAction = String(action || "cut").toLowerCase();
  const slots = board.slots.map((s: any) => ({ ...s }));
  const targetSlot = { ...slots[idx] };
  if (safeAction === "cut" || safeAction === "drop" || safeAction === "remove") {
    targetSlot.status = "cut";
  } else if (safeAction === "restore" || safeAction === "keep") {
    targetSlot.status = "active";
  } else if (safeAction === "insert" || safeAction === "swap") {
    if (!clipInfo) throw new Error("insert requires caller-supplied clip facts — the lattice never invents media");
    targetSlot.status = "inserted";
    targetSlot.media_type = clipInfo.media_type;
    targetSlot.source_name = clipInfo.source_name;
    targetSlot.duration_sec = clipInfo.duration_sec;
    targetSlot.bytes = clipInfo.bytes;
    targetSlot.clip_sha256 = clipInfo.clip_sha256;
    targetSlot.clip_sha_short = clipInfo.clip_sha_short;
    targetSlot.clip_rel_path = clipInfo.clip_rel_path;
  } else {
    throw new Error(`Unknown action "${action}". Use cut, restore, or insert.`);
  }
  slots[idx] = targetSlot;
  const chained = computeBoardShaChain(slots);
  return { ...board, slots: chained.slots, chain_root: chained.chain_root };
}

// ———————————————————————————— the lattice surfaces ————————————————————————————
export function asciiRenderGrid(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return renderAsciiBoardGrid(Array.isArray(o.slots) ? o.slots : []);
}
export function asciiShaChain(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  return computeBoardShaChain(Array.isArray(o.slots) ? o.slots : []);
}
export function asciiBuildOtio(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  if (!o.board) throw new Error("ascii-otio requires a board object");
  return buildOtioForBoard(o.board, String(o.stitched_path ?? "ascii_cut.mp4"));
}
export function asciiSlotEdit(opts: unknown): unknown {
  const o = (opts && typeof opts === "object" ? opts : {}) as any;
  if (!o.board) throw new Error("ascii-slot-edit requires a board object");
  return applySlotEdit(o.board, o.action, o.slot, o.clip ?? null);
}
export function asciiDetectMedia(opts: unknown): unknown {
  const o = opts as any;
  return detectMediaType(String(typeof opts === "string" ? opts : o?.path ?? ""));
}
