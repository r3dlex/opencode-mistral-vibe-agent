# provider-limit-doc-sync: Record the published limit.input provider contract.

**Blocked by:** 15

**Status:** blocked — ticket 15 must merge first

**Kind:** refactor

Ticket 15 adds the optional OpenCode model limit.input field from the same catalogue max_context_length figure as limit.context. G4 refused the docs/SEAMS.md contract edit on the ticket PR, and docs/ARCHITECTURE.md §3.7 also needs the explicit published-field wording. This documentation-only follow-up preserves the G4 vehicle boundary; it does not invent a distinct input-limit source or change the compaction window.

## Acceptance criteria

- [ ] docs/SEAMS.md records limit.context, limit.input and limit.output in the provider/language-model contract, including that input and context derive from the same max_context_length figure and leave OpenCode's min(input, context) window unchanged.
- [ ] docs/ARCHITECTURE.md §3.7 records the optional limit.input field published alongside limit.context from that same catalogue figure, while the output-cap behavior remains unchanged.
- [ ] Evidence names the G4 refusal on ticket 15's PR and this ticket's documentation seam; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.
