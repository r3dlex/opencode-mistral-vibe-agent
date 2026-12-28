# ci-supply-chain-enforcement: Make CI enforce its own scripts, ADRs and reviewed supply-chain pins.

**Blocked by:** spec/opencode-vibe-agent-rust

**Status:** blocked

**Kind:** refactor

F8 and F9 are covered by meta-rules: workflow-referenced package scripts exist, actions use full commit SHAs, and the publish npm CLI is exact rather than floating. Native Archgate provenance remains explicit.

## Acceptance criteria

- [ ] Meta-rule fixtures are red/green; Archgate and workflow validation pass; no mutable action tag or floating global npm install remains.
- [ ] Evidence names the public seam, red-before result and green-after result; no gate is skipped or suppressed.

## Current evidence (2026-12-27)

- ARC-002 focused fixtures: 2 pass, 0 fail (valid full-SHA/exact-npm workflow and hostile mutable-action/missing-script/floating-npm workflow).
- `actionlint .github/workflows/ci.yml` and `actionlint .github/workflows/publish-npm.yml`: exit 0.
- `git diff --check`: clean.
- The workflow diff pins checkout, setup-bun, upload/download-artifact and setup-node to full commit SHAs; the publish npm CLI is exactly 11.15.0; CI runs `bun run architecture:check` on Ubuntu after a successful install.

Update 2026-12-27: `.superman/ci/tool-assets.json` is now recorded (adapted from the r3dlex/ai-tool-workspace adaptation of the pinned Superman checkout; URLs and digests unchanged; the operator approved recording the pin by structured confirmation; `superman doctor` reports ok). Native Archgate binary provenance remains open, so this is still static/local evidence, not a hosted CI run or zero-trust provenance claim; the ticket remains blocked on native provenance and its acceptance boxes remain untouched.

Read-only primary evidence for the remaining human decision: the pinned Superman checkout's `.superman/ci/tool-assets.json:2-19` records Archgate 0.63.0, source commit `22df2f144b410c8519b8fca4c4a41829376c2e15`, darwin-arm64/linux-x64 archive digests and the linux-arm64 self-build digest, with an explicit André approval trail in `.scratch/tool-pins-2026-12/spec.md`. That evidence can be reviewed and referenced through this repo's spec flow; its approval has not been copied or represented as this repository's own acceptance. The parent integrated `bun run check` also passes at 1228 pass/28 skip/0 fail and strict Archgate 7/7, but that does not prove native-binary provenance or hosted CI. Update 2026-12-27: the operator approved recording the tool-assets pin for this repository by structured confirmation; the adoption is recorded in spec.md and the evidence line above, with the approval text left unchanged so its citations still resolve in r3dlex/superman.
