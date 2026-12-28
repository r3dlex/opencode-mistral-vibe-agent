# threshold-race-notice: Surface the auto-compaction threshold race as a §3.11 notice instead of leaving it silent.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

Read `parameters.auto_compact_threshold` from the same catalogue cache that src/model/limits.ts already reads (model_catalog_cache.json) and emit an ARCH §3.11 notice when Vibe's runtime threshold sits below OpenCode's ceiling for the published window and the configured buffer, so the lost compaction race is visible instead of silent (research/auto-compaction-threshold-race.md, findings 4-5 and recommendation 3). A notice is new behavior on the notices seam (ARCH §3.11); spec-flow permission is recorded in docs/adr/0009-migration-freeze-lift.md, with red/green tests and exact-head review required before merge.

## Acceptance criteria

- [x] Spec-flow permission to proceed is recorded in docs/adr/0009-migration-freeze-lift.md; the notices-seam change still requires red/green tests and exact-head review.
- [ ] The notice fires only when the threshold is established and below the ceiling, names both figures, and is covered by red/green tests at the notices seam (test/notices.test.ts).