# provider-limit-doc-sync: Record the published limit.input contract in ARCHITECTURE.md §3.7.

**Blocked by:** 22

**Status:** blocked — documentation must not codify the context-copy; ticket 22 owns the code correction first.

**Kind:** refactor

Ticket 15 merged in PR #6 with limit.input copied from the catalogue max_context_length figure, and PR #11 later recorded that wording in ARCHITECTURE.md §3.7. Post-merge source review found that the field was not independently sourced and that unknown values must be omitted rather than copied or inferred. This ticket is reopened for the ARCHITECTURE.md §3.7 correction only after ticket 22 lands the code correction. The SEAMS provider-row correction belongs to a separate spec-kind documentation vehicle after ticket 22; the earlier vehicle history remains recorded but does not make the context-copy an approved contract.

## Acceptance criteria

- [ ] docs/ARCHITECTURE.md §3.7 uses the canonical wording from `spec.md` (section 'provider input source correction') without narrowing any source, omission, or prohibition case, while the output-cap behavior remains unchanged.
- [ ] Evidence names the G4 refusal on ticket 15's PR, this ticket's ARCHITECTURE-only documentation seam, and the separate post-ticket-22 spec-kind SEAMS vehicle, with exact-head SHA cross-links between both documentation evidence records; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.
