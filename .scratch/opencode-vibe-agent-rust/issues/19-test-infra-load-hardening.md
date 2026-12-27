# test-infra-load-hardening: Harden test infrastructure against load-sensitive flakes and late-response races.

**Blocked by:** spec/opencode-vibe-agent-rust (ticket-worktree vehicle; installation-coverage trim pending)

**Status:** blocked

**Kind:** behavior

A stress-test run observed test/fork-rewind.test.ts "a revert queued behind a live turn does not hold another session's branch events" time out once (10.2s) in a 3-file heavy batch, passing in isolation and standalone. A read-only diagnosis (2026-12-27) could not reproduce it (3/3 heavy batches green, 385 pass each; standalone 61/61, clean post-run hygiene) and traced the mechanism: the flake is a waitFor throw (test/lib/harness.ts:584, 10s default, 20ms polling of fake.jsonl), most likely a race between the test's own tight budgets — cancelSettleMs: 200 (test/fork-rewind.test.ts:375) and the 10s waitFor default — and child-process IPC latency that grows after large suites ran in the same process. Cross-file shared state (globalThis child registry src/runtime/process.ts:86-88, module-level undisposed set + setInterval test/lib/harness.ts:166/445 cleaned only by the preload afterEach, per-session idle/park timers) amplifies once any earlier test fails; a hanging sessions.dispose() inside disposeAbandoned (harness.ts:173-179) would stall every later test — matching the operator's "just stopping" symptom.

Additionally, test/sessions.test.ts deterministically emits 7x "Got response to unknown request 10" (SDK jsonrpc.js:840) — late responses arriving for already-forgotten request ids; direct evidence of late-response races in the suite, relevant to the operator's crash report.

Environment drift noted: local Bun 1.4.5 vs repo-pinned 1.3.14 (package.json); stress evidence should be rerun on the pinned version.

## Acceptance criteria

- [ ] waitFor timeout made injectable per call (test/lib/harness.ts:584) so load-sensitive tests scale with the Bun test timeout instead of the fixed 10s default.
- [ ] cancelSettleMs at test/fork-rewind.test.ts:375 raised from 200 toward the 5000 default (or the test made tolerant of the retire/fallback path), preserving the asserted behavior.
- [ ] disposeAbandoned (test/lib/harness.ts:173-179) bounded so a hanging dispose cannot stall the runner; consider a per-file running() === 0 guard at file start (src/runtime/process.ts:614).
- [ ] A stress leg that reruns the 3-file batch under induced CPU load to reproduce the flake deterministically, capturing the waitFor stack line to identify which wait threw.
- [ ] The "Got response to unknown request 10" late-response symptom in test/sessions.test.ts investigated and either fixed at its seam or pinned with an explicit expected-behavior test.
- [ ] Stress evidence rerun on the pinned Bun 1.3.14; all changes contract-preserving test infrastructure (freeze-compatible); any src semantic change goes through the spec flow.
- [ ] Lands via a claimed ticket worktree; red/green evidence; full gate green; no gate skipped.

## Work log

- 2026-12-27: sliced from the read-only flake diagnosis (logs preserved in the approved temp dir fork-rewind-diag/). No reproduction in 3 heavy batches + standalone; hypothesis and fix direction recorded above.
