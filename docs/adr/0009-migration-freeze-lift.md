---
Status: accepted
---

# Lift the migration freeze on the operator's explicit directive

## Context
ADR 0005 froze implementation movement until identity, seams and security were proven, reserving the lift to André acting explicitly through the spec flow (docs/SEAMS.md exit criterion 5: an agent, a green compile or a passing focused test cannot lift it locally). The identity wave (tickets 01-05, 08, 18) is implemented and gate-green locally, the seams are registered in docs/SEAMS.md, and on 2026-12-27 André directed full implementation in session and, asked directly whether his directive lifts the freeze, confirmed the lift through a structured approval.

## Decision
The migration freeze is lifted effective 2026-12-27 by André's explicit directive, recorded here and in .scratch/opencode-vibe-agent-rust/spec.md per exit criterion 5. Rust implementation movement, production sidecars, contract changes (tickets 14-17) and module deletion may proceed only behind the contracts frozen in docs/SEAMS.md, with red-before/green-after evidence at the existing public seams and exact-head review before merge. No gate is weakened: ARC-001 and ARC-002 remain active and the superman gates run unchanged on every commit and PR.

Status of the remaining exit criteria at lift, recorded rather than assumed met: criterion 3 is partially met (tickets 02-05 and 08 resolved with red-before/green-after evidence; ticket 06 remains open on native Archgate binary provenance) and criterion 4 is partially met (the macOS leg is green locally; no Windows leg has run on the wave yet). Rust-moved features do not merge until ticket 06 closes and a Windows leg is green on the exact head.

Reconciliation update: ticket-level review reclassified criterion 3 rather than treating code landing as acceptance. Ticket 08 is resolved; tickets 02 and 04 are ready-for-agent for their remaining verification; tickets 03, 05 and 06 remain blocked for the residual, contract and provenance reasons recorded in their files. Criterion 4 now has green Ubuntu and Windows Verify legs on PR #3; live OpenCode/Vibe rigs remain unrun.

## Considered options
- Treat the in-session directive alone as sufficient without a spec record: rejected; criterion 5 requires the lift through the spec flow, so it is recorded in this ADR and the spec.
- Hold the freeze until every exit criterion is met: rejected by the operator's explicit decision; the unmet criteria are recorded above as merge blockers for Rust-moved features instead.

## Consequences
- Ticket 07 (rust-sidecar-seams) and the Rust core slices are unblocked; golden tests at the public seams precede any moved feature, and no feature is declared moved before its seam is green.
- Tickets 14-17 (contract changes) are unblocked and follow the change-request flow in WORKFLOW.md.
- The live sign-in/allowance run remains deferred to the end as a stress test after the Rust implementation, per the same directive.

## Provenance
Operator directive in session on 2026-12-27, confirmed by structured operator approval the same day; recorded by the agent identity r3dlex-superman-bot[bot] under docs/agents/review-identity.md; merge authority remains with the human approver br4vesirrobin.
