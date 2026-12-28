# seams-provider-input-source-sync: Track the spec-kind SEAMS correction for limit.input.

**Blocked by:** none

**Status:** resolved

**Kind:** refactor

Before PR #24, docs/SEAMS.md recorded limit.input from the same max_context_length figure as limit.context. PR #24 corrected that row in spec/opencode-vibe-agent-rust--provider-input-seams-sync after PR #23 landed the ARCHITECTURE correction. Context is not an independent input measurement. G4 protects docs/SEAMS.md on ticket PRs, so no ticket PR carries the SEAMS edit.

## Acceptance criteria

- [x] spec/opencode-vibe-agent-rust--provider-input-seams-sync updates the docs/SEAMS.md provider row with the canonical wording from `spec.md` (section 'provider input source correction') without narrowing any source, omission, or prohibition case, while the output-cap behavior remains unchanged.
- [x] Evidence names this tracking ticket, the G4 protected-path rule, the exact spec-kind head SHA, and cross-links to ticket 21's ARCHITECTURE evidence and ticket 22's code head; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.

## Merge evidence

- PR #24 merged as f8a5f5e75b0082f320bb94cccf1ac5e36494fafc at 2026-12-28T20:15:00Z from exact head a83c6d1971f8b621d2468fadc6057d7ec2a2a6e1, after local `superman gate pre-commit`, `bun run architecture:check`, and `bun run check` passed (1242 pass / 28 skip / 0 fail), hosted run 52375202076 passed Ubuntu and Windows, and Standards/Spec reviews ses_d41bd0d33ffeqhaW7b4bp1hz6j and ses_d41bd09eeffeJOH0GId4SKNFhQ passed. Main tree 8c5fd13e637c43b2f3713343769ade1cd9a6fb55 matched the precomputed combined tree; against the reviewed head, only ticket 21’s ARCHITECTURE.md edit differs.
- AC1 and AC2 are satisfied by the canonical SEAMS row and the PR #24 body evidence naming this ticket, G4, exact spec-kind head a83c6d1971f8b621d2468fadc6057d7ec2a2a6e1, ticket 21 ARCHITECTURE evidence at 67374b553d2f3ad84a0bd408142f15d6b5abe4fa, and ticket 22 code head 0b45a9d4bde18ca3bca7ed2b92c73d14e94f8d77. PR #23 merged as 8f7c21e7d8218482c103a36f86765dd734ed512c and reciprocates the link. The initial merge-ready condition-6 wait cleared on rerun; the remaining refusal is recorded in the PR body and effort spec, and no gate was waived. The open-PR claim closed on merge; the explicit release attempt hit the documented ExFAT ENOTSUP lock failure, and no local ticket-23 claim file remains.
