# THE COMPONENT FACTORY
### bare metal to C-level — the system of components, restated as law

*This document exists because the vision keeps being forgotten. It is the architecture everything else serves. When a build decision seems unrelated to this, the decision is wrong, not the document.*

---

## 0. The vision, one paragraph

The system is a **factory built of composable components** that manufactures working systems — businesses, packages, tools, agents. It spans **bare metal to C-level**: the machine itself at the bottom, executives running divisions at the top, and every layer is made of the same stuff — **typed components with contracts, composed by sockets, verified by execution**. Agents are not the point. Agents are *components the factory produces and employs*. The factory builds systems; some of the systems it builds are the agents that staff the factory; the system improves itself using itself. That recursion — the system-that-builds-systems — is the whole game.

---

## 1. The layers — every layer is components

```
L6  C-LEVEL       executives: plan missions, allocate budgets, hire/fire, report up
                  the operator is CEO. C-level agents are COMPONENTS too.
L5  MANAGEMENT    leads: decompose goals, hand off, review, escalate
L4  WORKERS       skilled bots: do verified work inside contracts
L3  FACTORY FLOOR missions, tasks, state machines, checks, leases, budgets
                  — the machinery that makes work measurable
L2  COMPONENTS    typed units: inputs, outputs, sockets, contracts
                  skills, tools, workflows, bots — all the same shape
L1  KERNEL        typed syscalls, permission gates, evidence ledger, memory
                  — agentic-os-proven doctrine
L0  BARE METAL    the machine: shell, filesystem, browser, processes, network
                  — reached only through the kernel, never around it
```

The inversion that matters: most agent systems are a chat layer glued onto tools. This is a factory with a chat surface. Conversation is the *control surface*, not the product. The product is **verified work**.

---

## 2. The component contract — everything is the same shape

kwant proved this shape works at production scale. Every component in the factory — whether it's a shell tool, a skill, a worker bot, or a C-level executive — has:

| element | what it is | kwant's proof |
|---|---|---|
| **inputs** | typed, validated, bounded | task `{title, acceptance, checks, budget}` |
| **outputs** | typed, witnessed | evidence with sha256 — *kwant hashes the file itself; the bot's own hash is ignored* |
| **contract** | acceptance criteria + must-not-change as data | the task contract: `criteria`, `must_not_change`, `risk_flags` |
| **verification** | executable checks, independence required | owner can't self-verify; verifier model ≠ author model |
| **sockets** | how it composes | handoffs (@mention lines become typed delegations), dependencies (no cycles) |
| **budget** | cost ceiling as first-class data | `budget_tokens`/`spent_tokens` on every mission and task |
| **state** | explicit, honest states only | `backlog/ready/working/needs_you/review/verified/failed` — no success-shaped lies |
| **lease** | work-holding with expiry | claims expire; zombie work returns to the pool |
| **evidence** | everything it produces is inspectable | append-only events; UPDATE/DELETE abort at the trigger level |

A component that doesn't verify is not a component — it's a rumor.

---

## 3. The extraction — everything kwant has that the factory needs

Organized as the four things you asked for: **functionality, tools, skills, feel**. This is the strip-for-parts inventory.

### 3a. FUNCTIONALITY — the capability inventory (what it does for the operator)

**Work orchestration (the factory floor):**
- Mission board: work as cards — one per hand-off — through honest states, with the check receipt on the card
- Mission runner: claims highest-priority ready tasks, bounded parallelism, leases with expiry
- Hand-offs: natural-language delegation — one line per @mention becomes a typed card; interrupted work *carries on* with cause-annotated resumption; lead review structurally required
- Outcome checks: command/http/file_exists/file_contains/file_sha256 executed by the system itself + peer review with mandatory evidence citation + person verify
- Waiting checks: exit 75 = "not ready yet" — recheck on schedule, deadline-bounded, costs nothing
- Drift scan: verified work is re-audited when its evidence files change — truth has a shelf life; flags only the person can resolve
- AutoFix: deterministic failure classification → class-driven bounded retry — human-owned failure classes (auth/quota/budget/denied) never retried
- Checkpoints: before/after every run; restore is surgical (only what the task changed) and impossible without a before_restore snapshot
- Goals: keep-this-true monitoring with remediation missions, flap-quieting, conflict detection
- Routines: cron-scheduled agent runs + follow-ups bots schedule for themselves + automation discovery (suggests routines for repeated asks)

**Trust and permission:**
- Approval cards with the exact command, Allow once/Always/Deny — payments ALWAYS ask in every mode, no setting turns it off
- Smart mode: adversarial shell-risk classification (allowlist, fails closed, wrapper-aware, `npm run x` asks because it looks like `npm x`)
- Flight School: trust earned per task-class from measured performance — observe/sandbox/act ceilings; revocation instant, granting re-verified
- Truth Ledger: taint-tracked facts — outside-text turns produce proposed-not-accepted knowledge; person > evidence > bot in database triggers
- Swarm Auditor: adversarial peer review — challenger must cite evidence; unresolved risks stay listed
- run_check: forensic audit of the gate itself over real history

**Knowledge and memory:**
- Per-bot memory with hybrid recall (FTS5 + embeddings, RRF fusion, honest degradation)
- Lessons: improvement derived from failure records — bots can't write them; prompt-injection-hardened; A/B-tested with a holdout group
- Loose ends: read-only scanning of email/GitHub/chats for unfinished business, verbatim evidence, drafted replies — never sends
- Facts with sources: quotes verified word-for-word against pages, refused when absent or ambiguous, deep-linked citations

**Multi-everything:**
- Spaces: isolated worlds (bots, teams, accounts, rules) — multi-tenancy on one machine
- Accounts: multiple per engine with failover order — degradation announced visibly
- MCP: full client with OAuth, per-bot opt-out, tool risk classification
- Browser: shared, streamed, operator can take over — with citation verification
- Computer mode: local Chrome or isolated containers; VM credential broker — `--network none`, credentials never enter the sandbox

### 3b. TOOLS — the bot-facing instrument inventory (what agents operate)

The self-tools layer (bots reach them through the MCP gateway, classified by effect):
- **Mission/task**: `mission_plan` (draft-only — person approves), `task_list`, `task_claim` (atomic lease), `task_update` (never `verified`), `task_attach_evidence`, `task_request_check`, `task_review` (refused for owner, evidence required), `task_cite_fact`
- **Knowledge**: `memory_add/update/delete/search`, `fact_propose/get/search/dispute` (shared facts need person acceptance)
- **Self-improvement**: `skill_propose` (pending until person enables), `skill_draft` (Foundry), `tier_propose` (ask for trust — person decides), `tier_status`
- **Audit**: `audit_challenge/rebut` (evidence-mandatory)
- **Interaction**: `ask_user` (structured questions that become needs-you items), `hand_back` (once per message), `routine_create/update/pause/resume/delete` (with Undo), `goal_propose`, `workflow_propose` (changes apply only if `before` still holds)
- **Browser**: `browser_open/navigate/act/click/type/scroll/read/screenshot/cite/login/upload` — with payment detection on every click by label
- **Platform-native**: shell (risk-classified), file tools (folder-confined, symlink-hardened), MCP server tools (per-server risk floors)

Design law of the inventory: **every tool that changes state is typed, effect-classified, and routed through one gate** — and read tools vastly outnumber write tools. Note what is NOT there: no tool grants permission, no tool resolves flags, no tool accepts facts, no tool edits lessons, no tool verifies its own work. The inventory is shaped so that epistemic authority is unreachable by agents.

### 3c. SKILLS — how capability compounds

- A skill is **text only — no tool list, grants nothing**. Enabling changes no permissions. This is the deepest design law: *text is not permission*.
- Lifecycle: agent proposes from work that succeeded → `pending` → person reviews → `enabled`. Only enabled skills reach prompts. Flood-capped.
- Scope: per-bot or space-shared, versioned (`replaces_id` chains, rollback).
- **Skill Foundry**: the factory manufacturing its own workforce capability — clusters of repeated verified work (≥3 verified, ≥70% rate) trigger draft turns; drafts are replayed as dry-runs in scratch folders (mutations refused and recorded as "would have"); replays are evidence for the person's enable decision, never a gate.
- Import surfaces: SKILL.md files, Claude Code subagents, character cards, JSON bundles — with steering-pattern injection scanning on import.

### 3d. FEEL — the operator's lived experience

What kwant feels like, extracted as design requirements:

