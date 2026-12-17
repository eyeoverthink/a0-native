---
name: cartoon-prop-sheet
description: Generate identical-scale 2-view (front and three-quarter) 2D cartoon prop reference sheets on flat warm light-grey with real cm dimensions, physical state locks, anti-drift exclusions, and verbatim STYLE + FINISH from cartoon-master-style.
metadata:
  version: "9.7.0"
---

# Cartoon Prop Sheet Skill

Read `../cartoon-master-style/references/visual-style.md` in full before writing any prompt.

## Inputs
- Prop description (real-world cm dimensions, physical state, materials, contents, forbidden items).
- Optional `@image1`: prop photo. If provided, extract **design only** (proportions, flap/hinge angles, silhouette) and ignore photo lighting, corrugated/paper texture, shadows, and white background. If omitted, build from text and record dimensions and silhouette details.

## Prompt Structure (6 Required Blocks)
1. **REFERENCES (when photo provided):** `@image1: <prop> photo. Design only: ... Ignore photo lighting, texture, shadows and background.`
2. **PROP:** Exact real-world size (`40 cm wide x 40 cm deep x 45 cm tall`), flat-plane silhouette, muted flat palette with at most one hard shadow tone, physical state (`open and rummaged`), and distinctive repeatable details (cable loops, chunky connector plugs).
3. **SHEET LAYOUT:** `Front view and three-quarter view at identical scale` with identical contents/tangle in both views on a plain flat warm light-grey background (`#D9D6D0`).
4. **STYLE:** Copied verbatim from `cartoon-master-style`.
5. **FINISH:** Copied verbatim from `cartoon-master-style`.
6. **EXCLUSIONS:** Ban text, numbers, logos, tape, barcodes, photographic texture, gradients, gloss, forbidden story objects (e.g. `"no laptop"`), and require `"exactly one prop per view"`.

## Separate Generation Settings
- Still image generator: `16:9`, `4K`.
