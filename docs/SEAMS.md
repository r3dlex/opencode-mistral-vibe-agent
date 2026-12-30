# Identity and seam registry

Status: migration freeze LIFTED by André's explicit directive under docs/adr/0009-migration-freeze-lift.md (exit criterion 5). This registry remains the governing identity and existing-seam contract for the Vibe agent Rustification: implementation movement requires red-before/green-after evidence at these seams and exact-head review. Other agent products are collision references only, not implementation targets.

## Final identity

| Name | Final value | Purpose |
| --- | --- | --- |
| Project, package and plugin ID | opencode-r3dlex-mistral-acp | npm package, OpenCode plugin activation and plugin-owned storage namespace |
| Provider ID | r3dlex-mistral-acp | OpenCode provider registration and r3dlex-mistral-acp/<model>[#variant] model IDs |
| Display name | Mistral ACP | User-facing provider name |
| Settings | r3dlex-mistral-acp.json | This plugin's global settings only |
| Log | opencode-r3dlex-mistral-acp.log and .1 | This plugin's diagnostics only |
| Skill | r3dlex-mistral-acp-host-tools | This plugin's bundled host-tool skill |
| Globals, RPC, headers and endpoints | opencode.r3dlex-mistral-acp.*, rpc.opencode-r3dlex-mistral-acp.*, x-opencode-r3dlex-mistral-acp-*, r3dlex-mistral-acp-bridge-* | Plugin-owned shared names |
| Frozen plugin-originated wire names | VIBE_AGENT_BRIDGE_TOKEN; R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS; generic permission action vibe | Opaque bridge environment and OpenCode permission-rule contracts, not Vibe-runtime or provider-display names; rename only through a versioned spec flow |

The original upstream identity remains opencode-vibe-agent / vibe-agent / Vibe Agent. The unqualified mistral-acp provider ID was rejected because Hermes marketplace and Thorballer's open-source Hermes provider already use it. Exact web searches for the final org-qualified names returned no users, and npm returned 404 for opencode-r3dlex-mistral-acp and r3dlex-mistral-acp on 2026-12-27. This is availability evidence, not a guarantee about private projects.

OpenCode core's x-opencode-session-id header, per-plugin storage key shapes, Vibe-owned environment variables (including VIBE_AGENT_DEBUG, read from the host environment and inherited untouched by the runtime child), ACP methods and the per-session opencode-host/mcp_opencode_host wire name are not renamed by this project identity decision.

The TUI `Vibe ≈ $x` footer meters the Vibe runtime allowance, not the Mistral ACP provider registration, so its label stays unchanged. VIBE_AGENT_BRIDGE_TOKEN, R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS and the generic permission action `vibe` are plugin-originated wire names rather than Vibe-runtime names; they remain frozen for compatibility as recorded below.

## Existing seams frozen at their current contracts

| Seam | Current contract and owner | Verification | Freeze rule |
| --- | --- | --- | --- |
| OpenCode package entries | package.json exports ., ./plugin, ./tui and ./gui-experimental to the existing TS/JS entries | test/plugin.test.ts, activation.test.ts, gui.test.ts and packed smoke | No export or host-loading change without a versioned adapter |
| Plugin and storage identity | PLUGIN_ID names the plugin storage namespace; models and session/ row shapes remain as documented in ARCHITECTURE.md | test/config.test.ts, shared-store.test.ts and sessions.test.ts | No blind namespace move or row-format change; migration must be explicit |
| Provider and language model | PROVIDER_ID, model/variant IDs and LanguageModelV3 streaming facade; model info publishes limit.context from max_context_length plus limit.output from models.dev, and omits limit.input rather than copying context, inferring context - output, or substituting the host default; the fail-closed contract permits an input figure only from an explicit usable positive integer in models.dev for the exact id or a single unambiguous claim alias, with conflict, unusable, alias-ambiguous, or absent data omitted, leaving OpenCode's min(input, context) window unchanged | test/plugin.test.ts and stream/encoding tests | No provider or stream-contract change during security work |
| Host hooks and RPC | model.request, title, retry, compaction, context, existing event subscriptions, notice/cost RPC and the generic `vibe` permission action relayed for unmapped tools | test/plugin.test.ts, notices.test.ts, tui.test.ts and permission.test.ts | Hook names, headers, payload shapes and the OpenCode permission-rule wire name stay stable; cross-plugin use of the `vibe` action is a spec-flow compatibility question |
| ACP stdio | Newline-delimited JSON-RPC 2.0 and the existing initialize/session/config/prompt/identity/account methods | test/fake/agent.ts through test/lib/harness.ts | No method, framing or error-shape change without a golden replay |
| Stdio MCP bridge | initialize, ping, tools/list, tools/call and cancellation; refusals remain isError results; the first valid precomputed list is fixed for the Vibe session | test/bridge-node.test.ts, test/host-tools.test.ts and test/idle.test.ts | No silently empty tool list or JSON-RPC refusal substitution |
| Plugin-to-bridge pipe | hello, tools, call, cancel and result frames with per-session HMAC binding; the plugin-owned VIBE_AGENT_BRIDGE_TOKEN and R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS env names are produced in src/acp/bridge.ts and consumed through Vibe's mcpServers spawn in src/bridge.mjs; a valid list env answers immediately and the pipe tools frame is the fallback | test/bridge-auth.test.ts, bridge-endpoint.test.ts and host-tools.test.ts | Security hardening must preserve or explicitly version the protocol; renaming the token env to an org-qualified name is deferred to the spec flow at freeze lift |
| Settings | Final r3dlex-mistral-acp.json path, existing keys, defaults and FILE_ONLY rules — ten file-only keys and the empty-override reading since ticket 02 (docs/adr/0006-project-settings-trust.md) | test/settings.test.ts, test/activation.test.ts and test/tui.test.ts; dedicated test/architecture-rules.test.ts (ARC-003) lands with ticket 06 | Ticket 02 must close project/cwd trust bypasses before migration |
| Runtime and containment | Canonical binary resolution, final env scrubbing, Windows Job Objects and POSIX process groups | test/process.test.ts, ownership.test.ts and teardown.test.ts | Containment failure always refuses spawn |
| Discovery and shared Vibe config | Existing catalog cache, model/level discovery and restore behavior | test/catalog.test.ts | Ticket 05 must prevent stale restore and cross-process overwrites |
| Logs, notices and temporary endpoints | Existing bounded log/notice shapes and endpoint lifecycle | test/log.test.ts, notices.test.ts, temp-root.test.ts and bridge-sweep.test.ts | Tickets 03 and 08 must close impersonation, buffer and redaction gaps |
| Release artifacts | Existing package allowlist, pack-once tarball and release-artifact.json digest | scripts/verify-package-contents.mjs, verify-release-artifact.mjs and packed smoke | Native binaries need their own allowlist and digest before shipping |
| Future Rust sidecar | FROZEN: no production interface exists yet | No implementation evidence exists | Design, authenticate, version and golden-test this seam before any code moves |

## Seam change rules

Allowed now: documentation, security fixes, bug fixes that preserve these contracts, new red/green tests at the existing seams, and implementation movement explicitly permitted by docs/adr/0009-migration-freeze-lift.md under the evidence and review rules below.

Implementation movement into Rust, production sidecars, contract changes, module deletion and native publishing may proceed only behind the contracts registered above, with red-before/green-after evidence at the existing public seams and exact-head review before merge. Rust-moved features do not merge until ticket 07's exact-head review; native artifacts still need their own allowlist and digest.

## Exit criteria

1. Final IDs and this registry are reviewed, ARC-001 is green, and the isolated OpenCode coexistence observation is recorded.
2. Every seam above has an owner, current contract, verification command and compatibility policy; any missing evidence is recorded rather than assumed.
3. Security tickets 02 through 06 and 08 are resolved with red-before/green-after evidence. Ticket 01 identity work and ticket 07 Rust design remain separate from permission to move code.
4. The full host compatibility suite, typecheck, lint and strict Archgate checks pass on the required Linux AMD64 and Linux ARM64 legs. The current hosted matrix is Linux AMD64 (ubuntu-latest) and Linux ARM64 (ubuntu-24.04-arm); the Windows leg moves to the separate Windows parity spec and the macOS leg is dropped per Andre's 2026-12-30 directive.
5. André explicitly lifts the freeze through the spec flow. An agent, a green compile or a passing focused test cannot lift it locally.
