---
id: ARC-004
title: Local pipe hardening — private endpoint, bounded frames, preserved auth
domain: architecture
rules: true
files: ["src/acp/bridge.ts", "src/bridge.mjs"]
---

Source: docs/adr/0007-local-pipe-hardening.md

## Context

The bridge pipe is a zero-trust seam (ARCHITECTURE §7): any local process is a hostile
peer. Ticket 03 requires private endpoint placement, bounded NDJSON buffers, and
preservation of the HMAC/session binding. Some invariants are statically checkable;
others (same-uid stolen-token resistance) are not and remain a documented residual.

## Decision

On non-Windows platforms the bridge socket always lives inside a private directory
created mode 0700 and is chmod 0600 after bind — never directly in a shared temp root.
Both sides bound their NDJSON buffers at `MAX_FRAME_BYTES` and close the connection on
overflow. The HMAC/session binding and wire frame shapes are unchanged.

## Compliance and enforcement

Rule `local-pipe-hardening` checks `src/acp/bridge.ts` and `src/bridge.mjs` for:
(1) `bridgeEndpoint` always returning a `directory` on non-Windows, (2) `mkdirSync`
with mode `0o700` for the endpoint directory, (3) `chmodSync` with `0o600` on the
socket after listen, (4) `MAX_FRAME_BYTES` exported from bridge.ts and defined in
bridge.mjs, and (5) a buffer-bound check that destroys the socket on overflow in both
files. Dedicated valid and non-conforming fixtures in test/architecture-rules.test.ts land with ticket 06.
Runtime evidence (actual directory/socket modes, oversized-frame refusal) stays with the
bridge auth/endpoint suites, because a static rule cannot prove what the OS enforces.
