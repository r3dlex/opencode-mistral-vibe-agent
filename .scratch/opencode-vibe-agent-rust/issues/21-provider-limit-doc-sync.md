# provider-limit-doc-sync: Record the published limit.input contract in ARCHITECTURE.md §3.7.

**Blocked by:** none

**Status:** resolved

**Kind:** refactor

Before PR #23, ARCHITECTURE.md §3.7 derived `limit.input` from the catalogue max_context_length figure. PR #22 removed the unsupported code field, PR #23 corrected only ARCHITECTURE.md §3.7, and PR #24 landed the SEAMS correction tracked by ticket 23 in spec/opencode-vibe-agent-rust--provider-input-seams-sync because G4 protects docs/SEAMS.md on ticket PRs. Context and the host default are not independent input measurements; unknown or ambiguous data omits the field.

## Acceptance criteria

- [x] docs/ARCHITECTURE.md §3.7 uses the canonical wording from `spec.md` (section 'provider input source correction') without narrowing any source, omission, or prohibition case, while the output-cap behavior remains unchanged.
- [x] Evidence names the G4 refusal on ticket 15's PR, this ticket's ARCHITECTURE-only documentation seam, ticket 23, and spec/opencode-vibe-agent-rust--provider-input-seams-sync for SEAMS, with exact-head SHA cross-links between both documentation evidence records; the prose-only change carries no red step, bun run check and bun run architecture:check are green, and no gate is skipped or suppressed.

## History (superseded resolution)

PR #11 previously merged this ticket with Status resolved and checked criteria that recorded limit.input as derived from the same max_context_length catalogue figure as limit.context. Post-merge review classified that published contract as an intake error (see the spec.md section on the provider input source correction): context and the host default are not independent input measurements, and the canonical contract omits the field unless the OpenCode models.dev mirror states a usable positive integer for the exact model id or a single unambiguous claim alias. This ticket is therefore re-opened as Blocked by 22 with Status blocked, owning only the ARCHITECTURE.md §3.7 correction after ticket 22. The earlier merge record is preserved below as history, not as the governing state.

## Merge evidence

- PR #11 merged as e86624f27a47830c98b24153e22329d0ca1b219f at 2026-12-28T12:24:39Z; the claim was released only after verifying that merge.
- Exact head d5fbbae020556eecf2049728f60f293f491495dc changed five lines in docs/ARCHITECTURE.md §3.7 only. Pre-commit passed, bun run check passed with 1231 pass / 28 skip / 0 fail across 1259 tests, and staged Archgate passed.
- Focused Standards and Spec exact-head reviews completed with no findings. CI run 52294106629 passed Ubuntu and Windows. G4/G8 and merge-ready refusals are recorded in the PR body; this spec-flow reconciliation records completion here.

## Current landing evidence

- PR #23 merged as 8f7c21e7d8218482c103a36f86765dd734ed512c at 2026-12-28T20:13:20Z from exact head 67374b553d2f3ad84a0bd408142f15d6b5abe4fa, after local `superman gate pre-commit`, `bun run architecture:check`, and `bun run check` passed (1242 pass / 28 skip / 0 fail), hosted run 52375192707 passed Ubuntu and Windows, and Standards/Spec reviews ses_d41bd48aeffeF6h3SPYMbokdSI and ses_d41bd45f2ffeIAM18qvLwhgCW9 passed. Immediately after the merge, `git diff --exit-code 67374b553d2f3ad84a0bd408142f15d6b5abe4fa 8f7c21e7d8218482c103a36f86765dd734ed512c` was empty.
- AC1 and AC2 are satisfied by the canonical ARCHITECTURE.md §3.7 wording and the PR #23 body evidence naming the G4 refusal on ticket 15 PR #6, this ARCHITECTURE-only seam, ticket 23 and spec/opencode-vibe-agent-rust--provider-input-seams-sync through PR #24 at exact head a83c6d1971f8b621d2468fadc6057d7ec2a2a6e1, and ticket 22 code head 0b45a9d4bde18ca3bca7ed2b92c73d14e94f8d77. PR #24 merged as f8a5f5e75b0082f320bb94cccf1ac5e36494fafc, completing the reciprocal evidence link. The merge-ready refusal is recorded in the PR body and effort spec; no gate was waived. The open-PR claim closed on merge; the explicit release attempt hit the documented ExFAT ENOTSUP lock failure, and no local ticket-21 claim file remains.
