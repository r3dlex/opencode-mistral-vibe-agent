---
id: ARC-003
title: Project-sourced options never select executables or tool posture
domain: architecture
rules: true
files: ["src/settings.ts", "src/tui.ts"]
---

Source: docs/adr/0006-project-settings-trust.md

## Context

A cloned project's `opencode.json` can set plugin options, and an empty `OPENCODE_CONFIG_DIR` made the settings path
resolve against the working directory. Options that choose an executable or a tool posture therefore let a repository
choose what runs inside the user's OpenCode.

## Decision

`binary`, `args`, `bridgeBinary`, `toolMode` and `hostTools` are file-only, beside the existing file-only keys;
an empty `OPENCODE_CONFIG_DIR` is treated as unset; the TUI entrypoint reads the binary through the resolved settings
instead of the options directly.

## Compliance and enforcement

Rule `settings-trust` checks that `src/settings.ts` declares all ten file-only keys, copies none of the five
executable/posture keys from the plugin options, and treats an empty override as unset, and that `src/tui.ts` reads no
executable or posture key from the options directly. Dedicated valid and violating fixtures in
test/architecture-rules.test.ts land with ticket 06. What a probe executes remains runtime-test evidence in the settings, activation and TUI suites.
