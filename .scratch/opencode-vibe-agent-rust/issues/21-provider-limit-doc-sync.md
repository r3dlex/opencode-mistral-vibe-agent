# provider-limit-doc-sync: Record the published limit.input contract in ARCHITECTURE.md §3.7.

**Blocked by:** 22

**Status:** blocked — documentation must not codify the context-copy; ticket 22 owns the code correction first.

**Kind:** refactor

`limit.input` currently derives from the catalogue max_context_length figure in ARCHITECTURE.md §3.7. Context and the host default are not independent input measurements; unknown or ambiguous data must omit the field. Ticket 22 owns the code correction. This ticket owns only the ARCHITECTURE.md §3.7 correction after ticket 22. Ticket 23 tracks the SEAMS correction in spec/opencode-vibe-agent-rust--provider-input-seams-sync because G4 protects docs/SEAMS.md on ticket PRs.

## Acceptance criteria

- [ ] docs/ARCHITECTURE.md §3.7 uses the canonical wording from `spec.md` (section 'provider input source correction') without narrowing any source, omission, or prohibition case, while the output-cap behavior remains unchanged.
- [ ] Evidence names the G4 refusal on ticket 15's PR, this ticket's ARCHITECTURE-only documentation seam, ticket 23, and spec/opencode-vibe-agent-rust--provider-input-seams-sync for SEAMS, with exact-head SHA cross-links between both documentation evidence records; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.
