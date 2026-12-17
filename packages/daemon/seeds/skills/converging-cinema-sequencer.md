---
name: converging-cinema-sequencer
description: Compile exact 120.0-second 16:9 converging dual-vector cinema prompt scripts ("Signal" architecture) with strict screen-direction locks (Actor A LEFT->RIGHT vs Actor B RIGHT->LEFT), accelerating cut cadence (12s->10s->8s->6s->4s->3s->2s->30s Meeting), verbatim Style+Character constants, and explicit V2V continuation slots.
---

# Converging Cinema Sequencer ("Signal" 120s Dual-Vector Skill)

Use this skill when designing a 2-minute (`120.0s`) cinematic short film or AI cinema montage where two parallel subjects travel from opposite worlds toward a single emotional meeting point.

## Core Directing Principles

1. **Verbatim Constants in Every Prompt**:
   - Paste the exact **Style Block** word-for-word at the start of every single shot prompt.
   - Keep **Actor A** and **Actor B** visual descriptions word-for-word identical across every prompt to prevent model drift.
2. **Strict Dual-Vector Screen-Direction Lock**:
   - **Actor A** ALWAYS travels or faces **LEFT TO RIGHT** across every solo shot (`Shots 1, 3, 5, 7, 9, 11, 13`).
   - **Actor B** ALWAYS travels or faces **RIGHT TO LEFT** across every solo shot (`Shots 2, 4, 6, 8, 10, 12, 14`).
   - Never break the vector axis until **Shot 15 (THE MEETING)**, where Actor A enters from the LEFT moving right and Actor B stands on the RIGHT facing left, uniting center-frame.
3. **Accelerating Convergence Cadence (Exact `120.0s`)**:
   - Pair 1: `12s` + `12s` (`0:00–0:12`, `0:12–0:24` — Shot 2 uses **Video-to-Video continuation**: Gen A `0:12–0:18` -> Gen B `0:18–0:24`)
   - Pair 2: `10s` + `10s` (`0:24–0:34`, `0:34–0:44`)
   - Pair 3: `8s` + `8s` (`0:44–0:52`, `0:52–1:00`)
   - Pair 4: `6s` + `6s` (`1:00–1:06`, `1:06–1:12`)
   - Pair 5: `4s` + `4s` (`1:12–1:16`, `1:16–1:20`)
   - Pair 6: `3s` + `3s` (`1:20–1:23`, `1:23–1:26`)
   - Pair 7: `2s` + `2s` (`1:26–1:28`, `1:28–1:30`)
   - Convergence Climax (Shot 15): `30s` (`1:30–2:00`, split into **Gen A `1:30–1:40`**, **Gen B `1:40–1:50`**, **Gen C `1:50–2:00`**)
   - Total: `24 + 20 + 16 + 12 + 8 + 6 + 4 + 30 = 120.0 seconds`.
4. **Explicit Video-to-Video (V2V) Continuation Documentation**:
   - Shot 2 (`0:12–0:24`) splits into `Gen A (0:12–0:18)` and `Gen B (0:18–0:24)` using Gen A's finished clip as the V2V source.
   - Always emit the mandatory project-description note: `"Shot 2 continued via video-to-video at 0:18–0:24."`

## Production Checklist

- Edit to exactly **120.0 seconds**, `16:9` or `21:9` export.
- Verify the **Style Block** and **Character descriptions** are verbatim identical in every prompt.
- Audit every clip for screen direction: Actor A strictly **LEFT TO RIGHT**, Actor B strictly **RIGHT TO LEFT**, until Shot 15.
- Include the V2V timecode note in the project description (`0:18–0:24`).

## FRAYMUS Integration

Call MCP tool `fraymus_compile_converging_cinema_script` or `POST /api/media/cinema-sequencer/converging-script` to generate the full structured JSON + copy-ready Markdown script for `"Signal"` or any custom dual-vector concept.
