# cross-process-integrity: Prevent duplicate execution and lost updates across OpenCode processes and sessions.

**Blocked by:** none

**Status:** blocked

Status explanation: discovery restore and marker conditional-write/lock slices need a spec-flow contract decision.

**Kind:** behavior

Blind session-marker writes, held-session seeding, shared model-config restoration, the two-second tool-list timeout and fork-notice race each have a concurrent reproduction. Storage transitions are atomic and held active sessions are never seeded over.

## Acceptance criteria

- [ ] Multi-process tests prove refusal or exactly-once delivery; discovery cannot overwrite a newer model choice; a slow tool list fails explicitly.
- [ ] Evidence names the public seam, red-before result and green-after result; no gate is skipped or suppressed.

## Work log (freeze-active slice)

Implemented as contract-preserving security fixes: no wire frame, storage row shape or settings format changed, no sidecar, lock file or helper daemon added. Status stays blocked; acceptance boxes untouched.

### Implemented, with red-before / green-after evidence

1. **A held active session is never seeded over** — `src/acp/sessions.ts` `start()`: a `session/load` failure classified `held` (code -31011 or the held-elsewhere messages) refuses the turn instead of restarting the lineage into a seed; only the idle and journal-poison causes keep the seed fallback. Red: rewritten cases in `test/sessions.test.ts` (3 held-message variants) and `test/shared-store.test.ts` failed (the turn seeded and re-dispatched). Green: both files pass.
2. **Blind marker writes check the row** — `src/acp/sessions.ts` `rowState()`: `mark()` re-reads the stored row and refuses the turn when another process moved it; `unmark()` and the invalidation removal in `persist()` leave a moved row alone. Red: `test/shared-store.test.ts` marker-write and marker-take-back cases failed. Green: 15/15. Genuine multi-process: `test/cross-process.test.ts` drives two real OS processes (`test/lib/turn-peer.ts`) against one file-backed domain (`test/lib/file-store.ts`) with deterministic gate files — red: the second process dispatched; green: it refuses, the row keeps the first process's settled state, and the shared journal holds the delivered message exactly once.
3. **A slow tool list fails explicitly** — `src/bridge.mjs`: an expired hold answers `tools/list` with a JSON-RPC error naming the wait, never an empty list; a plugin disconnect fails held lists the same way; a `tools/call` after the list failed is refused as an `isError` result, while a call inside the pending window keeps the original park-through behavior (pinned by `test/idle.test.ts`). Red: `test/bridge-node.test.ts` under node — 2 fail. Green: 7/7; `test/host-tools.test.ts` 134/0; `test/idle.test.ts` 14/0.
4. **The fork-notice race is closed** — `src/acp/sessions.ts`: a fork child whose notice grace expires with no `session.forked` event sets `forkNoticeLapsed`; `forked()` skips that child (`session.fork.skipped`, reason `notice lapsed`), so a late event cannot surface as a pending fork on a later turn and re-deliver what the seeded session already answered. New `forkNoticeGraceMs` test seam. Red: `test/fork-rewind.test.ts` lapse case failed (`session/fork` was sent). Green: 61/61, including the in-grace regression guard.

### Follow-up slice — a failed re-read fails closed

`rowMoved()` answered false when `store.get` failed, so `mark()` could write blind, `unmark()` could overwrite blind and `persist()` could invalidate blind after a failed write. Replaced by a tri-state `rowState()` — `clean`, `moved` or `unknown` (the re-read threw, or this process has no reading to compare) — so a failed re-read fails closed: `mark()` refuses before dispatch on anything but `clean` (notes `session.row.moved` / `session.row.unread`); `unmark()` leaves a moved-or-unreadable row standing; the failed-write path of `persist()` returns a safe error and leaves the row untouched on `moved` or `unknown`, with no invalidation removal and no `entry.stale`.

Red: three fixtures in `test/shared-store.test.ts` whose store's `get` fails — the marker write, the marker take-back and the settle — 3 fail / 14 pass. Green: 17 pass / 0 fail in that file; `test/sessions.test.ts` 190 pass / 3 skip / 0 fail alone, and 303 pass / 3 skip / 0 fail together with cross-process, allowance, client-error and fork-rewind (306 tests; those four alone 113 pass / 0 fail). The genuine two-process exactly-once test and ticket 04's no-cache account gate are unchanged and green.

