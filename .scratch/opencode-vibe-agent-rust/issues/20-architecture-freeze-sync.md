# architecture-freeze-sync: Synchronize ARCHITECTURE.md with the recorded freeze lift.

**Blocked by:** none

**Status:** resolved

**Kind:** refactor

G4 refuses docs/ARCHITECTURE.md on spec-kind PRs, so the review-required synchronization cannot ride spec/opencode-vibe-agent-rust--landing. This ticket carries that documentation-only follow-up without weakening G4.

## Acceptance criteria

- [x] docs/ARCHITECTURE.md §7 records the lift in docs/adr/0009-migration-freeze-lift.md and keeps docs/SEAMS.md as the canonical identity and existing-seam registry; §3.1, §3.7 and §6 describe the remaining conditional-write/lock work as spec-flow contract decisions rather than work outside an active freeze.
- [x] Evidence names the G4 refusal on the spec branch and this ticket's documentation seam; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.

## Merge evidence

- PR #5 merged as 8e77768ba84f72019febc4bc5f61efcac58957bd at 2026-12-28T11:52:20Z; the claim was released after verifying the merge.
- The exact head e759dd872e82bb1b79aa3128667c89cad9ef9703 changed four prose lines in docs/ARCHITECTURE.md only. Pre-commit passed, bun run check passed with 1230 pass / 28 skip / 0 fail, and staged/full Archgate checks passed.
- Fresh Standards and Spec reviews completed with no hard findings; CI run 52287169608 passed Ubuntu and Windows. G8 refused the ticket-file evidence edit on the ticket vehicle, so the PR body carried the evidence and this spec-flow reconciliation records completion here.
