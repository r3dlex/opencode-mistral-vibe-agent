---
id: ARC-001
title: Mistral ACP keeps identity and mutable namespaces separate from Vibe Agent
domain: architecture
rules: true
files: ["package.json", "src/**/*.ts", "src/**/*.mjs", "src/**/*.js", "skills/**/*.md"]
---

Source: docs/adr/0003-isolate-r3dlex-mistral-acp-identity.md

## Context

Two plugins with the same plugin ID cannot activate together, and the same provider ID can replace registration. Shared mutable names also let one plugin read, overwrite or sweep the other's state.

## Decision

The package and plugin ID are opencode-r3dlex-mistral-acp, the provider ID is r3dlex-mistral-acp and the display name is Mistral ACP. Settings, logs, the bundled skill, RPC channels, global symbols, headers and endpoint prefixes use the corresponding new namespace. Upstream identifiers are not reused for plugin-owned globals.

## Compliance and enforcement

Rule identity-isolation checks package.json, the identity declarations, settings/log/skill paths and active source for forbidden upstream and unqualified Mistral ACP declarations and global keys. Red-before/green-after evidence is the strict architecture scan on the pre-rename and renamed trees; dedicated valid, upstream-identical and shared-global fixtures land with ticket 06 in a ticket PR because spec branches exclude test/**. Runtime isolation remains a protocol-test responsibility.
