# limit-input-source-correction: Remove or correctly source the published input limit.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

`limit.input` currently publishes `model.context` or the host default, and its test asserts equality with `limit.context`. The same context-copy source appears in SEAMS and ARCHITECTURE. The implementation correction belongs on latest main and must not rewrite merged history.

## Acceptance criteria

- [ ] Remove the context-copied field and its opposite test. Any replacement must satisfy the canonical fail-closed contract in `spec.md` (section 'provider input source correction') in full, including its exact-id/single-claim-alias source rule, every omission case, and its context-copy, context-output-inference, and host-default prohibitions. `CATALOG_VERSION` remains unchanged.
- [ ] Red/green evidence at the provider seam covers exact id, single-claim alias, conflict, unusable, alias-ambiguous, absent data, and the host-default case, including proof that no input figure is published for unknown or ambiguous data and that context copying and context-output inference are not used. Full gates and fresh exact-head Standards and Spec reviews pass before merge.
- [ ] Before the code correction merges, the ticket 21 branch/PR and the spec/opencode-vibe-agent-rust--provider-input-seams-sync branch/PR exist. After the code correction lands, the ticket 21 vehicle corrects only ARCHITECTURE.md §3.7 and the SEAMS spec vehicle lands the correction tracked by ticket 23; their evidence cross-links the exact-head SHAs. No live OpenCode or Vibe configuration is read to fill missing evidence.
