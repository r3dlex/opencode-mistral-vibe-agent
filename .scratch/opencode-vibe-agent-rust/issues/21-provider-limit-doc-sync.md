# provider-limit-doc-sync: Record the published limit.input contract in ARCHITECTURE.md §3.7.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** refactor

Ticket 15 merged in PR #6 with the optional OpenCode model limit.input field derived from the same catalogue max_context_length figure as limit.context. Post-merge vehicle review caught an intake error in this ticket's initial slicing: docs/SEAMS.md is protected on ticket PRs, so this ticket cannot own that edit. The wave-2 spec-kind reconciliation PR owns and lands the SEAMS provider-row synchronization; this ticket owns only the docs/ARCHITECTURE.md §3.7 wording on its documentation ticket vehicle. No distinct input-limit source is invented and the compaction window remains unchanged.

## Acceptance criteria

- [ ] docs/ARCHITECTURE.md §3.7 records the optional limit.input field published alongside limit.context from the same max_context_length catalogue figure, while the output-cap behavior and OpenCode's min(input, context) window remain unchanged.
- [ ] Evidence names the G4 refusal on ticket 15's PR, the spec-kind SEAMS vehicle, and this ticket's ARCHITECTURE documentation seam; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.
