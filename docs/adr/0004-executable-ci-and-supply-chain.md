---
Status: accepted
---

# CI executes defined scripts and reviewed supply-chain pins

## Context

A workflow can claim an architecture gate while naming a script that does not exist. Mutable action tags and floating global tool installs execute outside the reviewed commit and lockfile, including in jobs holding publish credentials.

## Decision

Every bun run script referenced by a workflow must exist in package.json. Every remote GitHub action must name a full 40-character commit SHA resolved from its upstream tag. Global npm CLI installation must name an exact semantic version; the publish job uses npm 11.15.0, the minimum version its staged-publish check requires.

Architecture rules run in strict mode in current CI and Lefthook. Native tools still need an independent digest/provenance record; a companion checksum downloaded from the same release is documented as a limitation, not independent proof.

## Considered options

- Mutable major tags: rejected because the executed source can move without a repository change.
- Prose-only script review: rejected because a renamed or missing script otherwise fails only after CI is already red or silently skipped.
- Same-origin checksum as complete provenance: rejected as independent evidence, although it remains useful integrity checking.

## Consequences

- ARC-002 checks workflow script references, action revisions and the npm CLI pin; dedicated red/green fixtures in test/architecture-rules.test.ts land with ticket 06.
- Action tag updates require resolving and recording a new commit SHA through the spec flow.
- Superman CI remains draft until its runner and tool profile matches this repository; direct Archgate enforcement does not claim that adoption is complete.
