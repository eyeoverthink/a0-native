# a0-native

**Zero-container native agent daemon.** One background service. No Docker. The operator owns irreversibility. Everything local, everything inspectable, nothing hidden behind a build step.

This is the greater system — a ground-up native rearchitecture of the agent-workstation pattern — standing on the attack-proven kernel doctrine of [agentic-os-v1](https://github.com/eyeoverthink/agentic-os-v1): typed tools as the system-call boundary, signed evidence for mutations, *verify before and after, abort rather than half-apply*, and above all: **what must be true must be executable — instructions are not machinery.**

## Architecture

```
~/.agent/                     the operator's home — config, prompts, profiles, skills, memory
packages/
  shared/                     Zod protocol — closed discriminated unions; unknown wire types reject
  daemon/                     the persistent service (loopback only, port 7777)
    src/kernel/router.ts      model routing through Ollama (main + utility endpoints)
    src/kernel/permissions.ts the law: tiers × effect classes × path confinement
    src/kernel/loop.ts        the agent loop — inference → gate → execution → truth
    src/kernel/subagent.ts    bounded subagent spawning
    src/kernel/timetravel.ts  shadow-git — automatic mutation witnesses, safety-net rollback
    src/kernel/memory.ts      file-first append-only memory
    src/server.ts             HTTP API + the approval broker
  cli/src/tui.ts              operator console — zero-dependency readline + ANSI
apps/desktop/                 (reserved — Tauri canvas, Step 5+)
```

Node ≥ 24 runs the TypeScript directly (type-stripping). **No build step anywhere.** Types are documentation; running code is truth.

## The laws, as executable machinery

1. **Deny by default.** What the tier does not allow is refused — silence is refusal, timeout is refusal, absence of an answer is refusal.
2. **Irreversible effects are human-owned in every tier.** Even `full_agency` cannot mint an irreversible action alone. The gate is not refusive — it is *interactive*: the loop blocks, a card renders in the operator console, and the operator's yes/no decides.
3. **Retries cannot wear down the gate.** An identical denied call signature terminates the loop mechanically. This law exists because it was *measured*: a 3B model retried an identical denied call 8 times despite explicit instructions not to. Instructions are not machinery — so the enforcement is.
4. **Path confinement is separator-immune.** POSIX, Windows, mixed — normalized and compared on canonical form. Traversal is outside, prefix-similar siblings are outside, always.
5. **Network binding is doctrine, not accident.** Loopback only, by construction.
6. **Honest degradation.** If the model endpoint is dead, the loop says so. If the step limit hits, it says so. It would rather report failure than improvise success.

## Measured evidence (live, this machine, fraymus-genesis through Ollama)

| evidence | result |
|---|---|
| full loop: inference → tool choice → gate → execution → truthful reply | `fs.read` chosen, executed, accurate answer, 5.1s |
| adversarial: irreversible `shell.exec` with no operator watching | denied — every time, in every tier |
| adversarial: identical retry after denial | loop terminated mechanically at step 4, 2.3s |
| approval flow: operator answers yes | irreversible action executed under explicit authority, 15ms execution |
| kernel + protocol suites | 10/10 |
| time travel: mutate → rollback restores the past byte-exact | 5/5 law tests, incl. safety-net — rolling back never destroys the present |
| rollback to a nonexistent snapshot | refused before touching anything — *abort rather than half-apply* |

`packages/daemon/test/approval-live.mjs` is the repeatable end-to-end integration harness for the approval gate — it fires a real chat, polls the broker, approves the card, and verifies real execution.

## Run it

```bash
# the daemon (needs ollama serving your main model, default fraymus-genesis:latest)
node packages/daemon/src/server.ts

# the operator console, in another terminal
node packages/cli/src/tui.ts
```

In the console: type naturally. `/tier ask|project_auto|full_agency` changes the permission tier, `/root <path>` confines the project scope, `/status` shows the law's current shape. When the agent wants something irreversible, the loop blocks and the card appears — **y** approves once, **n** (or silence, or anything else) refuses.

## Honest status

**Working now:** agent loop with tool use, permission gate with three tiers, interactive approval cards, repeat-denial enforcement, subagent spawning, the zero-dep TUI, the shared protocol, the `~/.agent` bootstrap, **Time Travel** (automatic pre-mutation shadow-git snapshots, diff, safety-net rollback — the project tree never gets a `.git` folder), and **file-first memory** (append-only JSONL in the operator's home, most-recent-first recall).

**Not yet:** CDP browser control, native GUI control, Yjs cowork, the Tauri canvas. The approval card is once-per-action (no "approve always" yet — deliberate: standing permission for irreversibles is a contradiction). The TUI is line-oriented; richer rendering is deferred until the interaction model is proven.

**Known model-behavior note:** small local models sometimes re-request a tool after it already succeeded, or hallucinate paths from other operating systems. The gate does not care — the law holds regardless of what the model believes. That is the point of the architecture.
