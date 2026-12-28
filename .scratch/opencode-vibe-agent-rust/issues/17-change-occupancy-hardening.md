# occupancy-hardening: Harden inputTokens occupancy reporting when the usage_update snapshot check fails.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

Per ARCH §3.6, `inputTokens` is context occupancy because OpenCode's meter and its automatic compaction use it that way. The snapshot-check failure does not drop `inputTokens` on every path: `finalCall` accepts an exact bracket only when prompt+output===used, and on failure `lastCallUsage` calls `lowerBound`, which reports input=max(0, context-output) when context and output are known, with cacheRead=min(cached delta, prompt) when a previous snapshot exists; no prompt is reported when context/used or output is unknown or no `usage_update` was reported at all (research/auto-compaction-threshold-race.md, finding 6). Existing tests cover exact-bracket preference, lower bounds, the zero clamp, counter resets, coalesced/missing snapshots and unknown output (test/sessions.test.ts:2652, 2821, 3092, 3168, 3189, 3211, 3237, 3247, 3306, 4527, 4578, 4592, 4604, 4621), but no bracket-failure test drives `lowerBound` with a non-zero cached delta, so the min(cached delta, prompt) travel/clamp is unpinned. ARCHITECTURE.md:463 also has wording drift: it says a counter reset means no prompt figure, while test/sessions.test.ts:2821-2840 proves a counter reset can still yield a lower bound; the no-figure case is the `used` reading reset to 0 by compaction (convert.ts:231-236, test/sessions.test.ts:3247-3261). That ARCH wording correction is remaining work; no production behavior change is currently justified. The remaining work is test and documentation coverage at the existing seam, with red/green evidence and exact-head review before merge; no provider/language-model contract change is proposed.

## Acceptance criteria

- [x] André explicitly lifted the freeze through docs/adr/0009-migration-freeze-lift.md; unmet exit criteria remain recorded as merge blockers for Rust-moved features.
- [ ] Red/green evidence at the existing stream conversion seam (ARCH §3.6) must cover the missing lower-bound non-zero cache-read branch and no-figure cases, with exact-head review before merge.