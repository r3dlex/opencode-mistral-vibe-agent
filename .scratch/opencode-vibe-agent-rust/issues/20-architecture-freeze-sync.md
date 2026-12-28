# architecture-freeze-sync: Synchronize ARCHITECTURE.md with the recorded freeze lift.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** refactor

G4 refuses docs/ARCHITECTURE.md on spec-kind PRs, so the review-required synchronization cannot ride spec/opencode-vibe-agent-rust--landing. This ticket carries that documentation-only follow-up without weakening G4.

## Acceptance criteria

- [ ] docs/ARCHITECTURE.md §7 records the lift in docs/adr/0009-migration-freeze-lift.md and keeps docs/SEAMS.md as the canonical identity and existing-seam registry; §3.1, §3.7 and §6 describe the remaining conditional-write/lock work as spec-flow contract decisions rather than work outside an active freeze.
- [ ] Evidence names the G4 refusal on the spec branch and this ticket's documentation seam; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.
