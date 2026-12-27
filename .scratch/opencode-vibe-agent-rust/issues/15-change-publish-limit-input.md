# publish-limit-input: Publish limit.input alongside limit.context in the model info.

**Blocked by:** migration freeze exit criteria plus André's explicit spec-flow lift (docs/SEAMS.md)

**Status:** blocked

**Kind:** behavior

src/plugin.ts `modelInfo` (~line 1723) publishes `limit: { context, output }` only. OpenCode V2 computes its compaction window as `min(limit.input, limit.context)` (research/auto-compaction-threshold-race.md, finding 2), so the published window is the context figure alone. Publishing `limit.input` alongside `limit.context` changes the provider/language-model seam contract (docs/SEAMS.md) and is forbidden until the migration freeze is lifted through the spec flow.

## Acceptance criteria

- [ ] Blocked until the migration freeze exit criteria are met and André explicitly lifts the freeze through the spec flow (docs/SEAMS.md).
- [ ] If approved: red/green evidence at the provider seam (test/plugin.test.ts and the stream/encoding tests) and exact-head review before merge.