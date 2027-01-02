# contributing-ci-platform-doc-sync: Align CONTRIBUTING.md with the active CI platform legs.

**Blocked by:** spec/opencode-vibe-agent-rust--ci-review-followups

**Status:** blocked

**Kind:** refactor

The independent zero-trust review of PR #59 (issue comment 8301828886) found that AGENTS.md and CONTRIBUTING.md still described Windows verification while the active workflow names Verify (ubuntu-24.04-arm). The AGENTS.md correction rides the tracking spec PR. G4 refused CONTRIBUTING.md on that spec branch: "CONTRIBUTING.md: G4: spec-kind PRs may not change this path (no source code or tests at Gate 1)". This ticket owns the remaining CONTRIBUTING.md correction through the claimed, isolated ticket flow.

## Acceptance criteria

- [ ] CONTRIBUTING.md matches .github/workflows/ci.yml: Linux AMD64 verifies every gate-reaching change, Linux ARM64 verifies main pushes, manual dispatch and non-documentation pull requests, both hosted check names are accurate, and the verify workflow has no Windows leg.
- [ ] The required superman claim and isolated ticket worktree are recorded; superman gate pre-commit, bun run check and staged/full architecture checks pass on the exact head, with independent zero-trust Standards and Spec reviews.
- [ ] Merge evidence and exact-head cross-links are recorded through the spec flow. No protected .github/workflows/ci.yml edit is included.

## Scope and evidence

The prepared CONTRIBUTING.md patch is preserved uncommitted on ticket/opencode-vibe-agent-rust-25 in /Users/andresilvaburgstahler/Ws2/sweep0852/mistral/opencode-mistral-vibe-agent and in /tmp/ticket25-full-staged-0915.patch. It is deliberately absent from the spec PR. The required claim is currently refused because the app installation covers repositories beyond identity.agent.app.repos; no configuration or installation was changed to bypass that refusal. Source: https://github.com/r3dlex/opencode-mistral-vibe-agent/pull/59#issuecomment-8301828886 and main at 04f21109c70a6fc99407563f543f4a607511944b.
