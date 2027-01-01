# windows-log-flush-margin: Make the buffered-flush burst test deterministic on the Windows hosted runner.

**Blocked by:** none

**Status:** resolved

**Kind:** behavior

The buffered-flush burst test at test/log.test.ts:445 — `the buffered flush > a burst of log lines does not stall the shared event loop`: 50,000 synchronous `log.line` calls on a `LogFile` with `flush: "buffered"`, a 50 ms `setTimeout` probe, then a wait of `bound = 400` ms asserting `firedAt - start` stays below the 400 ms bound — is an intermittent timing-margin flake on Windows hosted runners and is proven pre-existing. It failed on PR #28 (run 52397621366, job 162077689906, Verify (windows-latest), received 483.95 ms against the 400 ms bound) and on a run of main itself at 8f7c21e (job 162006041498, 2026-12-28T20:16:35Z, received 487.41 ms) while other main runs passed; macOS local runs pass. The evidence log for the PR #28 failure is preserved at /private/var/folders/pn/wg77yf4503nb03q5f92gt0xm0000gp/T/opencode/pr28-windows-ci.log.

Scope: this ticket owns only the Windows log-flush margin flake. The broader load-sensitive flake class is tracked by ticket 19 (test-infra-load-hardening).

## Acceptance criteria

- [x] The red regression test named here, `the buffered flush > a burst of log lines does not stall the shared event loop` at test/log.test.ts:445, passes deterministically on the Windows hosted runner across repeated runs.
- [x] Any timing-margin change (the 400 ms bound, the 50 ms probe or the burst size) is justified and recorded in the ticket work log.

## Work log

- 2026-12-29: the 400 ms bound measured wall time from the start of the burst until a 50 ms timer fired. The 50,000 synchronous `log.line` calls occupy the loop for that whole burst, so a Windows hosted runner whose burst itself takes ~430–480 ms fails the bound even when buffered flush never waits on disk. PR #28 recorded 483.95 ms; main at 8f7c21e recorded 487.41 ms. The 400 ms bound, the 50 ms probe and the burst size are gone. The test now schedules a `setImmediate` probe, runs the same burst, and asserts that the probe ran and that the live file did not already end at `burst-49999`. A synchronous flush finishes that suffix before the first loop turn; a slow runner only delays the turn. Drain completeness is still checked with the existing 25 s snapshot wait.
- 2026-12-29: PR #36 at d51cad8 ran Verify (windows-latest) on the hosted runner (job 162612602979). The rewritten burst test passed once there, in 13385 ms, and the Windows suite reported 1819 pass / 10 skip / 0 fail. That is one hosted pass, not repeated-run evidence, so the first acceptance box stays open and Status stays ready-for-agent.
- 2027-01-01: Verified raw job logs for five post-PR-#36 Verify (windows-latest) runs on main plus the original PR #36 hosted run (head d51cad8, run 52556605364, job 162612602979, 2026-12-29T15:52:35Z, runner GitHub Actions 1000015478, 13385.04 ms, 1819 pass / 10 skip / 0 fail): every log ran test\log.test.ts and recorded (pass) the buffered flush > a burst of log lines does not stall the shared event loop — main at 5192df4 (run 52815565122, job 163487973289, 2026-12-30T18:44:47Z, runner GitHub Actions 1000015558, 14223.29 ms, 1861 pass / 10 skip / 0 fail), main at f62d7d3 (run 52826971913, job 163526708844, 2026-12-30T19:51:33Z, runner GitHub Actions 1000015562, 14138.80 ms, 1861 pass / 10 skip / 0 fail), main at a28a29b (run 52836295802, job 163558370944, 2026-12-30T20:47:03Z, runner GitHub Actions 1000015568, 19818.10 ms, 1861 pass / 10 skip / 0 fail), main at 98f3fa5 (run 52909127242, job 163802044925, 2026-12-31T05:34:43Z, runner GitHub Actions 1000015576, 15663.17 ms, 1872 pass / 10 skip / 0 fail), and main at bcc8392 (run 52916863833, job 163827369720, 2026-12-31T06:38:17Z, runner GitHub Actions 1000015580, 14793.71 ms, 1873 pass / 10 skip / 0 fail). All 16 main push CI runs from PR #36 (255df25, job 162628504079) through bcc8392 (job 163827369720, immediately before PR #51 at 24783c2 moved Verify (windows-latest) to spec/windows-ci-parity) passed Verify (windows-latest) with zero failures. Six test-level hosted Windows passes across six distinct runners satisfy the first acceptance criterion without additional hosted Windows runs, and Status moves to resolved.
