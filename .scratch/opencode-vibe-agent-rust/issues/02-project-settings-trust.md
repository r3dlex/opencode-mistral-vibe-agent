# project-settings-trust: Prevent project-controlled configuration from selecting executables or weakening containment, billing and tool permissions.

**Blocked by:** none

**Status:** resolved

**Kind:** behavior

F1 and F5 from the zero-trust review are reproduced at the settings/public activation seam. Project-sourced binary, args, bridgeBinary, toolMode and hostTools are refused or explicitly made file-only; empty OPENCODE_CONFIG_DIR cannot resolve settings relative to cwd. FILE_ONLY protections cannot be bypassed by plugin options or project files.

## Acceptance criteria

- [x] Red tests fail on the current tree and pass after the fix; settings and activation suites pass on both platforms.
- [x] Evidence names the public seam, red-before result and green-after result; no gate is skipped or suppressed.
## Evidence (2026-12-27, ticket-02 implementation agent; historical macOS-leg worker record; test/architecture-rules.test.ts is not present at this head and lands with ticket 06)

Public seams: resolveOptions / configDirectory / settingsPath (test/settings.test.ts), plugin activation
(test/activation.test.ts), TUI startup (test/tui.test.ts), and the static rule ARC-003
(test/architecture-rules.test.ts plus bun run architecture:check).

Red before (unmodified tree, new tests in place):
- bun test test/settings.test.ts test/architecture-rules.test.ts test/tui.test.ts → 84 pass, 17 fail: the
  empty-override cases, the per-key file-only cases (binary, args, bridgeBinary, toolMode, hostTools), the
  toolMode/hostTools mode cases, and the TUI toast/notices cases all fail on the old reading.
- bun test test/activation.test.ts → 8 pass, 1 fail: "activation ignores them with a warning and never runs the
  executable they name" fails because the binary option is honored and no file-only warning exists.
- bun run architecture:check → exit 1; ARC-003 settings-trust reports 6 violations (FILE_ONLY missing binary, args,
  bridgeBinary, toolMode, hostTools; empty OPENCODE_CONFIG_DIR kept as a directory).

Green after:
- bun test over settings, activation, tui, config, coexistence, architecture-rules, plugin, locate, host-tools →
  406 pass, 0 fail.
- bun run architecture:check → pass, 6/6 rules in strict mode.
- bun run typecheck → clean. bun run lint → exit 0 with no new anti-slop warnings (the only new warning instance is
  the triple-slash reference every .archgate rules file carries, ARC-001/002 and GEN-001/002 included).

## Compatibility consequences

- binary, args, bridgeBinary, toolMode and hostTools in opencode.json plugin options are now ignored with one warning
  each naming r3dlex-mistral-acp.json; values must move to that file. prestart and idleTimeout options keep working:
  evaluated against the boundary, they time a child whose executable and tool posture the file already chooses, so they
  select no executable and weaken no permission posture (docs/adr/0006-project-settings-trust.md).
- An empty OPENCODE_CONFIG_DIR now falls back to XDG_CONFIG_HOME / ~/.config instead of resolving the settings file
  relative to the working directory.
- The TUI startup probe no longer executes options.binary; it reads the binary through resolveOptions and the file.
- User-facing refusal and placeholder messages that told operators to set these keys as plugin options now name
  r3dlex-mistral-acp.json (src/plugin.ts, src/config.ts, src/runtime/locate.ts), with the pinning tests updated.
- tools/acceptance/ live rigs no longer pass these keys as plugin options: the static migration of 2026-12-27 writes
  r3dlex-mistral-acp.json inside each rig's own isolated config directory, beside its opencode.json, and keeps only
  prestart in plugin options where a rig uses it. canned-live.mjs also moved its `env` setting there from the pre-rename
  vibe-agent.json name, which the plugin no longer reads. The rigs stay opt-in (neither CI nor the suite runs them) and
  live verification remains pending: no live OpenCode or Vibe run was made, only node --check on the modified .mjs files
  and git diff --check.

## Acceptance-rig migration (2026-12-27, static only)

The opt-in rigs under tools/acceptance/ were migrated to the file-only contract without a live run:

- canned-live.mjs: `binary`, `bridgeBinary` and `env` moved out of the opencode.json plugin options (and the
  pre-rename vibe-agent.json) into `<run>/xdg/config/opencode/r3dlex-mistral-acp.json`; the plugins entry keeps no
  options. The `env` check now names r3dlex-mistral-acp.json.
- live-drive.mjs: `binary`, `bridgeBinary` and the `--host-tools` value moved into
  `<run>/xdg/config/opencode/r3dlex-mistral-acp.json`; `prestart` stays in the plugin options.
- live-session.mjs: `binary`, `bridgeBinary`, the `--host-tools` value and `--tool-mode` moved into
  `<run>/xdg/config/opencode/r3dlex-mistral-acp.json`; the plugins entry keeps no options.
- run-acceptance.mjs `--target real`: `binary`, `args`, `hostTools: ["subagent"]` and `bridgeBinary` moved into
  `<run>/xdg/config/opencode/r3dlex-mistral-acp.json`; the plugins entry keeps no options. The poc target writes no
  plugin options and is unchanged.
- tools/acceptance/README.md records the file-based contract; docs/adr/0006-project-settings-trust.md records the
  migration in its Consequences.

Checks run: node --check on the four modified .mjs files and git diff --check. Live verification remains pending: no
live OpenCode or Vibe run was made, so no rig is claimed to pass and no live-rig acceptance evidence is added here.

## Acceptance-rig functional identity follow-up (2026-12-27, static only)

The rigs' functional old-identity references were aligned with the final namespace: provider/model prefixes, note-marker filters, command names, the host-tools skill id, bridge pipe prefix and rig-owned tap/settings-provenance names. Vibe-owned runtime/env names, bare model ids, historical comments and check ids were preserved.

Red/green evidence: the new test/acceptance-rig-identity.test.ts failed 2 of 3 tests before the rig edits (retired tokens present and 17 final tokens missing), then passed 3/3 after. The parent independently reran it at 3 pass/0 fail, ran node --check successfully on all six modified .mjs rigs, and confirmed git diff --check is clean. The worker also reported clean typecheck, knip and dup. This is a source-contract test, not proof of live marker emission, provider model publishing, command dispatch or pipe naming; no live OpenCode/Vibe run was made.

## Remaining verification

PR #3 merged the implementation at 70d97df after green Ubuntu and Windows Verify legs on fecf10a. The Windows log names test/activation.test.ts and test/settings.test.ts and reports 1248 pass / 0 fail, so the platform acceptance criterion is met. Live OpenCode/Vibe rig behavior remains unverified and is recorded as residual verification debt, not claimed by this ticket.
