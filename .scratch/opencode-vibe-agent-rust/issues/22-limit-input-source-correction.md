# limit-input-source-correction: Remove or correctly source the published input limit.

**Blocked by:** spec/opencode-vibe-agent-rust--source-correction

**Status:** blocked

**Kind:** behavior

PR #6 published `limit.input` by copying `model.context` or the host default, and its test asserted equality with `limit.context`. PR #9 and PR #11 subsequently recorded that unsupported source in SEAMS and ARCHITECTURE. Correct the implementation on the latest main without rewriting merged history.

## Acceptance criteria

- [ ] Remove the context-copied field and its opposite test. Any replacement must satisfy the canonical fail-closed contract in `spec.md` (section 'provider input source correction') in full, including its exact-id/single-claim-alias source rule, every omission case, and its context-copy, context-output-inference, and host-default prohibitions. `CATALOG_VERSION` remains unchanged.
- [ ] Red/green evidence at the provider seam covers exact id, single-claim alias, conflict, unusable, alias-ambiguous, absent data, and the host-default case, including proof that no input figure is published for unknown or ambiguous data and that context copying and context-output inference are not used. Full gates and fresh exact-head Standards and Spec reviews pass before merge.
- [ ] After the code correction lands, ticket 21 corrects only ARCHITECTURE.md §3.7 and ticket 23 tracks the SEAMS correction in spec/opencode-vibe-agent-rust--provider-input-seams-sync; their evidence cross-links the exact-head SHAs. No live OpenCode or Vibe configuration is read to fill missing evidence.