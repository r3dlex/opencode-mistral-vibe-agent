# occupancy-hardening: Harden inputTokens occupancy reporting when the usage_update snapshot check fails.

**Blocked by:** none

**Status:** blocked — the original snapshot-failure premise is not reproduced, and ARCH §3.6 counter-reset wording conflicts with test/sessions.test.ts:2821-2838. A concrete red reproduction and contract reconciliation are required before behavior changes.

**Kind:** behavior

Historical premise (superseded 2026-12-28): Per ARCH §3.6, `inputTokens` is context occupancy because OpenCode's meter and its automatic compaction use it that way. In src/model/convert.ts it is currently dropped when the usage_update snapshot check fails — a coalesced or missing snapshot leaves the split unknown — which weakens OpenCode's measured compaction anchor (research/auto-compaction-threshold-race.md, finding 6). Hardening the reporting changes the provider/language-model seam contract and was forbidden before docs/adr/0009-migration-freeze-lift.md lifted the freeze; implementation now requires red/green evidence and exact-head review before merge.

## Acceptance criteria

- [x] André explicitly lifted the freeze through docs/adr/0009-migration-freeze-lift.md; unmet exit criteria remain recorded as merge blockers for Rust-moved features.
- [ ] Red/green evidence at the existing stream conversion seam (ARCH §3.6) and exact-head review before merge.

### Spec-flow re-scope (2026-12-28)

The current code has lower-bound and unknown paths, but the contract is not confirmed: docs/ARCHITECTURE.md §3.6 says a counter reset reports no prompt figure, while test/sessions.test.ts:2821-2838 expects `inputTokens.total == 40` after a reset. No production change is authorized from the unreproduced premise or that unresolved conflict. A future attempt must first supply a concrete red reproduction at the stream-conversion seam and reconcile the reset semantics, showing a valid lower bound being dropped or an unsupported occupancy value being invented. Cumulative counters, reply deltas, and usage_update.size must not be repurposed as context occupancy.