# compaction-buffer-seam: which seam supplies OpenCode's configured compaction.buffer to the server for the ticket 16 notice?

**Blocked by:** none

**Status:** ready-for-agent

## Decision

Recorded from the verified review of the separate pr16 worktree: the staged helper is faithful to
ticket 16 but has zero runtime callers, so the §3.11 notice does not fire and the staged change must
not land as the ticket's resolution. The notice needs OpenCode's configured `compaction.buffer` on
the server side, and no existing server seam exposes it:

- Server `Plugin.Context` has no config domain or client, and hook payloads carry no
  `compaction.buffer`; the `compaction` hook is an existing frozen subscription (docs/SEAMS.md:31).
- TUI `Context` has `client.config.get()` whose `ConfigGetOutput` can include
  `compaction.buffer`. Using it means deciding in the TUI process, contrary to ARCH §3.11, where
  the plugin's single `Notifier` decides and publishes and the TUI only toasts (§3.10), or adding a
  versioned TUI→server RPC across the frozen host hooks/RPC seam.
- Reading `opencode.jsonc` from disk in the server is a new trust seam: it requires a why-ADR, an
  Archgate ADR with an executable rule, red-before/green-after fixtures and a runtime protocol test,
  and it collides with the project-config distrust in docs/adr/0006-project-settings-trust.md and
  ARCH §7, where a cloned project's config is a hostile peer.

## Evidence

- Verified review decision in this spec flow: the helper and tests staged in pr16
  (`src/model/limits.ts`, `src/notices.ts`, `test/limits.test.ts`, `test/notices.test.ts`,
  `test/catalog.test.ts`) are unwired; the preserved patch `ticket16-unwired.patch` (284 lines,
  5 files) stays in session scratch outside this branch.
- docs/SEAMS.md:31 freezes the host hooks and RPC seam: hook names, headers and payload shapes stay
  stable.
- docs/ARCHITECTURE.md §3.3: the `compaction` hook answers OpenCode's ask, and a Vibe-side
  compaction is not mirrored into OpenCode's history. §3.11: notices are decided by the plugin's
  `Notifier`. §3.10: the TUI toasts them. §3.12 and §7: project-reachable config is distrusted.
- docs/adr/0006-project-settings-trust.md: project-sourced options never select executables or tool
  posture; ARC-003 enforces the file-only keys.
- docs/adr/0009-migration-freeze-lift.md: contract changes (tickets 14-17) proceed only behind the
  frozen seams with red/green evidence and exact-head review; no gate is weakened.
- research/auto-compaction-threshold-race.md findings 4-5 and recommendation 3: the threshold race
  the notice must surface.

## Options

1. Host/upstream-provided `compaction.buffer` at the existing server activation/hook seam: the host
   supplies the configured buffer in a payload the server already receives, so the server decides and
   emits the §3.11 notice with no new trust seam and no TUI-side decision.
2. Versioned TUI→server RPC that preserves server-decides: the TUI reads `client.config.get()` and
   forwards the buffer over a new versioned RPC; the server still decides and emits the notice. A
   contract change on the frozen seam under the docs/adr/0009 change-request flow.
3. Server reads `opencode.jsonc` from disk: a new trust seam requiring the full ADR, fixture and
   protocol-test set, colliding with project-config distrust. Explicit trust ADRs required; not a
   silent workaround.
4. TUI-side decision via `client.config.get()`: the TUI decides whether the notice fires, contrary
   to ARCH §3.11. An explicit contract ADR is required; not a silent workaround.

## Recommendation

Prefer option 1, host/upstream-provided `compaction.buffer` at the existing server activation/hook
seam. Fall back to option 2, a versioned TUI→server RPC that preserves server-decides, when upstream
cannot provide it. Options 3 and 4 go through explicit trust/contract ADRs in the spec flow and must
not land as silent workarounds. Until the Answer is resolved, ticket 16 stays blocked and no unwired
helper lands on any spec branch.

## Answer

Unresolved. The spec-flow decision on which seam supplies `compaction.buffer` to the server is
still open.
