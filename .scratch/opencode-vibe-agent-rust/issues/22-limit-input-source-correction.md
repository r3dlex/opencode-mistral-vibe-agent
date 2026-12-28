# limit-input-source-correction: Remove or correctly source the published input limit.

**Blocked by:** none

**Status:** resolved

**Kind:** behavior

Before PR #22, `limit.input` published `model.context` or the host default, and its test asserted equality with `limit.context`. PR #22 removed that unsupported field on latest main without rewriting merged history. PR #23 and PR #24 have now landed the ARCHITECTURE and SEAMS corrections with reciprocal exact-head evidence.

## Acceptance criteria

- [x] Remove the context-copied field and its opposite test. Any replacement must satisfy the canonical fail-closed contract in `spec.md` (section 'provider input source correction') in full, including its exact-id/single-claim-alias source rule, every omission case, and its context-copy, context-output-inference, and host-default prohibitions. `CATALOG_VERSION` remains unchanged.
- [x] Red/green evidence at the provider seam covers exact id, single-claim alias, conflict, unusable, alias-ambiguous, absent data, and the host-default case, including proof that no input figure is published for unknown or ambiguous data and that context copying and context-output inference are not used. Full gates and fresh exact-head Standards and Spec reviews pass before merge.
- [x] Before the code correction merges, the ticket 21 branch/PR and the spec/opencode-vibe-agent-rust--provider-input-seams-sync branch/PR exist. After the code correction lands, the ticket 21 vehicle corrects only ARCHITECTURE.md §3.7 and the SEAMS spec vehicle lands the correction tracked by ticket 23; their evidence cross-links the exact-head SHAs. No live OpenCode or Vibe configuration is read to fill missing evidence.

## Code landing evidence

- PR #22 merged as 2374036fe0c5af04c6dc8db43f7c793d25f9e31e at 2026-12-28T19:23:42Z from exact head 0b45a9d4bde18ca3bca7ed2b92c73d14e94f8d77, after hosted CI run 52366642481 passed Ubuntu and Windows and exact-head Standards review ses_d41f2dae7ffefaqi4RMwD37bTJ and Spec review ses_d41f2d69cffeP6Yk3AJM8G8yUL passed. AC1 and AC2 are satisfied by that evidence. AC3 was held until the ticket 21 and SEAMS vehicles landed and cross-linked their exact-head SHAs; it is satisfied by the documentation evidence below. See `spec.md` sections 'PR #22 ticket-22 code landing' and 'PR #23/#24 documentation landings and final provider-input reconciliation'.

## Documentation landing evidence

- PR #23 merged as 8f7c21e7d8218482c103a36f86765dd734ed512c at 2026-12-28T20:13:20Z from exact head 67374b553d2f3ad84a0bd408142f15d6b5abe4fa, after hosted run 52375192707 passed Ubuntu and Windows and Standards/Spec reviews ses_d41bd48aeffeF6h3SPYMbokdSI and ses_d41bd45f2ffeIAM18qvLwhgCW9 passed. Immediately after that merge, `git diff --exit-code 67374b553d2f3ad84a0bd408142f15d6b5abe4fa 8f7c21e7d8218482c103a36f86765dd734ed512c` was empty.
- PR #24 merged as f8a5f5e75b0082f320bb94cccf1ac5e36494fafc at 2026-12-28T20:15:00Z from exact head a83c6d1971f8b621d2468fadc6057d7ec2a2a6e1, after hosted run 52375202076 passed Ubuntu and Windows and Standards/Spec reviews ses_d41bd0d33ffeqhaW7b4bp1hz6j and ses_d41bd09eeffeJOH0GId4SKNFhQ passed. Its parents are 8f7c21e7d8218482c103a36f86765dd734ed512c and a83c6d1971f8b621d2468fadc6057d7ec2a2a6e1; main tree 8c5fd13e637c43b2f3713343769ade1cd9a6fb55 matched the precomputed combined tree, and only ticket 21’s ARCHITECTURE.md edit differs from the reviewed SEAMS head.
- The PR #23 and PR #24 bodies reciprocally cross-link exact heads 67374b553d2f3ad84a0bd408142f15d6b5abe4fa and a83c6d1971f8b621d2468fadc6057d7ec2a2a6e1 and ticket 22 code head 0b45a9d4bde18ca3bca7ed2b92c73d14e94f8d77. AC3 is satisfied. No live OpenCode or Vibe configuration was read. Merge-ready refusals are recorded in both PR bodies and the effort spec; no gate was waived.
