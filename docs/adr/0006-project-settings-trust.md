---
Status: accepted
---

# Project-sourced plugin options never select executables or tool posture

## Context

A cloned project's `opencode.json` can set this plugin's options, so any option that chooses an executable or a tool
posture lets a repository choose what runs inside the user's OpenCode. The zero-trust review (ARCHITECTURE §7, findings
F1/F5) reproduced three paths at the settings and activation seams: `binary`, `args`, `bridgeBinary`, `toolMode`
and `hostTools` were read from plugin options; an empty `OPENCODE_CONFIG_DIR` made the settings path relative, so a
working-directory entry (a direnv in a cloned project, say) could hand the plugin a settings file it chose; and the TUI
entrypoint probed `options.binary` directly, executing a project-chosen path with `--version`.

## Decision

`binary`, `args`, `bridgeBinary`, `toolMode` and `hostTools` are read from the global `r3dlex-mistral-acp.json`
alone, beside the existing file-only keys; the same key in plugin options is ignored with one warning that names the
file. `prestart` and `idleTimeout` remain readable from options: they time a child whose executable and tool posture
the file already chooses, so they select no executable and weaken no permission posture. An empty
`OPENCODE_CONFIG_DIR` is treated as unset, so the settings file never resolves relative to the working directory. The
TUI startup probe reads the binary through the same resolved settings as activation. ARC-003 checks the file-only list,
the absence of option copies and the empty-override reading statically; the settings, activation and TUI suites carry
the runtime evidence.

## Considered options

- Keep honouring the options and only warn: rejected because the executable would still run; a warning after the fact
  is not a boundary.
- Make every key file-only, `prestart` and `idleTimeout` included: rejected for lack of evidence. Neither selects an
  executable nor weakens tool permission posture, and removing them from options breaks existing operator
  configurations without a security gain.
- Match the host's `??` reading of an empty `OPENCODE_CONFIG_DIR`: rejected because that reading keeps the empty
  value, which makes the path relative to the working directory — exactly the bypass this decision closes. The plugin
  reads its file from the global directory alone.

## Consequences

- Operator configs that set `binary`, `args`, `bridgeBinary`, `toolMode` or `hostTools` in `opencode.json`
  stop applying; each earns a warning naming `r3dlex-mistral-acp.json`, and the value must move there.
  `prestart` and `idleTimeout` options keep working.
- The opt-in live rigs under `tools/acceptance/` now write `r3dlex-mistral-acp.json` inside their own isolated config
  directory, beside their `opencode.json`, and keep only `prestart` in plugin options where a rig uses one. Neither CI
  nor the test suite runs them, so the migration is verified statically only and a live run remains pending.
- ARC-003 enforces the static invariants; dedicated red/green fixtures in test/architecture-rules.test.ts land with ticket 06. Runtime evidence stays with the settings,
  activation and TUI suites, because a static rule cannot prove what a probe executes.
