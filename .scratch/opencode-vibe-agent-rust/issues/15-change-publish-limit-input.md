# publish-limit-input: Publish limit.input alongside limit.context in the model info.

**Blocked by:** none

**Status:** resolved

**Kind:** behavior

Before ticket 15, src/plugin.ts `modelInfo` published `limit: { context, output }` only. OpenCode V2 computes its compaction window as `min(limit.input, limit.context)` (research/auto-compaction-threshold-race.md, finding 2). PR #6 added `limit.input` from the same catalogue max_context_length figure as `limit.context`, preserving that window while changing the provider/language-model seam contract (docs/SEAMS.md). The change required red/green evidence and exact-head review before merge under docs/adr/0009-migration-freeze-lift.md; both completed in PR #6.

## Acceptance criteria

- [x] André explicitly lifted the freeze through docs/adr/0009-migration-freeze-lift.md; unmet exit criteria remain recorded as merge blockers for Rust-moved features.
- [x] Red/green evidence for the corrected explicit-source contract at the provider seam and exact-head review before resolution.

## Merge evidence

- PR #6 merged as c821ef002b99ff285d5730a7b0868cf50d155af3 at 2026-12-28T12:07:37Z after PR #8 tracked the follow-up. The claim was released only after verifying that merge.
- Red-before: test/plugin.test.ts 97 pass / 1 fail because limit.input was undefined. Green-after: 98 pass / 0 fail; test/limits.test.ts and test/encoding.test.ts 28 pass / 0 fail. Rebased full gate: 1231 pass / 28 skip / 0 fail across 1259 tests, pre-commit ok, strict Archgate pass, and no net new lint warnings.
- Fresh Standards and Spec exact-head reviews completed with no hard findings. CI run 52290001529 passed Ubuntu and Windows. G4/G8 refusals and merge-ready refusals are recorded in the PR body rather than bypassed.
- The SEAMS provider row is synchronized in this spec-kind reconciliation PR because G4 protects that path on ticket PRs. ARCHITECTURE.md §3.7 remains assigned to ticket 21 on its documentation ticket vehicle.

## Source correction (2026-12-28)

`model.context` and the host default are not independent input measurements; unknown or ambiguous data must omit `limit.input` rather than copy or infer it. The SEAMS synchronization recorded above carries that context-copy source; ticket 23 tracks its correction in spec/opencode-vibe-agent-rust--provider-input-seams-sync after ticket 22. Ticket 22 owns removal or a replacement satisfying the canonical fail-closed contract in `spec.md` (section 'provider input source correction'), with new red/green evidence and no `CATALOG_VERSION` change.

## Correction resolution evidence

- PR #22 merged as 2374036fe0c5af04c6dc8db43f7c793d25f9e31e at 2026-12-28T19:23:42Z from exact head 0b45a9d4bde18ca3bca7ed2b92c73d14e94f8d77. Its provider-seam red/green matrix (97 pass / 9 fail before, 106 pass / 0 fail after), full pinned gate, hosted CI run 52366642481, and exact-head Standards review ses_d41f2dae7ffefaqi4RMwD37bTJ and Spec review ses_d41f2d69cffeP6Yk3AJM8G8yUL satisfy AC2 for the corrected fail-closed contract through removal. This resolution does not revive `limit.input`; tickets 21 and 23 own the remaining documentation corrections.
