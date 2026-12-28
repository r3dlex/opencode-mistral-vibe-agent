# host-tools-integration-stress: Stress-test the OpenCode host-tools integration against the observed crash modes.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

The operator reports the OpenCode agent integration constantly failing, crashing or just stopping in the host-tools part of the integration. This ticket turns the witnessed crash modes into deterministic stress tests at the existing seams, so the current TypeScript integration — and later the Rust port — can be judged against golden evidence. Tests at existing seams were allowed under the former migration freeze and remain permitted under docs/adr/0009-migration-freeze-lift.md with red/green evidence and exact-head review.

## Observed crash modes (evidence, 2026-12-27 session)

1. Session restart with history re-sent as plain text: the Vibe session was restarted because the conversation no longer extends the messages already delivered to it (opencode-notice at session start).
2. Spawn ENOENT after runtime upgrade: Homebrew upgraded mistral-vibe 3.2.8 to 3.2.9 mid-session; the host had cached the resolved vibe-acp binary path at plugin activation, so every new subagent spawn failed with ENOENT on the deleted 3.2.8 path until the host restarted. Live vibe-acp children survived on the deleted inode.
3. Program budget kills: multi-call run_typescript programs were killed at the 60s budget and completed calls' results were lost; resubmitting re-executed the done calls (no replay dedup).
4. Host step serialization: OpenCode runs one step at a time; a pending question tool call rejects concurrent subagent launches.

## Acceptance criteria

- [ ] test/multi-session-stress.test.ts (new; uses test/fake and test/lib/harness.ts; no real model calls) proves exactly-once delivery and clean failure under: 2-3 concurrent sessions, bridge respawn/reopen, cancel mid-turn, and a host-tool call storm.
- [ ] The runtime-binary-swap mode (spawn fails ENOENT on a stale cached binary path) either reproduces deterministically or pins the expected explicit error at the existing locate/bridge seam.
- [ ] Acceptance-rig scenario additions in tools/acceptance/ cover the respawn/reopen and cancel modes against the canned live rig.
- [ ] Red-before/green-after evidence at the named seams; bun run check and bun run architecture:check green; no gate skipped or suppressed.
- [ ] Remaining implementation lands via a claimed ticket worktree (ticket/<slug>-18), not on the spec branch; the consolidated initial slice in PR #3 is recorded as a vehicle deviation in spec.md.

## Work log

- 2026-12-27: sliced from the operator's stress-test request; crash modes 1-4 witnessed directly in the parent session. Initial slicing only; the independent three-PR vehicle was later decided and recorded below.
- 2026-12-27: core stress test implemented (test/multi-session-stress.test.ts, landed in PR #3 on ticket/opencode-vibe-agent-rust-01). Dedup survey: cross-process, coexistence, fork-rewind, bridge-sweep, bridge-auth, sessions, host-tools and cancel already prove their seams; the new file complements with interleaved multi-session exactly-once, cancel-under-load, bridge-respawn and call-storm coverage. Results: 4/4 pass, stable across 3 consecutive runs and a 7-file combined batch (44 pass, 5 platform skips, 0 fail); neighbor suites green; typecheck clean. No src defects found — all four stress modes green on the first honest run.
- Criterion 2 (stale-binary mode) blocked deterministically: the harness hardcodes the launcher binary to process.execPath with no override, and the fake's mcpSpawnAll calls Bun.spawn unguarded (Bun.spawn throws ENOENT synchronously on Bun 1.4.5, crashing the fake child rather than exercising the plugin). Reproducing crash mode 2 needs a harness launcher-binary override plus a try/catch in the fake — test-infra changes scheduled for the ticket vehicle. Existing pins (locate.test.ts:303, process.test.ts:129, host-tools.test.ts:2240) already cover the explicit-error contract.
- Pre-existing flake observed (unrelated to this change): fork-rewind.test.ts "a revert queued behind a live turn does not hold another session's branch events" timed out once (10.2s) in a 3-file heavy batch that excluded the new file; it passes in isolation (431ms) and standalone (61/61). Load/order-sensitive; worth a separate look if it recurs in CI — relevant to the operator's under-load failure report.
- Witnessed live from inside while working: host step serialization refused a concurrent tool call mid-task, and the 45s bound answered a long call as "still running" with the result delivered later as a wake — the designed behaviors behind crash mode 4, confirmed from the inside.
- Acceptance-rig scenario additions (criterion 3) not started; scheduled for the ticket vehicle together with the test-infra changes above.
- 2026-12-27: flake diagnosis completed (read-only; no reproduction in 3 heavy batches + standalone, clean hygiene). Follow-ups sliced as 19-test-infra-load-hardening.md: waitFor/cancelSettle timing budgets, disposeAbandoned bound, the deterministic "Got response to unknown request 10" late-response symptom in sessions.test.ts, and Bun 1.3.14 evidence alignment (local runs used 1.4.5 vs the pinned 1.3.14).
- 2026-12-27: full-gate dup failure on the assembled origin/main wave (4 new clones, all involving this file) fixed by refactor with no baseline change: test/lib/harness.ts gains the shared toolContinuation prompt builder, test/host-tools.test.ts delegates its local continuation to it (call sites unchanged) and its inline replay literal now spreads that call, and this file drops its local continuation for driven/expectSettled/expectDrained/expectSixTurns helpers plus a SAFETY comment. Evidence on pinned Bun 1.3.14: focused host-tools + this file 138 pass / 0 fail; bun run dup 41 clones, 0 new; tsc --noEmit clean; oxlint warning counts unchanged (harness 14, host-tools 28, this file 1 to 0). Full gate on the assembled origin/main wave (cbcf246 base, pinned Bun 1.3.14): bun run check green — lint (backlog warnings only), dup 41 clones / 0 new, knip clean, typecheck clean, full suite 1249 pass / 28 skip / 0 fail across 1277 tests in 51 files; archgate check --strict 5/5 pass. Landing vehicle decided under the 2026-12-27 operator directive: three independent PRs from origin/main, merged in order - the consolidated initial code slice PR (ticket/opencode-vibe-agent-rust-01), a spec-kind protected-path PR (spec/opencode-vibe-agent-rust--landing), then the Archgate fixture test PR (ticket/opencode-vibe-agent-rust-06). pre-pr/ci/nightly full stages are inapplicable in this environment (spec.md environment findings); local verification via superman gate pre-commit + bun run check + architecture:check, green on each head.
