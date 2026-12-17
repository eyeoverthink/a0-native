---
name: cartoon-master-style
description: Master 2D animated cartoon visual style bible separating Drawing Treatment (STYLE) from Broadcast Picture Finish (FINISH) with zero source-show or studio names. Read references/visual-style.md in full before preparing character sheets, location plates, prop sheets, scene stills, or animation prompts.
metadata:
  version: "9.7.0"
---

# Cartoon Master Style Skill

Always read `references/visual-style.md` in full before drafting any character sheet, location plate, prop sheet, composite scene, or animation prompt.

## Mandatory Rules
1. **Read Full Reference First:** Load `references/visual-style.md` completely so no linework, proportion, color, or broadcast finish constraint drifts.
2. **Copy `STYLE` and `FINISH` Verbatim:** Paste both blocks unchanged into every downstream generation prompt. Never sharpen, gloss, or polish away the broadcast softness, subtle pale line halo, low-luminance grain, or lifted blacks.
3. **Strict Reference Isolation:** Every `@imageN` binding must list both what to **preserve** (identity/layout/proportions only) and what to **ignore** (photo lighting, skin texture, realism, rulers, labels, background).
4. **Zero Source IP Names:** Never name existing shows, studios, or post-1912 artists; describe only concrete visual mechanics (line weight, silhouettes, eye construction, flat fills, broadcast finish).
5. **Separate Generation Settings:** Keep aspect ratio (`16:9`), resolution (`4K` sheets/stills vs `480p` video draft → upscale), duration (`17s`), and audio toggles outside the creative prompt block.

## Supporting Skills
- `cartoon-character-sheet` — 3-view human / 4-view mechanical turnaround sheets & Outfit-Only `@image1` swaps
- `cartoon-location-plate` — strictly empty reusable sets (from photo or text-only) with `2.0m` doorway scale anchor
- `cartoon-prop-sheet` — 2-view identical-scale prop sheets with metric cm dimensions & state locks
- `cartoon-animation-prompt` — multi-reference scene start frames & 2-part timestamped `@audioN` clip prompts
