---
name: seedance-2-5-prompter
description: Compile music-first AAA game trailer assets and 9-block Seedance 2.5 multi-shot video prompts (Suno style + lyrics, 3-stage UE5 character lock, 2-view 18%-gray prop sheet, location-without-reference text compiler, 480p draft critique loop, and 1080p De-AI finish).
---

# Seedance 2.5 Prompter (Music-First AAA Game Trailer Skill)

Use this skill when building multi-shot Unreal Engine 5 / AAA open-world game trailers or high-consistency Seedance 2.5 video sequences with music-first pacing, character video elements (`@video1`, `@video2`), and prop-grounded location plates (`@image1`).

## Golden Rules (Non-Negotiable)

1. **Music First**: Lock the Suno style prompt, BPM, and `[Intro]/[Verse]/[Build]/[Riser]/[Silence]/[Drop]/[Chorus]/[Guitar Solo]/[Final Hit]/[Outro]` lyrics **before** designing scenes. The music dictates cut cadence, energy drops, and how many clips are needed.
2. **Never Generate Music Inside Video Clips**: Every `[AUDIO]` block explicitly states `No music at all` — generate ONLY diegetic SFX `<...>` and speaker-locked dialogue `{...}` inside Seedance 2.5, and layer the master soundtrack cleanly in post-production.
3. **3-Stage UE5 Character Lock (Never Skip Stage 1)**:
   - **Stage 1 (`3:4`, `2K`, Nano Banana Pro)**: Neutral mid-gray front-facing UE5 character viewer face shot. Explicitly correct phone wide-angle selfie distortion (use ~85mm portrait lens perspective), smooth baked UE5 game skin (no pores/peach fuzz), layered hair-cards, keep identity only, ignore background/lighting/outfit.
   - **Stage 2 (`16:9`, 3-Panel Sheet)**: Full-body Front (left), Full-body Back (center), and tight Face Close-Up (right) on flat neutral mid-gray. Reference Stage 1 face for identity + describe wardrobe/build cleanly.
   - **Stage 3 (Video Character Element -> `@video1` / `@video2`)**: Short character motion + voice clip defining 3D identity, attitude, and vocal timbre ONLY.
4. **2-View 18% Neutral Gray Prop Sheet (`16:9`)**: Side profile on the left + 3/4 front view on the right on flat 18% neutral gray (`#2E2E2E`). Keep design/proportions only; ignore lighting, angle, and background.
5. **Location-Without-Reference Trick**: Never feed an inspiration location photo as a visual reference — describe the environment in rich prose, and pass **only** the 2-view prop sheet (`@image1`) so the vehicle/prop locks naturally onto the ground plane with matched contact shadows.
6. **Anti-Voice-Swap Lock**: Explicitly bind `@video1` and `@video2` to their respective characters and forbid voice swapping or inheriting video-element backgrounds/lighting/camera moves.
7. **Two-Stage Iteration**: Always draft at **480p** first, apply targeted **shot-level critique patches** (editing ONLY the broken shot while keeping locked cast/props untouched), and upscale to **1080p** + De-AI optical depth/LUT/grain pass only after timing and continuity pass.

## Canonical 9-Block Seedance 2.5 Prompt Grammar

Every multi-shot sequence prompt must contain these exact blocks in order:

```text
[GOAL]
<Total duration + AAA Unreal Engine 5 open-world game trailer objective — zero HUD/UI, not live-action.>

[REFERENCES]
@image1 = <Sole prop-grounded location/start frame or 2-view 18% gray prop sheet>
@video1 = <Character A: 3D identity, attitude, and voice timbre ONLY — do NOT inherit background/lighting/camera>
@video2 = <Character B: 3D identity, attitude, and voice timbre ONLY — strict anti-voice-swap lock>

[CONTINUITY]
<Prop-hand lock (which hand holds what), anchored vehicle/prop coordinates, locked sun angle & time of day.>

[SHOT 1 | 0s-3s | Title]
Framing: ...
Action: ...
End state: ...
Cut type: CUT.

... (repeat for Shot 2..N; final shot ends with "NO CUT, end of sequence")

[VISUAL STYLE]
Unreal Engine 5 real-time console trailer: Lumen GI, ray-traced reflections, hair-card clumps, clean PBR materials, real-time speed (no slow motion).

[CAMERA AND PERFORMANCE]
Trailer cinematography grammar (aerials, foreground occlusion, off-center framing, crisp cuts). Understated micro-expressions only.

[AUDIO]
No music at all inside scene generation. ONLY diegetic sound <...> and speaker-locked dialogue {...}.

[EXCLUSIONS]
No music, no soundtrack, no score, no photoreal film pores, no slow motion, no HUD, no minimap, no brand logos, no readable license plates, no watermarks.

[MAINTAIN CONSISTENCY]
Maintain exact cast identity (@video1/@video2), anti-voice-swap lock, prop-hand assignments, vehicle geometry (@image1), and sunlight direction across every cut.
```

## Generation Settings (Separated From Prompt Prose)

- **UE5 Face Viewer**: Nano Banana Pro · `3:4` · `2K` · neutral mid-gray
- **UE5 3-Panel Character Sheet**: Nano Banana Pro · `16:9` · `2K` · neutral mid-gray
- **2-View Prop Sheet**: Nano Banana Pro · `16:9` · `2K` · flat 18% gray (`#2E2E2E`)
- **Location Plate (Text-Only Environment + `@image1` Prop)**: Nano Banana Pro · `16:9` · `2K`
- **Draft Video Sequence**: Seedance 2.5 · `480p` · `16:9` · Audio ON (diegetic + dialogue, NO music)
- **Final Master**: Seedance 2.5 · `1080p` · `16:9` + De-AI optical softness/LUT/grain pass + master Suno soundtrack layered in NLE
