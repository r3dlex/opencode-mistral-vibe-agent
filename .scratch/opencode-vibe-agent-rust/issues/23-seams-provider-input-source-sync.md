# seams-provider-input-source-sync: Track the spec-kind SEAMS correction for limit.input.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** refactor

docs/SEAMS.md records limit.input from the same max_context_length figure as limit.context. Context is not an independent input measurement. G4 protects docs/SEAMS.md on ticket PRs, so this ticket tracks the correction and assigns the edit to spec/opencode-vibe-agent-rust--provider-input-seams-sync after ticket 22; no ticket PR carries the SEAMS edit.

## Acceptance criteria

- [ ] spec/opencode-vibe-agent-rust--provider-input-seams-sync updates the docs/SEAMS.md provider row with the canonical wording from `spec.md` (section 'provider input source correction') without narrowing any source, omission, or prohibition case, while the output-cap behavior remains unchanged.
- [ ] Evidence names this tracking ticket, the G4 protected-path rule, the exact spec-kind head SHA, and cross-links to ticket 21's ARCHITECTURE evidence and ticket 22's code head; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.