1. **"Done means checked" is visible everywhere.** The board shows `8 verified this week, 0 false successes, cost $0.30 per verified result`. Verification receipts are on the cards. The operator never trusts — they inspect.
2. **Cards, not interruptions.** Approval cards show the exact command with reasons ("Payments always ask", "Sandbox: commands that can change things ask"). Waiting-on-you is one Inbox, not scattered pings. Needs-you items are typed and actionable (`wait_more`, `verify`, `grant`, `decline`).
3. **Undo and reversibility.** Routines have Undo buttons. Rollback restores surgically. Mistakes are cheap because time travel is structural.
4. **The system explains itself.** Every routed reply says why that bot was picked (fit score + matched skills chip). Failover announces itself. "Wrong bot?" is one click and teaches the router.
5. **Cost is always visible.** The status bar shows nearest limit next to live cost. Budgets are first-class. Overshoot honesty ("one turn can overshoot because kwant counts when the call returns").
6. **Bots are beings, not machinery** — but honest ones. Souls, voices, avatars with moods, levels — the *feel* of a team — while every claim they make is checked. Warmth in the surface, steel in the substrate.
7. **Plain language everywhere.** kwant's copy never says "orchestrate multi-agent workflows" — it says "the lead bot hands work to the others, risky steps wait for your OK, and 'done' means a check passed." The system talks like a person.
8. **The operator is never locked out.** Take over the browser. Read any file — it's all SQLite and folders. The binary is 40MB, no telemetry, no sign-up. Sovereignty you can feel.

---

## 4. The factory levels — how agents become employees become executives

The component ladder, mapping kwant's mechanisms onto the hierarchy:

**L4 Workers** = bots with skills. kwant-proven mechanics: per-bot memory, lessons, skills, souls, tiers. Workers *earn* capability (Flight School) — trust is a measurement, not a configuration.

