# compaction-doc-note: Correct the stale ARCHITECTURE.md §6 note on the compaction buffer key path.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** refactor

docs/ARCHITECTURE.md §6 (Documented limitations) records that project-level `session.compaction.buffer` "had no effect in either of two live workspaces" (line 1026). That experiment used the wrong key path: the correct OpenCode V2 key path is top-level `compaction.buffer`, and the operator's global config already sets `buffer: "50%"` there. The note was stale before PR #3; the correction is now present at docs/ARCHITECTURE.md:1026-1029. The remaining work is to cross-reference .scratch/opencode-vibe-agent-rust/research/auto-compaction-threshold-race.md (findings 1-2). Documentation only, no behavior change.

## Acceptance criteria

- [x] The §6 note names the correct top-level `compaction.buffer` key path and records that the earlier `session.compaction.buffer` experiment used the wrong path.
- [ ] The correction cross-references research/auto-compaction-threshold-race.md and changes no behavior.