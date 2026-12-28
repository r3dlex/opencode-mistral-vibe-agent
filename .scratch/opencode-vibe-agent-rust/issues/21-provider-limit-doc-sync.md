# provider-limit-doc-sync: Record the published limit.input contract in ARCHITECTURE.md §3.7.

**Blocked by:** 22

**Status:** blocked — documentation must not codify the context-copy; ticket 22 owns the code correction first.

**Kind:** refactor

Ticket 15 merged in PR #6 with limit.input copied from the catalogue max_context_length figure, and PR #11 later recorded that wording in ARCHITECTURE.md §3.7. Post-merge source review found that the field was not independently sourced and that unknown values must be omitted rather than copied or inferred. This ticket is reopened to correct both the SEAMS and ARCHITECTURE wording after ticket 22 lands the code correction; the earlier vehicle history remains recorded but does not make the context-copy an approved contract.

## Acceptance criteria

- [ ] docs/ARCHITECTURE.md §3.7 and docs/SEAMS.md record that limit.input is omitted unless an explicit models.dev input value exists, with no context copy or context-output inference, while the output-cap behavior remains unchanged.
- [ ] Evidence names the G4 refusal on ticket 15's PR, the spec-kind SEAMS vehicle, and this ticket's ARCHITECTURE documentation seam; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.
