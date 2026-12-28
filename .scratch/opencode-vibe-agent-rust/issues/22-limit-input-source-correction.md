# limit-input-source-correction: Remove or correctly source the published input limit.

**Blocked by:** 21, 23

**Status:** blocked

**Kind:** behavior

Before PR #22, `limit.input` published `model.context` or the host default, and its test asserted equality with `limit.context`. PR #22 removed that unsupported field on latest main without rewriting merged history; the same context-copy source remains in SEAMS and ARCHITECTURE until tickets 21 and 23 land.

## Acceptance criteria

- [x] Remove the context-copied field and its opposite test. Any replacement must satisfy the canonical fail-closed contract in `spec.md` (section 'provider input source correction') in full, including its exact-id/single-claim-alias source rule, every omission case, and its context-copy, context-output-inference, and host-default prohibitions. `CATALOG_VERSION` remains unchanged.
- [x] Red/green evidence at the provider seam covers exact id, single-claim alias, conflict, unusable, alias-ambiguous, absent data, and the host-default case, including proof that no input figure is published for unknown or ambiguous data and that context copying and context-output inference are not used. Full gates and fresh exact-head Standards and Spec reviews pass before merge.
- [ ] Before the code correction merges, the ticket 21 branch/PR and the spec/opencode-vibe-agent-rust--provider-input-seams-sync branch/PR exist. After the code correction lands, the ticket 21 vehicle corrects only ARCHITECTURE.md §3.7 and the SEAMS spec vehicle lands the correction tracked by ticket 23; their evidence cross-links the exact-head SHAs. No live OpenCode or Vibe configuration is read to fill missing evidence.

## Code landing evidence

- PR #22 merged as 2374036fe0c5af04c6dc8db43f7c793d25f9e31e at 2026-12-28T19:23:42Z from exact head 0b45a9d4bde18ca3bca7ed2b92c73d14e94f8d77, after hosted CI run 52366642481 passed Ubuntu and Windows and exact-head Standards review ses_d41f2dae7ffefaqi4RMwD37bTJ and Spec review ses_d41f2d69cffeP6Yk3AJM8G8yUL passed. AC1 and AC2 are satisfied by that evidence. AC3 remains unchecked until the ticket 21 and SEAMS vehicles land and cross-link their exact-head SHAs; see `spec.md` section 'PR #22 ticket-22 code landing'. After both vehicles land, a final spec-kind reconciliation must verify both exact-head cross-links, check AC3, and resolve this ticket only when that evidence is present.
