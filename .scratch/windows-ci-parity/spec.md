# spec/windows-ci-parity: Windows hosted CI leg and bun:ffi parity

## Status

Active. Created per André's 2026-12-30 22:23/22:24 IST rulings (verbatim): "I would drop the windows run for now. Write a new spec for that, if necessary." / "Only keep the Linux AMD64 Linux ARM64 as the two needed runs" / "Move Windows (and bun:ffi parity, ticket 24) into a separate new spec with its own spec PR. Record André's words in the PRs." His answer card chose the structure "New slug spec, ticket 24 file stays put".

## Scope

This spec will own the requirements being moved out of the opencode-vibe-agent-rust effort's critical path by the ticket 07 CI-legs spec PR (branch spec/opencode-vibe-agent-rust--t07-ci-legs, currently held locally pending workflow-scope push authorization):

1. Windows hosted CI leg. The Windows leg requirement previously lived in docs/SEAMS.md criterion 4, the docs/agents/review-identity.md merge-authorization paragraph, and ticket 07 AC1; those will name exactly Linux AMD64 and Linux ARM64 once that PR lands; until it lands, the Windows leg requirement remains in force there and is preserved here. The Windows leg requirement is preserved here, not deleted: re-adding a Windows leg to any effort's required matrix happens through this spec. Note: publish-npm.yml (manual-dispatch publishing) still carries an os matrix entry windows-latest — unchanged, flagged in the CI-legs PR body.
2. bun:ffi parity. André's directive associates bun:ffi parity with ticket 24. The baseline requirement exists at .scratch/opencode-vibe-agent-rust/spec.md line 19 ("Full Windows/bun:ffi parity is required."); its detailed acceptance criteria are pending André's confirmation — recorded here rather than invented.
3. Ticket 24 (windows-log-flush-margin) stays at .scratch/opencode-vibe-agent-rust/issues/24-bugfix-windows-log-flush-margin.md per André's chosen structure; its open acceptance criterion (the buffered-flush burst test at test/log.test.ts:445 passing deterministically on the Windows hosted runner across repeated runs) is tracked there and is Windows-leg work governed by this spec's matrix decisions.

## Rules

- No gate is weakened anywhere; recorded refusals stay recorded, not waived.
- Hosted Windows minutes are scarce: repeated Windows hosted runs (ticket 24's open criterion) are scheduled deliberately, not sprayed.
- Changes to this spec ride spec/windows-ci-parity branches per WORKFLOW.md.
