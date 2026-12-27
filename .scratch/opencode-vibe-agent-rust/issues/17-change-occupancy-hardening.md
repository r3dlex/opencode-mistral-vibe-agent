# occupancy-hardening: Harden inputTokens occupancy reporting when the usage_update snapshot check fails.

**Blocked by:** migration freeze exit criteria plus André's explicit spec-flow lift

**Status:** blocked

**Kind:** behavior

Per ARCH §3.6, `inputTokens` is context occupancy because OpenCode's meter and its automatic compaction use it that way. In src/model/convert.ts it is currently dropped when the usage_update snapshot check fails — a coalesced or missing snapshot leaves the split unknown — which weakens OpenCode's measured compaction anchor (research/auto-compaction-threshold-race.md, finding 6). Hardening the reporting changes the provider/language-model seam contract and is forbidden until the freeze is lifted through the spec flow.

## Acceptance criteria

- [ ] Blocked until the migration freeze exit criteria are met and André explicitly lifts the freeze through the spec flow (docs/SEAMS.md).
- [ ] If approved: red/green evidence at the existing stream conversion seam (ARCH §3.6) and exact-head review before merge.