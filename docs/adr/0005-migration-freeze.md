---
Status: superseded by docs/adr/0009-migration-freeze-lift.md
---

# Freeze implementation movement until identity, seams and security are proven

## Context

The Rust migration crosses host loading, ACP, MCP, local pipe, storage, settings, containment and release contracts. Moving code before those contracts and their security failures are documented would make parity and zero-trust claims unfalsifiable.

## Decision

Migration freeze was active until docs/adr/0009-migration-freeze-lift.md lifted it. docs/SEAMS.md was the canonical identity and existing-seam registry. Only identity work, documentation, security fixes and contract-preserving tests were permitted before the lift. Rust implementation movement, production sidecars, contract changes, module deletion and native publishing were forbidden until the registry's exit criteria were met and André lifted the freeze through the spec flow.

## Considered options

- Move pure functions first: rejected until their existing public tests and security behavior are frozen as golden evidence.
- Treat architecture diagrams as sufficient: rejected because they do not prove wire compatibility, process isolation or fail-closed behavior.
- Allow each agent to declare a seam stable: rejected because stability requires recorded evidence and exact-head review.

## Consequences

- Security tickets 02 through 06 and 08 precede implementation movement.
- ARC-001 and ARC-002 remain active; no gate is weakened to accelerate migration.
- The future Rust sidecar starts as a documented, versioned and authenticated seam, not as an unreviewed implementation detail.
- This ADR records process enforcement through the spec flow; it does not claim that a static rule can prove runtime isolation.
