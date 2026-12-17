---
name: cartoon-animation-prompt
description: Compose 4-reference starting scene stills and 2-part timestamped multi-shot cartoon animation prompts with locked @imageN sheets, @audioN voice samples, architectural scale checks, mouthless-robot freeze rules, and verbatim STYLE + FINISH from cartoon-master-style.
metadata:
  version: "9.7.0"
---

# Cartoon Animation Prompt Skill

Read `../cartoon-master-style/references/visual-style.md` in full before writing any scene or clip prompt.

## Stage A — Multi-Reference Scene Starting Frame
When the video model needs a starting frame, compile it first from up to 4 references:
- `@image1`: Lead character sheet (`Identity only: face, hair, outfit, accessories`).
- `@image2`: Companion / robot sheet (`Identity only: construction, proportions, markings, antennae. Ignore ruler`).
- `@image3`: Empty location plate (`Setting, materials, palette`).
- `@image4`: Prop sheet (`Prop design only, one prop`).
- **Architectural Scale Check:** Anchor heights against a fixed `2.0 m` adult doorway — NEVER against a crouching or kneeling character.
- **Left/Right Disambiguation:** Use `"frame-left / frame-right"` for staging and `"his own left / his own right"` for asymmetric marks (`"DAN"`, `"07"`, watch, antennae).

## Stage B — Two-Part Video Continuity Prompts
- **Part 1 Bindings:** `@image1` = scene start frame; `@image2` = height/wide anchor; `@image3` = lead sheet; `@image4` = companion sheet; `@audio1` = lead voice sample; `@audio2` = companion voice sample.
- **Part 2 Bindings:** `@image1` = close-up frame extracted from Part 1 (new start frame); `@image2` = Part 1 wide (poses); `@image3/@image4` = identical character sheets; `@audio1/@audio2` = identical voice samples.
- **Required Sections:** `REFERENCES` → `CAMERA` (static wide or hard cuts) → `ACTION` (ordered/timestamped beats `0.0 s`, `2.7 s`, `4.6 s`... including deliberate silence holds) → `PERFORMANCE` (quick sitcom pickups, **Mouthless Robot Lock**: helmet and eye lights stay frozen while speaking — no nod, tilt, bob, or wobble) → `DIALOGUE` (every line bound to `@audioN`) → `STYLE` (verbatim) → `FINISH` (verbatim) → `MAINTAIN CONSISTENCY` → `EXCLUSIONS` (`No music`, forbidden unseen props, anti-mirror locks).

## Separate Generation Settings
- Draft pass first: `Seedance 2.5 Draft`, `17 s`, `16:9`, `480p`, `audio on` → review timing & locks → upscale to `1080p`.
