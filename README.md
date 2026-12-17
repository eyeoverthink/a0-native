# a0-native

**A factory built of composable components that manufactures working systems** — businesses, packages, tools, agents — spanning bare metal to C-level. Zero containers. One native daemon. No build step. The operator owns irreversibility. Everything local, everything inspectable, everything verified by execution.

This repository contains the result of a complete extraction-and-recomposition campaign: an entire production agent application — its functionality, its tools, its craft skills, its feel — disassembled piece by piece, re-implemented as oracle-proven deterministic components, and composed into a self-staffing, self-describing factory organization. **923/923 law tests green across 90 files. Nine canonical product lines, every one loop-verified live.**

The system stands on the attack-proven kernel doctrine of [agentic-os-v1](https://github.com/eyeoverthink/agentic-os-v1): typed tools as the system-call boundary, signed evidence for mutations, *verify before and after, abort rather than half-apply*, and above all: **what must be true must be executable — instructions are not machinery.**

---

## What happened here — the campaign

This system did not start as a factory. It started as a zero-container agent daemon, and became one through a sequence of measured arcs:

**1. The extraction.** The user's own production applications were stripped for parts — not copied, not approximated, but re-implemented as typed lattice components with **oracle tests proving byte-identical equivalence against the original code's own behavior**. 212 extraction laws. The inventory is closed by audit, not by assertion: the app's entire MCP surface — 49 tools across five servers — was enumerated and dispositioned one by one. 38 extracted or composed, oracle-proven. 4 present as kernel idiom or runtime composition. 7 consciously refused as pure IO shells with no arithmetic inside — extraction of those would be ceremony, not substance. The audit's one genuine find (the model-fit decision table) was extracted the same day it was discovered.

**2. The composition.** Components in inventory are not a system. The lattice composes them into execution-verified workflows — and the composition law is structural: *a workflow whose chain cannot execute is refused at registration with the reason intact*. Every workflow seed carries a sample input that its own chain must successfully execute before the workflow may exist. Samples are therefore not documentation — they are execution-proven facts.

**3. The organization.** Genesis composes the company at boot, unpumped: 7 canonical executives, 7 divisions helmed by them, 117 capabilities with real lattice power rosters, 44 workflows, 9 class covers, 13 craft skills. A fresh home boots into a working organization with zero intervention.

**4. The economy.** Work posted bare by the operator is fit-assigned (measured capability, never inference alone), covered by its canonical production line at pick, executed deterministically, verified by executable checks. Nine product lines closed this loop live — zero inference end to end.

**5. The repair of forgetting.** Mid-campaign, it was discovered that the factory had been seeded with thin paraphrases of craft knowledge — while the original application carried ten real craft documents in `.agents/skills` all along. They are now the canonical seeds, **verbatim**, planted at genesis like the org chart. Their volume forced the honest composition: relevance selection decides which craft reaches which work inside the context cap — token-overlap arithmetic, the same honesty as fit-assignment. No inference decides what knowledge reaches the work.

The full doctrine, extraction ledger, and live evidence are in [docs/FACTORY.md](docs/FACTORY.md).

---

## The architecture — every layer is components

```
L6  C-LEVEL       executives: plan missions, allocate budgets, direct divisions
                  the operator is CEO. C-level agents are components too.
L5  MANAGEMENT    leads: decompose goals, hand off, review, escalate
L4  WORKERS       skilled entities: verified work inside contracts
L3  FACTORY FLOOR tasks, contracts, checks, leases, budgets — work made measurable
L2  COMPONENTS    typed units: inputs, outputs, sockets, contracts
                  skills, tools, workflows, bots — all the same shape
L1  KERNEL        typed syscalls, permission gates, evidence ledger, memory
L0  BARE METAL    shell, filesystem, browser, processes, network
                  — reached only through the kernel, never around it
```

```
~/.agent/                     the operator's home — config, prompts, profiles, skills, memory
packages/
  shared/                     Zod protocol — closed discriminated unions; unknown wire types reject
  daemon/                     the persistent service (loopback only, port 7777)
    src/kernel/               ~32,500 lines of law-tested TypeScript, no build step
    seeds/skills/             the canonical craft canon — 13 documents, planted at genesis
  cli/src/tui.ts              operator console — zero-dependency readline + ANSI
```

Node ≥ 24 runs the TypeScript directly (type-stripping). Types are documentation; running code is truth.

---

## The verified product catalog

Nine canonical production lines. Every one closed the full economic loop **live on this machine**: posted bare by the operator → fit-assigned → class cover applied at pick → deterministic chain execution → confined artifact → executable check → verdict verified. Zero inference anywhere in the loop.

| class | line | writes | loop |
|---|---|---|---|
| pixel-explainer | pixel.explainer-line | output.txt | verified |
| dub-captioning | dub.caption-line | output.txt | verified |
| reaction-captioning | reaction.caption-line | output.txt | verified |
| film-production | film.production-line | production.json | verified |
| cartridge-production | cartridge.production-line | output.txt | verified |
| cartoon-production | cartoon.production-line | production.json | verified |
| converging-cinema | cinema.converging-line | production.json | verified |
| trailer-production | trailer.production-line | production.json | verified |
| music-video | musicvideo.production-line | production.json | verified |

The artifacts are substance, not placeholders. The converging-cinema artifact: 15 shots, exactly 120.0 seconds — the architectural law holding in production. The cartoon artifact: a 35KB production bible — preset, location, character, and prop sheets with real dimensions. The film artifact: beats, shots, and a complete editorial decision list. The cartridge artifact: 62 exact beats at 124bpm across 30 seconds, remainders honestly marked, anamorphic look, bilingual targets.

The organism publishes its own catalog with output contracts at `/factory/self` — so no future check ever has to guess what a line writes. (It took three failed operator-authored checks to learn that lesson; the failures are in the ledger.)

---

## The lattice — a system of invocable components

**215 typed components. 44 execution-verified workflows.** The extraction inventory spans the user's production applications:

- **the film production line** — parse, direct, costume, camera, grade, edit — plus the camera compiler and depth codec (filmmakers.js, director.js, reference.js)
- **the cinema craft library whole** — the 46-move dictionary, multi-angle editor, SFX, acting realism, converging-cinema sequencer, trailer compiler
- **the music-video + cartoon blueprint compilers** — show bibles with preset/location/character/prop sheets
- **the rights machinery** — IP rewriter, clearance audit
- **the security membrane** — stream seal, stego scan, evasion-resistant L0, the 15-attack battery 15/15 blocked, SSRF defense covering every ipv6 tunneling evasion
- **the epistemic judge** — the anti-lie reference: verbatim quotes, invented-term detection, self-testing canary
- **the feel layer** — anti-plastic vocabulary, human speech rhythm, viseme lip-sync
- **OTIO/FCPXML timeline export, RFC 6962 merkle trees, ed25519 receipt verification, byte-level PKZIP, crc32, canonical wav, wasm dsp, the deterministic foley synthesizer** (bit-identical to the original's own files), subtitle craft, retention math, the glyph codec, vector geometry — bare metal to C-level

**Every component is invocable at every surface:**

- **in-process** — workers hold lattice tools as `fc_*` powers in the agent loop; capability rosters wire real power (the production lead holds 34, the security officer holds the membrane's 20, oversight holds consensus and audit's 8)
- **the MCP wire** — 220 tools served over stdio: 215 lattice components plus 5 governance tools, exposed to any MCP client
- **direct HTTP execution** — `POST /factory/components/:name/execute`, hash-verified at use

After a worker literally had to ask what parameters a tool took, every tool description now carries its **execution-proven input example**, derived mechanically at all three surfaces from one shared pure function: if a workflow chain leads with the component, its registration-proven sample enriches the description. Components no chain leads with stand bare — honest absence, no invented documentation.

---

## The skills canon

Thirteen documents, planted at genesis, operator edits sacred. Ten harvested **verbatim** from the original application's own `.agents/skills`:

`cartoon-animation-prompt` · `cartoon-character-sheet` · `cartoon-location-plate` · `cartoon-master-style` · `cartoon-prop-sheet` · `converging-cinema-sequencer` · `dan-kieft-cinema-craft` · `gemini-md-doctor` · `reverse-engineer-anything` · `seedance-2-5-prompter`

plus three factory-native disciplines: `gauntlet-measurement-discipline` · `phi-verification-discipline` · `verify-before-trusting`

Thirteen skills cannot ride a 6,000-character injection cap — so they don't try. **Relevance selection** scores each skill against the work's own words (token overlap with the skill's declared scope) and injects what fits. Verified live: a cartoon task receives the cartoon sheets; a converging-cinema task receives the sequencer. The rest remain readable on demand — truncation is honest, never silent.

---

## The organization — executives that can refuse

Seven canonical executives helm seven divisions — oversight, operations, security, epistemics, measurement, production, foundations — all composed at genesis. Executive planning is a real function with real laws, both codified test-first after being earned live:

**The vocabulary law.** The executive model invented a check kind (`artifact_exists`) outside the floor's executable vocabulary and crashed materialization against the database constraint. Now the floor exports `EXECUTABLE_CHECK_KINDS`, coherence refuses invented kinds while naming the lawful ones, and the planning prompt teaches the language — *a model cannot speak a language it was never taught*.

**The workforce law.** The executive invented a worker (`film-line-executor`) that does not exist. Phantom assignees are now incoherence, naming the real roster.

The decisive proof is a **refusal**: corrected once, the executive repeated its phantoms — and the cycle returned `plan_refused` rather than shipping doomed work. The laws don't just pass tests; they refuse real bad plans, live.

---

## The floor — done means checked

Work is cards through honest states — `backlog/ready/working/needs_you/review/verified/failed` — and nothing is done because someone says so. Enforced in SQLite triggers and the state machine simultaneously:

- **The independence law.** `review → verified` requires at least one passing check *not by the owner*. A worker cannot verify itself — not even with person-approved checks, not even when every check passes.
- **Anti-self-dealing.** A check the owner adds starts unapproved, always. Unapproved checks never execute.
- **Evidence is witnessed.** The system hashes files itself — a bot's own hash is ignored.
- **Verification is execution.** Checks really run: `command`, `file_exists`, `file_contains`, `file_sha256`, `http` — output excerpted into evidence automatically.
- **Leases expire.** Claims are exclusive and time-bounded; zombie work returns to the pool with attempts counted. Motion, not clock, measures life.
- **The audit trail cannot be rewritten.** `task_events` is append-only — UPDATE/DELETE abort at the trigger level, even for the system itself.
- **The person is a check.** `personVerify` is a first-class check kind — the operator's eyes verify work like anything else.

The defining test remains **the lying worker**: claims completion, writes nothing. The floor runs the check, the check fails, the work never verifies, and the false claim itself is preserved in the ledger as evidence.

---

## The organism mirror

`/factory/self` is not a parts list. It composes the operational layer live from the tables of record: product lines with covers, verified-loop counts, and mechanically derived output contracts; operations (tasks by state, cost, pending questions); organization (divisions, missions). Derive-or-absent law: a home without covers shows empty product lines, never a 500. The mirror never flatters — during the campaign it reported film-production at zero verified loops for exactly as long as that was true.

---

## The honesty events, for the record

A system that verifies itself will sometimes verify against its operators. These are in the ledger permanently:

- The first dub-captioning loop failed verification three times because the *operator-authored check* demanded `output.json` while the floor lawfully writes `output.txt`. The floor correctly refused to verify a wrong spec. Verification with teeth cuts in every direction — the floor never once lied to pass.
- The film loop failed six times across two posts — never because the chain failed (it produced the complete package every time). Every failure was the check naming the wrong artifact file. Three identical operator errors means the system was hiding information: the mirror now publishes each line's output contract.
- **The lattice-hands experiment.** A deliberately-uncovered task was posted to test whether a worker would use lattice tools autonomously. The verdict, honestly: the composition had real gaps (object-typed tools carried no property documentation — now closed); but the small local model (gpt-oss:20b on CPU) asked the same composition question three times after verbatim answers, and hand-rolled an empty result through `fs.write` rather than calling the compiler it had been told twice it held. The machinery is correct and documented; small-model discipline across long inference rounds is the remaining bottleneck. The factory's design answer stands confirmed: deterministic covers for known classes, inference for genuine novelty.
- The gauntlet settled honestly: gpt-oss:20b verdict **capable** (4/4, zero questions asked); genesis-2b measured exactly **marginal** — an accidental identical-seed reproducibility pair split 2/4 vs 3/4-at-threshold, the instrument discriminating the marginal band's variance in both directions.

---

## The kernel laws, as executable machinery

1. **Deny by default.** What the tier does not allow is refused — silence is refusal, timeout is refusal, absence of an answer is refusal.
2. **Irreversible effects are human-owned in every tier.** Even `full_agency` cannot mint an irreversible action alone. The loop blocks, a card renders, the operator's yes/no decides.
3. **Retries cannot wear down the gate.** An identical denied call signature terminates the loop mechanically. This law exists because it was *measured*: a 3B model retried an identical denied call 8 times despite explicit instructions not to.
4. **Path confinement is separator-immune.** POSIX, Windows, mixed — normalized and compared on canonical form.
5. **Network binding is doctrine, not accident.** Loopback only, by construction.
6. **Honest degradation.** If the model endpoint is dead, the loop says so. It would rather report failure than improvise success.

---

## Measured evidence

| evidence | result |
|---|---|
| definitive serial law sweep, 90 files | **923/923, zero failures** |
| extraction oracle laws (byte-identical equivalence vs the originals) | 212/212 |
| lattice components live | 215 |
| execution-verified workflows | 44 |
| canonical product lines loop-verified live | 9/9 |
| canonical skills planted at genesis | 13 |
| MCP tool surface | 220 tools (215 lattice + 5 governance), zero name collisions |
| executives / divisions composed at genesis | 7 / 7 |
| genesis fresh-home boot | full organization, zero intervention |
| adversarial: irreversible `shell.exec` with no operator watching | denied — every time, in every tier |
| adversarial: identical retry after denial | loop terminated mechanically |
| the 15-attack membrane battery | 15/15 blocked |
| executive plan with phantom workers, live | **refused** — `plan_refused`, no doomed work shipped |
| time travel: mutate → rollback | past restored byte-exact; rollback never destroys the present |

---

## Run it

```bash
# the daemon (needs ollama serving your main model, default fraymus-genesis:latest)
# model failover: comma-separate your order in ~/.agent/config.toml —
#   model = "fraymus-genesis:latest,llama3.2:latest"
node packages/daemon/src/server.ts

# the operator console, in another terminal
node packages/cli/src/tui.ts
```

```bash
# put work on the board — post it bare; fit assigns, cover binds, the line executes
curl -X POST http://127.0.0.1:7777/factory/tasks \
  -d '{"title":"produce a converging cinema montage","taskClass":"converging-cinema","checks":[{"kind":"file_exists","spec":{"path":"production.json"}}]}'

# the organism describes itself — product lines, contracts, operations, organization
curl http://127.0.0.1:7777/factory/self

# the floor's truth
curl http://127.0.0.1:7777/factory/board
```

In the console: type naturally. `/tier ask|project_auto|full_agency` changes the permission tier, `/root <path>` confines the project scope, `/status` shows the law's current shape, `/crystal` shows the crystallization balance sheet — what inference cost, which verified compositions now run deterministically, and where repeated work is still paying rent. When the agent wants something irreversible, the loop blocks and the card appears — **y** approves once, **n** (or silence, or anything else) refuses.

---

## Honest status

**Working now:** everything above — the lattice, the product lines, the organization, the skills canon, the organism mirror, executive planning under law, the MCP surface, the approval gate, time travel, file-first memory, convergent cowork, missions, checks, management, lessons, truth ledger, budgets, audits, goals, routines, workflow repair, MCP bridging, live activity, reactions, the crystallization economy, fit-based assignment with hand-back and the hypervector morphology channel, auto-crystallization proposals, the daily spending stop, the unified decision surface.

**Operational, by design, awaiting the operator:** the cron rhythm layer is armed and algebra-complete but carries no standing jobs — the factory's shift schedule is the operator's call, not the system's. Autostart is a machine-configuration decision, not a construction task.

**Not yet:** CDP browser control, native GUI control, the Tauri canvas, dev-mode PR/CI depth, richer frontend surfaces, full browser automation, cost attribution in USD. The approval card is once-per-action (no "approve always" yet — deliberate: standing permission for irreversibles is a contradiction).

**Known model-behavior note:** small local models sometimes re-request a tool after it already succeeded, hallucinate paths from other operating systems, or — as the lattice-hands experiment measured — fail to retain tool-usage instruction across long CPU-bound inference rounds. The gate does not care; the floor does not care; the laws hold regardless of what any model believes. That is the point of the architecture. Stronger weights or GPU inference change the inference-side equation whenever the operator chooses — the deterministic side needs nothing.

---

*A component that doesn't verify is not a component — it's a rumor. This factory ships no rumors.*
