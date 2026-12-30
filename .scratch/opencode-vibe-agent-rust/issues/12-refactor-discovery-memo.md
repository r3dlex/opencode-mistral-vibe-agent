# discovery-memo: Memoize the in-process discovery result without changing cache, single-flight or restore semantics.

**Blocked by:** none

**Status:** blocked

Status explanation: every placement of an in-process discovery memo either breaks the post-settle re-discovery pinned by test/catalog.test.ts:255-272 (memo inside `discover` or `singleFlight`) or suppresses the per-trigger re-reads that docs/ARCHITECTURE.md:514-526 and docs/USAGE.md:118 document for the command, the missing-model repair and the six-hour tick (memo around the refresh); wiring those triggers as the memo's invalidations leaves nothing to suppress, because activation is already gated at src/plugin.ts:842 and the tick fires at expiry.

**Kind:** refactor

A discovery refresh spawns a runtime of its own (src/plugin.ts:903) on top of the initialize handshake and catalogue load (src/catalog.ts:233, :243) and one `setConfigOption` per model lacking inline levels (:252-260) before the restore (:283). The refresh is already single-flighted (src/plugin.ts:823) behind the 6 h CATALOG_TTL_MS cache (src/plugin.ts:132, checked at :842). Add in-process memoization of the discovery result on top, preserving the 6 h cache, the single-flight and every invalidation/restore semantic (research/perf-bottleneck-survey.md, candidate #3). No behavior change.

## Acceptance criteria

- [ ] All existing public tests pass unchanged, including test/catalog.test.ts and the discovery/restore cases; no behavior assertion is added.
- [ ] The 6 h CATALOG_TTL_MS cache, the plugin.ts:823 single-flight and all invalidation/restore semantics are preserved: a refresh still re-reads after the TTL or an invalidation.
- [ ] `bun run typecheck`, `bun run test`, `bun run lint`, `bun run dup` and `bun run knip` pass.

## Work log (2026-12-27)

Analysis only: no source or test file changed and nothing committed. Status remains blocked — every placement of the requested memo either breaks a contract pinned by an existing public test or changes the refresh semantics ARCHITECTURE §3.7 documents. docs/adr/0009-migration-freeze-lift.md lifted the freeze but did not resolve those contract conflicts; a spec-flow decision among the options below is still required. The acceptance criteria above are unchanged; the conflicts are the finding.

### The premise misreads the gate at src/plugin.ts:842

- The TTL check at src/plugin.ts:842 sits only on the activation path (:842-846). The other three triggers reach `refreshCatalogue` ungated: the command (:517 `run: () => refreshCatalogue()`), the six-hour tick (:855-856, after `Effect.sleep(CATALOG_TTL_MS)`) and the missing-model event (:882 `void refreshCatalogue()`). The refresh effect (:719-820) goes straight to `discover` at :728 with no freshness check of its own.
- The code records this deliberately: the `CATALOG_TTL_MS` comment (src/plugin.ts:124-131) says the TTL "bounds activation and the background tick, in that order" — the command and the missing-model failure are not bounded by it.

### What each placement of the memo breaks

- Inside `discover` (src/catalog.ts:103), keyed by input: test/catalog.test.ts:255-272 pins the opposite. After a flight settles, an identical-input trigger must run a new discovery — `await refresh()` then `expect(discoveries(f.stateDir)).toBe(2)` (:270-271). An input-keyed memo answers the second call from the first result and the test fails.
- Inside or around `singleFlight` (src/plugin.ts:1014, wrapped at :823): the same test pins the helper — concurrent triggers share one flight (:262-266), the trigger after settle is a new discovery (:270-271) — and src/plugin.ts:1012 documents it: "The flight is forgotten when it settles, so the trigger after one finished is a new discovery."
- Around the `discover` call in the refresh effect (src/plugin.ts:726-730), suppressing the spawn within the TTL: the only placement that can keep the existing tests green (traced against the deterministic fake, not executed — no code was changed: test/activation.test.ts:486-509 would still answer `["models added: …", "no change"]` and the call-site text pin at test/plugin.test.ts:837-848 would still match), but it changes documented behavior:
  - docs/ARCHITECTURE.md:514-516 — "Four things start a refresh: activation, a six-hour timer, `/r3dlex-mistral-acp-refresh-models`, and a `Model unavailable: r3dlex-mistral-acp/<id>` session failure." Each trigger re-reads today; a within-TTL memo serves the earlier result instead.
  - docs/ARCHITECTURE.md:517-519 — the missing-model repair exists so that "resending it works after the refresh"; a memo of the catalogue that caused the failure keeps the resend failing until the TTL expires.
  - docs/ARCHITECTURE.md:525-526 and docs/USAGE.md:118 — the command "answers on every run with the ids that arrived or left" and "Looks for new Vibe models and says what changed"; a memo-served run cannot see ids that arrived inside the TTL. test/plugin.test.ts:991-995 pins the answer as "about the run that just happened".
  - src/plugin.ts:847-850 — the tick exists so that "a model the runtime added meanwhile stays unreachable" for at most one interval ("One discovery per sleep"); a memo still fresh when the tick fires (the activation flight finished after the sleep began) defers the re-read to the following tick.
  - Renewing the row on a memo-served refresh (src/plugin.ts:771-773, :784) would also break the invariant documented at src/plugin.ts:1039-1044 — `fetched` is the cache's lifetime because a discovery established the catalogue then — letting another process serve a catalogue older than the six hours docs/ARCHITECTURE.md:512 promises.
- Process-level, across activations: nothing left to suppress. An activation that discovered recently already wrote the row with a fresh `fetched` (src/plugin.ts:771-773), so the :842 gate serves it without a discovery, and a plugin reload replaces the module (docs/ARCHITECTURE.md §3.8), emptying any module-level memo.

### Wiring the triggers as "invalidation" leaves a no-op

The acceptance criterion preserves re-reads "after the TTL or an invalidation". If the command and the missing-model event are the invalidations, the only remaining consumers are activation (already gated at :842) and the tick (fires at expiry, :855): the memo never suppresses a spawn, no seam can produce red/green evidence, and the survey's cost (research/perf-bottleneck-survey.md:23-28) is untouched. The survey itself files the refresh under "Not bottlenecks despite looking suspicious" (:52-53): "Catalogue refresh is single-flighted with a versioned 6 h cache, so concurrent activations do not multiply discovery runs."

### Verified baseline (no changes made)

- `bun test --timeout 30000 test/catalog.test.ts`: 25 pass, 4 skip (Windows-only), 0 fail — including "one discovery runs at a time, and a trigger after it settled discovers again" (:255), the executed pin that a post-settle trigger re-discovers on identical input.
- `bun test --timeout 30000 test/plugin.test.ts`: 97 pass, 0 fail.
- `bun test --timeout 30000 test/activation.test.ts`: 9 pass, 0 fail.
- `bun run typecheck`: clean; `bun run architecture:check`: strict 7/7 pass.
- Full gate (`bun run check`) not run: no source or test file changed.

### Decision options (spec flow)

1. Amend the documented refresh contract — docs/ARCHITECTURE.md §3.7 "Refreshing" (:510-526), docs/USAGE.md:118, and the src/plugin.ts:124-131 and :847-850 comments — to define within-TTL suppression for the command, the missing-model repair and the tick, re-specifying the command's answer and the repair's guarantee. That is a contract change requiring a spec-flow decision under docs/adr/0009-migration-freeze-lift.md and docs/SEAMS.md:44-46; the lift permits the decision but does not choose among these options.
2. Wire the command and the missing-model event as memo invalidations and re-scope the ticket to what remains — nothing, since activation is already gated and the tick fires at expiry — and record the ticket as a no-op.
3. Re-scope the optimization to a layer whose re-read semantics are not documented contract. No such layer exists for the discovery result: src/plugin.ts:728 is its sole `discover` call site in src/.
