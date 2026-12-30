# windows-log-flush-margin: Make the buffered-flush burst test deterministic on the Windows hosted runner.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

The buffered-flush burst test at test/log.test.ts:445 — `the buffered flush > a burst of log lines does not stall the shared event loop`: 50,000 synchronous `log.line` calls on a `LogFile` with `flush: "buffered"`, a 50 ms `setTimeout` probe, then a wait of `bound = 400` ms asserting `firedAt - start` stays below the 400 ms bound — is an intermittent timing-margin flake on Windows hosted runners and is proven pre-existing. It failed on PR #28 (run 52397621366, job 162077689906, Verify (windows-latest), received 483.95 ms against the 400 ms bound) and on a run of main itself at 8f7c21e (job 162006041498, 2026-12-28T20:16:35Z, received 487.41 ms) while other main runs passed; macOS local runs pass. The evidence log for the PR #28 failure is preserved at /private/var/folders/pn/wg77yf4503nb03q5f92gt0xm0000gp/T/opencode/pr28-windows-ci.log.

Scope: this ticket owns only the Windows log-flush margin flake. The broader load-sensitive flake class is tracked by ticket 19 (test-infra-load-hardening).

## Acceptance criteria

- [ ] The red regression test named here, `the buffered flush > a burst of log lines does not stall the shared event loop` at test/log.test.ts:445, passes deterministically on the Windows hosted runner across repeated runs. One hosted pass is recorded below; repeated runs are still open.
- [x] Any timing-margin change (the 400 ms bound, the 50 ms probe or the burst size) is justified and recorded in the ticket work log.

## Work log

- 2026-12-29: the 400 ms bound measured wall time from the start of the burst until a 50 ms timer fired. The 50,000 synchronous `log.line` calls occupy the loop for that whole burst, so a Windows hosted runner whose burst itself takes ~430–480 ms fails the bound even when buffered flush never waits on disk. PR #28 recorded 483.95 ms; main at 8f7c21e recorded 487.41 ms. The 400 ms bound, the 50 ms probe and the burst size are gone. The test now schedules a `setImmediate` probe, runs the same burst, and asserts that the probe ran and that the live file did not already end at `burst-49999`. A synchronous flush finishes that suffix before the first loop turn; a slow runner only delays the turn. Drain completeness is still checked with the existing 25 s snapshot wait.
- 2026-12-29: PR #36 at d51cad8 ran Verify (windows-latest) on the hosted runner (job 162612602979). The rewritten burst test passed once there, in 13385 ms, and the Windows suite reported 1819 pass / 10 skip / 0 fail. That is one hosted pass, not repeated-run evidence, so the first acceptance box stays open and Status stays ready-for-agent.
