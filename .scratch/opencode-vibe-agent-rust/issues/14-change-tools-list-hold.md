# tools-list-hold: Answer tools/list immediately from a precomputed per-session list instead of the 2 s hold.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

src/bridge.mjs holds `tools/list` for HOLD_MS = 2000 (line 85; held-list handling at lines 79-116, the expire timer armed at line 244) so a slow plugin list can still arrive; an expired hold answers with a JSON-RPC error naming the wait, never an empty list (ARCH §4.6, line 840). Answering immediately from a precomputed per-session list instead of the hold may change the load-bearing timing contract recorded in ARCH §4.6 (the list is fixed when the Vibe session opens, because Vibe never re-lists). Implementation may proceed under docs/adr/0009-migration-freeze-lift.md with red/green evidence at the existing seams and exact-head review before merge (docs/SEAMS.md seam change rules; research/perf-bottleneck-survey.md, candidate #2).

## Acceptance criteria

- [x] Spec-flow permission to proceed is recorded in docs/adr/0009-migration-freeze-lift.md; red/green evidence and exact-head review remain required before merge.
- [ ] Red/green evidence at the existing bridge seams (test/bridge-node.test.ts, test/host-tools.test.ts, test/idle.test.ts) and exact-head review before merge.