# limit-input-source-correction: Remove or correctly source the published input limit.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

PR #6 published `limit.input` by copying `model.context` or the host default, and its test asserted equality with `limit.context`. PR #9 and PR #11 subsequently recorded that unsupported source in SEAMS and ARCHITECTURE. Correct the implementation on the latest main without rewriting merged history.

## Acceptance criteria

- [ ] Remove the context-copied field and its opposite test. A replacement may publish `limit.input` only from an explicit models.dev input value for the exact model id or a single unambiguous claim alias; conflict, unusable, alias-ambiguous, and absent data omit the field. Never copy context, infer context-output, or substitute the host default.
- [ ] Red/green evidence at the provider seam covers exact id, single-claim alias, conflict, unusable, and absent data, including proof that no input figure is published for unknown data. Full gates and fresh exact-head Standards and Spec reviews pass before merge.
- [ ] Ticket 21 corrects the SEAMS and ARCHITECTURE wording after the code correction lands through their compliant documentation vehicles. No live OpenCode or Vibe configuration is read to fill missing evidence.