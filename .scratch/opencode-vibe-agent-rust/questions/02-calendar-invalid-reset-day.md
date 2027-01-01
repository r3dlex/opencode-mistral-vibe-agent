# calendar-invalid-reset-day: does the slice B baseline "invalid" reset days include calendar-invalid days?

**Blocked by:** none

**Status:** ready-for-agent

## Question

The slice B derived baseline (issues/07-rust-sidecar-seams.md, "Derived acceptance baseline" bullet) says valid readings omit "invalid or empty reset days". Both the JS facade (src/acp/sessions.ts:1585) and the Rust core (rust/core/src/budget.rs:29-42) format-check the YYYY-MM-DD prefix only, so calendar-invalid days (for example month 13) pass on both sides and no shared vector pins them. Facade parity holds exactly.

Does "invalid" include calendar-invalid days? If yes, both sides need pinning vectors and a behavior change in a separately authorized follow-up (src/ must not change under the current slice B authorization). If no, the baseline wording should say format-invalid.

Recorded from the PR #52 Spec round-2 low note and the PR #53 Spec round-2 low note; not decided here. The spec owner decides.

## Answer

Unresolved. The spec owner decides; see the question above.
