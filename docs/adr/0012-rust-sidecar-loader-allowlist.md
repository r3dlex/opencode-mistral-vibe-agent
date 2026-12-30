---
Status: accepted
---

# Rust sidecar loader: digest-checked canonical resolution and native release allowlist

## Context

Ticket 07's first safe slice (PR #29/#31) landed a pure UTF-16 Rust redaction core behind the unchanged src/redact.ts facade. docs/adr/0010-rust-core-redaction-loading.md decision 2 records the target loading contract: canonical absolute path resolution, exact-byte SHA-256 verification against a reviewed artifact record and the package allowlist, the existing src/runtime/process.ts containment path, refusal on any failure, and nothing downloaded. The exact blocker named in the ticket 07 work log is that no reviewed canonical native loader with exact-byte artifact digest/allowlist exists yet. The current release allowlist and verification scripts (scripts/verify-package-contents.mjs, scripts/verify-release-artifact.mjs, scripts/pack-release-package.mjs) cover TypeScript/JavaScript sources only; docs/SEAMS.md row "Release artifacts" states that native binaries need their own allowlist and digest before shipping. This ADR records the design for that loader and allowlist phase. It authorizes no production delegation, no feature movement, and no new runtime trust boundary.

## Decision

1. **Canonical resolution returns an absolute path inside the package.** The loader resolves the sidecar binary to a canonical absolute file path derived from the plugin's own package root, never a relative path, never a cwd-dependent PATH search, never a user-supplied or environment-supplied directory. The resolved path must fall inside the installed package directory; a resolution that escapes it refuses spawn.

2. **Exact-byte SHA-256 verification against a reviewed artifact record precedes any execution.** Before spawn, the launcher reads the resolved file's bytes and compares their SHA-256 against a reviewed artifact record shipped inside the package. The record names each allowed native binary by its package-relative path and its exact SHA-256. A missing record, a missing entry, or a digest mismatch refuses spawn. The record is reviewed through the same spec flow as any other protected release artifact; it is not generated at install time or downloaded.

3. **The native release allowlist extends the existing package-contents verification.** scripts/verify-package-contents.mjs gains a native-binary allowlist section: each allowed native executable is listed by archive path alongside the existing TypeScript/JavaScript entry derivation, and the packed smoke test verifies the allowlisted bytes are present and byte-identical to the reviewed record. scripts/verify-release-artifact.mjs continues to prove the tarball identity; the native allowlist rides the same pack-once tarball so the smoked, checked and staged bytes are the bytes that were built. No native binary ships unless it appears in both the allowlist and the artifact record.

4. **The existing containment path is the only spawn path.** The launcher uses src/runtime/process.ts unchanged: args array, no shell, windowsHide, containment established before the caller can write a byte to stdin. A resolution, digest, or containment failure refuses spawn; there is no fallback to an unverified path.

5. **Nothing is downloaded and no production delegation occurs in this phase.** The plugin downloads nothing at runtime. src/redact.ts remains the public facade; no feature is declared moved; no new runtime trust boundary is wired into the production path; no required branch-protection context is altered. This ADR records design decisions only. The implementing code PR is deferred and requires its own branch-name authorization, red-before/green-after evidence at the public seam, and exact-head review.

## Considered options

- **Resolve the binary from PATH or a relative path:** rejected; docs/adr/0010 decision 2 and ARCHITECTURE §7 explicitly exclude cwd-dependent PATH choices and relative paths.
- **Verify a digest computed at install time or fetched from a remote service:** rejected; the digest must come from a reviewed artifact record shipped inside the package, not from anything computed or fetched after installation.
- **Add a separate native tarball or a post-install download step:** rejected; the native binary rides the existing pack-once tarball so the existing verify-release-artifact and packed-smoke chain covers it without a new supply-chain surface.
- **Wire the loader into the production redaction path now:** rejected; the phase rails require no production delegation, no feature declared moved, and no new runtime trust boundary until red-before/green-after evidence exists at the public seam and exact-head review passes.
- **Alter required branch-protection contexts to make room for new checks:** rejected; docs/adr/0010 consequences and the ticket 07 rails both forbid altering required contexts.

## Consequences

- The design for the digest-checked canonical loader and native release allowlist is now recorded and reviewable. The implementing code PR remains deferred pending branch-name authorization (ticket/opencode-vibe-agent-rust-07 is occupied by a fully-merged remote branch whose local name is held by an unrelated WIP worktree).
- docs/SEAMS.md row "Release artifacts" remains accurate as written ("Native binaries need their own allowlist and digest before shipping"); this ADR records the design that will satisfy that requirement when the code PR lands. No SEAMS.md change is needed at this design phase.
- superman.config.json requires no declaration for this design-phase spec PR; any gate configuration the code PR needs will be declared in that PR's own spec vehicle.
- Both ticket 07 acceptance boxes remain unchecked; Status stays ready-for-agent; no feature is declared moved; no production loading is authorized.