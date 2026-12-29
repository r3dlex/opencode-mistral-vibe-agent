# tools-list-hold: Answer tools/list immediately from a precomputed per-session list instead of the 2 s hold.

**Blocked by:** none

**Status:** resolved

**Kind:** behavior

src/bridge.mjs holds `tools/list` for HOLD_MS = 2000 (line 85; held-list handling at lines 79-116, the expire timer armed at line 244) so a slow plugin list can still arrive; an expired hold answers with a JSON-RPC error naming the wait, never an empty list (ARCH §4.6, line 840). Answering immediately from a precomputed per-session list instead of the hold may change the load-bearing timing contract recorded in ARCH §4.6 (the list is fixed when the Vibe session opens, because Vibe never re-lists). Implementation may proceed under docs/adr/0009-migration-freeze-lift.md with red/green evidence at the existing seams and exact-head review before merge (docs/SEAMS.md seam change rules; research/perf-bottleneck-survey.md, candidate #2).

## Acceptance criteria

- [x] Spec-flow permission to proceed is recorded in docs/adr/0009-migration-freeze-lift.md; red/green evidence and exact-head review remain required before merge.
- [x] Red/green evidence at the existing bridge seams (test/bridge-node.test.ts, test/host-tools.test.ts, test/idle.test.ts) and exact-head review before merge.

## Comments — 2026-12-29

Merged via PR #30 (ticket-14 runtime, merge 82bc81d335ae096b795ca46b0dbc9df590cc280b at 2026-12-28T23:38:42Z from exact head 190d4baebfc38a378ca0b2c6a49dceb1e30de42f) and PR #32 (protected-docs follow-up, merge 929dafbdf973d63b22d2a5ef6e5511535c5ecdae at 2026-12-29T00:10:00Z from exact head 5bdbd3fe6d5e18a77992d7da4cd0c5dc07754eaf). Both merges are verified on origin/main and via the forge with green hosted CI (runs 52408284577 and 52413043280) and clean exact-head Standards/Spec reviews (PR #30: ses_d410b8f15ffechEkv5b1rJhRWg and ses_d410b7a71ffemSi6OXJEw3PdiD; PR #32: ses_d410b6386ffe6k7Ho2Ukv9jqxB and ses_d410b4cf2ffeiEQSCq5CbUWyIE). Claim 14 was released after both ticket-14 PRs merged. Both acceptance criteria are met: AC1 spec-flow permission was already recorded in docs/adr/0009-migration-freeze-lift.md, and AC2 red/green evidence at the bridge seams (test/bridge-node.test.ts, test/host-tools.test.ts, test/idle.test.ts — all three touched by PR #30 with red/green at real seams recorded in its body) plus exact-head review before merge is evidenced by the clean reviews at head 190d4ba. Status set to resolved.
