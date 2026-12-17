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

## The factory — what this system actually is now

Above the kernel stands the factory: a component-based company of composed entities, from bare-metal machinery to C-level employees. The full doctrine, extraction ledger, and live evidence are in [docs/FACTORY.md](docs/FACTORY.md). The load-bearing pieces:

- **the floor** — tasks with contracts, claims with leases, verification by execution (checks run; nobody's word is evidence), the person sovereign over all of it
- **entities** — composed workers with rosters, covers, and per-entity models; FIRMX divisions per the user's archetype index. fit assigns work by measured capability, never inference alone
- **the mesh** — signed hash-chained mail between entities; messages are information, never ownership
- **the dream** — offline memory consolidation when the floor is quiet; decayed memory reads, retirement, witnessed proposals the person decides
- **the gauntlet** — seeded deterministic capability measurement through the real floor; ground truth before the question, verdict arithmetic, never judgment
- **the pulse** — the nervous system: `/factory/stream` pushes every ledger-witnessed beat live; the TUI rides it ambiently
- **the lattice** — typed components composed into execution-verified workflows; a composition that cannot run is refused with the reason intact
- **the extraction inventory** — the user's own applications as lattice components, every one equivalence-proven against its source: the film production line (filmmakers.js), the camera compiler + depth codec (director.js/reference.js), the converging-cinema + trailer + craft-pack compilers, the cinema craft library whole (46-move dictionary, multi-angle editor, SFX, acting realism), the music-video + cartoon blueprint compilers, the rights machinery (IP rewriter + clearance audit), OTIO/FCPXML timeline export, RFC 6962 merkle trees, ed25519 receipt verification, byte-level PKZIP, crc32 — bare metal to C-level, deterministic, composing through the real floor. **the fleet-ownership arc**: the wired MCP tool cores extracted as owned machinery — the security membrane (stream seal, stego scan, evasion-resistant L0, the 15-attack battery 15/15 blocked, SSRF defense covering every ipv6 tunneling evasion), the epistemic judge (the anti-lie reference — verbatim quotes, invented-term detection, self-testing canary), the feel layer (anti-plastic vocabulary, human speech rhythm), viseme lip-sync + the hyperframes 1x repair rule, the commercial compile layer (ad blueprints, sanitization, realism specs), retention math (attention laws, shot compile+verify), the glyph codec (variation-selector steganography), canonical wav + wasm dsp that instantiates, the deterministic foley synthesizer (bit-identical to the original's own files), the subtitle craft layer, production compilers, ascii storyboard chains, band resolution, vector geometry — 119 components live on the floor

Law tests: **847/847 definitive serial clean sweep** as of 2026-12-17 (single-writer honest count, 89 files, zero failures), extraction laws at 151/151 — the epistemic capstone landed after the sweep: binder induction, skill binding learned from examples with no model at all, plus the sentinel quarantine membrane (hidden-unicode-evasion detection, fixed-point nested-tag-breakout prevention, the anything-from-outside-is-data doctrine in arithmetic). 135 components live on the floor. — the fleet-ownership tree, every suite green. Gauntlet measurement settled: gpt-oss:20b verdict capable (4/4, zero questions asked); genesis-2b measured exactly marginal — the accidental identical-seed reproducibility pair split 2/4-incapable vs 3/4-capable-at-threshold, the instrument discriminating the marginal band's variance in both directions. The extraction components execute through the live floor — stego flagged, hallucinated drafts verdicted FLAGGED_NEW_TERMS, plastic vocabulary transformed — deployed and proven. The live production lessons are in the ledger — fit blindness, dishonest affordances, lease liveness (motion, not clock, measures life), the workspace doctrine (floor work never writes in the factory's body).

## Measured evidence (live, this machine, fraymus-genesis through Ollama)

| evidence | result |
|---|---|
| full loop: inference → tool choice → gate → execution → truthful reply | `fs.read` chosen, executed, accurate answer, 5.1s |
| adversarial: irreversible `shell.exec` with no operator watching | denied — every time, in every tier |
| adversarial: identical retry after denial | loop terminated mechanically at step 4, 2.3s |
| approval flow: operator answers yes | irreversible action executed under explicit authority, 15ms execution |
| kernel + protocol suites | 10/10 |
| daemon law suite after the kwant extraction arc | 575/575 |
| time travel: mutate → rollback restores the past byte-exact | 5/5 law tests, incl. safety-net — rolling back never destroys the present |
| rollback to a nonexistent snapshot | refused before touching anything — *abort rather than half-apply* |

`packages/daemon/test/approval-live.mjs` is the repeatable end-to-end integration harness for the approval gate — it fires a real chat, polls the broker, approves the card, and verifies real execution.

