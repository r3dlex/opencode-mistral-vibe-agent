---
Status: accepted
---

# Mistral ACP owns an identity and mutable namespace separate from Vibe Agent

## Context

OpenCode rejects duplicate plugin IDs and can silently replace a provider when two plugins register the same provider ID. This fork also shared settings, logs, commands, skill IDs, RPC channels, global symbols and temporary endpoint names with upstream. A display-name-only change would therefore leave activation, registration and cross-plugin state conflicts intact.

Availability review found the unqualified mistral-acp provider ID already used by Hermes marketplace and Thorballer's open-source Hermes provider. The final org-qualified names had no exact web-search users and returned npm 404 on 2026-12-27. This is documented availability evidence, not a guarantee about private projects.

## Decision

This package uses plugin/package ID opencode-r3dlex-mistral-acp, provider ID r3dlex-mistral-acp and display name Mistral ACP. Plugin-owned global and mutable namespaces use the corresponding r3dlex-mistral-acp identity. Upstream keeps opencode-vibe-agent, vibe-agent and Vibe Agent.

OpenCode core headers, per-plugin storage key shapes, Vibe-owned environment variables, ACP methods and the per-session opencode-host/mcp_opencode_host wire name remain unchanged unless a verified collision requires a versioned protocol change. Historical records are not rewritten.

## Considered options

- Rename only the display name: rejected because plugin and provider collisions remain.
- Rename only provider ID: rejected because duplicate plugin IDs still fail activation and shared state remains coupled.
- Fork every Vibe-owned protocol name: rejected because it breaks compatibility without evidence of a collision.
- Use unqualified mistral-acp IDs: rejected because existing open-source providers already use that provider identity.

## Consequences

- ARC-001 statically checks the critical identity declarations, skill path and forbidden upstream or unqualified Mistral ACP global keys.
- Existing settings and persisted model selections need an explicit migration; the plugin must not silently read the upstream plugin's settings or storage.
- Runtime tests must still prove process, permission and storage isolation; a static namespace check alone is not zero-trust evidence.
