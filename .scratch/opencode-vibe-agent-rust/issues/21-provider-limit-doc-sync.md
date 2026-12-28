# provider-limit-doc-sync: Record the published limit.input contract in ARCHITECTURE.md §3.7.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** refactor

`limit.input` currently derives from the catalogue max_context_length figure in ARCHITECTURE.md §3.7. Context and the host default are not independent input measurements; unknown or ambiguous data must omit the field. Ticket 22 owns the code correction. This ticket owns only the ARCHITECTURE.md §3.7 correction after ticket 22. Ticket 23 tracks the SEAMS correction in spec/opencode-vibe-agent-rust--provider-input-seams-sync because G4 protects docs/SEAMS.md on ticket PRs.

## Acceptance criteria

- [ ] docs/ARCHITECTURE.md §3.7 uses the canonical wording from `spec.md` (section 'provider input source correction') without narrowing any source, omission, or prohibition case, while the output-cap behavior remains unchanged.
- [ ] Evidence names the G4 refusal on ticket 15's PR, this ticket's ARCHITECTURE-only documentation seam, ticket 23, and spec/opencode-vibe-agent-rust--provider-input-seams-sync for SEAMS, with exact-head SHA cross-links between both documentation evidence records; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.

## History (superseded resolution)

PR #11 previously merged this ticket with Status resolved and checked criteria that recorded limit.input as derived from the same max_context_length catalogue figure as limit.context. Post-merge review classified that published contract as an intake error (see the spec.md section on the provider input source correction): context and the host default are not independent input measurements, and the canonical contract omits the field unless the OpenCode models.dev mirror states a usable positive integer for the exact model id or a single unambiguous claim alias. This ticket is therefore re-opened as Blocked by 22 with Status blocked, owning only the ARCHITECTURE.md §3.7 correction after ticket 22. The earlier merge record is preserved below as history, not as the governing state.

## Merge evidence

- PR #11 merged as e86624f27a47830c98b24153e22329d0ca1b219f at 2026-12-28T12:24:39Z; the claim was released only after verifying that merge.
- Exact head d5fbbae020556eecf2049728f60f293f491495dc changed five lines in docs/ARCHITECTURE.md §3.7 only. Pre-commit passed, bun run check passed with 1231 pass / 28 skip / 0 fail across 1259 tests, and staged Archgate passed.
- Focused Standards and Spec exact-head reviews completed with no findings. CI run 52294106629 passed Ubuntu and Windows. G4/G8 and merge-ready refusals are recorded in the PR body; this spec-flow reconciliation records completion here.
