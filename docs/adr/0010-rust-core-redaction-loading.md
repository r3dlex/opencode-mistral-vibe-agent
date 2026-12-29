---
Status: accepted
---

# Rust redaction starts as a pure UTF-16 core behind the unchanged JS facade

## Context

Ticket 07 permits implementation movement only behind the registered seams with red-before/green-after evidence. The first portable candidate is src/redact.ts, whose public sanitize and Tail contracts include JavaScript unknown and Error coercion, hostile toString handling, ordered regular-expression replacements, control stripping, stateful tail retention, and UTF-16 code-unit truncation. ARCHITECTURE §7 also requires a versioned, authenticated, private NDJSON interface before host-shim behavior moves to a Rust sidecar. Native artifacts need canonical resolution and recorded digests; the current release allowlist and verification scripts cover TypeScript/JavaScript sources, not a native executable.

## Decision

1. **The target production loading design is an out-of-process Rust sidecar, not an in-process FFI load in this slice.** OpenCode continues to load the TypeScript host shim, and src/redact.ts remains the public facade. This change adds no production delegation and no new runtime trust boundary.
2. **A future sidecar must prove its binary before spawn.** Resolution returns a canonical absolute file path, never a relative path or a cwd-dependent PATH choice. The launcher verifies the exact file bytes against a reviewed SHA-256 artifact record and the package allowlist before execution. It uses the existing src/runtime/process.ts containment path; a resolution, digest, or containment failure refuses spawn. Nothing is downloaded by the plugin.
3. **A future out-of-process protocol is versioned, authenticated, private, and bounded.** The initial protocol name is rust-core/v1, carried over parent-owned stdin/stdout pipes with a 1 MiB undrained-frame bound and explicit close/error behavior. Authentication uses a per-spawn capability passed through a dedicated inherited descriptor or pipe, not an env-only bearer token. No shared-temp endpoint is created. The same-uid residual must be stated and tested rather than described as solved.
4. **The first implementation slice is deliberately smaller than that loading design.** The Rust core exposes pure UTF-16 code-unit redaction and tail operations. The JavaScript facade retains value coercion and its existing state and number behavior. Shared golden/differential vectors cover Unicode and lone surrogates, regex boundaries, replacement ordering, malformed input, and cap boundaries. Cargo fmt, clippy, and test gates apply to the pure core.

## Considered options

- **Load a native library into OpenCode with Bun FFI now:** rejected for this pass. It would place native code inside the host process rather than under the existing child containment, and no canonical digest-checked loader has been proven on the pinned Bun and required platform matrix.
- **Use a shared-temp socket, an env-only bearer token, a relative binary path, or unbounded frames:** rejected because each repeats a weakness explicitly excluded by ARCHITECTURE §7 and docs/SEAMS.md.
- **Move ACP, session, storage, or bridge behavior with redaction:** rejected as a big-bang rewrite without seam-specific evidence.
- **Claim parity from compilation or one local run:** rejected. A green pure-core test is not production loading evidence and is not macOS/Windows parity evidence.

## Consequences

- The production redaction path remains unchanged while the pure Rust core and compatibility vectors are established. Ticket 07 remains open for the loading, protocol, release-artifact, and required-platform evidence.
- A later loading change must add the applicable Archgate enforcement, runtime protocol tests, release allowlist and exact-byte digest verification, plus red-before/green-after evidence at src/redact.ts. It must not alter required branch-protection contexts to make room for the new checks.
- The available evidence in this slice is limited to the platform and tool versions actually run; unrun platforms and the repo-pinned Bun version are reported as unverified.
