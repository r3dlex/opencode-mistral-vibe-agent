# async-log-flush: Stop the synchronous per-line log append from stalling every session on the shared host event loop.

**Blocked by:** none

**Status:** resolved

**Kind:** behavior

src/log.ts:250 `#writeLine` runs `appendFileSync` (after a `size` rotation check at line 238) on the single shared host event loop: every session's log line pays a sync stat+append, and under many concurrent sessions the stall is the reported slowness (research/perf-bottleneck-survey.md, candidate #1). Replace it with a buffered async flush that preserves the exact line format (`<ISO instant> [<pid>] [r3dlex-mistral-acp] <line>`, ARCH §3.11) and the 1 MiB rotation semantics (rename over `.log.1`, 2 MiB ceiling, `log.rotation_blocked` once per process, `log.disabled` on other write failures).

## Acceptance criteria

- [x] The red regression test at the existing log seam, named here: `test("a burst of log lines does not stall the shared event loop")` in test/log.test.ts — red before the change (the synchronous append blocks the event loop past the timer bound under a write burst), green after.
- [x] All existing test/log.test.ts cases still pass unchanged: exact line format and stderr-first behavior, the 1 MiB rotation pair (at most 2 MiB), "two processes appending at the same time lose no line", rotation-refused and unwritable-file behavior.
- [x] Contract-preserving under the migration freeze (docs/SEAMS.md): no wire, storage or settings format change; `bun run typecheck`, `bun run test` and `bun run lint` pass.

## Work log

Implemented as a contract-preserving bugfix under the active freeze: no wire, storage or settings format change, no sidecar, no module deletion. The line format, file names, 1 MiB rotation over `.log.1`, 2 MiB ceiling, `log.rotation_blocked` once per process, `log.disabled` on other write failures, stderr-first order and notice dedupe are unchanged. Status resolved; all three acceptance boxes checked. Everything is uncommitted in the working tree, pending parent integration and exact-head review.

### What changed

- `src/log.ts`: `LogFileOptions` gains `flush?: "sync" | "buffered"`, default `"sync"` (the existing behavior, unchanged). `"buffered"` stamps each record as before, holds it in memory and drains the buffer off the event loop on `setImmediate`, oldest first, one record at a time, with the same per-record size check, rotation, ENOENT retry, `log.rotation_blocked` and `log.disabled` semantics as the synchronous path (`#writeSync` and `#writeBuffered` share `#disable` and `#noteRotationBlocked`; a terminal buffered failure is raised to the drain, which disables the file once). `dispose()` sync-drains what the buffer still holds, so a teardown loses no line. stderr is still written first and synchronously in both modes.
- `src/plugin.ts:161`: the server activation — the process whose shared event loop runs every session — constructs `new LogFile({ flush: "buffered" })`.
- `src/tui.ts`: left on the synchronous default. `test/tui.test.ts` ("the line it raises is in the plugin's own log file, stamped with this process") reads the file synchronously immediately after `startupSurface` returns, and `startupSurface` never disposes its log, so the TUI entrypoint keeps the synchronous flush; it raises a handful of startup notices, not per-session lines.
- `test/log.test.ts`: new `describe("the buffered flush")` with the four tests below, plus `rigWith` / `buffered` / `drained` helpers; the pre-existing `rig()` now delegates to `rigWith(directory, "sync")` with identical behavior.

### Red before / green after

Command, run in the repo root: `bun test test/log.test.ts`.

Red (tests added, src unchanged): 22 pass, 4 fail. `the buffered flush > a burst of log lines does not stall the shared event loop` failed `expect(firedAt - start).toBeLessThan(bound)` with Expected: < 400, Received: 2064.877125 — the 50,000-line synchronous burst blocked the loop about 2 s past the 400 ms bound. The three contract tests failed because the file was already written, rotated and disabled synchronously (for example `expect(existsSync(...)).toBe(false)` received true).

Green (src changed): 26 pass, 0 fail — `Ran 26 tests across 1 file. [2.89s]`, the named burst test plus all 22 pre-existing cases unchanged.

### Gates

- `bun run check`: pass. lint exit 0 with the warning backlog unchanged (584 warnings before and after; the single `src/log.ts` warning is pre-existing, renumbered 158 to 170 by the added lines; none in `test/log.test.ts`, `src/tui.ts` or at `src/plugin.ts:161`). dup 42 clones, none new — two first drafts (mirrored retry loops, a copied rig helper) were deduplicated into the recursive `#writeBuffered` retry and the shared `rigWith`. knip clean, `tsc --noEmit` clean. Full suite: 1245 pass, 28 skip, 0 fail across 1273 tests in 50 files (baseline 1241 pass, 28 skip, 0 fail across 1269; the four new tests included).
- `bun run architecture:check` (`archgate check --strict`): pass, 7/7.
- One intermediate full-gate run failed `test/tui.test.ts` with ENOENT when `src/tui.ts` was opted in; reverted as described above.

### Design note for review

The default stays `"sync"`: about 15 pre-existing cases in `test/log.test.ts`, plus `test/tui.test.ts`, read the log file synchronously in the same tick as `log.line()`, and a probe run confirmed no scheduling mechanism (queueMicrotask, nextTick, promise, setImmediate) makes a flushed line visible to a same-tick `readFileSync` in bun. Making `"buffered"` the default would mean changing those tests — a contract change for the spec flow, not this ticket. The named red test and the three contract tests construct `LogFile` with `flush: "buffered"` explicitly, and `test/activation.test.ts` passes deterministically with `src/plugin.ts` buffered because `Effect.scoped` runs the `log.dispose()` finalizer, which sync-drains, before `activate()` returns.