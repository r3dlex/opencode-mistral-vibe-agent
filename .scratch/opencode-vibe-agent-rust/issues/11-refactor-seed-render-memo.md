# seed-render-memo: Memoize the full-history seed render in the prompt builder.

**Blocked by:** none

**Status:** resolved — spec-flow decision on 2026-12-28 rejects memoization at src/model/prompt.ts; no production change. A stable-message-identity proposal requires a new ticket and red/green evidence.

**Kind:** refactor

src/model/prompt.ts `transcript()` (~line 397) renders the full visible conversation as plain text on fork/undo/restart lineage breaks (the seed path, prompt.ts:8-10); the render is deterministic per message (prompt.ts:15) but is recomputed on every read, through a per-message loop (:110) and JSON.stringify (:99). Memoize the rendered seed keyed by per-message content hashes (research/perf-bottleneck-survey.md, candidate #6). No behavior change.

## Acceptance criteria

- [N/A] All existing public tests pass unchanged; a refactor ticket preserves the existing public tests and requires no behavior assertion (docs/agents/issue-tracker.md).
- [N/A] Cache keys are per-message content hashes, so a changed or newly delivered message invalidates only what changed.
- [N/A] `bun run typecheck`, `bun run test`, `bun run lint`, `bun run dup` and `bun run knip` pass.

## Work log (2026-12-27)

Analysis only: no source or test file changed and nothing committed. Status remains blocked — the requested memoization conflicts with the laziness contract pinned by an existing public test. docs/adr/0009-migration-freeze-lift.md lifted the freeze but did not resolve that contract conflict; a spec-flow decision among the options below is still required. The acceptance criteria above are unchanged; the conflict with them is the finding.

### Why cross-request hits need content-derived keys

- Each request carries fresh prompt objects: `src/model/language-model.ts:111` builds one `RunInput` per request with `prompt: options.prompt`, so object-identity memoization (a `WeakMap`) cannot hit across requests.
- Within a request the seed is read only once: `.seed` appears only at `src/acp/sessions.ts:1480` (`plan.seed()` in `promptText`) and `:3264` (the lazy closure), via `promptText` `:2329` ← `systemText` `:4076` ← `start` `:3306`. Same-object memoization therefore has no target.

### The two-read mechanism on a cold cache

- `test/prompt.test.ts:223` ('a later turn does not render what only the seed reads', from commit `c5037fd`) pins exactly one content read on the first seed build with an enumerable index getter: reads = 0 after `transcript()`, 1 after the first `.seed`, 1 after a repeat read.
- A content-hash key must be computed before the render to skip it. `JSON.stringify` on the content array fires the getter once and the `textOf` loop fires it again, so a hash-then-render pass reads twice on a cold cache — `:223` would see reads = 2 instead of 1, and the acceptance criterion 'All existing public tests pass unchanged' forbids changing that test.

### Why the key pass costs at least as much as the render pass

- An exact per-message content hash must capture every field the render reads, including serializing tool-call and tool-result inputs and outputs — the same `JSON.stringify` work the survey lists as the cost (`.scratch/opencode-vibe-agent-rust/research/perf-bottleneck-survey.md` candidate #6; `src/model/prompt.ts:99`, `:110`). The key pass therefore costs at least the render pass, so memoization keyed by content hashes cannot save work on cache hits.
- A fused single-pass design would have to duplicate `textOf` field-reading logic; a drifted copy returns wrong cached renders (a behavior change) and adds new duplication against the `dup` gate.

### Verified baseline (no changes made)

- `bun test test/prompt.test.ts`: 25 pass, 0 fail.
- Getter scenario from `test/prompt.test.ts:223` against the real `transcript()`: reads = 0 / 1 / 1 (after `transcript()`, after the first `.seed`, after a repeat read).
- Mechanism check: `JSON.stringify` fires an enumerable array-index getter once; the render loop fires it again (2 reads for a hash-then-render pass).
- Full gate (`bun run check`, `bun run architecture:check`) not run: no source or test file changed.

### Decision options (spec flow)

1. Relax the `:223` laziness contract (allow a key-computation read before the first render) and amend the public test — changes the acceptance criteria above.
2. Drop content-hash keying; memoize by object identity — keeps all tests green but cannot hit across requests.
3. Re-scope the optimization to the layer with stable message identity (`src/acp/sessions.ts` stored ids) — outside `src/model/prompt.ts` and outside this ticket.

### Spec-flow decision (2026-12-28)

Rejected at the named prompt-builder seam. Content hashing cannot save work without breaking the exactly-one-read contract, and object identity cannot hit across fresh request objects. The original content-hash acceptance criteria are withdrawn; the public laziness test and production code remain unchanged. Option 3 is not approved by this ticket: any stable-message-identity proposal needs a new ticket that names the immutable identity, proves cross-request hits without extra content reads, and supplies red/green evidence at the existing seam.