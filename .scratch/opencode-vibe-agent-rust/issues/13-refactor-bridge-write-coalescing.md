# bridge-write-coalescing: Coalesce per-frame serialization and socket writes on the plugin-to-bridge pipe.

**Blocked by:** none

**Status:** resolved — spec-flow decision on 2026-12-28 rejects accept()-local memoization and write coalescing; no production change. Any Sessions-level input-keyed design requires a new spec and golden reopen evidence.

**Kind:** refactor

src/acp/bridge.ts `accept()` serializes every frame with `JSON.stringify` and calls `socket.write` per frame (~lines 385-404: the `tools` handshake frame and every `reply` result), including re-serializing an unchanged tool list. Coalesce the per-frame JSON.stringify + socket.write and avoid re-serializing unchanged tool lists; the wire format is unchanged (research/perf-bottleneck-survey.md, candidate #7).

## Acceptance criteria

- [N/A] Red/green evidence at the existing bridge seams: test/bridge-auth.test.ts and test/host-tools.test.ts pass before and after, and any new coalescing assertion is red before the change and green after.
- [N/A] The wire format is unchanged for the same frame sequence: NDJSON frames with the `kind`/`tools`/`result`/`rpcId`/`ok`/`isError`/`content` shapes, the per-session HMAC binding, and the hello/tools/call/cancel/result frames of the plugin-to-bridge pipe seam (docs/SEAMS.md).
- [N/A] `bun run typecheck`, `bun run test`, `bun run lint`, `bun run dup` and `bun run knip` pass.

## Work log (2026-12-27)

Analysis only: no source or test file changed and nothing committed. Status remains blocked — both requested changes conflict with the pinned plugin-to-bridge pipe contract (docs/SEAMS.md:34). docs/adr/0009-migration-freeze-lift.md lifted the freeze but did not resolve that contract conflict; a spec-flow decision among the options below is still required. The acceptance criteria above are unchanged; the conflict with them is the finding.

### The premise does not hold at the location the ticket names

- The ticket locates the re-serialization in src/acp/bridge.ts `accept()` (~:385-404). The `tools` closure (:385-391) serializes whatever list it is handed, once per call; the only production caller is `Sessions.onBridgeHello` (src/acp/sessions.ts:5642-5645), which hands it the result of `advertised(sessionID)` (:5643).
- `advertised()` builds a fresh array on every call (`const tools: BridgeTool[] = []` at src/acp/sessions.ts:5585, returned at :5630), and src/bridge.mjs:148-151 sends exactly one `hello` per connection, so per transport `tools()` is called once with a fresh array. No cache inside `accept()` keyed by list identity can ever hit in production; the duplication the ticket wants to remove is upstream — Sessions rebuilding the list per hello — not `accept()` re-serializing a shared one.

### The only correct realization changes wire bytes across reopen flows

- Making the list reusable across hellos means memoizing `advertised(sessionID)` per session in `Sessions`. Its inputs are mutable between two hellos for the same sessionID:
  - `this.tools.set(input.sessionID, input.tools)` runs on every request (src/acp/sessions.ts:2488-2491, "What the host offered this request; the bridge advertises the same set"), so the host can pass a different set before the next hello; the current code advertises the new set (docs/ARCHITECTURE.md:751, "the tools OpenCode passed in that request"), a session-keyed memo serves the old one.
  - `entry.forms` is cleared at child retirement (src/acp/sessions.ts:7083, "The surface belonged to that child's handshake; the next one decides again") and re-decided at the next spawn (:4498); `advertised()` reads it at :5596 to drop `question`, so a memo freezes the first hello's decision.
- Two hellos for one sessionID are a real flow: retirement deletes the hello record so "the next turn waits for a hello of its own" (src/acp/sessions.ts:7072-7075), and the reopen spawns a fresh bridge.mjs (fresh nonce per declaration, src/acp/bridge.ts:323-337) → new connection → new hello. docs/ARCHITECTURE.md:762-763 fixes the list per Vibe session open, and a reopen is a new open; the current code re-reads at each hello, a sessionID-keyed memo does not.
- Where the inputs changed between hellos, the memo sends different bytes than the current code on the plugin-to-bridge pipe — a wire behavior change on a seam whose freeze rule is "Security hardening must preserve or explicitly version the protocol" (docs/SEAMS.md:34). Under docs/SEAMS.md:34,:44-46 that is a contract change requiring an explicit spec-flow decision; docs/adr/0009-migration-freeze-lift.md lifted the freeze but did not approve this design.

### Write coalescing changes what bytes hit the socket in destroy-adjacent flows

- Today `tools()`/`reply()` hand each frame to `socket.write` synchronously (src/acp/bridge.ts:387, :394-404). Any coalescing defers at least one frame's write past the current synchronous execution, and the data handler destroys the socket synchronously after frames may already have been accepted: the auth-failure close (:433-435), the ticket-03 oversized-partial-frame close (:464-466) — reachable in the same data chunk as a valid hello, where today the tools frame has already been written to the kernel before the destroy runs, while a coalesced frame is still in userspace and is discarded with the socket — and `stop()` (:478-496).
- The same-chunk hello+oversize flow is reachable by a peer holding a valid session token — the documented same-uid stolen-token residual (test/bridge-auth.test.ts:163-198; docs/ARCHITECTURE.md:1063) — so what bytes that peer receives changes. A change to what bytes hit the socket is a contract change, not a refactor.
- A coalescing design that flushes before every destroy could preserve the bytes — but then no seam-observable behavior differs at all, which is the next finding.

### The demanded red/green assertion is unobservable at the named seams

- The ticket requires any new coalescing assertion to be red before and green after at test/bridge-auth.test.ts and test/host-tools.test.ts. Those seams deliver a byte stream over a real socket (host-tools additionally spawns the real bridge.mjs); write batching and serialization counts are not deterministically observable there. Asserting them means intercepting `socket.write` or `JSON.stringify` — mocking, which WORKFLOW.md:21 and AGENTS.md:111 forbid ("do not mock modules").
- So a byte-preserving coalescing change cannot produce the required red-before evidence at the existing seams, and a change that can produce red-before evidence there (frames dropped on destroy) is a contract change. The acceptance criteria are unsatisfiable as written without a spec-flow contract decision.

### Verified baseline (no changes made)

- `bun test test/bridge-auth.test.ts test/bridge-node.test.ts test/idle.test.ts`: 26 pass, 1 skip, 0 fail (27 tests across 3 files).
- `bun test test/host-tools.test.ts`: 134 pass, 0 fail (680 expect() calls).
- Full gate (`bun run check`, `bun run architecture:check`) not run: no source or test file changed.

### Decision options (spec flow)

1. Amend research/perf-bottleneck-survey.md candidate #7 to record that its premise does not hold at the code level, as candidates #3 and #6 were recorded through tickets 12 and 11.
2. If the per-hello rebuild is worth removing, spec a `Sessions`-level memo of `advertised()` keyed on its actual inputs (the stored tools array identity, forms presence, mode, allowlist) with red/green evidence at the reopen seams (test/idle.test.ts, test/host-tools.test.ts) proving byte-identical frames across a tools change and a forms change — that design lives in src/acp/sessions.ts, not `accept()`, and touches documented §4.6 behavior, so it needs the spec flow.
3. If write coalescing is wanted, it needs a golden-replay evidence plan at the pipe seam (the docs/SEAMS.md:32 standard) and an explicit spec-flow decision on whether write timing adjacent to destroy is contract.

### Spec-flow decision (2026-12-28)

Chose option 1 for survey candidate #7. The accept()-local cache cannot hit, and deferred writes can change destroy-adjacent wire bytes; the demanded red/green signal is unavailable without forbidden mocking. The original coalescing acceptance criteria are withdrawn and production code remains unchanged. Options 2 and 3 are not approved here: any Sessions-level input-keyed list memo or write-timing change needs a new spec/ticket with byte-identical golden reopen and destroy evidence.
