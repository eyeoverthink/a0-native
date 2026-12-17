---
name: reverse-engineer-anything
description: Reverse engineer native binaries (PE/ELF/Mach-O/WASM), Electron/ASAR & JavaScript apps, ZIP/APK archives, SQLite snapshots, byte entropy, and shipped release exposure using FRAYMUS's integrated REA (morluto/rea v7.0.0) agent and tools. Use when claims depend on shipped artifacts or binary/package evidence rather than ordinary source repos.
metadata:
  upstream: https://github.com/morluto/rea
  version: "7.0.0-fraymus"
---

# REA: Reverse Engineer Anything (FRAYMUS Integration)

Use REA when inspecting a shipped binary, archive, Electron ASAR, bundled JavaScript application, or release package where conclusions depend on artifact evidence rather than complete source code.

## Core Discipline
1. **Never execute untrusted targets** during static inspection.
2. **Distinguish evidence classes** in every report:
   - **Observations**: directly parsed bytes, headers, SHA-256 digests, imports, IPC channels, strings.
   - **Derivations**: windowed Shannon entropy, section ratios, graph counts, diff deltas.
   - **Inferences**: clearly labeled hypotheses (e.g., packed payload candidates, Electron IPC bridges).
   - **Unknowns & Limitations**: explicitly report static-only boundaries, read caps, or missing deep decompilers.
3. **Redact credentials**: release-exposure checks report `check_id`, `severity`, `file`, `line`, and `remediation` only — never emit raw secret values.
4. **Work summary-first**: start with `fraymus_rea_inspect_artifact` or `fraymus_rea_byte_entropy`, cite the returned `evidence_id` (`ev_*`) and SHA-256, and compare versions via `/api/rea/compare`.

## Available FRAYMUS REA Entry Points
- **Agent Slot**: `REA-01` (`REA-Reverse-Engineer`) in `/fleet` and `/team` (supports `@REA-Reverse-Engineer`, `rea inspect <path>`, `rea entropy <path>`, `rea js <path>`, `rea exposure <path>`).
- **Workbench UI**: `/rea` (Target Inspector, Byte Entropy Heatmap, JS/Electron Analyzer, Release Exposure Audit, Artifact Comparison, External Provider Readiness).
- **MCP Tools**: `fraymus_rea_inspect_artifact`, `fraymus_rea_analyze_javascript`, `fraymus_rea_byte_entropy`.
- **Optional External `morluto/rea` CLI/MCP**: When deeper native decompilation (Ghidra, Hopper, IDA, Cutter) is required, run `npx -y rea-agents@7.0.0 setup` from a trusted directory outside the target project.
