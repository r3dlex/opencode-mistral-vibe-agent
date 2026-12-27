# host-tools-integration-stress: Stress-test the OpenCode host-tools integration against the observed crash modes.

**Blocked by:** spec/opencode-vibe-agent-rust (implementation vehicle: claimed ticket worktree — G4 refuses test/** on spec branches; operator vehicle decision and installation-coverage trim pending)

**Status:** blocked

**Kind:** behavior

The operator reports the OpenCode agent integration constantly failing, crashing or just stopping in the host-tools part of the integration. This ticket turns the witnessed crash modes into deterministic stress tests at the existing seams, so the current TypeScript integration — and later the Rust port — can be judged against golden evidence. Tests at existing seams are allowed under the migration freeze (docs/adr/0005-migration-freeze.md).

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
- [ ] Implementation lands via a claimed ticket worktree (ticket/<slug>-18), not on the spec branch.

## Work log

- 2026-12-27: sliced from the operator's stress-test request; crash modes 1-4 witnessed directly in the parent session. Implementation not started; vehicle decision pending with the operator.
