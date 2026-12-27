# Glossary

This repository uses the terms below in code, tests, tickets and reviews.

- **OpenCode**: the host application that loads the provider plugin and owns its sessions, permissions and user interface.
- **Vibe**: Mistral's agent runtime and subscription service. Vibe owns the agent loop when the plugin runs in Vibe tool mode.
- **vibe-acp**: the official Vibe executable that speaks the Agent Client Protocol over stdio.
- **ACP**: the Agent Client Protocol used between the plugin and each vibe-acp child process.
- **Provider plugin**: the OpenCode integration package. It registers the Mistral ACP provider and adapts OpenCode models, hooks and tools to Vibe.
- **Tool mode**: the selected tool ownership model. OpenCode mode bridges OpenCode tools into Vibe; Vibe mode keeps Vibe's own tools, skills and MCP servers.
- **Host-tool bridge**: the stdio MCP boundary through which Vibe calls tools owned by OpenCode.
- **Session child**: the vibe-acp process and Vibe session owned by one OpenCode session.
- **Model catalog**: the discovered Vibe models, reasoning levels, context limits and cache metadata exposed to OpenCode.
- **Permission relay**: the path that asks OpenCode to approve or refuse an operation; it never silently grants permission.
- **Containment**: the operating-system restrictions applied to a spawned child process.
- **Generation routing**: selection of the Vibe backend and credential allowed to serve a model request.
- **Trust seam**: a point where data or capability crosses between modules or principals with different trust; input is verified there rather than trusted because of its origin.
- **Host shim**: the minimal OpenCode-evaluated adapter that exposes host interfaces and delegates portable behavior behind an explicit seam.
- **Rust core**: the native module that implements portable ACP, session, containment and bridge behavior behind a versioned interface.
- **Identity namespace**: the plugin-owned names for its provider, settings, logs, commands, skills, storage, globals and temporary endpoints; coexisting plugins must not share them.
- **Architectural enforcement**: executable ADR rules and runtime tests that run in pre-commit and CI; prose guidance alone is not enforcement.
