# Workflows for r3dlex/opencode-mistral-vibe-agent

## Authority

Read AGENTS.md, CONTRIBUTING.md, docs/SEAMS.md and the relevant section of docs/ARCHITECTURE.md before changing behavior. The migration freeze was lifted under docs/adr/0009-migration-freeze-lift.md; docs/SEAMS.md remains the governing seam registry and implementation movement still requires red-before/green-after evidence and exact-head review. The Superman block in AGENTS.md and superman.config.json govern repository workflow; the code and CI win if this document drifts.

## Flows

| Work | Flow |
| --- | --- |
| Tool pins, CI, configuration or documents with no observable behavior change | Chore |
| Behavior that differs from an accepted spec or ticket | Bugfix |
| New behavior, a behavior change, or a restructuring such as the Rust migration | Change request |

The Rust migration is a larger change request. It needs a spec, sliced tickets, red-green evidence at the existing public seams, and exact-head review before merge. Do not treat a successful compile as feature parity.

## Local loop

1. Run superman doctor and resolve or report every provisioning failure.
2. For a spec, use a spec/<slug> branch. For a ticket, run superman next and superman claim <ticket>, then use an isolated ticket/<slug>-<nn> worktree.
3. Write the failing test first at the public seam. Use test/fake and test/lib/harness.ts for process behavior; do not mock modules.
4. Run bun run architecture:check --staged, bun run typecheck, bun run test, bun run lint, bun run dup and bun run knip, or bun run check for the full existing gate.
5. Run the Lefthook pre-commit commands, including superman gate pre-commit, on every commit, and superman gate pre-pr before a code or test PR.
6. Compose the PR with the pr skill and use superman pr open <ticket> only when the task authorizes pushing. An approver approves the exact head and merges with the command from superman merge-ready <pr>.

No --no-verify, inline suppression, gate waiver, force push, tag, publish or merge is allowed as a shortcut. A missing tool or an inapplicable gate is reported, never silently skipped.

## Current verification seams

The package currently ships TypeScript sources directly to OpenCode and uses Bun 1.3.14. The initial Superman gates therefore call bun run typecheck, bun run lint and bun run test. Rust tickets add cargo fmt --check, cargo clippy and cargo test without removing the OpenCode loading and compatibility tests until their replacements pass.

The generated Superman workflow is preserved as .scratch/opencode-vibe-agent-rust/superman.yml.draft and is not active. Its inherited profile has three self-hosted legs but no Windows leg and does not match this package's Bun/hosted-CI toolchain. Existing CI remains authoritative until a child-specific profile and all Superman gates pass; do not re-enable the draft to bypass that wait. Archgate runs directly in current CI and Lefthook meanwhile.

## Tracker and records

Specs and tickets are local Markdown under .scratch/<slug>/; see docs/agents/issue-tracker.md. Domain terms live in the root glossary, why decisions in docs/adr/, and enforced rules in .archgate/adrs/. See docs/agents/review-identity.md before any forge review or merge action.
