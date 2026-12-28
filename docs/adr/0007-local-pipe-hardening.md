---
Status: accepted
---

# Local pipe hardening: private endpoint, bounded frames, and the same-uid residual

## Context

The host-tool bridge (ARCHITECTURE §4.6) lets a Vibe session call OpenCode's native tools
through a local pipe. The zero-trust review (ARCHITECTURE §7) names this seam — "Bridge to
plugin pipe: any local pipe client" — and ticket 03 requires private endpoint placement,
bounded NDJSON buffers, and an investigation of stolen-token resistance. Three findings
had protocol reproductions:

- **F3 (cross-user endpoint access)**: before this change, when the bare socket path fit
  `sun_path`, the socket sat directly in the shared temp root with default mode bits. Any
  local user could connect to it. The HMAC token was the only barrier, and the token
  travels in the child's environment, which same-uid processes can read.
- **F4 (unbounded input)**: both sides accumulated NDJSON bytes in a string with no
  bound. A peer that never sent a newline could grow the buffer without limit.
- **F10 (stolen-token impersonation)**: a same-uid process can read the bridge child's
  environment (`/proc/<pid>/environ` on Linux, `ps eww` on macOS) to recover the session
  token, read the socket path from argv, and connect to impersonate the bridge.

## Decision

1. **Private endpoint placement.** On non-Windows platforms the socket always lives
   inside a directory created mode 0700, named `r3dlex-mistral-acp-<name>` under the
   platform temp directory (or `/tmp` when the path would exceed `sun_path`). The socket
   inside it is chmod 0600 after bind. A socket directly in a shared temp root is never
   produced. Windows named pipes carry no mode bits; their default ACL grants access to
   the creating user only, which is the same guarantee the 0700 directory provides on
   POSIX.

2. **Bounded NDJSON buffers on both sides.** `MAX_FRAME_BYTES` (1 MiB) bounds the
   undrained buffer on the plugin side (`src/acp/bridge.ts`) and on both inputs of the
   bridge side (`src/bridge.mjs`: the plugin socket and stdin). After complete lines are
   drained, a remainder over the bound closes the connection — the plugin destroys the
   socket, the bridge destroys the plugin socket or exits on stdin overflow. The close
   fails exactly the parks that transport carried, preserving the existing fail-closed
   semantics. 1 MiB covers every tool result this plugin sends with wide margin.

3. **HMAC/session binding and wire contracts preserved.** The token is still an
   HMAC-SHA256 of the session id under a per-generation secret, still travels only in
   the environment, and a hello that names another session is still closed before it
   binds. No wire frame changes shape; the change is transport hardening only, so no
   security-versioned wire change is needed.

4. **Stolen-token residual documented, not denied.** Kernel peer identity
   (`SO_PEERCRED` on Linux, `getpeereid`/`LOCAL_PEERCRED` on macOS) returns the
   connector's uid and pid. A same-uid thief matches both — the thief *is* the same uid.
   No channel available to this plugin carries a secret a same-uid thief cannot also
   read: argv is public (process listings), env is same-uid readable, and the plugin
   does not spawn the child (Vibe does, from the descriptor) so it cannot pass an
   inherited fd or set up a post-spawn secret channel. Refusing a same-uid thief
   requires OS-level process isolation — separate uids, sandboxing, or a kernel-mediated
   IPC with per-process ACLs — that this plugin cannot provide. The ticket therefore
   remains **blocked** on F10; the residual is exactly: a malicious process running as
   the same user can read the bridge child's environment, recover the session token, and
   impersonate the bridge. The private directory and socket mode stop cross-uid attacks;
   they do not stop same-uid attacks.

## Considered options

- **Keep the socket in the shared temp root when the path fits**: rejected because any
  local user could reach the socket; the HMAC token was the only barrier and it travels
  in a same-uid-readable channel.
- **Use `SO_PEERCRED`/`getpeereid` via `bun:ffi` to verify the peer**: investigated and
  rejected as a same-uid defense. It returns uid/pid, which match the thief. It could
  serve as defense-in-depth against cross-uid connections that bypass directory
  permissions, but the 0700 directory already provides that guarantee without FFI
  complexity and fragility. Not claiming it stops a same-uid thief.
- **Pass the token through an inherited fd instead of env**: rejected because the plugin
  does not spawn the bridge child — Vibe does, from the `mcpServers` descriptor. The
  plugin cannot create or pass file descriptors to a process it does not spawn.
- **Derive the token from a per-connection challenge**: rejected because the thief has
  the token and can compute any HMAC the legitimate bridge can compute.

## Consequences

- The endpoint shape changes: `bridgeEndpoint` now always returns a `directory` on
  non-Windows. The sweep (`sweepStaleEndpoints`) already handles both the directory
  shape and the legacy bare-socket shape, so old leftovers are still cleaned up.
- ARC-004 enforces the statically checkable invariants: private directory always
  returned, mode 0700 on creation, mode 0600 on the socket after bind, and
  `MAX_FRAME_BYTES` present on both sides. Dedicated red/green fixtures in
  `test/architecture-rules.test.ts` land with ticket 06.
- Ticket 03 stays blocked on the same-uid stolen-token residual (F10). The private
  directory, socket mode, and bounded buffers are implemented and tested; full
  stolen-token refusal is not feasible safely cross-platform without OS-level isolation.
