# rust-sidecar-seams: Move portable behavior into a Rust core without weakening host, containment or confidentiality contracts.

**Blocked by:** spec/opencode-vibe-agent-rust

**Status:** blocked

**Kind:** refactor

Golden tests freeze the host shim/sidecar interface, ACP, bridge, storage, stream and redaction contracts before implementation moves. The sidecar uses authenticated private local transport, canonical binary resolution and recorded artifact digests. Containment failure still refuses spawn.

## Acceptance criteria

- [ ] Existing host compatibility tests and new Rust/protocol tests pass on macOS and Windows; no feature is declared moved before its seam is green.
- [ ] Evidence names the public seam, red-before result and green-after result; no gate is skipped or suppressed.
