---
Status: accepted
---

# Record the HEAD-legacy comment baseline so the G13 gate grandfathers only what is already committed

## Context

The Superman init recorded an empty comment baseline, so every legacy comment in upstream-tracked files refuses the G13 gate. The gate is correct to refuse new prose, but it cannot distinguish comments that predate the gate from comments added after it.

## Decision

Record the HEAD-legacy comment counts via `superman comments record`. This grandfathers only what is already committed at HEAD e8581a7; new prose comments remain refused. Baseline count increases in a spec-kind PR require a decision citation in the baseline file pointing here.

## Considered options

- Remove all legacy comments: rejected because it rewrites upstream files wholesale and destroys documented intent.
- Exclude whole directories from the gate: rejected because it would hide new prose comments in those directories.

## Consequences

- The G13 gate enforces the no-prose-comments rule on all new and modified comments while leaving HEAD-legacy comments untouched.
- Any future baseline increase must cite a why ADR through the spec flow.