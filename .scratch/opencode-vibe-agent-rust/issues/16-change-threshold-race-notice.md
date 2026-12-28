# threshold-race-notice: Surface the auto-compaction threshold race as a §3.11 notice instead of leaving it silent.

**Blocked by:** spec/opencode-vibe-agent-rust--compaction-buffer-seam

**Status:** blocked — the §3.11 notice needs OpenCode's configured compaction.buffer at a server-side seam no existing frozen contract exposes; see questions/01-compaction-buffer-seam.md

**Kind:** behavior

Read `parameters.auto_compact_threshold` from the same catalogue cache that src/model/limits.ts already reads (model_catalog_cache.json) and emit an ARCH §3.11 notice when Vibe's runtime threshold sits below OpenCode's ceiling for the published window and the configured buffer, so the lost compaction race is visible instead of silent (research/auto-compaction-threshold-race.md, findings 4-5 and recommendation 3). A notice is new behavior on the notices seam (ARCH §3.11); spec-flow permission is recorded in docs/adr/0009-migration-freeze-lift.md, with red/green tests and exact-head review required before merge.

## Acceptance criteria

- [x] Spec-flow permission to proceed is recorded in docs/adr/0009-migration-freeze-lift.md; the notices-seam change still requires red/green tests and exact-head review.
- [ ] The notice fires only when the threshold is established and below the ceiling, names both figures, and is covered by red/green tests at the notices seam (test/notices.test.ts).

## Work log (2026-12-28)

Spec-flow blocker record only: no source or test file changed on this branch.
The helper and tests staged in the separate pr16 worktree (src/model/limits.ts, src/notices.ts,
test/limits.test.ts, test/notices.test.ts, test/catalog.test.ts) are faithful to this ticket but
unwired — zero runtime callers — so the notice does not fire and they must not land as this ticket's
resolution. The preserved patch is kept outside this branch at
/private/var/folders/pn/wg77yf4503nb03q5f92gt0xm0000gp/T/opencode/ticket16-unwired.patch (284 lines,
5 files). Runtime wiring waits for the Answer in questions/01-compaction-buffer-seam.md. The
acceptance criteria above are unchanged, the ticket is not resolved, and the claim is not released.
