# occupancy-hardening: Harden inputTokens occupancy reporting when the usage_update snapshot check fails.

**Blocked by:** none

**Status:** blocked — the stated snapshot-failure premise is stale: current code already falls back to lowerBound when possible and reports unknown otherwise. A new concrete red reproduction is required before behavior changes.

**Kind:** behavior

Per ARCH §3.6, `inputTokens` is context occupancy because OpenCode's meter and its automatic compaction use it that way. In src/model/convert.ts it is currently dropped when the usage_update snapshot check fails — a coalesced or missing snapshot leaves the split unknown — which weakens OpenCode's measured compaction anchor (research/auto-compaction-threshold-race.md, finding 6). Hardening the reporting changes the provider/language-model seam contract and was forbidden before docs/adr/0009-migration-freeze-lift.md lifted the freeze; implementation now requires red/green evidence and exact-head review before merge.

## Acceptance criteria

- [x] André explicitly lifted the freeze through docs/adr/0009-migration-freeze-lift.md; unmet exit criteria remain recorded as merge blockers for Rust-moved features.
- [ ] Red/green evidence at the existing stream conversion seam (ARCH §3.6) and exact-head review before merge.

### Spec-flow re-scope (2026-12-28)

The ticket's premise is not present at the current head: src/model/convert.ts already uses a lower bound when the coalesced evidence permits it and reports no measurement otherwise, matching docs/ARCHITECTURE.md §3.6 and the existing sessions tests. No production change is authorized from the stale premise. A future attempt must first supply a concrete red reproduction at the stream-conversion seam showing a valid lower bound being dropped or an unsupported occupancy value being invented. Cumulative counters, reply deltas, and usage_update.size must not be repurposed as context occupancy.