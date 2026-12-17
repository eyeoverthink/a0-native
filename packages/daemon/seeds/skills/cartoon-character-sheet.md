---
name: cartoon-character-sheet
description: Generate flat 2D TV cartoon multi-view character turnaround sheets (3-view for humans, 4-view with rear for robots/asymmetric designs) and Outfit-Only @image1 wardrobe edits using cartoon-master-style. Supports both photo/sheet references and text-only briefs.
metadata:
  version: "9.7.0"
---

# Cartoon Character Sheet Skill

Read `../cartoon-master-style/references/visual-style.md` in full before writing any prompt.

## Inputs
- Character brief (species, metric height, head-heights, silhouette, facial features, outfit, asymmetries).
- Optional `@image1`: face photo (for new sheet) or locked turnaround sheet (for Outfit-Only edit). If omitted, develop the complete visual design from text and record every invariant for future shots.

## Prompt Structure (6 Required Blocks)
1. **REFERENCES:** State `@image1` keep-only traits (head shape, hair direction, brows, nose, ears, facial hair / mechanical parts & markings) AND explicit ignores (photo lighting, skin texture, eye colour, background, rust, grime, ruler, expression panels).
2. **CHARACTER:** Metric height (`1.90 m` / `90 cm`), head-heights (`5` or `3`), build, face/visor rules, outfit details, and **character-relative** asymmetries (`"his own left chest"`, `"straight antenna on his own right, gooseneck on his own left"`).
3. **SHEET LAYOUT:**
   - Humans: `Front, three-quarter and side views` at identical scale, neutral pose, empty hands, horizontal head-height guide lines, plain flat warm light-grey background (`#D9D6D0`).
   - Robots / Asymmetric Cast: `Front, three-quarter, side and rear views` (4 views so back vents/hatches/collars stay locked).
4. **STYLE:** Copied verbatim from `cartoon-master-style`.
5. **FINISH:** Copied verbatim from `cartoon-master-style`.
6. **EXCLUSIONS:** Ban realistic faces, coloured irises, skin gradients, mirrored/extra antennae, held objects, text/labels (unless explicitly specified on clothing), and require `"exactly one figure per view"`.

## Outfit-Only Edit Protocol
- Bind the locked turnaround sheet as `@image1`.
- Lock head shape, face length, hair height, facial hair, build, layout, head-height guide lines, and figure size in frame.
- Describe **only** the new clothing and accessories; never regenerate from a selfie.

## Separate Generation Settings
- Image model (e.g. Nano Banana 2.1 / local SDXL): `16:9`, `4K` (or `1024x576` local draft).
