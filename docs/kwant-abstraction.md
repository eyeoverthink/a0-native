# The kwant Abstraction

A complete architectural abstraction of [alexsergivan/kwant](https://github.com/alexsergivan/kwant) (AGPL-3.0) — ~290k lines of Rust (Tokio/Axum/SQLite), a self-hosted multi-bot agent platform — extracted for the a0-native build program. Analysis only; no code copied. Every mechanism is cited to its source. Extracted 2026-12-16 at commit `a2ef7255`.

kwant is the direction a0-native was already heading, built to production depth. Its doctrines are the same laws — evidence over claims, verification by execution, irreversibility human-owned — but carried further than anywhere else examined. This document abstracts *everything*: the epistemic spine, the trust mechanics, the execution architecture, the cognition layer, and the cross-cutting pattern language.

---

## 1. The organism's shape

One Rust binary (~40 MB) with the React web app embedded. SQLite as the system of record. Bots ("kwants") driven through three engine kinds: CLI drivers harnessing installed `claude`/`codex`/`grok` CLIs as subprocesses, direct API drivers, and custom OpenAI-compatible endpoints. Spaces isolate independent worlds (bots, teams, channels, routines, accounts, approval rules) — multi-tenancy on one machine.

Module map (`src/`): `db/` (~100 table modules — each table family gets its own file), `server/` (~150 route/service modules), `drivers/` (engine harnessing), `mcp/` (gateway + built-in tools + risk classification), `sandbox/` (browser, computer mode, agent VM, credentials), `router/` (fit scoring, Laya, fallback), `teams/`, `life/` (personal-life sources: mail, calendar, geo), `kits/` + `quizmaster/` (deterministic pocket-app engines), `zombie/` (loose-end hunting), plus `run_check.rs`, `steering.rs`, `whisper.rs`, `routines.rs` — each a named doctrinal mechanism.

The database design pattern that matters: **every table family is a doctrine**. `approvals`, `task_events` (append-only, UPDATE/DELETE abort at the trigger level), `outcome_checks`, `evidence`, `task_flags`, `task_failures` (append-only), `capability_policies` (never edited, only revoked-once), `knowledge_facts` + `fact_events` (append-only), `tier_proposals` (never deleted, status changes once), `workflow_changes` (proposed/approved/applied/stale), `llm_profile_secrets` ("write-only API keys — never serialized, never logged"), `llm_profile_state` ("last_error is a class, never provider text" — even error storage is information-hygienic).

---

## 2. The epistemic spine — verification as state machine

### 2.1 The task state machine (`docs/mission-control.md` §2)

States: `backlog / ready / working / needs_you / review / verified / blocked / failed / cancelled`. Transitions are enforced **in Rust AND by SQLite triggers simultaneously** — anything else is refused with 409. The laws:

- `review → verified`: **kwant only**, when every required check passes *and at least one passing check is not the owner's*. Independent verification is a structural requirement, not a policy.
- `working` requires a **live lease** — claims expire, and expiry returns the task to `ready` with `attempts +1`. Work assignment is zombie-safe by construction.
- `task_events` is append-only at the database level: UPDATE/DELETE abort. The audit trail cannot be rewritten even by the system itself.

### 2.2 Outcome checks — verification is execution (`checks.rs`, §4)

Five executable check kinds: `command` (exit 0, run by kwant in the mission folder), `http` (status + body text), `file_exists`, `file_contains`, `file_sha256` — plus `peer_review` (a non-owner bot passes *and must cite at least one evidence item*) and `person` (the human's verify press).

The anti-self-dealing law: **a check the task's owner adds starts `approved: false` and runs only after the person approves it** — "so a bot can't verify itself with 'the file I just wrote exists'".

The temporal third state: exit 75 or a configured waiting response means **"not ready yet"** — the check waits (`status: waiting`) with a recheck schedule and a deadline (`wait_hours`, default 72). Waiting costs nothing: no failure, no tokens, no needs-you. Timeout produces `waited_too_long`, which AutoFix *never retries* — some outcomes are human-owned.

Hardening details that reveal the adversarial depth (`checks.rs`):
- `open_inside` walks from the folder's **file descriptor** — because in VM mode the bot can swap the checked file for a symlink between validation and open (TOCTOU). Verification is race-proof.
- Check machinery itself refuses secret files (`.env*`, `id_rsa*`, `*.pem/key/p12/kdbx`, `.ssh/`, password/secret-named) — even the verifier never reads credentials.
- Redirect handling records only the redirect's **host**, never path/query, because those may carry tokens.
- Output excerpts keep the **tail**, because test runners print verdicts last.
- Idempotency keys: `sha256(check_id:round)` — every re-run of a round shares identity; a new round gets a new one.

### 2.3 The verifier (`db/verifier.rs`, `server/missions/verifier.rs`)

Verdicts: `pass / fail / needs_you` — the honest third state everywhere. Every verdict records: `model` vs `author_model` with `model_differs` (**self-grading is tracked and visible**), `couldnt_verify` (a list — bounded honesty about what was NOT verified), `criteria_status` per criterion (per-claim verification, not holistic), `scope_status` (did the work violate `must_not_change`?). **The person can overturn verdicts, and the system tracks verifier accuracy** (`Accuracy { verdicts, overturned, by_verdict }`) — epistemic humility as data: the system knows how often its own verifier is wrong.

### 2.4 The task contract

`must_not_change`, `criteria`, `open_issues`, `risk_flags` — scope boundaries as data, verified per-entry at verdict time.

---

## 3. Truth that ages — the work graph and drift scan (§11)

**A verified task stays final, but truth has a shelf life.** The drift scan re-hashes the evidence files underlying verified tasks; when a file changed or vanished, the task is flagged `may_be_invalid` — but the flag *never changes state automatically*. **Bots have no tool to resolve a flag (decision D1)** — only the person declares truth restored. Database triggers: flags never delete, resolve-once, person-only-resolves.

Fork mechanics: redoing a verified task forks it — copies acceptance/dependencies/checks but **resets checks to pending** (re-verification required); approvals carry over only when `approved_by` is `person` or `mission`. Idempotency-Key support on fork/retry/resolve — two clicks from two tabs make exactly one fork.

---

## 4. Checkpoints — the rollback law, complete (§12)

`before_run` when claimed, `after_run` when the claim ends, `before_restore` **always right before a restore writes anything — if it can't be taken, nothing is restored** (`checkpoint_failed`). Restore writes back **only the paths this task's own runs changed** — surgical undo. What tools did outside the folder (bash, web, email) is **never undone — listed honestly as "not undone"**. This is the a0-native pre-mutation snapshot doctrine carried to completion.

---

## 5. AutoFix — failure classes and bounded self-repair (§13)

`classify()` is a **deterministic pure function** — failure classes: `check_failed / bad_spec / transient / stalled / budget / denied / needs_input / quota / auth / waited_too_long / unknown`. Retry policy is class-driven: `transient` → backoff 1/5/25 min; `stalled` → retry from checkpoint; `check_failed` → retry with diagnostics; **`auth`, `quota`, `budget`, `denied`, `waited_too_long` are never retried** — they are human-owned failures. Recovery budget: default 25% of task budget. Permanent changes (check specs, acceptance text) are only ever *proposed*; they apply when the person approves — and **only while the target still holds the recorded `before` value, else the proposal goes `stale`** (optimistic concurrency for governance). Secrets are masked before storage with idempotent redaction — masking twice changes nothing.

---

## 6. Flight School — trust progression mechanics (§14)

Per-bot, per-task-class tiers: `observe` (every change cards) → `sandbox` (workspace writes run only if a `before_run` checkpoint exists — **the checkpoint is the license to mutate**; external effects still card) → `act` (normal approval path). Doctrines:

- **A tier is a ceiling, never a lift**: "it can add a card, never remove one". No tier skips the payment floor.
- **Scorecards are computed fresh on every read from rows kwant wrote itself — never stored as truth, and a bot can't edit any inputs.** Derived truth, re-derived.
- Metrics: verified rate, `first_try` rate, **`false_success` rate** (verified *then* evidence-flagged and not resolved still-valid — the system tracks discovered verification errors!), cards shown/approved/denied, interventions, tokens. Every rate carries k and n; n=0 → null, never a fake number.
- Eligibility: `observe→sandbox` needs ≥5 verified + no denial in last 5; `sandbox→act` needs ≥10 verified + ≥70% first-try + zero false-success.
- **Asymmetric trust**: revoke is instant, one transaction, effective on the *next tool call of the already-running turn*; grant is gated, re-verified, race-proof (claim-first transaction).
- **The engine guard**: a task whose bot is below `act` on an engine whose tools kwant can't see is **blocked** with honest reason "this engine can't be held to its tier" — enforcement-capability honesty: the system admits where its laws cannot reach.
- The waived gap is documented with date, decision-maker, and rationale — known-limitations as first-class documentation.

---

## 7. The Truth Ledger — information-flow control for epistemics (§21)

The deepest mechanism in the system. Facts have **trust** (`person` / `bot` / `outside`) and **status** (`proposed` / `accepted` / `disputed` / `superseded`), enforced by SQLite triggers recreated on every start:

- **Taint tracking**: a turn becomes tainted when any tool brings outside text in (web, shell, MCP servers, browser, attachments). Notes written in a tainted turn become `outside`/`proposed` — visible to the bot but labeled `(unconfirmed: from outside text)` until the person accepts. Documented limits are honest: coarse per-turn granularity, paraphrase laundering possible, denial still taints.
- **Epistemic hierarchy enforced in the database**: a fact leaves `outside` only with `decided_by = 'person'`; an ex-outside fact *never* ends up `decided_by = 'evidence'`. **person > evidence > bot**, as triggers, not policy.
- **Contradiction scan — deterministic, not LLM**: same subject or ≥60% word overlap, plus numbers-with-units differing or negation asymmetry → dispute opens. Both sides marked `disputed`; tasks citing either side move to needs-you. A pair once disputed never re-raises. Documented limit: paraphrases missed.
- **Evidence resolution with hard constraints**: evidence settles a dispute only when exactly one side has a passing approved kwant-run check — never for outside facts, never against the person's word.
- **Citation tracking**: tasks cite facts; when a cited fact is disputed or superseded, the task gets a needs-you item. Knowledge provenance flows into work products.
- **Shadow-mode deployment**: C1 recorded everything while changing nothing the bots saw — observe first, enforce later. `off`/`shadow` leave prompts byte-identical.
- Even deletion requires transactional `fact_purge_permits`.

---

## 8. The approval architecture — risk classification as allowlist (`docs/approvals.md`, `shell_risk.rs`, `payment_floor.rs`)

Three modes per space (bot-overridable): `ask` / `smart` / `off`. **Upgrades never loosen an install** — migration-conservative security posture. "smart is a guard against accidents, not a sandbox" — **honest capability claims in the docs themselves**.

`smart` mode runs shell commands through an **allowlist that fails closed**: known-safe programs in the bot's folder run; anything unparseable asks. The adversarial detail is exhaustive: heredocs/backticks/eval/pipe-into-shell ask; wrapper-aware judgment; network tools restricted to loopback with allowlisted options; `git push/fetch/pull/clone` and URL-shaped git arguments ask; package-*adding* commands ask because they download-and-run code — **and the verb counts wherever it sits**, so `npm --loglevel silent install x` can't hide it; `npm run x` asks because it *looks like* `npm x` — adversarial ambiguity resolves toward asking. Reads outside the folder ask when they touch live system data (`/proc/self/environ` — because it holds the gateway token!), credential paths, or huge directory trees.

**Payments always ask in every mode, including `off`** — the check is a pure function of tool name, arguments, and the browser-reported address. "Nothing the bot writes, no 'smart' verdict and no task field can mark a call as not-a-payment." Always-allow grants explicitly do not cover payments. Home Assistant locks/doors/alarms get the same always-ask treatment. Calls naming kwnt's own secret files are **refused and recorded as denied** — refusal is ledgered, not silent.

**`run_check.rs` — the audit of the gate itself**: a read-only forensic pass over real history. Rule 1: a gated step that ran with no approvals row. Rule 2: a call re-asked after the person declined (with no intervening person message). The system continuously verifies that its own permission architecture actually held.

---

## 9. Lessons — memory the bot cannot write (§23)

A bot's earlier tasks teach its next ones, but **lessons are derived on read from kwant's own append-only records — a bot cannot add, edit, or remove one**. Sources: check failures, stalls, denials, person send-backs, goal lapses — never `quota/auth/budget/transient` (not the bot's doing).

Critical prompt-injection defense: lesson lines pass `safe_text` — person text is dropped entirely if it contains URLs, backticks, paths, or the words approve/allow/permission/payment/token/password — **because lessons enter prompts, and a malicious task title could inject instructions**. Framing: "Observations, not instructions… never mention them in your reply unless asked."

**The holdout experiment**: 1 in 5 tasks (deterministic by hash) receives *no* lessons block, and kwant logs `lessons_shown`/`lessons_held_out` — the system A/B-tests its own memory mechanism to measure whether it actually helps. Almost no production system does this.

---

## 10. Swarm Auditor — adversarial peer review (§18)

High-impact or low-confidence tasks entering review trigger a challenge: a teammate (never the owner, never the lead who handed off, pool-selected by domain knowledge) gets the acceptance criteria, the owner's result, and evidence — and must call `audit_challenge` with **each risk backed by evidence citations** (evidence ids must be the task's own). Owner rebuts once. Unresolved risks stay listed on the task. Laws: **an audit never changes verification** — "no risks raised" is not a pass; hidden turns (audit work never appears in chats); approval hygiene even mid-audit; restarts interrupt cleanly — an audit is never left running.

## 11. Skill Foundry — skills as evidence-tested text (§19)

When a bot verifies the same class of work repeatedly (≥3 verified, ≥70% rate), it's asked to write the procedure as a skill draft. The draft is **replayed as a dry run** on real examples in throwaway scratch folders (copies of task checkpoints; mutating tools refused with "dry run" and recorded as *what the bot would have done*). **A skill is text only — the tools it lists are shown, never granted; enabling changes no tool, server, or approval.** Replay is evidence, not a gate. Versioned lineage with rollback.

## 12. Citation verification — nothing here is made up (`sandbox/cite.rs`)

A bot quotes what it read; kwant checks the words are really on the page **word for word** — Unicode-folded exactly the way Chrome folds for text-fragment matching (so the `#:~:text=` highlight link actually works). A quote not on the page, or on it **more than once**, is refused — ambiguity is unverifiability. The returned citation is a deep link opening the page at the exact quote. This is the mature form of bluffguard: claims verified against ground truth, refusal as default.

## 13. The execution architecture

- **Drivers** (`drivers/cli.rs` 4k lines, `api.rs` 4.3k): bots are subprocess-harnessed CLIs or direct API clients, streamed as structured events. Windows uses Job Objects (`win_job.rs`) — the OS-native sandboxing primitive.
- **The agent VM broker** (`sandbox/agent_vm/broker.rs`): the container runs `--network none`; its *only* network path is a Unix socket to the credential broker. The CLI inside holds a stand-in credential — **real credentials never enter the sandbox**; the broker mediates per-request with turn-key scoping.
- **Computer mode**: local (the person's Chrome with a kwant-only profile, streamed) or isolated containers.
- **Laya** (`router/laya.rs`): a local Python sidecar model router — routing questions have a timeout (default 4s, tuned from production evidence: "1.5s was too short on a busy 2-vCPU server: 5 of 14 messages fell back" — measured, not guessed) and keyword fallback. Bounded degradation everywhere.
- **Accounts failover**: multiple profiles per engine with priority order; quota-limited profiles skipped until `limited_until`; the chat says when a turn moved accounts — degradation is visible, never hidden.

## 14. Routing — uncertainty as data (`docs/channel-routing.md`)

Fit scores 0–1 saved on every reply (`meta.routing.fit`). ≥0.6 routes; **0.4–0.6 with two candidates asks the person**; below that, the Concierge. Hand-back allowed once per message ("not my area"). Learning from corrections: "Wrong bot?" saves the example; future messages with ≥2 words + 60% overlap route by learned precedent (bounded: 200 examples per space). 47-message eval suite gates CI (`router_eval_must_pass`).

## 15. The peripheral doctrine modules

- **`steering.rs`**: prompt-injection detection as *rules, not a model* — shared phrase lists ("ignore previous instructions"…) scanned in imports, ticket briefs, and by the watchdog when a bot's send follows a tool result carrying them.
- **`whisper.rs`**: local dictation — recording piped via stdin, **never touches disk**, one short-lived process per recording, no open port, nothing resident in memory.
- **`zombie/`**: loose-end hunting — emails unanswered, promises unkept, quiet issues — read-only sources, verbatim evidence, drafted actions, **never sends anything**.
- **`work_ahead`**: hidden runs in quiet chats, capped per space/day, never re-works a chat before the person writes.
- **`kits/` + `quizmaster/`**: pocket apps as deterministic engine + spec — **"the bot never writes code that guests run, and no model sits in a live path"**.
- **`routines`**: scheduled runs with typed terminal states `ok/error/skipped/needs_you/incomplete` — honest outcomes including the incomplete ones.
- **Goals** (§22): flapping goals go quiet (notice caps), conflicting goals block each other, the engine never raises a goal's autonomy mode.

---

## 16. The cross-cutting pattern language

Distilled — the laws that recur everywhere in kwant, which is what a0-native must absorb:

1. **Done means checked — by execution, never by assertion.** And the check must be independent: the owner can't verify itself, the verifier model differs from the author model, peer review requires evidence citation.
2. **Honest states everywhere**: `needs_you`, `waiting`, `incomplete`, `couldnt_verify`, `not_replayable`, `interrupted`, `stale`. The system's vocabulary has no success-shaped lies.
3. **Append-only truth**: events, failures, facts — UPDATE/DELETE abort at the trigger level. The database itself refuses revision.
4. **Derived truth is re-derived**: scorecards computed fresh every read; lessons derived on read; never stored as editable truth.
5. **The person is the root of epistemic authority**: person > evidence > bot, enforced in triggers. Bots have no tool to resolve flags, accept outside facts, grant tiers, or decide disputes.
6. **Asymmetric trust**: revocation instant; granting gated, re-verified, race-proof.
7. **Taint as information-flow control**: outside text contaminates the turn that read it, and what it produces is labeled until the person accepts.
8. **Fail closed, say so**: unreadable policy = observe tier; unparseable command = ask; ambiguous quote = refused; unknown bot = always asks.
9. **The system audits itself**: `run_check` forensically verifies the gate held; overturn rates measure verifier accuracy; holdout experiments measure the memory mechanism; eval suites gate CI.
10. **Honest capability claims**: "smart is a guard against accidents, not a sandbox"; the engine guard blocks what can't be enforced; documented waived gaps with dates and decision-makers.
11. **Redaction before storage, secrets never serialized**: write-only keys, error *classes* not provider text, redirect hosts without paths, masked labeled values, idempotent masking.
12. **Bounded everything**: caps on audits/day, replays, tokens, lessons bytes, memory examples, loose-end notices — with the caps visible and the overflow logged.
13. **Idempotency as architecture**: keys on mutations, claim-first transactions, racing clicks resolve to exactly one effect.
14. **Degradation is visible**: account failover announced, Laya timeouts fall back with logging, honest terminal states on routines.
15. **Text is not permission**: skills are text; tools shown are never granted; lessons are observations not instructions; a bot's words never change what it may do.

## 17. What a0-native has vs. what kwant proves is possible

| mechanism | a0-native today | kwant |
|---|---|---|
| approval gate | interactive cards, repeat-denial enforcement | + smart risk-classification allowlist, payment floor, session grants, the gate's self-audit |
| verification | bluffguard (reply vs grounding) | full execution-check state machine, independence law, waiting checks, drift detection |
| time travel | pre-mutation snapshots, safety-net rollback | + surgical per-task restore, before_restore mandatory, outside-effects honestly not-undone |
| memory | append-only file-first | + taint-tracked trust levels, contradiction scan, citation provenance, holdout-measured lessons |
| trust progression | static tiers | Flight School: earned per-class ceilings from measured performance |
| permissions | tier × effect × path | + per-class ceilings, engine-capability guard, checkpoint-licensed mutation |

The direction is confirmed. The build order kwant implies: (1) outcome checks + mission state machine, (2) smart risk classification, (3) drift detection on verified work, (4) taint tracking in truth storage, (5) flight-school progression from measured evidence.

---

## Coverage boundary (honest)

This abstraction is deep on the epistemic, verification, trust, and execution spine — read in full from source. **Second pass completed**: hand-off machinery, the Performance Market, and the needs-you surface are now covered at mechanism level (below). Still at inventory-level only: dev-mode PR review flows (`docs/dev-mode.md`); the React frontend; IMAP/calendar life-sources; telegram surfaces; MCP OAuth flows. Nothing in this document is inferred from names alone; every mechanism described above the boundary was read in its implementation or its contract documentation.

### Second-pass mechanisms (extracted during the factory build)

**Hand-offs and carry-on (§16)** — delegation is first-class recovery machinery. A hand-off task (`source_kind: delegation`) is held by the system with its own lease; when a delegation fails, is cancelled, or is interrupted (e.g. by restarts), **the delegation reopens and the teammate gets a carry-on turn in the same thread — "carry on from where you stopped," with the cause annotated**. The card returns to working; the new result posts to the origin chat; the lead resumes with the result alone. Carry-on impossibility (bot gone, racing reopen) blocks honestly with a named reason. A hand-off interrupted twice fails rather than zombie-looping. Lead review is structurally required: every finished hand-off card enters review with the result as evidence, and only the lead's `task_review` (or the person) settles it — asked at most twice per stay, then the card waits visibly ("Waiting for \<lead\> to review"). Restart-sweeps catch orphaned review waits (2-minute grace, then a review turn spawns). One-way notices (`continue_lead: false`) never enter review — they close as "Closed," never as "verified": **closure without verification is named honestly, not disguised as success**. Natural-language parallelism: each @mention line in a lead's message becomes its own delegation, thread, and card — but lines inside code fences don't count, and multi-bot lines stay one hand-off because the system honestly can't attribute parts.

**The needs-you surface** — one Inbox, typed actionable items, bulk-design: review items carry `one_tap` and `batchable` flags (rechecking items are neither — honesty about what can't be one-tapped). `working ↔ needs_you` transitions are system-only: the owner opening a question, approval, or human step moves the card; closing it moves it back. The board's checks summary has an explicit `not_checked` state for tasks without counting checks — **the absence of verification is visible, not hidden**.

**The Performance Market (§17, report-only)** — one row per settled task: latency from claim windows, fresh tokens, cost attribution **by time-in-claim not by turn** (a bot chatting elsewhere while holding a claim adds to the task's cost — honest attribution), interventions counted (approvals, unblocks, retries, autofix attempts). Statistics are honestly small-sample-aware: **Wilson score confidence intervals** on verified rates, not bare percentages. Critical separation: **nothing reads these numbers to route work, and bots can't read the report at all** — measurement without feedback manipulation. Backfill runs once, never overwrites.

**Budgets as opt-in honest accounting** — `budget_tokens` 0 means no limit and *no enforcement machinery at all* (no budget line in prompts, no recovery cap); migration away from silent defaults is documented and transactional. Daily spending stops count **fresh tokens only** (cache reads excluded) across all engines, and cost only when engines report it — with the honest caveat that engines not reporting dollars are invisible to the dollar limit.