`acknowledge()` and the taken-path `persist()` were assessed and left unchanged (reason under Remaining limits); the check/write TOCTOU, the discovery/model-config restore and the notice-less fork race remain spec-flow contract decisions.

### Spec-flow contract decision — left unimplemented

**Discovery/model-config restoration cannot overwrite a newer model choice.** `src/catalog.ts` restores the captured model blindly in `finally`, and `src/acp/client.ts` `setConfigOption` re-sends a failed save blindly. Closing it needs a compare-before-write on the durable config, and every channel needs a spec-flow contract decision: ACP offers only the unconditional `session/set_config_option` write and no read of the durable value (a session that wrote the model field itself never sees a foreign pick); the host storage has no conditional write (§3.1); a lock file or helper daemon would be a production sidecar requiring explicit spec-flow approval (docs/adr/0005, docs/adr/0009); parsing the user's config.toml would add a new file-format dependency. Reproduction not committed as a red test, to keep the tree green: two discoveries against one Vibe home, or discovery concurrent with a user pick in another process — the later restore overwrites the newer choice. Recorded in `docs/ARCHITECTURE.md` §6.

### Remaining limits

- The marker moved-row check and its write are two operations; a row moving inside that window can still be overwritten (needs a conditional write or lock — spec-flow contract decision, ARCHITECTURE §3.1/§6).
- `acknowledge()` and the taken-path `persist()` still write without a moved-row check, deliberately: after Vibe accepted the prompt, skipping the write leaves the accepted delivery unrecorded, and the marker that would let a restart prove it may already be a foreign row's, while writing blind can erase a foreign row's marker; choosing needs a conditional write or lock (spec-flow contract decision).
- A lineage restart (`restart()`) removes the stored row without a moved-row check; guarding it would change the fork/undo/reopen flows and needs the same conditional write, so it is left unchanged (ARCHITECTURE §6).
- A fork child's first request without the `<fork-notice>` keeps the old late-event race (needs host cooperation).
- `test/lib/file-store.ts` carries two lint warnings (`no-unknown-returns`, `no-unknown-parameters`) mandated by the frozen `SessionStore` signatures — the same classes as `MemoryStorage` in `test/lib/harness.ts`.
- PR #3's Ubuntu and Windows Verify legs are green; live acceptance rigs remain unrun. The parent integrated full suite passes; the corrected isolated dual-plugin observation passed all 14 checks and is recorded in ticket 01.

### Verification (this slice)

- Focused batches, all 0 fail: sessions/shared-store/fork-rewind/cross-process 267 pass/3 skip; catalog/bridge-node/client-error/allowance 83 pass/4 skip; process/ownership/teardown/bridge-auth/bridge-endpoint 26 pass/15 skip; host-tools 134 pass; idle 14 pass; final 9-file batch 371 tests/7 skip/0 fail.
- `bun run typecheck` clean; `bun run dup` 42 clones, no baseline change; `bun run lint` exit 0; `bun run architecture:check` strict 7/7.
- Follow-up slice, all 0 fail: shared-store 17 pass; sessions 190 pass/3 skip alone and 303 pass/3 skip in the 306-test batch with cross-process/allowance/client-error/fork-rewind (113 pass alone); bridge-node/idle/catalog 46 pass/4 skip; host-tools 134 pass. `bun run typecheck` clean; `bun run dup` 42 clones (the three new fixtures first pushed it to 44; deduplicated into one shared `AfterMarker` storage, back to baseline); `bun run lint` exit 0, no warnings in the changed regions; `bun run architecture:check` strict 7/7.
- Parent independent focused run: 137 pass/0 fail across shared-store/cross-process/allowance/client-error/fork-rewind/bridge-node; typecheck, dup 42, Archgate 7/7 and diff check clean. Integrated `bun run check`: 1241 pass, 28 skip, 0 fail across 1269 tests in 50 files. Two elicitation timeouts were traced to test setup missing activation's bridge-ready precondition and fixed without production timing changes; all 29 elicitation tests then passed.

