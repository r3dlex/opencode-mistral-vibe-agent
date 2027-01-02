# identity-vector-ci-filter: Run Rust checks for identity vector changes.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** refactor

The independent zero-trust review of PR #59 (issue comment 8301828886) found that `rust/core/tests/identity.rs:11` includes `test/fixtures/identity-vectors.tsv` and `test/identity-golden.test.ts:16` reads the same fixture, but neither path matches either Rust path filter in `.github/workflows/ci.yml` (lines 52 and 138 at main 04f21109c70a). Identity-only pull requests can therefore skip Rust fmt, clippy and tests on both hosted legs.

## Acceptance criteria

- [ ] After explicit repository-owner approval of the protected `.github/workflows/ci.yml` edit, both Rust path filters include `test/fixtures/identity-vectors.tsv` and `test/identity-golden.test.ts`.
- [ ] Focused filter evidence shows each identity path sets `rust_changed=true` in both legs, existing allowance paths still match, and a documentation-only path remains excluded.
- [ ] `bash .github/workflows/rust-core-check.sh` passes with Cargo/Rustc 1.101.0 and hosted CI runs the Rust steps on Linux AMD64 and Linux ARM64 for the exact approved head.

## Scope and evidence

This ticket is the tracking record only. The tracking PR must not include the protected workflow edit. Local preparation and testing are allowed; publication requires separate repository-owner approval. Source: https://github.com/r3dlex/opencode-mistral-vibe-agent/pull/59#issuecomment-8301828886 and current main at 04f21109c70a6fc99407563f543f4a607511944b.