**L5 Management** = leads. kwant-proven: leads decompose into `mission_plan` drafts (person-approved), hand off by @mention lines, review evidence-cited work, are themselves bounded (a lead can't verify — only review for the board). Management is a component type with its own contract: decomposition quality, review thoroughness.

**L6 C-level** = executives. kwant doesn't fully have this — it's the frontier. What it has pieces of: the Concierge (suggests hires), automation discovery (proposes routines), the Performance Market (measurement substrate), budget allocation mechanics. A C-level component is: given a division goal → plans missions, allocates budgets across them, hires/configures workers, reads performance truth, reports compressed verified status upward to the operator-CEO. **Its outputs are missions; its verification is division-level outcomes.**

The factory builds employees: the Skill Foundry is the training pipeline, Flight School is the promotion track, the Performance Market is HR analytics, hiring is component assembly (soul + skills + model + tier + folder).

---

## 5. What exists vs what must be built — the honest gap map

*Updated through the operator-surface sessions — every pillar below is REAL, law-tested, most live-proven. 575/575 tests at last full-suite verification. THE FACTORY RUNS UNPUMPED: work posted through the API is picked up, worked by the real model, and verified by execution with nobody touching anything — proven live, repeatedly. The factory is running machinery, not a direction.*

| factory element | exists today | where | status |
|---|---|---|---|
| kernel syscalls + evidence ledger | ✅ attack-proven | agentic-os-v1 | done |
| interactive approval gate | ✅ live | a0-native | done |
| component composition (sockets) | ✅ composer.mjs | agentic-os-v1 | built — unconnected to factory |
| time travel | ✅ automatic | a0-native | done — surgical per-task restore open |
| memory file-first | ✅ | a0-native | done — taint tracking open |
| cowork CRDT | ✅ convergent | a0-native | done |
| **mission state machine** | ✅ **BUILT** | a0-native factory.ts | **12 law tests** — two-layer enforcement, leases, honest states |
| **outcome checks** | ✅ **BUILT** | a0-native factory.ts | independence law, anti-self-dealing, execution-verified |
| **the runner** | ✅ **LIVE-PROVEN** | a0-native runTaskCycle | real model verified end-to-end |
| **smart risk classification** | ✅ **BUILT** | a0-native shellrisk.ts | 15 adversarial attack classes in battery |
| **drift detection** | ✅ **BUILT** | a0-native drift.ts | truth shelf-life, flags never move state, fork-forward |
| **trust progression substrate** | ✅ **BUILT** | a0-native trust.ts | measurement-derived, person-gated, instant revocation |
| **skills lifecycle** | ✅ **BUILT** | a0-native skills.ts | propose→review→enable, steering-scan hygiene |
| management layer (handoffs) | ✅ **BUILT** | a0-native management.ts | 9 law tests — theater-lead detection, carry-on, anti-self-dealing |
| lessons | ✅ **BUILT** | a0-native lessons.ts | derived-only + deterministic holdout measurement, injection hygiene |
| truth ledger (taint) | ✅ **BUILT + LOOP-PROVEN** | a0-native truth.ts | taint proven through the real loop; model-unforgeable; deterministic contradictions |
| performance market | ✅ **BUILT** | a0-native market.ts | Wilson intervals matching kwant's battery; structurally no routing primitives |
| skill foundry | ✅ **BUILT** | a0-native foundry.ts | evidence-only clustering, person-gated, anti-nagging cooldowns |
| executives | ✅ **LIVE-PROVEN** | a0-native executive.ts | full ladder live: division→plan→commit→verified, real model end-to-end |
| TUI factory board | ✅ **BUILT** | a0-native cli tui.ts | /board — states in plain language, WAITING ON YOU in one place |
| L2 typed components | ✅ **BUILT** | a0-native components.ts | sockets, execution-verified workflows, hash-pinned chains, 14 laws — floor runs tasks through workflows with NO model |
| complete tool inventory | ✅ **BUILT** | a0-native tools.ts | 24 tools; structurally proven no tool grants permission, verifies own work, or accepts facts |
| swarm auditor | ✅ **BUILT** | a0-native auditor.ts | evidence-mandatory challenge/rebuttal, never moves state, silence never a pass |
| audit orchestration | ✅ **BUILT** | a0-native auditor.ts autoAudit | scrutiny follows measurement — observe-tier/high-priority earn automatic audits, honestly priced in tokens |
| budgets as honest accounting | ✅ **BUILT** | a0-native factory.ts | measured tokens charge at claim/return, roll up to missions, overshoot visible never hidden |
| autofix | ✅ **BUILT** | a0-native autofix.ts | deterministic failure classification, human-owned classes never retried, recovery budget % |
| goals | ✅ **BUILT** | a0-native goals.ts | keep-this-true monitoring, bounded remediation, conflict freeze, exhaustion honest |
| waiting checks | ✅ **BUILT** | a0-native factory.ts runCheck | exit 75 third verdict — patience costs nothing, ends honestly, never verifies |
| ask_user questions | ✅ **LIVE-PROVEN** | a0-native questions.ts | **6/6 live: ask → answer → resume → verified, real model, unguessable token** — workers ask instead of guessing; system-side task identity; the runner drives continuations; owner continuity |
| quote verification (cite) | ✅ **BUILT** | a0-native cite.ts + citefetch.ts | kwant's cite.rs ported byte-exact; live-page verification, redirect hygiene, fabrication signals |
| checkpoints + surgical undo | ✅ **BUILT** | a0-native checkpoints.ts | before-state mandatory; undo restores exactly what the task changed; changed-since never clobbered |
| **THE MISSION RUNNER** | ✅ **UNPUMPED-LIVE-PROVEN** | a0-native runner.ts | the board moves itself — bounded concurrency, honest ownership, backoff as law, the tick never crashing. factory-unpumped-live.mjs: 7/7 with the real model |
| routines as factory work | ✅ **BUILT** | a0-native cron.ts | scheduled work ON the floor: board tasks, pre-approved checks, verification, measured cost — the shadow system eliminated |
| routines with Undo | ✅ **BUILT** | a0-native cron.ts | soft delete, 30-day honestly-bounded window, class/checks survive the trash and return |
| automation discovery | ✅ **BUILT** | a0-native discovery.ts | the pure miner: arithmetic cadence, named gates, never learns from itself, NOTHING without Accept, dismissal cools off 30 days |
| workflow changes | ✅ **BUILT** | a0-native workflow.ts | optimistic concurrency as law: before-state measured by the system, staleness invalidates honestly, applied once, person-only |
| deep redaction | ✅ **BUILT** | a0-native redact.ts | kwant's doctrine: labels/flags/JSON/headers/URLs/prefixes/generated-look, idempotent by construction, readability survives |
| idempotency keys | ✅ **BUILT** | a0-native idempotency.ts | the double-create attack fails: byte-faithful replay, honestly marked, scoped to method+path, offered never imposed |
| MCP bridge | ✅ **BUILT** | a0-native mcp.ts | external capability under the same law: person-only registration, fail closed at every step, foreign effects never optimistic, real wire protocol in tests |
| backoff-aware recovery | ✅ **BUILT** | a0-native runner.ts | the hot loop killed: freshly failed work waits the schedule — recovery, not noise |
| **web.fetch** | ✅ **BUILT** | a0-native citefetch.ts + tools.ts | the workforce reads the web through citation-grade machinery; 7/7 SSRF battery; loop taint — fetched text is outside text |
| **mission folders** | ✅ **BUILT** | a0-native executive.ts + runner.ts | per-mission workspaces established at activation, tasks carry them, the runner resolves work there — isolation real |
| **restart reconciliation** | ✅ **BUILT** | a0-native factory.ts | working-at-startup is zombie BY DEFINITION — no in-memory executor survives a restart; claims released, carry-on armed, repetition fails honestly |
| **the zombie hunter** | ✅ **BUILT** | a0-native zombie.ts | loose ends surface with verbatim evidence, deduped, snoozable; the heartbeat scans; the board shows them |
| **retry diagnostics** | ✅ **BUILT** | a0-native factory.ts | retries carry the failure class, failing check, redacted output — 'do not repeat the failure; ask if information is missing' |
| **the decision surface** | ✅ **BUILT** | a0-native tui.ts | one numbered inbox for everything waiting on the person — offers, repairs, loose ends, skills, trust, reviews, ideas, questions. /yes /no /snooze /answer. the numbers you see are the numbers that act |
| **the idea jar** | ✅ **BUILT** | a0-native ideas.ts | kwant's doctrine complete: the person's thinking surface; bots notice bounded (500 chars, 5/day, deduped) and CARRY ON; takes parse strict; DO-IT creates a DRAFT — nothing ever executes itself |
| **mission.plan** | ✅ **BUILT** | a0-native tools.ts | the workforce organizes work as DRAFTS — committing is never theirs; provenance signed; 30-task ceiling |
| **the conversational bridge** | ✅ **BUILT** | a0-native server.ts | the front-end agent knows the factory exists: mission.plan for the substantial, idea.drop for the out-of-scope, the board as truth |
| **the vault** | ✅ **BUILT** | a0-native vault.ts | write-only secrets, AES-256-GCM at rest, spawn-time injection only, references never values, the honest limit documented verbatim — and MCP registration refuses secret-looking config |
| **the operator write path** | ✅ **BUILT** | a0-native tui.ts | /assign — work lands on the floor directly from the console |
| **the payment floor** | ✅ **BUILT** | a0-native paymentfloor.ts | kwant's inviolable law: payments ALWAYS ask, every tier — loop-proven at full_agency; money-apps/pay-words/crypto-sends detected purely; git_checkout cards because a tap costs less than money |
| **pinned-shell components** | ✅ **BUILT** | a0-native components.ts | process capability enters the component world: the pinning IS the closure — hash-verified commands, input never interpolates, irreversibles can't pin FOR ANYONE, model-free workflows compose real process output |
| **the production floor** | ✅ **VERIFIED PRESENT** | a0-native shellrisk.ts | kwant's seven kinds proven carding at full_agency — the floor holds structurally, unconditional, stronger than kwant's dev-mode scoping |
| **dev-mode v1** | ✅ **BUILT** | a0-native devmode.ts | the landed-cards core: repos watched read-only, one card per commit EXACTLY ONCE, deterministic risk with stated reasons, release notes by git ancestry, person-owned reads-included, errors local and honest |
| **letters (camera-to-completed)** | ✅ **BUILT** | a0-native letters.ts | quote-backed extraction as law — cite.rs applied to documents; uncertainty forces unconfirmed; privacy test-verified (no letter word ever logs); delete removes everything; restart admits itself |
| **live activity** | ✅ **BUILT** | a0-native liveactivity.ts | the operator watches work AS it happens — declined is not failed ("you said no; nothing ran"), the crash law ends open steps, redaction at write-time, ephemeral truth |
| **bot actions** | ✅ **BUILT** | a0-native botactions.ts | the workforce changes the system: applied-immediately with before/after register, undo is person-only and STACK-ORDERED, the turn cap is ten, secrets never actionable, outcome fields untouchable |
| **the generation layer** | ✅ **BUILT** | a0-native devmode.ts | model-written card text under the 30-calls/day honesty budget — commit messages are adversarial input, toolless by construction, failure keeps deterministic parts |
| **reactions + persistent chat** | ✅ **BUILT** | a0-native messages.ts | kwant's feel doctrine whole: a 👍 on a question answers it, NEVER approves (structural), told-exactly-once feedback, frame neutralization against quote injection |
| **model failover** | ✅ **BUILT** | a0-native router.ts + loop.ts | llm-profiles essence scoped honestly: the operator names a comma-ordered chain; dead endpoints fail over before the first token; every switch is visible in result, live activity, and TUI; total failure names every attempt |
| **letter deadline board surface** | ✅ **BUILT** | a0-native letters.ts + server.ts + tui.ts | count-only forever: nearest-per-case dedupe, open letters only, no sender/amount/word ever reaches the board — privacy holds even in the operator's own inbox |
| **the lattice teaching** | ✅ **BUILT** | a0-native factory.ts | crystals unknown are crystals unused: the contract brief carries the lattice inventory and the economics — component.run costs zero inference, component.compose crystallizes for everyone after |
| **the capability registry** | ✅ **BUILT** | a0-native capabilities.ts | the user's master-index doctrine: immutable records, trigger-enforced; LAW 1 — phantom tools refuse at registration, the registry never lies about what exists; planned-is-not-available as mechanism — no placeholder layers, ever |
| **the entity layer** | ✅ **BUILT** | a0-native entities.ts | employees are compositions: identity + roster + role + model + folder. the roster IS the power — tools derive as the union of capabilities. hiring person-owned; the org map answers cost + verification from floor truth |
| **fit-based assignment** | ✅ **BUILT** | a0-native fit.ts | kwant's channel-routing doctrine factory-shaped: covers count double, avoids veto, exclusivity decides, measured Wilson performance speaks — the measurement substrate's first consumer. corrections teach forward, never rerun; every assignment carries its basis in the append-only trail |
| **the hand-back** | ✅ **BUILT** | a0-native fit.ts + tools.ts | kwant exactly: honest incapacity beats repeated failure — one hop maximum, the second refuses and names the honest alternatives (task.ask or honest failure). the exclusion is the append-only truth; the hander is never re-picked |
| **the HDC channel** | ✅ **BUILT** | a0-native fit.ts over @eyeoverthink/hdc-gate | wire-don't-duplicate in its purest form — the user's own hypervector machinery (machine-local file: dep at ../../../npm-packages/hdc-gate) routes morphology where spelling fails: memorandum is memo-shaped. the margin is the confidence, never the raw score; verified work trains the prototype — nature is what you have verifiably done. noise stays silent (measured 10x separation band), vetoes bind every channel |
| **auto-crystallization** | ✅ **BUILT** | a0-native crystal.ts + heartbeat | the economy closes its own loop: the scan finds rent, the utility model DRAFTS, execution-verification TESTS in isolated scratch, the person DECIDES in the numbered inbox — three witnesses, never one. NONE is an honest answer; refused classes cool down 30 days; 'general'/'misc' excluded as non-classes. the heartbeat speaks every six hours, never more than three drafts a pass |
| **the MCP bridge** | ✅ **LIVE-PROVEN 8/8** | a0-native mcp.ts + the user's own fleet | wire-don't-duplicate executed completely: sva-mcp (36 tools) + fray-band/scrape/tape/ascii all boot, register person-only, bridge into the inventory under the same law. DOCTRINE CORRECTION: foreign effects are tier-governed (kwant's external class), not always-irreversible — conservative-wrong is not conservative-true. the fleet is registered in the real factory home; the user's machinery wired, never rebuilt |
| **auto-crystallization** | ✅ **BUILT** | a0-native crystal.ts + server.ts + tui.ts | the economy closes its own loop: the scan finds the rent, the utility model DRAFTS the chain, execution-verification TESTS it in isolated scratch, the person DECIDES in the numbered inbox — three witnesses, never one. NONE is an honest answer; refused classes cool down thirty days; 'general'/'misc' excluded by doctrine — a crystal for everything is a crystal for nothing |
| **the daily spending stop** | ✅ **BUILT** | a0-native spendstop.ts | cost sovereignty as law: opt-in always, measured spend, one gate where inference starts, skips are pauses never punishments, continue-today is the person's, and crystallized deterministic work remains free by construction |
| **the crystallization economy** | ✅ **BUILT + LIVE-PROVEN** | a0-native crystal.ts + runner.ts + tui.ts | pay once → crystallize → own → never pay again: covered work executes deterministically with ZERO inference under the same floor checks; cover assignment is person-owned; savings are measured-or-null and append-only; the scan shows where rent burns; live proof verifies the cascade end-to-end |
| **the organism seed** | ✅ **BUILT** | a0-native organism.ts | the resurrection ritual honestly scoped: nature — never metabolism — exported as one inspectable hash-chained JSON. scan → parse → expand → live system, PROVEN across processes into a fresh home; tampered sections refuse loudly and import nothing; resurrection merges never duplicates; only the person plants. the 3-tier doctrine's permanent tier, stripped of theater |
| **the archetypes** | ✅ **BUILT** | a0-native archetypes.ts | the master index instantiated: companies as component rosters. the canonical alignment never lies — kernel-mapped where machinery exists (C017=path-jail, C023=the crystal economy, C097=the floor itself), bridge-bound as thin capabilities over the fleet's 53 live tools, honestly absent marked absent (C008 quorum, C036 voting). founding composes real divisions + entities, idempotent, person-only, with the gap report IS the honesty. the survey answers the truth of THIS home — unregistered fleet, unwired survey |
| **the hash-chain ledger (C005)** | ✅ **BUILT** | a0-native chainseal.ts | permanence arrives on a cadence, exactly as blocks confirm: events seal in order, every hash binding content AND predecessor. the file-level attack — copy, edit, reseal — is arithmetic the editor cannot do. edit-after-sealing detected by event id; deletion-after-sealing detected as deletion; unsealed tails honestly reported; the parallel structure alters no write path; the pacemaker seals every five minutes |


### genuinely future depth

- **dev-mode depth** — landed cards + model-written summaries DONE (under the honesty budget); remaining: PR review machinery (needs the reviewer pipeline), GitHub posting (needs the forge connection), CI checks, backup commands
- **frontend surfaces** — kwant's web UI is a product in itself; the TUI decision surface covers the operator loop honestly for now
- **bot-browser** — full browser automation; web.fetch covers citation-grade reading, not interaction
- **life-sources** — home-assistant et al; niche until an operator needs it
- dry-run replay in scratch folders (kwant foundry §19's deepest machinery — the person's review is currently the gate, evidence-cited; replay would add machine-generated evidence)
- cost attribution in the performance market (USD pricing per model observation)
- ~~per-tool effect inference for MCP~~ **CLOSED — kwant's actual doctrine extracted**: foreign tools are the external class, tier-governed, never always-carded; the payment floor never lifts. richer per-tool inference remains possible depth, evidence-gated
- **executive lane discipline** — doctrine observed in the user's own factory (agents/exec-ceo|cto|cio): each C-level owns exactly ONE lane of accountability, refusals are STRUCTURAL never verbal (schema-level, not instructed), disagreement is by design — 'expect real disagreement, not three voices of one opinion'. the kernel composition machinery already carries it (rosters ARE the structural lanes); what remains is content: lane templates and adversarial cross-examination evals. not force-fit — the archetype departments are divisional executives, a different shape than officers
- payments floor depth — irreversibles already always-card; payment-specific detection would sharpen surfacing, not law
- ~~the ask/answer live arc~~ **CLOSED — LIVE-PROVEN 6/6**: the investigation found machinery bugs, not model discretion — task.ask unreachable (model-supplied taskId the worker never knows), the resume deadlock (settlement→working, but the runner only scanned ready), crashes masquerading as submissions. all fixed, law-tested, live-proven: ask → answer → resume → verified, real model, unguessable token in the artifact

---

## 5a. The capstone arc — what eleven live-fires taught

*the full-span proof (bare metal to C-level) ran eleven times. the final run: **1 verified, 0 terminal-failed** — the first executive-planned task passing the complete chain live: planned, contracted, fit-assigned, worked by the real model, files written, checks passed, audit challenged, verified. each earlier failure taught the floor a law it now carries: context bounded by construction, terminal handbacks, the coherence law, workspace physics, no meta-work, the step budget made visible, the question budget, the worker system prompt (the root cause — a role contradiction no small model survives), infrastructure honesty, and the separation of minds. nothing in the final run failed silently, churned, or lied — the one incomplete line is a poll budget expiring while honest work was still in flight.*

## 5b. The source-extraction ledger — where each app's doctrine went

*so no session re-litigates what is already harvested. status as of the capstone batch (617/617 laws).*

*capstone-earned since: the coherence law (checks the contract never names are traps — incoherent plans get one bounded correction pass, then refuse), workspace physics in the executive brief, the step budget made visible to workers (floor rope 2× conversational, stated at turn start, warned at three-remaining), terminal handbacks, context bounded by construction.*
 the worker system prompt (THE root cause — floor workers given the conversational front-end prompt drowned in a role contradiction; proven by controlled experiment: same task, same model, same machinery, only the prompt changed, drift.txt written in one clean turn). infrastructure honesty (engine death never masquerades as verification failure). the question budget (3/task — the ask-loop bounded).

| source | what it held | status |
|---|---|---|
| **kwant (mission-control abstraction)** | the floor itself: state machine, verification-is-execution, outcome checks, spending stop, fit/corrections, hand-back, questions, drift, autofix, lessons, checkpoints | ✅ extracted, law-tested, live-proven — the floor IS this |
| **fraymus-100-components** | the master index: C001-C100, FIRMX-01..05 archetypes, the fleet tool map | ✅ extracted — archetypes.ts founds real companies; survey honest about gaps (C002/C008/C036 absent crypto/governance machinery; C009/C088/C090 hardware-iOS-bound, honestly out of reach on this metal). domain 4 (C031-C034 communication mesh) ✅ extracted as kernel/mesh.ts — entity-to-entity mail: signed hash-chained outboxes, relay depth bound 6, sender system-side (spoofing inexpressible), mail rides the contract brief and delivery marks read, the person sees all traffic (/mesh), messages carry NO floor power (information never ownership) |
| **the fleet (sva-mcp, sva-gate, fray-*)** | 59 real tools across 5 servers | ✅ wired — MCP bridge, person-registered, booting in the real home |
| **3-tier memory doc** | portable state + verifiable permanence | ✅ extracted as organism seed (nature, never metabolism) + chainseal (hash-chained, verified). QR/physical-shard representation itself not built — depth |
| **Babel transmuter** | LLM-as-compiler; the machine becomes the code | ✅ the crystal economy IS this doctrine generalized. PhilosophersStone correction loop extracted (error-is-teacher, 2 corrections, NONE never corrected). control-flow branching in chains: depth |
| **GEN 129-131 babel-reversed** | PhilosophersStone transmutation, mass absorber, hive crawler | correction loop ✅; alien-code absorption into native components: depth (MCP bridge already absorbs alien SERVERS; code-level absorption is a different machine) |
| **agency layer** | wire-don't-duplicate doctrine, 7 layers, compartmentalization | doctrine governs everything built; the 7-layer pipeline as machinery: not force-fit — the floor's own shapes cover acquisition/persistence/verification; deniable ops deliberately not extracted |
| **gauntlet-loop skill** | deterministic ground truth, anti-bluff, 8-brain consensus, sandbox timeouts | core doctrine already floor law; sandbox timeouts ✅ embodied as the inference watchdog (bounded execution, finite patience). anti-bluff content analysis + consensus multi-perspective: depth |
| **phi-harmonic skill** | anti-lie invariant 0.618, AST mutation guards, bounded watchdog, dREAM consolidation | anti-lie ✅ embodied STRICTER. bounded watchdog ✅ extracted as the inference watchdog (router.ts — inference never hangs forever; generous-but-finite, classed infrastructure). dREAM ✅ extracted as kernel/sleep.ts — the dream cycle: memory decays in the READ never the ledger (recencyWeight, decayed scorecards in fit's performance channel; identity never decays, prediction does), retired teachings fade from ALL memory channels including the hypervector, the cycle runs offline when the floor is quiet (seal → rent-scan → organizational mirror), proposals non-destructive into the numbered inbox, nature evolution audited. AST guards: depth for code-generating futures. numerology (φ¹³ tiers, frequencies) deliberately not extracted — theater |
| **MegaChain** | content pipeline product, honest mock degradation | product-shaped, not factory machinery — the lattice already composes chains. honest-degradation-marked doctrine noted. the media domain itself is FIRMX-04, 100% composed |
| **Ouroboros / AUTONOMOUS-AGENT-FACTORY** | live capability discovery endpoint, factory-as-MCP-server, demand surface, method mining, executive lanes | executive lane doctrine mapped (see §5). capability-discovery ✅ extracted as /factory/self. factory-as-MCP-server ✅ extracted as src/factory-mcp.ts — a stdio MCP adapter making the factory itself a composable component: pure protocol translation over the daemon's routes (zero logic duplication), curated surface (post_task/board/self/org/mesh — governance NEVER crosses), daemon-death honest as protocol-shaped error. register in any MCP client: `node packages/daemon/src/factory-mcp.ts` with A0_DAEMON_URL. method mining: the crystal scan covers the spirit |
| **fraymus-studio** | the media/spatial product: director.js (brief→camera-plan compiler, local rules + LLM ultimate mode, strict validation/clamping), reference.js (depth+matte reference spine — "the product of direction is not pixels, it is references", fully-specified testable encoding), filmmakers.js (a MULTI-AGENT FILM CREW — Director/Character/Cinematographer/Rendering/Editor with per-role instructions and validation), stage.js (3D scenes), seedance-2.5 video pipeline | surveyed 2026-12-17. extraction posture: the COMPILERS are lattice-component-shaped (deterministic brief→plan transforms, execution-verifiable); the filmmakers crew is FIRMX-04's workflow layer — a company the factory should compose, not reimplement; three.js rendering stays product (pixels are the product's, references are data). seedance-2-5-prompter + converging-cinema-sequencer skills are companion extraction sources. EXTRACTED 2026-12-17 — the compilers are lattice components now: camera brief compilation (fray.studio.camera.compile — EQUIVALENCE-PROVEN against the original interpret() over 20 briefs, every field identical), the depth codec (fray.studio.depth.encode/decode — 16-bit big-endian pair in R/G, centimetres), the filmmakers production line (film.parse/direct/character/camera/grade/edit — FILM EQUIVALENCE PROVEN, both variants, every role, every field), the agency quote generator (agency.quote — rush 1.35x, buyout 900, tier arithmetic exact) and revision triage (agency.triage — timecode parsing, category routing, language detection), bare-metal crypto begun (crypto.sha256, crypto.base64). FACTORY SYSTEM PROOF 2026-12-17: film.production-line-v2 — execution-verified workflow registration, real floor task, deterministic execution with ZERO inference, outcome checks deciding — VERDICT: verified. the proof exposed the check-jail separator defect live (forward-slash roots failed confinement against themselves); fixed at the root, law-tested 3/3. remaining product-side: three.js rendering passes (pixels stay product). C002 CLOSED 2026-12-17: merkle machinery extracted from intelligenceLoopEngine.js — RFC 6962 domain-separated construction, MERKLE EQUIVALENCE PROVEN 282 checks, published constants law-pinned. serialization layer from premierePortal.js: PKZIP byte-level writer (python zipfile cross-verified CLEAN), crc32 published-vector correct, write-binary completing base64 composition under identical confinement, ed25519-verify — the receipt economy verification half (signing deliberately never a component: keys in evidence would leak, generation nondeterministic). timeline-export from agencyOs.js: OTIO+FCPXML EQUIVALENCE PROVEN byte-identical, xml.etree independent-parse clean. cinema.converging-compile from cinemaSequencer.js: the Signal architecture — 15 shots, 120.0s exact, locked screen direction, v2v continuation — EQUIVALENCE PROVEN both beat variants. cinema.trailer-compile from trailerArchitect.js: the seedance 9-block compiler — the deterministic implementation of the seedance skill — EQUIVALENCE PROVEN. both mechanical extractions, zero hand-transcription. camera card judged product-side glue over three.js — the codec already carries its truth. RIGHTS MACHINERY extracted: rights.rewrite-prompt (IP clearing — public-domain preservation, post-1912 substitution, character substitution, unverified detection) + rights.audit-clearance (BLOCK/WARN/ALLOW compliance arithmetic) — EQUIVALENCE PROVEN 7+7 inputs; audited_at caller-supplied or omitted because deterministic components never invent time. cinema.craft-pack-compile completing directorCraftCompiler: reference isolation, look grammars, continuity-vector handoffs — EQUIVALENCE PROVEN incl. the sha256 craft digest. object.pluck socket adapter added — parameterized instances type precisely, runtime output checks enforce the promise. COMPOSITION VERIFIED LIVE: cinema.script-production (compile → pluck → write) deterministic VERIFIED through the real floor. extraction suite 63/63, definitive full serial suite 749/749. FINAL VEIN CLOSED 2026-12-17: cinemaCraftLibrary extracted WHOLE (the original file itself as the equivalence reference — 11 executions, 5 compilers: the 46-move cinematography dictionary with one-move-per-shot linter, multi-angle edit planner with Premiere XML, centisecond SFX, acting-realism scene compiler, the catalog as data-as-truth); production blueprints (music video + cartoon show bible — originals imported directly, 8 executions identical); the cache-expertise pair complete — promptCacheDoctor (audit/clean/prefix-metrics) + tokenCacheDoctor (GEMINI-class contradiction detection — rules that fight each other waste uncached thinking tokens every turn — plus per-turn cache economics); manufacturing geometry — buildVinylCutSvg (raster to closed contour vector paths, plotter-ready, zero pixel-rect cheating) + buildReliefStlAscii (ASCII STL heightfield) byte-identical. the type lattice caught honest defects mid-extraction (wrong output manifests, a misnamed reliefMm parameter) — corrected before proofs. extraction suite 81/81. hdc-gate portability closed: the machine-local file: dependency is now git+https pinned to the exact commit, scratch-install-verified. the deterministic compiler vein of the media layer is fully harvested — what remains product-side is IO-bound by doctrine (pixels, databases, render passes). FIRST LIVE GAUNTLET RUNNING: genesis calibration + 20b treatment, identical seeds — questions observed: workers asking whether files they were told to write exist. TREATMENT SETTLED 2026-12-17 — THE FIRST COMPLETED GAUNTLET IN THE FACTORY'S HISTORY: gpt-oss:20b verdict CAPABLE, pass rate 1.0 (4/4 trials verified, every outcome check passed, zero questions asked, one claim per trial — the capable behavioral signature: direct execution, exact artifacts, the loop closed). the instrument validated end-to-end on the positive side: seeded deterministic challenges through real floor tasks, outcome checks deciding, verdict arithmetic. the genesis calibration pair (the expected-incapable control) continues — behavioral evidence already systematic: correct artifacts written but the completion loop never closes, question-budget churn, 3-attempt exhaustion; the negative-side verdict settles when attempts exhaust honestly. OTIO/FCPXML exporters, the camera card manifest | REA data-path proven live 2026-12-17: the SVA tools read inside the server-own workspace (`fraymus-logic-agent/data/team-workspace`), never arbitrary filesystem paths — artifacts enter by operator planting, exactly the factory workspace physics. operator lesson: probe the data-path BEFORE answering worker questions — two question budgets were spent on wrong-path advice.
| **production capability evidence** | the first real production arc (fraymus-studio analysis, 2026-12-17) | machinery proven healthy at every layer — fit, gate, budget, handback, cancel, evidence. definitive capability finding: fraymus-genesis (2B) asks the person for facts the contract explicitly pre-answers, and cannot execute verbatim 4-step recipes — the capability floor is below any multi-step production work. candidates measured next: gpt-oss:20b. the cancellation sovereignty was extracted from this arc: the state table always supported cancel; the route did not exist — a floor the person cannot stop owns the person | ORG COMPOSED 2026-12-17: the workforce is now 11 entities across 4 divisions — FIRMX-01 (legal-discovery, rights-ip-clearance, verification-notarization), FIRMX-02 (3 entities), FIRMX-04 (direction-screenwriting, camera-multiedit, sound-portals), FIRMX-05 (prompt-cache-doctor, swarm-orchestrator) — all per the archetype index, rosters validated against live capability. honestly absent: FIRMX-03 hardware-bound, FIRMX-05 skill-induction (C023/C036 embodied-or-unmapped), C002 merkle genuinely missing. TREATMENT RESULT: gpt-oss:20b EXECUTES — correct tool calls first-try, files written — but convergence is weak (perfectionist rewrites, budget exhaustion) and CPU inference is minutes per step: lease-liveness law extracted (motion, not clock, measures life). GAUNTLET EXTRACTED 2026-12-17: kernel/gauntlet.ts — seeded deterministic measurement (instruction-following + arithmetic families), ground truth before question, verdict arithmetic (capable/marginal/incapable), trials as REAL floor tasks never a parallel harness. the 8-brain consensus judged THEATER (one formula wearing eight hats) and discarded; for deterministic work voting is meaningless — the doctrine the skill itself states. PULSE EXTRACTED: kernel/pulse.ts + /factory/stream — the SSE nervous system hooked at the event() chokepoint, ledger-witnessed beats pushed live, TUI ambient. visualDag judgment: the lattice already exceeds it (typed sockets, execution-verified registration) + floor task_dependencies carry DAG semantics — no extraction warranted, documented as judgment. C002/C008/C036 judgment: for deterministic work the check IS the verdict; for judgment work the person is the quorum — the machinery would be theater in the factory doctrine.
| **the fleet tool cores — OWNED, not wired (the renewed directive)** | the deterministic hearts of the wired MCP servers, extracted as lattice components | ✅ extracted 2026-12-17, all equivalence-proven against the originals: the SHA-chained ascii storyboard editor (grid/chain/otio/slot-machine — cut a slot, the chain root changes), the band resolution algebra (drummer→rhythm_bpm — people know music, not mcp jargon), marching-squares vector tracing + rdp simplification + alpha compositing (byte-identical), canonical wav serialization + the programmatically-generated wasm dsp module that INSTANTIATES (memory + split_and_meter exports), showrunner dialogue parsing with rotating camera angles, c-level discovery classification with verbatim pain quotes. **the security membrane owned**: unicode stego scan, spoken-pii normalization, the stream seal with strict unseal roundtrip, evasion-resistant l0 exploit scanning (concat folding, log4j unrolling), the 15-attack adversarial hmac/prompt-extraction battery — 15/15 blocked, invented timestamps stripped per doctrine. **the epistemic judge — the anti-lie reference**: verbatim quote verification (quotation marks are not evidence), invented-term detection, the planted-fake canary trap — the judge tests itself. **the feel layer**: anti-plastic vocabulary (freckles→melanin clustering, flawless skin→visible pores), micro-pause injection (the rhythm of human thought), 13s tts chunk arithmetic, viseme lip-sync mouth geometry, the hyperframes 1x repair rule. **the commercial compile layer**: ad blueprints with sha-256 sku dedup, style sanitization, realism spec compilation. **production verify**: gaze choreography timelines, blender triangle budgets, factual drift scanning. **the glyph codec**: lossless 256-value variation-selector steganography — hidden payloads in visible emoji. **retention math**: the T1/T2/T3 attention laws, shot-plan compile+verify closed loop, kahn topo sort, bounded cadence. extraction suite 125/125 — the lattice catches wrong output types mid-extraction; the type system doing its work is the system working |
| **hdc-gate** | hyperdimensional classification | ✅ wired as the fit layer's morphological channel — noise-immune spelling-free routing, calibrated margins law-tested |
| **the user's IDE-open docs as signals** | what the user is pointing at | watched continuously — Babel and 3-tier memory were both harvested the session they appeared |

---

## 6. The build order — factory-first

The mistake was building agent capabilities before the factory floor existed. Corrected:

1. **The factory floor**: missions/tasks/state machine/claims/evidence — in a0-native's daemon, SQLite-backed (node:sqlite), triggers enforcing the append-only laws. The component contract made real.
2. **Outcome checks**: the five executable kinds + independence law + waiting state. "Done means checked" becomes true of this system.
3. **Smart risk classification**: the shell-risk allowlist, ported adversarially.
4. **The worker layer connects**: existing a0-native loop becomes how a worker executes a claimed task. Profiles become job descriptions. Skills get the proposal lifecycle.
5. **Drift + checkpoints**: truth shelf-life, surgical restore.
6. **Measurement before trust**: performance observations, then Flight School.
7. **Management**: hand-offs become typed delegations; lead review required.
8. **C-level**: only when the floor produces enough verified truth for an executive to read.

Every layer lands attack-tested, with the kwant mechanisms as reference implementation and the kwant abstraction document as the contract.

## the epistemic capstone (final extraction batch)

**binder induction** — the measured heart of the doctrine, extracted verbatim from `@eyeoverthink/sva-gate`: skill binding learned from examples with NO MODEL AT ALL. measured in the source's own phase experiments: a 7b model asked to write parsers produced garbage on 6-7 of 7 recorded bindings, but the examples themselves already say how binding works. extracted surfaces: number-kind tagging with role context (currency/percent/plain, closed-vs-open vocabulary discrimination), single-selector induction consistent with every example, refusal learning where a block word may never occur in a positive, contested-example detection (defense against the misroute that immunizes itself — measured in the source), leave-one-out cross-validation with novelty-vs-contradiction discrimination, and compilation to a self-contained `function bind(task)` that runs, hashes and verifies like any binder. equivalence proven across 12 executions — byte-identical modulo host line-endings (CRLF-authored original vs LF lattice: serialization, not logic), behaviorally identical compiled artifacts.

**the sentinel quarantine membrane** — weighted injection scoring that scans both raw and hidden-stripped text, catching injections riding zero-width carriers as hidden-unicode-evasion. secret redaction across keys/tokens/pem/jwk. the untrusted-content quarantine wrapper with fixed-point nested-tag-breakout prevention — the `</untr</untrusted>usted>` attack dies. destructive-intent goal screening. wilson lower bound + jev receipt-semantics evaluation. equivalence-proven byte-identical across 25 executions against the upstream reference itself.

extraction laws now **148/148**; **131 components live** on the floor. both sentinel and induction smoke-proven through the live daemon: hidden evasion flagged through the real floor, the quarantine warning embedded when content is injection-like, and a binding spec induced through the live floor with the percent scale learned from the parameter description alone.


## the organizational layer — bare metal to c-level (2026-12-18 extraction arc)

the user's correction was justified and correct: an entire organizational layer — `server/team` and `server/chain` — had never been surveyed, plus the skills layer the directive explicitly named. the arc, all equivalence-proven unless noted:

**the cron algebra** (`kernel/cronengine.ts`) — five-field parsing with lists/ranges/steps, sunday 7→0 normalization, iana timezone matching through Intl, human descriptions, and the subtle day-of-month/day-of-week OR-semantics law. 42 executions byte-identical including the OR cases.

**the oversight engine** (`kernel/reviewengine.ts`) — deterministic policy decisions with db/filesystem restructured as inputs. the doctrines exact: irreversible tools gate even when auto-review is off; untrusted fetch urls gated against indirect prompt-injection exfiltration; ask_first overrides allow_auto; newer ask rules supersede older explicit allows; url allow rules must be exact canonical urls, never lossy action-summary prefixes. 8 executions through a mock-db harness.

**the orchestrator cores** (`kernel/orchestratorcore.ts`) — the trailing ```question json protocol, authorized url extraction/canonicalization, tool labels, the 16 team tool schemas. 14 executions. the large runtime orchestrator stays runtime-side (model/db/network-bound by honest classification).

**the chain machinery** (`kernel/chainmachinery.ts`) — jev consensus (fail-closed empty panel, reject veto, revise/dispute weighting), the never-drop ledger lock (warnings cannot be overwritten or downgraded; content and provenance merge), keyword overlap scoring. 17 executions.

**the reverse-engineering brain** (`kernel/reaengine.ts`) — pure-buffer artifact analysis: format detection byte-identical, pe/elf/wasm/zip/asar parsers, shannon entropy arithmetic cross-validated, printable-string extraction with secret redaction inside the extraction itself. embedded clocks stripped per doctrine. 12 executions.

**the workspace path law** (`kernel/workspacelaw.ts`) — 12/12 traversal attack vectors refused: drive-letter absolutes, ntfs ads colons, reserved windows device names, trailing dots/spaces, control characters. vault key canonicalization.

**the gauntlet arithmetic** (`kernel/gauntletarithmetic.ts`) — cross-language equivalence against the python original: sha256-seeded challenge generation, arithmetic ground truth, anti-bluffer detection/penalty, the consensus threshold, consciousness scoring. byte-identical across languages.

**the phi/dream arithmetic** (`kernel/phiharmonic.ts`) — spec-derived (no authoritative implementation exists; honesty noted): phi tier powers, observer synergy, the 0.618034 trust gate, nrem decay/prune, rem replay constants, hypervector pathway fusion thresholds. the hdc machinery deliberately not duplicated — the lattice already wires the user's own @eyeoverthink/hdc-gate.

**the production feel layer** (`kernel/productionpresets.ts`) — ten craft tables as lookup arithmetic: the anti-plastic finish filters verbatim (35mm kodak halation grain, broadcast softness, vice sunset hdr, neo-noir anamorphic), style dna presets, empire campaigns, loudness/ducking profiles, twin styles, reframe modes, switcher layouts/cues, distribution platforms. plus the deterministic half of style synthesis — composition without invented ids or clocks.

**the forge compilers** (`kernel/forgecompilers.ts`) — the 6-shot media blueprint (cold open → lockup, sound cues, never-drop continuity warnings traveling with every compile) and the contract-first code packs in python/typescript/javascript — idempotency armor and replay protection compiled into every artifact. structural laws verified against the original source's own constants.

**the regression-gated self-repair loop** (`kernel/thinkloop.ts`) — compile+run baseline, propose rewrite, replay EVERY prior verified goal, commit only at zero regression. saboteur candidates roll back — the law test verifies the regression detection itself, not just the outcome. memory that cannot regress is memory that can be trusted. invented random operator ids made deterministic per doctrine.

**the chain engine's deterministic brain** (`kernel/chainengine.ts`) — slot resolution algebra byte-identical across 30 executions (domain-exact beats core beats any; override wins all; empty slots still yield a working fallback panel — the chain never stalls), the jev fallback reviewer trio, and the fallback stage compiler: rigorous architect/algorithm/critic/integrator output with no model at all, never-drop warnings compiled in by construction.

extraction laws now **184/184**. **187 components live** on the floor. live smoke proofs through the real workflow floor: preset lookups, forge blueprints, the regression gate, slot resolution, and the critic compiler all execute through registration+run with zero inference. what remains product-side is honestly classified: io-bound runtimes, model-driven stages, product policy — the deterministic cores are owned.


## the composition correction — a system of components, not a warehouse (2026-12-18)

the user's correction, verbatim: *"we got so far away from a factory system, but, from bare metal, to C-Level employees, i have told you, that this is a system of components, u keep forgetting."* the diagnosis was exact: 31 of 44 component families had no capability registration — the machinery sat in the registry as inert inventory, uncomposable. the correction, layer by layer:

**the alignment** — 21 capability seeds spanning the whole stack: baremetal primitives (the floor's own inline algebra — sha256/ed25519/json/number/object/text against node:crypto and node:fs, nothing between the system and the metal), the epistemic core (binder induction, gauntlet measurement+arithmetic, think-loop, phi-dream), the organizational layer (cron engine, oversight engine, team orchestration, chain consensus+engine, rea engine, workspace law, serialization laws, forge compilers, production presets), the media craft remainder. honesty law satisfied: competence capabilities, provides empty, binds real modules.

**the executive tier** — the role `executive` existed in the schema since the beginning and ZERO entities held it. the tier was designed and never staffed. seven executives now compose declaratively at boot (`seedExecutiveTier`, idempotent, ordered after the capabilities they roster): chief-oversight-officer (oversight/consensus/audit/truth), chief-of-operations (cron/routines/chain-engine/forge), security-officer (rea/workspace-law/serialization/membrane/ssrf), epistemics-lead (induction/think-loop/phi/judge), measurement-lead (gauntlet×2/flight-school), production-operations-lead (presets/cinema/blueprints/verify/showbiz), foundations-engineer (baremetal/serialization/merkle/ed25519). fresh-home verified: 69 capabilities, 189 components, 7 executives planted at genesis with zero intervention.

**fit routing proven** — deterministic assignment reaches the right executive: oversight policy work → chief-oversight-officer (0.8), cron scheduling → chief-of-operations (0.92), induction → epistemics-lead (0.92), gauntlet measurement → measurement-lead (0.8), production compile → production-operations-lead (1.0), merkle verification → foundations-engineer (0.92). and the honest overlap: binary reverse-engineering routes to firmx-02-static-binary-analysis, NOT the security executive — the specialist beats the executive for hands-on work, exactly as the org should. covers are written in the language work actually arrives in, because fit matches words honestly and never stems — `schedule` ≠ `scheduling`.

**the canonical production recipes** — extraction made the machinery owned; registration made it composable; the recipes make it a SYSTEM. three workflow seeds at boot, execution-verified or refused-with-reason: `verified-production-line` (membrane scan → secret scrub → 6-shot forge blueprint — a brief becomes a screened, scrubbed, styled production package in one deterministic execution), `secure-ingest-line`, `oversight-memory-line` (scrubbed secrets feed the regression-gated loop — the pipeline semantically coheres, not just type-checks). verified live: production brief in, cold-open-to-lockup blueprint out, zero inference.

**the archetype honesty repair** — C020 (AutoReviewPolicy) and C100 (AutonomousTeamOrchestrator) were bridge-bound to foreign MCP tools while the extracted, equivalence-proven, rostered machinery sat beside them. bridging what we own is the mistake the doctrine corrects: both now resolve lattice-native. FIRMX-05's skill induction department surveys 2/3 wired (only the honest voting-quorum gap remains); swarm orchestration wires C100 native.

the system composes itself now. bare metal to c-level is not a slogan — it is the boot log: `genesis: 69 capabilities, 189 components, 7 executives, 3 recipes planted`.


## the loop closes — the economy operates end-to-end (2026-12-18, final)

the composition arc's completion proofs, all executed live:

**the economy closed** — production work posted by the person, executed through `verified-production-line` (membrane scan → recursive secret scrub → 6-shot forge blueprint → serialize → confined landing), artifact verified inside output.txt, the outcome check — approved per the independence law — deciding: **verdict verified, zero inference end to end**. the checks decided, not narration.

**two honest defects the closing exposed** — and corrected at the root: (1) the first recipe produced the blueprint object but never landed it — the check failed correctly, and the correction was the composition itself (json.stringify bridges object→string into file.write-output); (2) registration proofs needed a confined scratch workspace — the floor's own seed-proofs root, so proof artifacts never touch user space. supersede semantics added for recipe corrections: versions insert forward, append-only holds, nothing is ever deleted.

**the film production line made canonical** — the filmmakers pipeline (parse → direct → costume → camera → grade → edit → serialize → land) was a one-off live registration, gone in any fresh home. now the fourth workflow seed, verified end-to-end. 4/4 recipes seed clean.

**the llm boundary owned** — extractJsonObject verbatim (direct parse → fence strip → brace scan → honest throw, never a guess shaped like json), equivalence-proven across 8 cases including the error paths; provider precedence algebra restructured with env as input. plus the seedance 9-section grammar as a lattice compiler — the user's own prompt skill: fixed section order, shot blocks repeat per cut, no-music/cue/brace audio laws, adjacent endpoint chaining refused with gap arithmetic.

extraction laws **192/192**. composition-affected suites **280/280**. **194 components live**. the system the user described — bare metal to c-level employees, a system of components — composes itself at boot, routes work by structure, executes the app's jobs deterministically, and verifies its own outputs. what remains product-side is honestly classified: io-bound runtimes, model-driven judgment, product configuration.


## the census closes — evidence-classified completeness (2026-12-18, final batch)

the last uncited-file sweep surfaced four final extractions, each oracle-proven byte-identical against the originals' own evaluated source:

- **visionmask.ts** — the background-extraction vision arithmetic: 3x3 sobel convolution over bt.601 luma (0.299/0.587/0.114), border palette estimation with cluster-distance rejection, flood-fill alpha masks with edge feathering. 9 executions byte-identical.
- **dubcaptions.ts** — the dubbing caption compilers: 6-words-per-cue srt assembly with minimum-duration arithmetic, dimension-derived ass typography (4.8% font scale, 6.5% margins), karaoke-injection-proof sanitization. 21 executions byte-identical.
- **studiomachinery.ts** — the studio production tables and arithmetic: aspect geometry (output/sdxl/wan/ken-burns dimensions), cinema look presets, beat-splitting (clamped 3-8, remainder-first, zero dropped words), nle transitions/finish grades, show cartridge specifications, ebur128 loudness parsing with stderr as input. 18 executions byte-identical.
- **reactioncaptions.ts** — the reaction caption variant: 3-word cues, layout-dependent style selection, uppercase enforcement, fallback even-distribution timing. byte-identical.

extraction laws **202 → 205/205**. live deployment **207 components, 115 capabilities**. live floor proofs **5/5** — vision edge fields, centisecond formatting, beat distribution, layout-selected captions, loudness parsing all execute through real workflow registration+run with confinement, zero inference.

**the honesty machinery enforced itself against its own authors** — two capability seeds used traits outside the closed vocabulary (`presets`, `compiler`), seedCapabilities refused, and 41 sweep failures cascaded through every test home. the fix was two word substitutions; the lesson is constitutional: the closed vocabulary is closed for the factory's own authors too. organism 10/10 green after alignment.

the census verdict, evidence-backed: of 64 media files, every compilation surface is owned; what remains uncited is runtime-bound (ffmpeg spawn orchestration, websocket pub-sub, network transcription clients) — io shells around owned arithmetic, exactly as the doctrine predicts.


## 2026-12-18 — the composition completes: org chart, covers, executive function

after the extraction census closed, the composition arc finished the system:

**the org chart at genesis.** executives without divisions were labor in costume. CANONICAL_DIVISIONS plants seven domains — oversight, operations, security, epistemics, measurement, production, foundations — each helmed by its canonical executive, idempotently, only when the executive entity exists. responsibility assigned, never power; only the person commits missions. fresh-home proof: 77 caps, 213 comps, 7 executives, 7 divisions, 7 recipes — the organization composes itself at boot.

**the canonical covers.** a seeded workflow no work can reach deterministically is inert inventory. CANONICAL_COVERS binds pixel-explainer/dub-captioning/reaction-captioning/film-production classes to their execution-verified lines at genesis. provenance honest (approved_by system-seed, never overwriting earned covers); novel classes stay in the crystal economy. fresh-home proof: 4 covers bound, novel class refused.

**the loop generalizes.** dub-captioning posted bare → class cover at pick → deterministic chain → confined artifact (complete ASS: DubSub style, 1920×1080, karaoke timing) → verified. the honesty event: the first attempt failed three times because the person's check demanded output.json while the floor lawfully writes output.txt — verification with teeth cuts in every direction, and the floor never once lied to pass.

**the executive function, live.** production-operations-lead ran the planning cycle: floor truth → single-shot inference → draft mission (5 tasks), awaiting the person's commit. the first attempt crashed mid-materialization — gpt-oss invented the check kind artifact_exists. the second produced phantom assignees (film-line-executor exists nowhere). two laws earned and codified test-first:
- the vocabulary law: the floor exports EXECUTABLE_CHECK_KINDS; coherenceFailures treats invented kinds as incoherence naming the lawful kinds; the prompt enumerates the vocabulary — a model cannot speak a language it was never taught
- the workforce law: phantom assignees are incoherence naming the real roster; omitted assignees remain correct — measured fit decides

**verification: 911/911 across 89 files, zero failures** — definitive single-writer sweep including the org chart and covers. composition audit closed honestly: streamguard correctly beside (the kernel never streams — stream: false), thinkloop correctly on the floor (the kernel does not self-modify by design), redact/scrub distinct surfaces both owned. everything is wired or correctly beside.


## 2026-12-18 (arc 2) — the system of components, invocable at every layer

the user's standing correction — "this is a system of components" — answered in the architecture itself.

**the wire.** POST /factory/components/:name/execute: direct execution, hash-verified registry, per-call confined scratch workspaces even for impure operations, 8MB honest bound. the mcp adapter generates one tool per lattice component mechanically (fc_* conversion, typed schemas, collisions named never merged) — 219 tools live, inventory live-derived at every list, honestly absent when the daemon is down. purity separation: toolsurface.ts holds the conversion machinery so laws import without the protocol loop. 4/4 conversion laws.

**the hands.** the rosters were empty — working conditions but no craft powers. refreshLatticeTools splices the whole lattice into the loop inventory in-process at every turn; write-output confined exactly as fs.write; the scope doctrine extended honestly. 56 capabilities wired to their backing machinery's fc_* tools — mechanically derived from the switch wiring, precision overrides for shared modules. validation law: fc tools exist BY CONSTRUCTION. seedCapabilities pulls seedComponents structurally (the constitution caught the ordering bug within minutes). fresh-home: production lead 34 powers, security officer 20, oversight 8.

**the orientation.** earned live: production-operations-lead, holding 34 powers, opened with task.ask instead of the compiler — nothing taught it the hands exist. WORKER_SYSTEM_PROMPT now carries the doctrine: fc_ is the factory's own machinery, exact by construction, evidence-grade by lineage; judgment belongs where arithmetic cannot go.

**the skills.** the last uncomposted category: seedance grammar, converging cinema, gauntlet measurement, phi verification planted as operator skills — born enabled, in every worker prompt, each pointing at its lattice machinery of record.

verification: 918/918 definitive sweep, zero failures. confinement proven through the wire. the film crew answers as arithmetic: parse 4 beats, director/camera/grade in seconds.

## the lattice-hands experiment — first empirical reading (2026-12-17)

task 3a599c8b was posted deliberately uncovered: "compile the viral-shorts
beat grid with the lattice compiler and write beats.txt" — the test of
whether inference hands can reach lattice machinery when work demands it.

what the machinery did: everything right. the worker's tool list carried
fc_studio_cartridge-compile; the doctrine named it; the contract named it.
what the model did: asked the person whether the tool exists (answered:
yes — an override), asked what parameters it needs (answered: the exact
shape), then — hand-rolled `{"bpm":120,"count":30,"beatGrid":[]}` through
fs.write anyway. an empty grid. the lattice never called.

three honest lessons:

1. **the composition gaps were real and are now closed.** the questions
   exposed that object-typed tools carried no property documentation.
   now every component whose chain-leading workflow carries a proven
   sample has that sample in its tool description — documentation by
   execution-proven example, derived mechanically at all three surfaces.

2. **the spec weakness is the author's, not the floor's.** file_exists
   on beats.txt verifies existence, not correctness — an empty grid
   passes it. the floor executes the spec it is given; verification
   with teeth requires teeth in the spec (file_contains, file_sha256,
   peer_review). garbage-spec in, garbage-verdict out — correct design,
   weak authoring.

3. **model discipline is the remaining bottleneck.** gpt-oss:20b on cpu
   had every signal — contract, doctrine, two direct answers — and
   hallucinated arithmetic anyway. the factory's design answer stands:
   covered classes run deterministically with zero inference; inference
   is for novel work. but when inference must reach machinery, small
   models need either stronger enforcement or stronger weights. the
   enforcement question (require lattice calls when acceptance names
   them) is noted as a design option, deliberately not taken: the
   economy's honest answer is verification, not paternalism.

## the output-contract lesson — the mirror now publishes what lines produce (2026-12-17)

the film-production loop failed verification six times across two posts —
never because the chain failed. the chain executed perfectly every time:
full film package, 3 shots, editor edl, correct arithmetic. every failure
was the author's check naming the wrong artifact file: output.txt (the
dub line's contract), then production.txt (the seed's stale text), while
the live line writes production.json.

the system never once lied to pass — the honest refusals were the floor
executing exactly the spec it was given. but three identical authoring
failures mean the composition owed the author information it was hiding:
what artifact does this line produce? the answer was always mechanical —
the chain's terminal write step's parameter. now the organism mirror
derives and publishes it per product line (writesArtifact), and the seed
text is aligned to the live truth (production.json — the content is json;
the name should say so). the fourth authoring attempt used the published
contract.

lesson generalized: when the same operator error recurs, the system is
missing a surface, not the operator missing care.

## the 49-tool disposition audit — the measurable answer to "everything out" (2026-12-17)

the app's tool surface, enumerated exhaustively: five mcp servers, 49 tools.
each one's disposition — extracted as a lattice component, present as kernel
idiom, or consciously refused as a runtime/io shell. this is the checklist
the extraction census never wrote down.

### sva-mcp — 30 tools

| tool | disposition |
|---|---|
| compile_converging_cinema_script | EXTRACTED — cinema.converging-compile, oracle-proven |
| compile_cartoon_show_bible | EXTRACTED — blueprint.cartoon-bible |
| compile_acting_realism_scene | EXTRACTED — craft.acting-realism |
| compile_director_craft | EXTRACTED — craft director pack (craftlibrary) |
| compile_task_dag | EXTRACTED — dag topological waves |
| build_camera_move_prompt | EXTRACTED — craft.camera-move (46-move tables) |
| plan_multi_angle_edit | EXTRACTED — craft.multiangle-edit |
| export_otio | EXTRACTED — serialize.timeline-export |
| extract_image_background | EXTRACTED — vision.* pixel arithmetic (sobel/palette/flood); the spawn stays runtime |
| check_rights_clearance | EXTRACTED — rights.audit-clearance |
| rewrite_rights_safe_prompt | EXTRACTED — rights.rewrite-prompt |
| apply_custom_vocab | EXTRACTED — vocab normalize |
| generate_quote | EXTRACTED — agency.quote-price |
| triage_revision | EXTRACTED — agency.revision-triage |
| intake_lead | EXTRACTED — showbiz.classify-discovery |
| audit_prompt_cache_doctor | EXTRACTED — cache.audit-stability et al |
| audit_gemini_md | EXTRACTED — cache.token-doc-audit |
| build_redacted_error_report | EXTRACTED — redact machinery in kernel |
| recommend_model_fit | EXTRACTED 2026-12-17 — llm.model-fit, oracle 9/9 byte-identical (the audit's one genuine find) |
| run_logic_chain | EXTRACTED — chain.* 9 components (compile-stage, consensus, resolve-*, dedup, overlap) |
| rea_inspect_artifact / analyze_javascript / byte_entropy | EXTRACTED — rea.* 7 components |
| evaluate_auto_review | PRESENT as kernel idiom — the factory's own permission lattice + auto-deny enforcement; the app's verbatim table not extracted, the function owned |
| verify_premiere | COMPOSED — crypto.ed25519-verify + sha256 + chain verification components exist; premiere bundling itself is a runtime composition |
| manage_routine | EXTRACTED — cron algebra (parse/match/describe), kernel scheduler consumes it |
| ask_team_agent | REFUSED — inference delegation session, io by nature |
| health_summary / list_agents / list_premieres | REFUSED — db query shells, no arithmetic inside |

### fray-ascii-mcp — 5 tools

all five EXTRACTED — ascii.build-otio, detect-media, render-grid, sha-chain,
slot-edit: five lattice components for five app tools, exact parity.

### fray-band-mcp — 6 tools

resolution machinery EXTRACTED — band.roster, resolve-member, resolve-skill.
jam/run_jam/tell_member are inference performance sessions — runtime by
nature, correctly refused.

### fray-scrape-mcp — 4 tools

arithmetic EXTRACTED — vector.grid-placement (the 1-9 anchor geometry),
vector.scrape-grid, vector.trace-svg (marching squares + rdp), alpha-composite.
clear is a session reset — runtime.

### fray-tape-mcp — 4 tools

split_stereo EXTRACTED — audio.wasm-dsp (the stereo de-interleave kernel) +
audio.wav-encode. list_devices/record_loop/screenshot are directshow/ffmpeg
capture sessions — hardware io, correctly refused.

### the verdict

of 49 tools: 38 extracted or composed into the lattice with oracle-proven
equivalence, 4 present as kernel idiom or runtime composition, 7 consciously
refused as pure io shells with no arithmetic inside. nothing refused holds
a deterministic core. the audit's one genuine find — the model-fit decision
table — was extracted the same day, oracle-proven 9/9 byte-identical.

## the canon completes — skills harvested, products cataloged (2026-12-17)

two composition debts paid the same day:

**the skills were in the app all along.** `.agents/skills` carried ten craft
documents — five cartoon production skills, the seedance 2.5 prompter, the
converging cinema sequencer, dan kieft camera craft, the gemini doctor, rea —
while the factory booted with thin paraphrases written from memory. the canon
is now the originals verbatim, genesis-seeded: a fresh deployment boots
knowing what the system knows. the volume forced the honest composition:
thirteen skills cannot ride a 6000-char cap, so relevance selection decides —
token-overlap arithmetic between the work's own words and each skill's
declared scope, the same honesty as fit-assignment. no inference decides what
knowledge reaches the work.

**the product catalog now covers what the user actually made.** cartoon
production (the flagship), converging cinema, trailer production, music
video — the compilers were oracle-proven in the lattice but no lines bind
them: extraction without composition. four lines seeded, all four verified
live within minutes of deployment: cartoon-production, converging-cinema
(15 shots, 120.0 seconds exact in the verified artifact), trailer-production,
music-video — nine canonical product lines total, every one loop-proven.
