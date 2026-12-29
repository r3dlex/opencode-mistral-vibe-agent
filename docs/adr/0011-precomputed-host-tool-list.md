---
Status: accepted
---

# Carry the host-tool list in the bridge declaration

## Context

Vibe asks `tools/list` once for each bridge connection and does not handle a later list change. The bridge previously waited for the plugin's asynchronous pipe frame for up to two seconds, even though the plugin could compute the session's advertised list when it declared the bridge. Tool names, descriptions and schemas must not be put in argv, where a process listing exposes them, and a missing or malformed list must never become a silent empty answer.

## Decision

At each session creation, load, fork and replay declaration, the plugin computes the advertised list and serializes it into the `R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS` environment entry beside the existing bridge token. The bridge validates that entry and answers `tools/list` immediately. The first valid list is authoritative for that bridge process; a later pipe frame cannot replace the list Vibe was offered.

If the entry is absent, unreadable or larger than 16,000 characters, the declaration omits it and the bridge uses the existing pipe `tools` frame and two-second hold. An absent or unreadable list in both forms fails explicitly with the existing JSON-RPC error, never with an empty fallback. A computed empty list remains a valid answer.

The token, HMAC/session binding, pipe frame shapes, endpoint placement and containment contracts are unchanged. The list is not written to argv or logged. The same-uid environment residual recorded in docs/adr/0007-local-pipe-hardening.md remains applicable.

## Considered options

- Put the JSON list in argv: rejected because process listings expose tool descriptions and schemas.
- Keep waiting for the pipe frame: rejected because it preserves the hold this ticket removes.
- Allow an unbounded environment value: rejected because spawn environment blocks are bounded; an oversized list must not cost the session its bridge, so it uses the pipe fallback.
- Use a temporary file: rejected because Windows named-pipe endpoints have no private directory and a shared-temporary-file path would reopen the ticket-03 surface.

## Consequences

The list is fixed at declaration rather than at the pipe hello. A host tool change between those points cannot alter the list already offered to Vibe; call-time validation remains fail-closed. Runtime evidence belongs at test/bridge-node.test.ts, test/host-tools.test.ts and test/idle.test.ts, with exact-head review before merge.
