---
name: gemini-md-doctor
description: Audit and refactor GEMINI.md and workspace rules to maximize Gemini prompt cache reuse (~95% discount on cached prefix tokens) and eliminate cache-breaking lines, token bloat, and contradictory rules.
---

# GEMINI.md Doctor & 11-Step Antigravity Token Saver

Use this skill whenever a workspace hits usage limits fast, prompt cache reuse drops, or `GEMINI.md` has grown beyond one screen (~25–40 lines).

## Why Prefix Caching Breaks
Every Antigravity turn sends the prefix in strict order:
1. System instructions + active MCP tools + installed skill descriptions
2. Always-on rules (`GEMINI.md` + always-on `.agents/rules/*.md`, sharing a ~20,000-token budget)
3. Prior conversation turns
4. New user message (at the bottom)

Cached input tokens count at **5%** (~95% discount). Thinking tokens and output tokens are **never** cached. Changing **one character** near the top (such as a date, timestamp, or turn counter in `GEMINI.md`, or toggling MCP tools mid-chat) invalidates the cache for everything below it.

## Doctor Audit Checklist (5 Cache Killers)
Inspect `GEMINI.md` (or run FRAYMUS `POST /api/media/cache-meter/doctor` / MCP `fraymus_audit_gemini_md`) and flag:
1. **Dynamic Timestamps / Dates / Turn Counters** (`Last updated:`, `2026-...`, `Turn 4`) — *Critical cache killer.* Delete or move to the end of user prompts.
2. **Live Status / Current Task Lines** (`Currently working on...`, `Status: in progress`) — Move to `TODO.md` (never auto-loaded).
3. **To-Do Lists & Old Meeting Notes** (`- [ ] ...`, `Meeting notes`) — Extract into `TODO.md`.
4. **Situational Rules & Multi-Step Routines** (`When writing client emails...`, `6-step report process`) — Move situational rules to on-demand `.agents/rules/<topic>.md` (`trigger: model_decision` + crisp 1-line description) and multi-step routines to `.agents/skills/<name>/SKILL.md`.
5. **Contradictory Rules** (e.g., `UK spelling` vs `US spelling`, `tabs` vs `spaces`) — Resolve conflicts so the model stops burning uncached thinking tokens.

## Refactoring Procedure
1. Back up the original file to `GEMINI.md.bak` before editing.
2. Shrink `GEMINI.md` to ~1 screen containing ONLY invariant identity and hard global rules.
3. Move situational rules to `.agents/rules/*.md` with concise 1-line descriptions.
4. Move multi-step workflows to `.agents/skills/*/SKILL.md`.
5. Move task lists and scratch notes to `TODO.md`.
6. Verify `0` cache problems via `fraymus_audit_gemini_md` (target score: `100/100`).

## Operator Playbook Reminder (The 11 Steps)
- Check `/usage` and `/context` first; disable unused skills and toggle `/mcp` servers **between** chats only.
- Use `/effort` `Medium` for everyday work (`High` only for hard debugging).
- Stay in one chat for related tasks; use `@filename` or `Ctrl+L`/`Cmd+L` instead of pasting large logs.
- Use `/btw` for side questions, `/re` (or Undo) instead of arguing, and `/compact <what to keep>` between tasks.
- Avoid model-hopping or Orchestrator mode on short (<10-turn) linear tasks where single-model cache continuity wins.
