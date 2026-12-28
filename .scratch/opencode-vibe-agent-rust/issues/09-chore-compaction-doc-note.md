# compaction-doc-note: Correct the stale ARCHITECTURE.md §6 note on the compaction buffer key path.

**Blocked by:** none

**Status:** resolved

**Kind:** refactor

docs/ARCHITECTURE.md §6 (Documented limitations) records that project-level `session.compaction.buffer` "had no effect in either of two live workspaces" (line 1026). That experiment used the wrong key path: the correct OpenCode V2 key path is top-level `compaction.buffer`, and the operator's global config already sets `buffer: "50%"` there. The note was stale before PR #3; the correction is now present at docs/ARCHITECTURE.md:1026-1029. The remaining work is to cross-reference .scratch/opencode-vibe-agent-rust/research/auto-compaction-threshold-race.md (findings 1-2). Documentation only, no behavior change.

## Acceptance criteria

- [x] The §6 note names the correct top-level `compaction.buffer` key path and records that the earlier `session.compaction.buffer` experiment used the wrong path.
- [x] The correction cross-references research/auto-compaction-threshold-race.md and changes no behavior.

## Merge evidence

- PR #13 merged as 96b4bb9c048917cc4db35eb73fab796d2db3b632 at 2026-12-28T12:49:32Z, verified on origin/main and via the forge; the claim was released after verifying the merge.
- Exact head f6d4facd8a26a1a0960f1a9d80f006a6c1c293c8 (rebased onto PR #12's metadata correction 939720bd5cd1bed587e601488f62841e62f3db60) changed docs/ARCHITECTURE.md only, 2 insertions and 1 deletion: the §6 bullet now cross-references research/auto-compaction-threshold-race.md findings 1-2 and changes no behavior. Local gate on the exact head as recorded in the PR body: pre-commit ok, bun run check 1231 pass / 28 skip / 0 fail across 1259 tests in 50 files, architecture:check --staged 7/7.
- Exact-head reviews clean with no hard findings: Standards ses_d4354d18dffeTa468o4lfI2ShO and Spec ses_d4354cd81ffeFOO0LA5MBBqY0y. Hosted CI run 52297015702 passed both legs on the exact head (Ubuntu 4 s, Windows 13 s), verified via the forge.
- superman merge-ready 13 refused the exact head: condition 3 (no approver latest review approves the head), condition 4 (no .github/workflows/superman.yml run tested the head), missing protected .superman/ci/bootstrap.json and .superman/ci/execution-profiles.json, and runtime identity requiring tool-assets.json and bootstrap.json. The refusal is recorded, not bypassed and not represented as green; the merge relied only on the effort-scoped authorization in docs/agents/review-identity.md lines 9-11 with green hosted CI and clean exact-head reviews. G8 kept ticket evidence off the ticket vehicle, so the PR body carried it and this spec-flow reconciliation records completion here.