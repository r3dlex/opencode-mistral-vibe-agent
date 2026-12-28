# structured-auth-recovery: Classify authentication and stale-turn recovery from structured evidence rather than child-controlled text.

**Blocked by:** spec/opencode-vibe-agent-rust--auth-resend

**Status:** blocked

**Kind:** behavior

The narrowed classifier in the current branch is retained. Structured error codes replace text matching where the runtime provides them; account checks cannot remain stale after expiry; raw RPC matching remains exact for stale turns.

## Acceptance criteria

- [ ] Expired, unavailable, missing-key, unrelated-credential and stderr-quotation tests pass, including account refresh during a live turn. Fresh identity/account, attestation, and allowance checks run immediately before every client.prompt — initial, every stale-turn resend attempt, compact, and mirror — per the normative contract in spec.md (active-turn credential transition contract), including its compact-specific gate inputs. Any shared earlier reading requires an explicit gate-frequency contract decision.
- [ ] Evidence names the public seam and all-call-site audit, with red/green results for the per-call-site refusal semantics, the complete pre-dispatch rollback, and the fail-closed storage exceptions exactly as specified in spec.md (active-turn credential transition contract), including initial-only seed-flag/NOTICE preservation, explicit pre-dispatch cleanup, compact abort during the gate and between gate and send without a pre-dispatch cancel, post-read option-switch refusal, pending-mirror retry with unchanged lineage and supersession after lineage advance, plus per-attempt refusal vs final exhaustion, unknown-outcome marker retention, and the next prompt re-running the identity/account gate. No gate is skipped or suppressed.
- [ ] The documentation-carrying ticket PR synchronizes docs/ARCHITECTURE.md §§3.2, 3.3, 3.4, and 5 with the compact-specific gate inputs, pre-dispatch abort semantics, independent pending-mirror intent and lineage reconciliation, and per-call-site refusal semantics while preserving the §3.1 rollback contract, and its evidence cross-links the exact spec and ticket head SHAs. G8 keeps spec and ticket prose in the spec-flow vehicle.

## Evidence

### Public seam

The real ACP wire: a scripted fake Vibe child spawned by the test harness, speaking JSON-RPC over stdio. Every assertion is about what crossed the wire — `_account/read` requests, `session/prompt` acceptances, and the errors the plugin publishes.

### Red-before (unmodified behavior)

**Round 1** — `follow()` swallowed auth/Refused errors (41 pass, 2 fail):

- "an account that becomes unavailable after the gate is re-checked on the next turn": `second.error` was `undefined` — the second turn ran on the stale `checkedModel` attestation because `follow()` swallowed the `Refused` from `decideAllowance`.
- "a follow read that fails with a credential error clears the gate for the next turn": `second.error` was `undefined` — the second turn ran because `follow()` swallowed the `AuthError` and left `checkedModel` set.

**Round 2** — `allowance()` early-returned on `checkedModel === key`, caching the gate indefinitely (42 pass, 3 fail):

- "the gate is read before every prompt, not cached per session": expected 2 `allowance.checked` events after two turns, got 1 — the second turn skipped the gate.
- "a credential that expires between turns is caught by the next turn's gate": `second.error` was `undefined` — the credential expired between turns (after the follow read succeeded), but the cached `checkedModel` skipped the gate and the prompt was dispatched.
- "a successful later turn re-reads the account rather than using a cached attestation": expected 4 `_account/read` calls after two turns, got 3 — the second turn's gate read never happened.

### Green-after (with fix)

`bun test test/allowance.test.ts test/client-error.test.ts` — 51 pass, 0 fail.
Broader sweep (allowance, client-error, cancel, compaction, connection-closed) — 107 pass, 0 fail.

### Files changed

