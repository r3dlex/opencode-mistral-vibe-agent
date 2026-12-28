# local-pipe-hardening: Harden the local bridge against impersonation, cross-user endpoint access and unbounded input.

**Blocked by:** none

**Status:** blocked (same-uid stolen-token residual, F10 — see below)

**Kind:** behavior

F3, F4 and F10 have protocol reproductions. The design adds private endpoint placement and bounded NDJSON buffers without breaking the existing HMAC/session binding. Same-uid residual risk is documented rather than denied.

## Acceptance criteria

- [x] Bridge auth/endpoint/host-tool suites pass, including socket-mode and oversized-frame cases. (155 pass, 1 skip — the skip is the documented stolen-token residual below.)
- [ ] Stolen-token impersonation refusal — **BLOCKED**: not feasible safely cross-platform. See residual below.
- [x] Evidence names the public seam, red-before result and green-after result; no gate is skipped or suppressed.

## Implemented controls (F3, F4 — green)

### Private endpoint placement (F3 — cross-user endpoint access)

- `bridgeEndpoint` in `src/acp/bridge.ts` now ALWAYS returns a private directory on non-Windows, even when the bare socket path would fit in the shared temp root. The directory is named `r3dlex-mistral-acp-<name>` under the platform temp directory (or `/tmp` when the path exceeds `sun_path`).
- `start()` creates the directory with `mkdirSync(directory, { mode: 0o700 })` and chmods the socket to `0o600` after `server.listen()` via `chmodSync(this.path, 0o600)`.
- Windows named pipes carry no mode bits; their default ACL grants access to the creating user only.

**Red before:** `test/bridge-endpoint.test.ts` expected `endpoint.directory` to be undefined when the path fit — 4 tests failed. **Green after:** all endpoint tests pass; `test/bridge-auth.test.ts` verifies the actual directory mode is 0700 and socket mode is 0600 on disk.

### Bounded NDJSON buffers (F4 — unbounded input)

- `MAX_FRAME_BYTES` (1 MiB) exported from `src/acp/bridge.ts` and defined in `src/bridge.mjs`.
- Plugin side (`src/acp/bridge.ts` `accept()`): after draining complete lines, if the remaining buffer exceeds `MAX_FRAME_BYTES`, the socket is destroyed. The close fails exactly the parks that transport carried.
- Bridge side (`src/bridge.mjs`): same bound on the plugin socket (destroys socket on overflow) and on stdin (exits with code 1 on overflow).

**Red before:** `MAX_FRAME_BYTES` did not exist; the import failed. **Green after:** `test/bridge-auth.test.ts` verifies oversized frames and trickle attacks close the connection before binding.

### HMAC/session binding and wire contracts preserved

- The token is still HMAC-SHA256 of the session id under a per-generation secret, still travels only in env, and a hello naming another session is still closed before binding. No wire frame changes shape.

## Residual risk (F10 — stolen-token impersonation, SAME UID) — TICKET REMAINS BLOCKED

**The threat:** a malicious process running as the same user reads the bridge child's environment (`/proc/<pid>/environ` on Linux, `ps eww` on macOS) to recover the session token, reads the socket path from argv, and connects to impersonate the bridge.

**Why it cannot be fixed safely cross-platform:**

1. **Kernel peer identity does not help against same-uid.** `SO_PEERCRED` (Linux) and `getpeereid`/`LOCAL_PEERCRED` (macOS) return the connector's uid and pid. A same-uid thief matches both — the thief *is* the same uid. This was investigated and explicitly does NOT stop a same-uid thief.
2. **No available secret channel excludes same-uid.** argv is public (process listings). env is same-uid readable. The plugin does not spawn the bridge child — Vibe does, from the `mcpServers` descriptor — so the plugin cannot pass an inherited fd or set up a post-spawn secret channel that a same-uid thief cannot also read.
3. **Challenge-response does not help.** The thief has the token and can compute any HMAC the legitimate bridge can compute.
4. **`bun:ffi` for peer credentials** was considered and rejected: it adds FFI complexity and fragility for a check (uid/pid matching) that cannot distinguish a same-uid thief.

**What would be required:** OS-level process isolation — separate uids, sandboxing (seatbelt/apparmor), or a kernel-mediated IPC with per-process ACLs — none of which this plugin can provide.

**Test evidence:** `test/bridge-auth.test.ts` contains a skipped test `RESIDUAL ticket-03: a same-uid thief who steals the token from the environment is refused` documenting the exact residual. It is skipped (not weakened) because the behavior it asserts is not yet implementable.

## Archgate enforcement

- Why-ADR: `docs/adr/0007-local-pipe-hardening.md`
- Archgate ADR: `.archgate/adrs/ARC-004-local-pipe-hardening.md` with rules in `.archgate/adrs/ARC-004-local-pipe-hardening.rules.ts`
- Worker-reported red/green fixtures (not present at this head; dedicated fixtures land with ticket 06): `test/architecture-rules.test.ts` (8 fixtures: 1 valid, 7 non-conforming)
- Strict architecture check: 7/7 passing

## Files changed

- `src/acp/bridge.ts` — private directory always, chmod 0600, MAX_FRAME_BYTES export, bounded buffer
- `src/bridge.mjs` — MAX_FRAME_BYTES, bounded plugin socket buffer, bounded stdin buffer
- `test/bridge-endpoint.test.ts` — updated for always-private-directory shape
- `test/bridge-auth.test.ts` — socket mode test, oversized frame tests, skipped stolen-token residual test
- `test/architecture-rules.test.ts` — worker-reported ARC-004 fixtures; not present at this head and deferred to ticket 06
- `.archgate/adrs/ARC-004-local-pipe-hardening.md` — new
- `.archgate/adrs/ARC-004-local-pipe-hardening.rules.ts` — new
- `docs/adr/0007-local-pipe-hardening.md` — new
- `docs/ARCHITECTURE.md` — §4.6 and §7 updated
