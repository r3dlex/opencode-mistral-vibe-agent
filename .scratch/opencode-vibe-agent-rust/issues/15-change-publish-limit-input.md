# publish-limit-input: Publish limit.input alongside limit.context in the model info.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

src/plugin.ts `modelInfo` (~line 1723) publishes `limit: { context, output }` only. OpenCode V2 computes its compaction window as `min(limit.input, limit.context)` (research/auto-compaction-threshold-race.md, finding 2), so the published window is the context figure alone. Publishing `limit.input` alongside `limit.context` changes the provider/language-model seam contract (docs/SEAMS.md) and was forbidden before docs/adr/0009-migration-freeze-lift.md lifted the freeze; implementation now requires red/green evidence and exact-head review before merge.

## Acceptance criteria

- [x] André explicitly lifted the freeze through docs/adr/0009-migration-freeze-lift.md; unmet exit criteria remain recorded as merge blockers for Rust-moved features.
- [ ] Red/green evidence at the provider seam (test/plugin.test.ts and the stream/encoding tests) and exact-head review before merge.