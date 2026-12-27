# threshold-race-notice: Surface the auto-compaction threshold race as a §3.11 notice instead of leaving it silent.

**Blocked by:** spec-flow approval (notices seam, ARCH §3.11)

**Status:** blocked

**Kind:** behavior

Read `parameters.auto_compact_threshold` from the same catalogue cache that src/model/limits.ts already reads (model_catalog_cache.json) and emit an ARCH §3.11 notice when Vibe's runtime threshold sits below OpenCode's ceiling for the published window and the configured buffer, so the lost compaction race is visible instead of silent (research/auto-compaction-threshold-race.md, findings 4-5 and recommendation 3). A notice is new behavior on the notices seam (ARCH §3.11), so it needs spec-flow approval before implementation under the active freeze.

## Acceptance criteria

- [ ] Blocked until the spec flow approves the notices-seam change; no implementation under the active migration freeze.
- [ ] If approved: the notice fires only when the threshold is established and below the ceiling, names both figures, and is covered by red/green tests at the notices seam (test/notices.test.ts).