## The factory floor — done means checked

The system is not a chatbot with tools. It is a **factory of composable components** (see `docs/FACTORY.md`) and the factory floor is live: work is cards through honest states — `backlog/ready/working/review/verified/failed` — and **nothing is done because someone says so**. The laws, enforced in SQLite triggers and the state machine simultaneously:

- **The independence law.** `review → verified` requires at least one passing check *not by the owner*. A worker cannot verify itself — not even with person-approved checks, not even when every check passes.
- **Anti-self-dealing.** A check the owner adds starts unapproved, always. Unapproved checks never execute.
- **Evidence is witnessed.** The system hashes files itself — a bot's own hash is ignored. Evidence alone never verifies anything.
- **Verification is execution.** Checks really run: `command`, `file_exists`, `file_contains`, `file_sha256` — executed by the floor in the mission folder, output excerpted into evidence automatically.
- **Leases expire.** Claims are exclusive and time-bounded; zombie work returns to the pool with attempts counted; exhaustion blocks honestly.
- **The audit trail cannot be rewritten.** `task_events` is append-only — UPDATE/DELETE abort at the database trigger level, even for the system itself.
- **The person is a check.** Work can also be verified by the operator's own eyes — `personVerify` is a first-class check kind.

The defining test — **the lying worker**: claims completion, writes nothing. The floor runs the check, the check fails, the work never verifies, and *the false claim itself is preserved in the ledger as evidence*.

```bash
# put work on the board with an executable acceptance check
curl -X POST http://127.0.0.1:7777/factory/tasks -d '{"title":"write status.txt containing operational","acceptance":"status.txt exists with the word operational","checks":[{"kind":"file_contains","spec":{"path":"status.txt","text":"operational"}}]}'

# a worker (the real agent loop) claims it, does it, hands in — the floor checks
curl -X POST http://127.0.0.1:7777/factory/tasks/<id>/run -d '{"workspace":"D:/path/to/workspace","tier":"project_auto"}'

# the board reads truthfully
curl http://127.0.0.1:7777/factory/board
```

`test/factory.test.ts` (12 law tests) + `test/factory-cycle.test.ts` (6 cycle tests incl. the lying worker) + `test/factory-live.mjs` (the repeatable live-fire: real daemon, real model, real floor).

## Run it

```bash
# the daemon (needs ollama serving your main model, default fraymus-genesis:latest)
# model failover: comma-separate your order in ~/.agent/config.toml —
#   model = "fraymus-genesis:latest,llama3.2:latest"
# a dead endpoint fails over to the next — never silently; the notice shows
node packages/daemon/src/server.ts

# the operator console, in another terminal
node packages/cli/src/tui.ts
```

In the console: type naturally. `/tier ask|project_auto|full_agency` changes the permission tier, `/root <path>` confines the project scope, `/status` shows the law's current shape, and `/crystal` shows the crystallization balance sheet — what inference cost, which verified compositions now run deterministically, and where repeated work is still paying rent. When the agent wants something irreversible, the loop blocks and the card appears — **y** approves once, **n** (or silence, or anything else) refuses.

## Honest status

**Working now:** agent loop with tool use, permission gate with three tiers, interactive approval cards, repeat-denial enforcement, visible model failover, subagent spawning, the zero-dep TUI, the shared protocol, the `~/.agent` bootstrap, **Time Travel** (automatic pre-mutation shadow-git snapshots, diff, safety-net rollback — the project tree never gets a `.git` folder), **file-first memory**, convergent cowork, and the law-tested factory machinery documented in `docs/FACTORY.md`: missions, checks, runner, management, executives, lessons, truth ledger, skills, budgets, audits, goals, routines, workflow repair, MCP bridging, dev-mode landed cards, letters, live activity, reactions, persistent chat, the crystallization economy, capability/entity composition, fit-based assignment with hand-back and the hypervector morphology channel, auto-crystallization proposals, the daily spending stop, and the unified decision surface.

**Not yet:** CDP browser control, native GUI control, the Tauri canvas, dev-mode PR/CI depth, richer frontend surfaces, full browser automation, dry-run replay in scratch folders, cost attribution in USD, and richer effect inference for foreign MCP tools. The approval card is once-per-action (no "approve always" yet — deliberate: standing permission for irreversibles is a contradiction). The TUI is line-oriented; richer rendering is deferred until the interaction model is proven.

**Known model-behavior note:** small local models sometimes re-request a tool after it already succeeded, or hallucinate paths from other operating systems. The gate does not care — the law holds regardless of what the model believes. That is the point of the architecture.
