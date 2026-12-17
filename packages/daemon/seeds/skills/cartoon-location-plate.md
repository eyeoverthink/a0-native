---
name: cartoon-location-plate
description: Generate strictly empty, reusable 2D cartoon background location plates (from a room photo or purely from text) with explicit camera eye-level, horizon line, open acting area, architectural doorway scale anchor, and verbatim STYLE + FINISH from cartoon-master-style.
metadata:
  version: "9.7.0"
---

# Cartoon Location Plate Skill

Read `../cartoon-master-style/references/visual-style.md` in full before writing any prompt.

## Inputs
- Room/set description (time of day, landmarks, furniture, palette, light direction).
- Optional `@image1`: reference room photo. If provided, extract **layout only** (ceiling slope, beams, shelf/furniture placement, floorboards, light direction) and explicitly ignore photographic realism, texture detail, and label writing. If omitted, invent consistent landmarks from text and record them for multi-angle reuse.

## Prompt Structure (6 Required Blocks)
1. **REFERENCES (when photo provided):** `@image1: <room> photo. Layout only: ... Ignore photo realism, texture detail, and readable labels.`
2. **LOCATION:**
   - Explicit `Camera` (master, medium-wide, eye level at standing chest height, facing wall).
   - Explicit `Horizon` line aligned to a fixed architectural landmark (e.g. shelf top or couch backrest).
   - Fixed landmarks left-to-right + architectural scale anchor (e.g. `2.0 m` open adult doorway).
   - Explicit **Open Acting Area** (front half of floor kept clear for cast staging).
   - Explicit **Light** direction and single hard shadow tone under furniture/shelves.
   - Muted, slightly desaturated background palette so foreground characters read crisply.
3. **STYLE:** Copied verbatim from `cartoon-master-style`.
4. **FINISH:** Copied verbatim from `cartoon-master-style`.
5. **EXCLUSIONS:** `"No characters, people or animals. No faces in pictures or drawings. No text, numbers or logos. No photographic texture."`

## Consistency Checks
- Always keep location plates **100% empty** so they remain reusable across every scene and camera cut.
- Keep generation settings (`16:9`, `4K`) outside the creative prompt.