- `src/acp/sessions.ts` — `allowance()` no longer caches: the early return on `checkedModel === key` is removed, `entry.checkedModel` is cleared before the reads and set only after they pass. The gate re-runs before every prompt. `follow()` clears `entry.checkedModel` when the post-turn account read fails with an auth error (`isAuthError`) or a §5 refusal (`Refused` from `decideAllowance`). Other failures still leave the last reading in place. Added `isAuthError` to the `./client.ts` import. Updated `Entry.checkedModel` and `allowance()` doc comments.
- `src/acp/client.ts` — added exported `isAuthError(error)` type guard beside `AuthError`.
- `docs/ARCHITECTURE.md` — §5 now states the gate reads `identity/read` and `account/read` before every prompt, not just the first.
- `test/fake/agent.ts` — added `failAccountReads` script field: fails specific 0-indexed `_account/read` calls with a chosen message and code.
- `test/allowance.test.ts` — updated the gate-frequency test to assert re-read before every prompt; four new tests under "a stale account check after the gate passed": account becomes unavailable after the gate; follow read fails with a credential error; credential expires between turns; successful later turn re-reads.
- `test/client-error.test.ts` — new test: auth-like text in stderr does not trigger the sign-in classifier.

### Design decisions

- **Narrowed classifier retained.** The `translate()` regex (`/missing api key|not signed in|invalid credential|credential rejected/i`) is unchanged. It matches the RPC error message only, never stderr.
- **Structured codes where the runtime provides them.** Admission decisions already read structured codes (`PRE_ADMISSION`, `refusedBeforeAdmission`). The runtime does **not** provide a structured code for auth failures — it answers `-32000` (generic server error) with a text message, and the `data` bag is never read (it can carry credentials). Text matching is the only available signal for auth classification; this is a genuine runtime limitation, not a choice.
- **Raw RPC stale-turn matching kept exact.** `turnStillRunning()` (`/^a turn is already running\.?$/i` on the raw message) is unchanged.
- **No account-check cache.** The gate re-runs before every prompt. `checkedModel` is preserved solely as the in-flight attestation: cleared before the reads, set only after they pass, so `attested()` can still refuse a model switch that lands during the check. `follow()` additionally clears it on auth/§5-refusal failures so a stale reading never survives a proven account change.

### Parent independent verification

- Focused allowance/client-error run: 51 pass, 0 fail.
- Full test/sessions.test.ts run: 190 pass, 3 skip, 0 fail; the worker's earlier delivery-accounting timeouts did not reproduce.
- Typecheck clean, strict Archgate 7/7, git diff --check clean.
- Integrated `bun run check`: 1233 pass, 28 skip, 0 fail across 1261 tests in 49 files; duplication passes at 42 clones with no baseline change. One spare-adoption failure in an earlier run did not reproduce in two full session-file runs or eight parallel isolated runs. Status and acceptance boxes remain unchanged for the freeze-exit observations and merged-PR convention.

### Remaining limits

- The runtime provides no structured auth error code; classification depends on the message text the runtime chooses to send. A runtime that rewords its auth errors without matching the narrowed classifier would not be recognised.
- Pre-existing lint warnings on the new `isAuthError` (`no-unknown-parameters`) match the existing `rawFailureMessage` pattern; lint exits 0.

### Contract expansion (2026-12-28)

The acceptance contract now covers every client.prompt path and the complete refused-dispatch rollback; the normative language lives in spec.md's active-turn credential transition contract, which this ticket cites instead of duplicating. This ticket remains blocked by spec/opencode-vibe-agent-rust--auth-resend until that spec lands. The documentation-carrying ticket PR then owns the ARCHITECTURE §§3.2, 3.3, 3.4, and 5 synchronization together with its src/test changes while preserving the §3.1 rollback contract, and G8 keeps spec and ticket prose in this spec vehicle and both evidence records cross-link exact-head SHAs. The existing candidate is uncommitted and is not merge evidence; its initial/mirror gate-sharing interpretation does not satisfy the normative contract. These boxes remain unchecked until a compliant implementation and evidence land through those vehicles.
