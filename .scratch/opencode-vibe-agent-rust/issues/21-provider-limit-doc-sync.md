# provider-limit-doc-sync: Record the published limit.input contract in ARCHITECTURE.md §3.7.

**Blocked by:** none

**Status:** resolved

**Kind:** refactor

Ticket 15 merged in PR #6 with the optional OpenCode model limit.input field derived from the same catalogue max_context_length figure as limit.context. Post-merge vehicle review caught an intake error in this ticket's initial slicing: docs/SEAMS.md is protected on ticket PRs, so this ticket cannot own that edit. The wave-2 spec-kind reconciliation PR owns and lands the SEAMS provider-row synchronization; this ticket owns only the docs/ARCHITECTURE.md §3.7 wording on its documentation ticket vehicle. No distinct input-limit source is invented and the compaction window remains unchanged.

## Acceptance criteria

- [x] docs/ARCHITECTURE.md §3.7 records the optional limit.input field published alongside limit.context from the same max_context_length catalogue figure, while the output-cap behavior and OpenCode's min(input, context) window remain unchanged.
- [x] Evidence names the G4 refusal on ticket 15's PR, the spec-kind SEAMS vehicle, and this ticket's ARCHITECTURE documentation seam; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.

## Merge evidence

- PR #11 merged as e86624f27a47830c98b24153e22329d0ca1b219f at 2026-12-28T12:24:39Z; the claim was released only after verifying that merge.
- Exact head d5fbbae020556eecf2049728f60f293f491495dc changed five lines in docs/ARCHITECTURE.md §3.7 only. Pre-commit passed, bun run check passed with 1231 pass / 28 skip / 0 fail across 1259 tests, and staged Archgate passed.
- Focused Standards and Spec exact-head reviews completed with no findings. CI run 52294106629 passed Ubuntu and Windows. G4/G8 and merge-ready refusals are recorded in the PR body; this spec-flow reconciliation records completion here.
