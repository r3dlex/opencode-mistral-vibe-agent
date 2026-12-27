---
id: GEN-001
title: Every Archgate ADR links an existing docs/adr decision
domain: general
rules: true
files: [".archgate/adrs/*.md"]
---

Source: docs/adr/0001-record-decisions.md

## Context

Keep two ADR tiers: short "why" ADRs in `docs/adr/` and enforced Archgate ADRs with `.rules.ts` here.

## Decision

The first non-empty line of every Archgate ADR body is `Source: docs/adr/NNNN-slug.md`, and that file exists in the repository.

## Compliance and Enforcement

Rule `source-link` reads each scoped ADR and reports a missing, malformed or dangling `Source:` line. Archgate discovers every rule module by path (`.archgate/adrs/*.rules.ts`) and loads its default `RuleSet` export.
