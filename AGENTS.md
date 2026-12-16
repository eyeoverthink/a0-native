# a0-native — agent operating notes

## running the tests

Two suites, two disciplines — never confuse them:

- **Laws**: `cd packages/daemon && node --test` — fast, parallel, deterministic.
  every test in `test/` must pass with no model, no network, no timing luck.
  the count must be read off COMPLETE output — never commit on partial output.
- **Live-fires**: `node --test live/` or `node live/factory-live.mjs` — serial,
  real-model proofs. they need ollama serving the configured model and they
  take minutes. they are PROOFS, not laws: run them deliberately, one at a
  time, when proving the organism end-to-end. they do NOT belong in the
  parallel law suite — model timing is not a law.

## hazards learned the hard way

- **python heredocs corrupt content on this system** — use the edit/write
  tools or small `V:\tmp\patch-*.mjs` node patchers, never heredoc patching.
- **ESM only** — `require` does not exist. static imports, always.
- the daemon reads `~/.agent/config.toml` at startup, no env override —
  daemon-level tests can't inject mock models through config; kernel-level
  tests use mock ollama HTTP servers instead.
- never commit on a partial suite count. background the suite and wait for
  the final `ℹ tests / pass / fail` lines.

## the architecture's center of gravity

`docs/FACTORY.md` is the canonical map — read it before building anything.
the system is a factory of composable components, bare metal to C-level.
extraction pieces land as law-tested kernel machinery; the crystallization
economy (crystal.ts) is the heart — inference is the expensive path, owned
deterministic capability is the destination.
