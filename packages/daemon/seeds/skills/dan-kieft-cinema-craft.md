---
name: dan-kieft-cinema-craft
description: Apply Dan Kieft's AI cinematography, multi-angle B/C-cam editing, visual style-block locking, and acting-realism workflows natively via FRAYMUS Cinema Craft tools.
---

# Dan Kieft Cinema Craft Skill (FRAYMUS v9.7.0)

Use this skill when designing AI video shots, multi-angle talking-head edits, realistic commercial scenes, or frame-accurate V2V sound design.

## 1. Camera Moves (`fraymus_build_camera_move_prompt`)
- Choose **strictly ONE camera move per shot** from the 46-move, 7-category dictionary (`Pan/Tilt`, `Zoom/Lens`, `Dolly/Track`, `Physical Moves`, `Human Camera`, `Drone/Crane`, `Specials`).
- Format every move with the 4-part cinematography structure: `Movement` + `Speed` + `Framing` + `End`.
- Separate `[Scene]` and `Camera:` blocks and preserve first-frame reference continuity.

## 2. Multi-Angle Editing & Centisecond SFX (`fraymus_plan_multi_angle_edit`)
- Keep **Editor Instructions** (`"show this first"`, `"cut to..."`) intact on the timeline as 2–8 word Adjustment Layers.
- Place non-overlapping **Potential B Cam (~80%)** and **Potential C Cam (~20%)** markers:
  - Minimum **4.0 seconds** snapped to complete sentences.
  - Higher density in the first 30–60s, sporadic after 1 min, with clear A-cam stretches between cuts.
- **Master-Angle Consistency Lock:** Render Marker 01 B-Cam and Marker 01 C-Cam first, approve their clean first frames, then pass those locked frames to all remaining markers so camera height, lens, and room perspective match across the entire video.
- For V2V SFX replacement, generate phone-speaker-audible foley cues with centisecond timestamps (`0.00-0.17s`) and zero music/speech/drone.

## 3. Acting & Realism Scene Architecture (`fraymus_compile_acting_realism_scene`)
- Lock visual consistency with 5-property Style Blocks (medium, optics/aspect, motivated lighting, palette, grain/grade) — excluding subject, pose, camera move, and framing.
- Assign every character a **Want**, an **Obstacle**, and a **Reaction**, enforcing **Anti-Twin-Sync** staggered timing and natural blink cadence.
- Audit location plates to ban baked-in sunbeams, rain, overexposure, and white backgrounds (use flat medium/18% gray; crop scratch-character Panels 2–3 at the neck so Panel 1 is the sole face authority).
- Draft scenes at **480p** before committing credits to **1080p** upscale.
