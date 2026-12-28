# Performance bottleneck survey (research)

Status: read-only survey, 2026-12-27, by an explore subagent on vibe-agent/mistral-5-0-nano.
No files changed. Paths are relative to the repository root. At survey time the
migration freeze (docs/adr/0005-migration-freeze.md, docs/SEAMS.md) was active;
only internal, behavior-preserving optimizations were candidates. Current status:
docs/adr/0009-migration-freeze-lift.md lifted the freeze; contract-bound items
still require spec-flow decisions and exact-head review.

## Ranked candidates

1. Synchronous log append on the shared event loop. src/log.ts:250 `appendFileSync`
   per line, with statSync/renameSync rotation checks; every session shares one host
   process event loop and src/notify.ts fans each notice to stderr, file and surfaces.
   Impact high under log-heavy concurrency. Freeze-safe: buffered async flush with the
   same line format and rotation semantics.
2. Bridge respawn plus tools/list handshake on every session open and reopen.
   src/acp/bridge.ts:323 builds the descriptor with a fresh nonce per sessionID;
   declared in session/new and session/load (src/acp/client.ts:495-506,
   src/acp/sessions.ts:4683,4909-4910); src/bridge.mjs:75-85 holds the list 2 s
   (HOLD_MS=2000), serialized per connection (src/acp/bridge.ts:387). The respawn and
   nonce are documented contract (ARCH §4.6) and were contract-bound at survey time;
   changes still require a spec-flow decision. The safe internal part is answering
   tools/list immediately from a precomputed per-session list.
3. Discovery refresh cost. src/catalog.ts:233 initialize handshake, :243 catalogue
   load, :252-260 one setConfigOption per model lacking inline levels, :283 restore;
   single-flighted (src/plugin.ts:823) with a 6 h cache (plugin.ts:132), but each
   refresh spawns a runtime of its own (plugin.ts:903). Impact moderate-high; the
   per-model select/read/restore is Vibe-required behavior. Safe internal part:
   in-process memoization of the discovery result.
4. Full-history replay on session/load reopen. src/acp/client.ts:501-503 replays
   history during the request; src/acp/sessions.ts:4678-4686 and :4924-4932 buffer
   every replayed message to reconcile markers. Impact high for large sessions after
   idle retirement. Contract-bound: replay is the stranded-marker evidence (ARCH §3.1);
   not cleanly freeze-safe, and idle timing is documented contract.
5. Per-turn storage persist round-trips. src/acp/sessions.ts:3890 persist() with call
   sites :2885, :3747, :4266, :6719, through the async host storage API with
   unchanged-row dedupe at :3898. Impact moderate. The inflight marker must land before
   the prompt is sent (crash-recovery contract, ARCH §3.1) and cannot be debounced.
6. Full-history render fallback on lineage break. src/model/prompt.ts:8-10 renders the
   whole visible conversation as plain text on fork/undo/restart; :397 transcript(),
   :110 per-message loop, :99 JSON.stringify. Impact moderate, worst on large sessions.
   Freeze-safe: memoize the rendered seed keyed by content hashes (render is
   deterministic per message, prompt.ts:15).
7. Bridge park plus per-frame serialization per tools/call. src/acp/bridge.ts:196-234
   park registry, :386-396 per-frame JSON.stringify and socket.write; src/bridge.mjs:70,
   :238. Impact moderate with concurrent bridged calls. Freeze-safe: coalesce socket
   writes and avoid re-serializing unchanged lists; wire format unchanged.

## Not bottlenecks despite looking suspicious

- src/acp/sessions.ts performs no synchronous fs I/O (only statSync x2 and
  JSON.stringify for hashes and ack rows); storage is the async host API.
- Catalogue refresh is single-flighted with a versioned 6 h cache, so concurrent
  activations do not multiply discovery runs.
- Normal turns do not resend history (src/model/prompt.ts:4); src/model/convert.ts
  streams O(1) per event; its JSON.stringify calls are per tool-call event only.
- Log rotation itself is rare (1 MiB cap); the per-line sync append is the cost, not
  rotation. Notice dedupe already remembers the last 256 ids (ARCH §3.11).

## Survey-time freeze summary

Safe internal optimizations: #1 async log flush, #2 immediate tools/list from a
precomputed list, #3 in-process discovery memo, #6 seed render memo, #7 write
coalescing. Contract-bound at survey time and still requiring a spec-flow decision: bridge respawn and nonce
per open, per-model setConfigOption during discovery, session/load replay, idle
retirement timing, inflight-marker write timing.

## Decision update (2026-12-28)

The ranking above is historical survey evidence, not current implementation authorization. Candidate #1 landed through ticket 10. Candidate #2 remains a contract change under ticket 14. Candidate #3 was rejected as a no-op through ticket 12; candidate #6 was rejected at the prompt-builder seam through ticket 11; candidate #7 was rejected at the named bridge seam through ticket 13. Those three decisions preserve the existing public tests and wire/refresh contracts and made no production change.
