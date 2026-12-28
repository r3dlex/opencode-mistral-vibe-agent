---
Status: accepted
---

# Lift the migration freeze on the operator's explicit directive

## Context
ADR 0005 froze implementation movement until identity, seams and security were proven, reserving the lift to André acting explicitly through the spec flow (docs/SEAMS.md exit criterion 5: an agent, a green compile or a passing focused test cannot lift it locally). The initial identity-wave code slices for tickets 01-05, 08 and 18 are present with local gate evidence, while their acceptance status is reconciled below; the seams are registered in docs/SEAMS.md, and on 2026-12-27 André directed full implementation in session and, asked directly whether his directive lifts the freeze, confirmed the lift through a structured approval.

## Decision
The migration freeze is lifted effective 2026-12-27 by André's explicit directive, recorded here and in .scratch/opencode-vibe-agent-rust/spec.md per exit criterion 5. Rust implementation movement, production sidecars, contract changes (tickets 14-17) and module deletion may proceed only behind the contracts frozen in docs/SEAMS.md, with red-before/green-after evidence at the existing public seams and exact-head review before merge. No gate is weakened: ARC-001 and ARC-002 remain active and the superman gates run unchanged on every commit and PR.

Status of the remaining exit criteria after ticket-level reconciliation: criterion 3 remains partially met. Tickets 02, 08 and 10 are resolved on recorded evidence and PR #3's green Ubuntu/Windows Verify legs; ticket 04 is ready-for-agent for its remaining account-refresh test; tickets 01, 03, 05, 06 and 11-13 remain blocked for the verification, residual, contract and provenance reasons recorded in their files. At this record, criterion 4 is partially met: the local macOS full-gate leg and PR #3's green Ubuntu/Windows Verify legs are recorded, but Ubuntu is not a substitute for the required macOS CI leg, and the required macOS and Windows legs are not yet jointly evidenced on this exact head; live OpenCode/Vibe rigs remain unrun. Rust-moved features do not merge until ticket 07 on the exact head.

## Considered options
- Treat the in-session directive alone as sufficient without a spec record: rejected; criterion 5 requires the lift through the spec flow, so it is recorded in this ADR and the spec.
- Hold the freeze until every exit criterion is met: rejected by the operator's explicit decision; the unmet criteria are recorded above as merge blockers for Rust-moved features instead.

## Consequences
- Ticket 07 (rust-sidecar-seams) and the Rust core slices are unblocked; golden tests at the public seams precede any moved feature, and no feature is declared moved before its seam is green.
- Tickets 14-17 (contract changes) are unblocked and follow the change-request flow in WORKFLOW.md.
- The live sign-in/allowance run remains deferred to the end as a stress test after the Rust implementation, per the same directive.

## Provenance
Operator directive in session on 2026-12-27, confirmed by structured operator approval the same day; recorded by the agent identity r3dlex-superman-bot[bot] under docs/agents/review-identity.md; merge authority then remained with the human approver br4vesirrobin; the later effort-scoped agent-merge authorization is recorded in docs/agents/review-identity.md.
