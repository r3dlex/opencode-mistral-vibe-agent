---
Status: accepted
---

# Repository decisions live in docs/adr; a checkable rule becomes an Archgate ADR

This repository records a decision as a short why-ADR under docs/adr/: context, decision, alternatives and consequences. A decision that can be checked mechanically also gets an Archgate ADR and companion .rules.ts under .archgate/adrs/. archgate check enforces the rule locally, in pre-commit and in CI.

The tiers are linked: the first body line of every Archgate ADR is Source: docs/adr/NNNN-slug.md, and GEN-001 fails when that line is missing, malformed or dangling. A decision that cannot be checked mechanically remains a why-ADR and names its runtime test or human review instead of claiming enforcement.

## Considered options

- Archgate ADRs only: rejected because executable rules cannot hold the full rationale.
- Prose-only agent instructions: rejected because agents can miss or misread them and no gate fails when the architecture drifts.

## Consequences

- Both tiers are protected and change through the spec flow.
- Every enforced rule has a why-ADR; every new trust seam names its runtime verification as well as any static rule.
- A rule that cannot be executed is documented as advisory, never reported as enforced.
