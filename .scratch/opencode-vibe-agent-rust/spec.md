# spec/opencode-vibe-agent-rust: Mistral ACP identity, diagnostic fixes and Rust core

## Status

Landing. PR #3 merged the identity wave; this spec PR carries the governance records and tracker reconciliation. The identity wave lands as three independent local PR branches from origin/main, merged in order; push and PR opening were authorized by operator directive on 2026-12-27; the operator's latest directive authorizes merging each PR once CI is green and the full review loop is complete. Upstream installation/source observation and the corrected isolated dual-plugin activation are complete; the primary run passed all 14 checks, with real sign-in/allowance and several wire/registration surfaces still untested live. The final identity is package/plugin opencode-r3dlex-mistral-acp, provider r3dlex-mistral-acp and display name Mistral ACP. Migration freeze was LIFTED by André's explicit directive on 2026-12-27 (docs/adr/0009-migration-freeze-lift.md, SEAMS exit criterion 5): Rust implementation movement and contract changes may proceed behind the frozen seams with red-green evidence at the public seams; no gate is weakened, and Rust-moved features do not merge until ticket 07 closes and a Windows leg is green. The eventual target is a thin OpenCode host shim plus a Rust core, not a pure-Rust package that OpenCode cannot load.

## Refined implementation prompt

Preserve the existing OpenCode V2 plugin feature set while making this installation visibly and technically distinct from the upstream Vibe Agent plugin. Observe the upstream plugin's registration and behavior first. Register this provider as Mistral ACP with the final org-qualified identities in docs/SEAMS.md, while leaving the upstream Vibe Agent provider usable in the same OpenCode configuration.

Freeze the public contracts before moving implementation behind them: OpenCode exports and hooks, LanguageModelV3 streaming, ACP NDJSON, the stdio MCP bridge, the plugin-to-bridge pipe protocol, settings, storage rows, notices, containment and release artifacts. Only after André explicitly lifts the freeze, move deterministic logic, ACP/session handling, process containment and bridge transports into Rust behind those seams. Keep only the host-evaluated TypeScript/JavaScript facade where OpenCode requires it.

Diagnose and fix parallel-session and authentication failures with red tests first. Distinguish an expired or temporarily unavailable OIDC identity from a signed-out credential; never advise vibe --setup for an unrelated error. Prevent duplicate prompt/tool execution across OpenCode processes, stale marker overwrites, shared model-config lost updates, tool-list timeouts that silently remove tools, and misleading recovery from stderr text. Use per-session ownership, atomic storage transitions, narrowly scoped interprocess locks and explicit retry/refresh state rather than blind shared-state writes.

Use redacted logs from both Macs where accessible. Record inspected evidence separately from inference and inaccessible sources. Do not read or print credentials, tokens, keychain contents or session message bodies. Use subagents for independent read-only audits, straightforward implementation slices and periodic Matt Pocock retros captured in the r3dlex/rea-crabify translation front's retro file. Lessons from each rea-crabify slice then feed improvements to the crabify front. Practice TDD at the public seams, run the existing and new concurrency tests, and report any verification that could not run. Scope is this Vibe agent Rustification only: do not implement Open Work or modify other AGI agent projects. Do not push, tag, publish or merge without separate authorization and exact-head review.

## Translation front and retro contract

- `r3dlex/rea-crabify` is the translation-process front for this migration. The existing checkout is `/Volumes/MacExt/relocated/andresilvaburgstahler/Ws/Personal/AiTool/rea-crabify` (already linked from `ai-tool-workspace`); do not create a duplicate. Its crate and binary are `crabify`, with `rea` as the required evidence engine. The translation-front TypeScript/JavaScript behavioural-capture stage remains blocked by tickets 05 and 06; this repository's test-infra ticket 19 is ready-for-agent and ticket 10 is resolved. A spec-branch proposal now extends that ticket to MJS, `bun test`, a Bun differential oracle and Rust-generated non-Rust fixtures; strict Archgate passes 14/14, but the translation-front proposal is unmerged and remains blocked. Full Windows/`bun:ffi` parity is required. The local spec-only proposal now has proposed ADR 0018 and source-linked CRB-013, hosted `windows-2025` legs in CI and Superman, a Superman `gates (windows-x64)` required check, and fixtures proving the old direct-only rule missed a self-hosted Windows matrix while CRB-013 catches it. Actionlint passes all three workflows and strict Archgate passes 17/17. The proposal remains unapproved and runtime Job Object/network-isolation implementation is still unauthorized. No translation-front pilot implementation may start while its proposal is unmerged or unapproved; docs/adr/0009-migration-freeze-lift.md lifted the migration freeze but did not approve that pilot. Agents working there follow that repository's Superman workflow.
- After each completed vertical slice, and whenever a session is harder than it should be, a subagent reviews the session evidence and appends candidate improvements to the translation front's tracked `retros.md`. Accepted lessons then feed the `crabify` front through its ticket/spec flow. The first crabify security slice extended CRB-008 to every pull-request workflow: a hostile fixture was red against the old rule, the real scan then failed with three Superman workflow violations, and the guarded hosted-fallback fix passed actionlint and all 11 strict Archgate checks. Its tracked `retros.md` now records seven severity-ordered, evidence-linked environment proposals, all pending André; the retro implemented none of them.
- The retro file is a disclosed local adaptation of Matt Pocock's `/retro`, not an official Pocock file format or a general narrative lessons log. Candidates improve the agent environment, are ordered by severity, use the seven Pocock categories (navigation, automated checks, coding standards, global AGENTS.md, tool economy, no-ops and information access), and link to a specific session moment. A human accepts each candidate before any change is made.
- Primary-source research and attribution constraints are recorded in `.scratch/opencode-vibe-agent-rust/research/matt-pocock-retro.md`. Copying substantial Pocock text requires the MIT copyright and permission notices.

- Crabify agent workflow now has root `WORKFLOW.md` and `GLOSSARY.md`, repo-local `core.hooksPath=.superman/hooks`, current spec status/Q2/Q9 and consistent rea/tool exit-code guidance. Thirty-two tracked Deno fixtures run in both Superman jobs after pinned Deno 2.9.9 and pinned Superman-source provisioning into ignored `.superman-src/` with scoped `api.github.com` access; red/green evidence is persisted in `docs/research/`, CRB-008/CRB-013 cover direct, mapping-form, flow-form and matrix runner selection while ignoring non-runner prose and recording remaining YAML-parser limits, and development-only governance assets are distinguished from shipped Rust code without changing CRB-001. Actionlint passes all three workflows, strict Archgate passes 17/17, cargo fmt/clippy/test/deny pass and `git diff --check` is clean. The André/`br4vesirrobin` mapping is recorded from Superman ADR 0015 line 24; `superman doctor` still exits 2 for separate human/provisioning items, and no identity, credential or remote was changed. No hosted workflow run is claimed.
- Final-identity documentation is updated in USAGE, TROUBLESHOOTING, DEVELOPMENT, `bunfig.toml` and the active CHANGELOG entry. `docs/SEAMS.md` now records the Vibe-runtime cost footer, Vibe-owned `VIBE_AGENT_DEBUG`, plugin-originated frozen `VIBE_AGENT_BRIDGE_TOKEN` and generic `vibe` permission action. ARCHITECTURE.md and CONFIGURATION.md are being finalized by the identity-docs worker without disturbing ticket 02.

## Verified current state

- Before the rename, the package was opencode-vibe-agent 0.5.3. OpenCode loads src/plugin.ts, src/tui.ts and src/gui-experimental directly as TypeScript/JavaScript; package.json and scripts/verify-release-version.mjs enforce that loading contract.
- Before the rename, src/config.ts:20-25 declared plugin id opencode-vibe-agent, provider id vibe-agent, provider name Vibe Agent and package name opencode-vibe-agent. test/config.test.ts:59-64 locked the old provider id.
- The implementation has approximately 19k lines of src and 30k lines of tests/tools. The largest state machine is src/acp/sessions.ts; the ACP and bridge protocols are already process/wire boundaries suitable for a Rust core.
- Baseline after bun install --frozen-lockfile: typecheck passed; the full suite ran 1204 tests with 1176 pass, 27 skip and one failure in test/bridge-sweep.test.ts. The failure reproduced alone in 478 ms.
- The bridge-sweep failure was a fixture bug, not a production sweep defect. With the test preload, tmpdir() was 69 bytes and bridgeEndpoint() selected the documented /tmp fallback, while the fixture created the stale socket in the original temp root. The fixture now computes the actual bind root and uses unique names; the focused file passes 4/4.
- Local auth slice: the classifier now matches only explicit missing-key/sign-in failures and precise invalid/rejected credential wording. Five focused tests pass; replaying the old regex produced the expected two failures, and restoring the fix produced five passes.
- Local recovery slice: turnStillRunning now uses the raw RPC message and an exact full-message match. The new stderr regression failed before the fix and passes after it; six existing stale-turn/teardown/steer tests also pass.
- Identity verification: the rename worker completed the full suite with 1194 pass, 27 skip and 0 fail across 1221 tests in 48 files; typecheck, lint, release-version verification and all 5 strict Archgate checks also passed. Parent cleanup then replaced the one new auth-test clone with a table-driven case (5/5 focused tests pass), made `bun run dup` pass without a baseline exception, and declared Archgate rule modules as knip entries so `bun run knip` passes. The complete `bun run check` then passed: lint, dup, knip, typecheck and the full 1194-pass/27-skip/0-fail suite.
- Ticket 02 is implemented with ADR 0006 and ARC-003: ten FILE_ONLY keys, empty `OPENCODE_CONFIG_DIR` treated as unset, and TUI runtime probing through resolved settings. Red evidence was 17 focused failures plus one activation failure and six ARC-003 violations; the worker then reported 406 focused passes, and the parent independently verified 110 focused tests, clean typecheck and 6/6 strict Archgate checks. Acceptance-rig settings migration and functional identity alignment are statically verified: test/acceptance-rig-identity.test.ts went from 1 pass/2 fail to 3 pass/0 fail and the parent independently reproduced 3/3, with clean node --check and diff checks. PR #3's Windows Verify leg is now green; live rigs remain unverified. Current full-gate evidence is recorded in PR #4's body.

- Current integrated verification on PR #4's fix-forward tree: bun run check passes lint, dup, knip, typecheck and the full suite at 1230 pass, 28 skip, 0 fail across 1258 tests in 50 files; the strict Archgate staged check passes. Ticket 04 re-reads identity/account before every prompt. Ticket 05 adds held-session refusal, fail-closed marker reads, explicit slow-tool-list errors, a fork-notice guard and a genuine two-process exactly-once test; its remaining conditional-write/discovery slices need spec-flow contract decisions. PR #3's Ubuntu and Windows Verify legs are green; live acceptance rigs remain unrun. The corrected isolated dual-plugin observation passed all 14 checks; real sign-in/allowance and several registration/wire surfaces remain untested live.

## Diagnostic findings to slice into tickets

### Authentication and recovery

- Original src/acp/client.ts:783-791 classified any failed ACP method whose sanitized text matched missing api key, not signed in, unauthorized or credential as AuthError with setup advice. The local slice narrows that classification; account-check freshness and explicit refresh ownership remain open.
- Original src/acp/sessions.ts:5103-5134 cached the account/model check, and sessions.ts:5184-5195 swallowed a later account-read failure. Expiry during a turn could therefore leave stale checked state; the local slice re-reads identity/account before every prompt.
- Original src/acp/sessions.ts:7314-7317 decided turnStillRunning from error.message after src/acp/client.ts:789-791 appended child stderr. The local slice removes that resend/marker take-back path; cross-process marker ownership remains open.
- Redacted local logs show IdentityGatewayUnavailable/ConnectTimeout followed 24 ms later by the plugin's no-identity refusal. They do not directly prove OIDC lock contention or token expiry. Separate 503s are upstream connectivity failures. The other Mac had no mounted share; an SSH alias exists but was not contacted.

### Parallel sessions and shared state

- Plugin storage writes are blind sets (src/acp/sessions.ts:3492-3499). Two OpenCode processes can restore and overwrite the same session marker; original sessions.ts:3913-3946 could retire and seed a held session while another process had a live turn, risking duplicate user messages and tools. The local slice refuses that held-session path, while the remaining marker writes still need conditional-write/lock decisions.
- Model discovery changes the shared Vibe config to inspect levels and restores a stale captured value blindly (src/catalog.ts:237-290; src/acp/client.ts:560-586). Concurrent discovery or a user's newer choice can be overwritten.
- Original src/bridge.mjs:77-97 answered tools/list empty after a 2 s hold; Vibe did not re-list, so a slow plugin could leave a session tool-less. The local slice now fails the held list explicitly; ticket 14 owns any change to the hold itself.
- src/log.ts rotates one shared file without interprocess locking; this is a diagnostics risk, not evidence of auth failure.
- Fork notice waiting and NDJSON parse/buffer handling have additional availability risks recorded in the audit; they need independent red tests before changes.

## 2026-12-27 — Auto-compaction threshold race: root cause, applied fix and the 09-17 ticket wave

Records from research/auto-compaction-threshold-race.md and research/perf-bottleneck-survey.md; tickets 09-17 under .scratch/opencode-vibe-agent-rust/issues/ slice them. No source code changed; the config change below was applied to the operator's own ~/.vibe/config.toml with a backup.

- (a) Root cause: two racing compaction systems. Vibe's runtime compacts on the catalogue `parameters.auto_compact_threshold` (400,000 for every 1M-window model), while OpenCode V2 compacts when its estimate reaches the ceiling window - buffer; the operator's global config sets top-level `compaction.buffer: "50%"` on the published 1,048,576 window, so the ceiling is ~524,288. Vibe wins by ~124k tokens, and its internal compaction is invisible to OpenCode's history (ARCH §3.3: the `tool_call`/`tool_call_update` pair is treated as bookkeeping), so measured occupancy drops and OpenCode's `due()` never fires. The symptom is model-dependent: mistral-medium-latest (262,144 window, catalogue threshold null) derives 202,144 in Vibe while OpenCode's ceiling is 131,072, so OpenCode fires first.
- (b) Applied fix: field-only `[models.<id>]` tables in ~/.vibe/config.toml set `auto_compact_threshold = 700000` for the six 1M-window catalogue models (mistral-large-4-0, mistral-5-0-flash, mistral-5-0-nano, zai-glm-5-3, zai-glm-5-3-flash, deepseek-v4-1-flash-1017); mistral-medium-latest is unchanged. Backed up as config.toml.bak-20261227-compaction-threshold (rollback: `cp ~/.vibe/config.toml.bak-20261227-compaction-threshold ~/.vibe/config.toml`). Validated with Vibe's own functions: TOML parse, `normalize_model_configs` map form, `ModelConfig.model_validate` on the simulated catalogue deep-merge (all six models keep their catalogue fields and take 700000), and `threshold_bounds`/`check_threshold` (700000 within 50,000..1,024,576). The full async orchestrator load was not exercised; the field-only write pattern is the documented supported form.
- (c) Acceptance rig: tools/acceptance/canned-live.mjs rerun green after the eventual-delivery assertion fix and the `makeRemovable` cleanup fix — cancel, two and two-mid-turn all pass with a clean exit.
- (d) Performance survey: ranked candidates in research/perf-bottleneck-survey.md. Freeze-safe internal optimizations are #1 async log flush (src/log.ts:250), #3 in-process discovery memo (src/catalog.ts, src/plugin.ts), #6 seed render memo (src/model/prompt.ts:397) and #7 bridge write coalescing (src/acp/bridge.ts:385-404); #2 immediate tools/list from a precomputed list is contract-bound (ARCH §4.6) and stays behind the spec flow. Contract-bound items not to change under the freeze: bridge respawn and nonce per open, per-model setConfigOption during discovery, session/load replay, idle retirement timing, inflight-marker write timing.
- (e) Wave plan: wave 0 documentation (ticket 09); wave 1 contract-preserving performance fixes (tickets 10-13); wave 2 contract changes blocked by the freeze (tickets 14-17) until André lifts the freeze through the spec flow (docs/SEAMS.md exit criteria).
- (f) superman doctor: three blocking failures — the origin must be HTTPS without embedded credentials, the app installation covers r3dlex/superman beyond identity.agent.app.repos, and .superman/ci/tool-assets.json is missing. Reported per WORKFLOW.md; commits and merges are blocked until resolved, and merges are performed by the approver via `superman merge-ready`.

## Upstream observation and identity decision

- The active OpenCode configuration includes the upstream opencode-vibe-agent package. Its installed source and public source agree on plugin ID opencode-vibe-agent, provider ID vibe-agent, display name Vibe Agent and model namespace vibe-agent/<model>[#variant]. The fork was identifier-identical before this rename.
- OpenCode source review found duplicate plugin IDs rejected during activation and provider registration implemented as a map write, so equal provider IDs can silently replace one another. The corrected isolated run subsequently confirmed simultaneous activation and distinct qualified model IDs in one process; load-order and hook-order details remain unverified.
- ADR 0003 and ARC-001 therefore require distinct plugin/package/provider identities and separate plugin-owned mutable namespaces. Vibe-owned protocol variables and historical records stay unchanged.

## Zero-trust enforcement evidence

- The first Archgate run failed on a dangling GEN-001 source and direct CI runners conflicting with GEN-002. docs/adr/0001-record-decisions.md now exists. The generated Superman workflow is preserved as superman.yml.draft because its inherited self-hosted profile does not match this package's hosted Ubuntu/Windows and Bun requirements; GEN-002 was not weakened.
- Current CI calls bun run architecture:check on Ubuntu, and Lefthook runs the staged architecture check alongside Superman. AGENTS.md requires agents to read scoped ADRs and supply red/green fixtures for new trust seams.
- ARC-001 enforces the final org-qualified identity and mutable-namespace separation, including rejection of unqualified mistral-acp identities. The real scan rejected the old tree with 20 violations and passes on the renamed tree. Dedicated test/architecture-rules.test.ts fixtures land with ticket 06 in a ticket PR because spec branches exclude test/**; no absent fixture is claimed at this head.
- Archgate's rule security scanner rejected an initial Reflect global in the rule draft. The rule now uses only RuleContext data access and ordinary language narrowing; the scanner passes on the rule draft, and dedicated fixtures land with ticket 06.
- The Archgate npm shim verifies a downloaded release archive against its companion checksum. Independent native-binary provenance remains open supply-chain work, not claimed zero-trust proof; .superman/ci/tool-assets.json is now recorded and superman doctor reports ok, with the deno-bootstrap digests declaration still unarmed.
- ARC-002 initially reported 13 CI violations. Upstream refs resolved on 2026-12-27 supplied checkout v6 d23441a48e516b6c34aea4fa41551a30e30af803, setup-bun v2 0c5077e51419868618aeaa5fe8019c62421857d6, upload-artifact v7 cf430e030ddbb5b0abf93d22962f4752f3646cd9, download-artifact v8 9000827ccba6bdab643e8b6fd33ac0654aef8333 and setup-node v6 249970729cb0ef3589644e2896645e5dc5ba9c38. Those pins and npm 11.15.0 are applied; the strict architecture rerun now passes, including ARC-002.

## Zero-trust review findings

The independent review treated the host, other plugins, vibe-acp, ACP/MCP peers, local pipe clients, storage, settings/env, CI and workspace instructions as hostile. Findings are sliced under .scratch/opencode-vibe-agent-rust/issues/ and remain blocked behind this spec.

| Severity | Finding | Durable enforcement |
| --- | --- | --- |
| High | Project-reachable options can select binary/args/bridgeBinary and weaken tool posture; empty OPENCODE_CONFIG_DIR can make cwd settings authoritative (F1/F5). | Ticket 02: settings/activation red tests plus an Archgate file-only rule. |
| High | Plugin/provider/storage/global identities collide with upstream (F2). | Ticket 01: ARC-001 plus corrected isolated observation (14/14 checks); RPC/global/header/command/skill-registration surfaces remain static-only, so the ticket stays blocked. |
| Medium | Env-carried bearer token lacks kernel peer identity; short socket path uses shared temp; second hello can rebind a transport (F3/F4). | Ticket 03 now enforces a private 0700 endpoint directory, 0600 socket mode and 1 MiB NDJSON bounds under ARC-004; the focused bridge suites pass 155 with 1 documented skip. Same-UID stolen-token impersonation remains an explicit residual, so the ticket stays blocked. |
| Medium | Empty config override, child-text auth classification and workspace-trust override can mislead users or model behavior (F5/F6/F7). | Tickets 02/04/08: structured errors and explicit trust-matrix tests. |
| Medium | CI referenced a not-yet-defined architecture script and GEN-002 was vacuous while Superman was draft (F8). | Ticket 06: workflow/script meta-rule and active Archgate CI step. |
| Low/Medium | Mutable action tags, floating npm@11, unbounded NDJSON buffers and off-shape secret redaction gaps (F9/F10/F11). | Tickets 03/06/08: exact pins, buffer bounds and golden redaction cases. |
| Design | The Rust sidecar adds a new local and binary-resolution trust seam (F14). | Ticket 07: authenticated private transport, canonical resolution, artifact digests and golden seams before movement. |

Positive evidence: Windows containment refuses spawn on failure, credential/billing checks fail closed, permission relay uses allow_once, disconnected bridge calls refuse, MISTRAL_API_KEY is scrubbed from the final env, and unknown-outcome retries refuse. These controls must be preserved, not rewritten as assumptions.

Scope limits: sessions.ts and plugin.ts were reviewed in targeted regions, not every line; prompt/convert modules, acceptance-rig live behavior and harness internals need separate review. Ticket 08 has now located and pinned the URL-elicitation refusal at the real ACP handler seam: URL mode is declined on the wire and no form is created. Short opaque tokens without a secret-naming word remain a documented redaction limitation.

## Target architecture and phases

1. Identity and observation: record upstream plugin/provider/model namespace behavior; add a failing public registration test for Mistral ACP coexistence; change only the identity surface proven necessary.
2. Diagnostic bugfixes: one vertical slice each for auth classification, stderr-based recovery, atomic cross-process session ownership, discovery config restoration and bridge tool-list readiness.
3. Freeze seams: golden tests for ACP, both bridge protocols, settings, storage rows, stream conversion, notices, containment and package contents.
4. Rust pure core: redaction, prompt/limits, usage/cost and conversion logic behind the existing JS-facing facade.
5. Rust ACP/session sidecar: own vibe-acp and session state over NDJSON; replay the fake-agent and multi-process tests against it.
6. Rust containment and native bridge: preserve Windows Job Object and POSIX process-group behavior and both wire protocols.
7. Release and gates: deliberately version the host shim, native binary resolution, package allowlist, CI and Superman gates. Update ARCHITECTURE.md by appending sections in the release/gates phase; the immediate freeze-lift synchronization is ticket 20 because G4 excludes that path from spec PRs; do not renumber existing sections.

## Acceptance criteria

- [ ] Upstream observation is recorded with commands/evidence and distinguishes fact from inference.
- [ ] Mistral ACP (opencode-r3dlex-mistral-acp / r3dlex-mistral-acp) and upstream Vibe Agent register simultaneously with distinct provider/model identities; existing upstream behavior is unchanged.
- [ ] Every preserved feature has a passing contract test at its public seam before its implementation moves.
- [ ] Expired/unavailable identity never produces the signed-out/setup recommendation; transient refresh has one explicit owner and retry path.
- [ ] Two OpenCode processes cannot overwrite each other's live marker or seed a held active session; concurrent tests prove refusal or exactly-once delivery.
- [ ] Discovery cannot restore over a newer user model choice; a slow tool list fails explicitly rather than silently running tool-less.
- [ ] Rust core tests and the existing host compatibility suite pass on macOS and Windows CI; no credential or message content enters logs/storage. The freeze was lifted by docs/adr/0009-migration-freeze-lift.md; implementation movement remains behind the registered seams with red-before/green-after evidence, and Rust-moved features do not merge until ticket 07's exact-head review. The hosted matrix currently runs Ubuntu and Windows; Ubuntu does not discharge the macOS CI requirement, which remains open.
- [ ] Both Macs' evidence is reviewed if access is available; otherwise the exact inaccessible source and needed human act are recorded.
- [ ] superman doctor and the required gates pass, or every remaining provisioning blocker is listed as human-only with its receipt/output.

## Human-only or external blockers

- The other Mac's logs require direct access or an explicitly authorized read-only SSH collection; no connection has been attempted.
- superman doctor reports ok. The config/capability/env/declaration digests check remains unarmed because this repository has no .superman/deno-bootstrap directory. Native Archgate binary provenance and live OpenCode/Vibe rigs remain external verification debt. No credential, login, remote or pin has been changed to bypass these.
- A literal all-Rust OpenCode plugin is incompatible with the current host loading contract. Changing that contract requires an upstream OpenCode capability, not a local rewrite alone.

## 2026-12-27 — Wave 1 outcome and the merge path

Wave 0 (ticket 09): landed — docs/ARCHITECTURE.md §6 now names the top-level
compaction.buffer key path and the auto_compact_threshold race (§3.3, §3.7).

Wave 1 (tickets 10-13), each attempted red-first at the named existing seam:

- 10 async log flush: RESOLVED. LogFile gains an opt-in buffered flush; the
  server activation in src/plugin.ts opts in and the default stays sync so
  same-tick readers keep their contract. Red evidence: the burst regression
  test failed at ~2065 ms against a 400 ms bound before the fix, green after.
  Full gate on the resulting tree: 1245 pass / 28 skip / 0 fail across 1273
  tests in 50 files; archgate strict 7/7.
- 11 seed-render memo: BLOCKED. Content-hash keying breaks the exactly-one-read
  laziness contract pinned by test/prompt.test.ts:223; object-identity keying
  cannot hit across requests (fresh prompt objects per request); the key pass
  costs at least the render pass. Decision options recorded in the ticket.
- 12 discovery memo: BLOCKED. The CATALOG_TTL_MS gate sits only on the
  activation path; every memo placement conflicts with a pinned test
  (test/catalog.test.ts:255-272) or the documented four-trigger refresh
  contract (docs/ARCHITECTURE.md:514-526).
- 13 bridge write coalescing: BLOCKED. The premise is false at the named
  location (Sessions builds a fresh tool array per hello); the only correct
  realization changes wire bytes across reopen flows and destroy-adjacent
  write timing; the demanded red/green is unobservable at the named seams
  without mocking, which WORKFLOW.md forbids.

Pattern: three of the four freeze-safe survey candidates were contract-bound;
only the log flush was truly internal. The remaining perf work needs spec-flow
decisions, not implementation.

Environment: mistral-vibe upgraded 3.2.8 to 3.2.9 on 2026-12-27 (Homebrew). The
compaction fix lives in the operator's ~/.vibe/config.toml and is unaffected,
but the threshold-derivation validation ran against 3.2.8 package internals and
should be re-checked against 3.2.9.

Merge path: origin switched to HTTPS (authorized). Lefthook is not installed
as git hooks, so the hook commands (bun run architecture:check --staged and
superman gate pre-commit) are run manually before every commit.
superman gate pre-commit passes with .superman/comment-baselines.json staged
(G13 reads the baseline from the git index). Remaining superman doctor
failures, reported per WORKFLOW.md: the repo-local credential helper uses an
inline GH_CONFIG_DIR form outside the allowed regex; the app installation
covers 12 repos while identity.agent.app.repos declares 1, so superman
next/claim/pr open refuse until config and installation agree (decision
pending with the operator); .superman/ci/tool-assets.json is missing
(CI/nightly gates only). Canonical patterns verified against the sibling
superman repo (same app id 5526100): commits are authored as
r3dlex-superman-bot[bot], .scratch and .superman runtime files are tracked,
wiki/ and .superman/vault/ are local-only. Per docs/agents/review-identity.md
the agent app authors commits, pushes and opens PRs; the human approver
reviews the exact head and merges with the command from superman merge-ready.

## 2026-12-27 — operator directive: unblock and continue to full implementation

André directed in session on 2026-12-27: implement the recommended unblocks in one pass, apply the credential fix in parallel, defer the real sign-in/allowance test to the end as a stress test after the full Rust implementation, and continue through to full implementation, unblocking as needed. Actions taken under that directive: (1) identity.agent.app.repos in superman.config.json expanded to the exact 12 repositories the App installation 5526100 covers, verified read-only via GET /installation/repositories with the installation token (set equality per superman src/identity.ts coverageProblem); (2) the repo-local credential helper moved to the canonical allowed form (!/opt/homebrew/bin/gh auth git-credential after an empty reset) with GH_CONFIG_DIR supplied from the environment, per superman src/doctor.ts and the sibling src/pr.ts push pattern — git network operations in this repo must carry GH_CONFIG_DIR=$HOME/.config/superman-agent/gh or they authenticate as the default gh account (glenn-the-frog), which review-identity.md forbids for this repo. Update 2026-12-27: André explicitly lifted the migration freeze through a structured approval in session (SEAMS exit criterion 5); the lift is recorded in docs/adr/0009-migration-freeze-lift.md and the Status line above. Honest status at lift (superseded by the reconciliation below): criterion 3 was recorded as partially met and criterion 4 had only a local macOS leg; the current ticket-level reconciliation and PR #3's green Ubuntu/Windows legs are recorded below, with Ubuntu explicitly not counted as a substitute for the required macOS CI leg. Rust-moved features do not merge until ticket 07 closes and a Windows leg is green on the exact head. Further actions under the directive: (3) .superman/ci/tool-assets.json recorded from the r3dlex/ai-tool-workspace adaptation of the pinned r3dlex/superman checkout at commit c326803 (URLs and digests unchanged; superman doctor now reports ok); (4) push and PR opening were authorized by structured operator confirmation on 2026-12-27, with merge then reserved to the human approver; the later standing agent-merge authorization is recorded in the Status line and PR body.

### Environment findings (2026-12-27, same operator directive)

- The repository lives on an ExFAT volume (/Volumes/MacExt), which does not support hard links, so superman's claim atomic write (src/claim.ts writeFileAtomically via linkSync) fails with ENOTSUP and `superman claim` cannot run from this checkout. Landing operations run from an APFS clone at /private/var/folders/pn/wg77yf4503nb03q5f92gt0xm0000gp/T/opencode/r3ma-apfs (origin https://github.com/r3dlex/opencode-mistral-vibe-agent.git, bot-authenticated with GH_CONFIG_DIR=$HOME/.config/superman-agent/gh). Recommendation to the operator: move the repository to an APFS volume.
- `superman gate pre-pr` (and the ci/nightly full stages) are inapplicable in this environment, reported per WORKFLOW.md with receipts rather than silently skipped: (a) stageQuality.ts materializeSnapshot runs `git show` per candidate-tree file through exec.ts DEFAULT_MAX_BYTES=1MiB and docs/media/demo.gif (3.9MB) exceeds that cap; (b) preflight requires .superman/ci/bootstrap.json and mutation-delegations.json, which this repo has not adopted (the superman.yml workflow remains a draft per WORKFLOW.md). Local verification uses `superman gate pre-commit` plus `bun run check` and `bun run architecture:check`; exact-head review remains with the human approver.
- Landing vehicle (operator directive, zero-trust review; revised 2026-12-27 after gate-code review): the integrated wave is verified green only as a whole, and G4 forbids protected paths on ticket PRs and src/test on spec PRs. The pre-commit gate evaluates each branch's full diff against origin/main (superman src/gates/preCommit.ts:381), so history-stacked branches cannot pass it on upper branches; the wave therefore lands as three independent branches from origin/main, merged in order, each PR opened only after its predecessors merge and the branch is rebased onto the merged main so every opened head is green: (1) ticket PR ticket/opencode-vibe-agent-rust-01 for package.json + code/tests/docs (package.json rides with src because test/config.test.ts:38 requires their names to match; G4 probe pass); (2) spec-kind PR spec/opencode-vibe-agent-rust--landing for .archgate ARC-001 through ARC-004, docs/adr/0004-executable-ci-and-supply-chain.md, 0005-migration-freeze.md, 0006-project-settings-trust.md, 0007-local-pipe-hardening.md and 0009-migration-freeze-lift.md, docs/SEAMS.md, docs/agents/review-identity.md, AGENTS.md, WORKFLOW.md, bun.lock, superman.config.json, .superman/ci/tool-assets.json, research and .scratch (G4 probe pass on each fix-forward head, 39 paths at the final reviewed tree; docs/ARCHITECTURE.md excluded after a G4 refusal and assigned to ticket 20); (3) ticket PR ticket/opencode-vibe-agent-rust-06 for test/architecture-rules.test.ts, opened after (1) and (2) merge and rebased onto the merged main, where its head equals the full verified wave tree. Drift flagged per AGENTS.md: the earlier stacked-history plan conflicts with the gate code; the code wins.
- Gate environment (2026-12-28, root-caused): on macOS the repo's test preload (bunfig.toml → test/lib/temp-root.ts) redirects tmpdir into `<os temp>/<run-root-parent>/<pid>-<suffix>` (~69 chars here), which pushes main's bridge socket path past `SOCKET_PATH_MAX` 103 (src/acp/bridge.ts) into the `/tmp` short form whose sweep root is `/tmp`; test/bridge-sweep.test.ts:171 then fails under the natural env on any tree carrying main's socket naming (pre-existing main limitation — Linux CI is unaffected because `/tmp` is shallow). Trees still carrying main's naming pass the gate only with `TMPDIR=/tmp` (verified: spec-branch gate receipt 2026-12-27T23:02:58Z, G2 tests pass, 160s). The wave's shortened run-root and socket names (test/lib/run-roots.ts, src/acp/bridge.ts, pinned by test/temp-root.test.ts) fix the root cause — verified bridge-sweep 4/4 on the ticket PR's exact head tree under the natural env.

## 2026-12-28 — operator decision: keep actions:write on the App installation for now

André directed in session on 2026-12-28: the r3dlex-superman-bot App installation (id 5526100, shared across the 12 covered repos) keeps actions:write; the trim to actions:read is skipped at his explicit instruction and he accepts the residual risk of an over-privileged agent identity on the shared installation for now. He will update Superman's expected permission set (src/identity.ts EXPECTED_APP_PERMISSIONS) himself in r3dlex/superman. Until that change lands and the local superman CLI is updated to carry it, superman doctor hard-fails on the installation permission mismatch and superman pr open refuses to mint the installation token; commits and git push continue via the bot credential helper with GH_CONFIG_DIR=$HOME/.config/superman-agent/gh. Recorded per the spec flow; the decision remains reviewable at exact-head review of the landing PRs, and merge authority then stayed with the human approver; the later effort-scoped agent-merge authorization is recorded in docs/agents/review-identity.md and the Status line.

## 2026-12-28 — G13, dup and lint compliance cleanup before landing (vehicle branch 1)

Before landing, the wave failed superman gate pre-commit on G13 (net-new prose comments above the ADR-0008 baseline in ~40 files plus header blocks in the five new test files) and on the dup gate (the pre-existing fromPath/locateNode clone in src/runtime/locate.ts entering the scan set because the wave renames strings in that file), and it grew the oxlint warning backlog from 581 (origin/main) to 587. Fixes, all verified on the exact staged tree of commit fecf10a: net-added prose removed to exact baseline equality (net-zero rewrites kept; src/runtime/process.ts restored to 97; src/runtime/locate.ts held at 60 while its PATH-scan loop was deduplicated into firstOnPath); the five new test files brought to zero comments with non-const assertions refactored to annotations, named types or narrowing; and the nine new lint warnings eliminated (577 total, below the 581 baseline; test/lib/harness.ts entries made generic, itself dropping one pre-existing warning). Gate evidence on the landed tree: pre-commit ok; bun run check green (lint no errors, dup baselined, knip clean, tsc clean, 1230 pass / 28 skip / 0 fail across 1258 tests; one host-tools waitFor timing flake on the first full run, green in isolation and on re-run — ticket 19 tracks the waitFor hardening); archgate check --strict --staged 3/3; no protected paths staged. Landed as commit fecf10a on ticket/opencode-vibe-agent-rust-01 and pushed under the recorded push authorization; PR opening waits on the operator's superman EXPECTED_APP_PERMISSIONS update and the CLI reinstall at ~/.local/bin/superman.

## 2026-12-28 — tracker status reconciliation in the spec-landing PR

Code state vs declared ticket statuses (mapping pass 2026-12-28): before this PR's reconciliation, several ticket files still read Status: blocked despite landed evidence (blocked by this spec until it landed); ticket 05's remaining slices (conditional-write/lock decisions) are recorded in the ticket; tickets 07 and 15-17 read Blocked by the migration freeze that docs/adr/0009-migration-freeze-lift.md lifted; ticket 09 remains ready-for-agent because its research cross-reference acceptance criterion is still open. Reconciliation in this PR: tickets 07 and 14-19 are ready-for-agent; ticket 04 is ready-for-agent for its remaining account-refresh test; tickets 02 and 08 are resolved on recorded red/green evidence, the local macOS leg and PR #3's green Windows Verify leg (with Ubuntu also green); tickets 01, 03, 05, 06 and 11-13 remain blocked with their residual reasons stated in the Status lines. Ticket 09 remains ready-for-agent because its research cross-reference criterion is still open. Ticket 10 remains resolved and its work log now records the PR #3 merge. For SEAMS criterion 4, Ubuntu is additional evidence only and the macOS CI requirement remains open.

## 2026-12-28 — review fix-forward and G4 rule conflict

Review found that docs/ARCHITECTURE.md still declared the freeze active. G4 then refused that path on this spec-kind PR, so the ARCHITECTURE synchronization is split to ticket 20 (20-architecture-freeze-sync.md); no gate was weakened and the patch was preserved in session scratch for that follow-up. The research survey is marked as survey-time evidence, spec.md no longer claims an absent fixture file, and the consolidated initial-slice vehicle deviation is recorded here and in ticket 18: the initial code slice rode PR #3 rather than a claimed ticket-18 worktree. Published commits b193694 and 1252c24 lack the Co-Authored-By trailer required by AGENTS.md:139-140; history is not rewritten. Subsequent published commits carry the line, but its shared paragraph with Generated by Mistral Vibe. is not recognized by git interpret-trailers --parse; that mechanical caveat is recorded here, and new fix-forward commits use a separate trailer paragraph.

## 2026-12-28 — provider-limit documentation follow-up sliced

Ticket 15's PR #6 adds the optional limit.input provider field from the same max_context_length figure as limit.context. G4 refused the docs/SEAMS.md contract edit on that ticket PR, and G8 refused its ticket-file evidence edit; both edits were reverted and recorded in the PR body. Exact-head Spec review allowed the documentation follow-up to follow the code merge only if it was tracked at or before merge. Ticket 21 (21-provider-limit-doc-sync.md) is therefore sliced here as a documentation-only refactor, Blocked by ticket 15, to own the SEAMS provider-contract row and ARCHITECTURE.md §3.7 wording after PR #6 merges. No gate, protected-path rule, source, test or design document is changed by this spec amendment.

## 2026-12-28 — wave 2 merge reconciliation and vehicle correction

PR #5 merged ticket 20 as 8e77768ba84f72019febc4bc5f61efcac58957bd, PR #8 tracked the provider-limit follow-up as 91dc633e5557798cb30b6fba666f7d87bbc2a3ff, and PR #6 merged ticket 15 as c821ef002b99ff285d5730a7b0868cf50d155af3. Each merge followed green hosted CI and clean Standards/Spec exact-head reviews under the recorded effort-scoped authorization; the merge-ready refusals remain recorded in the PR bodies. Tickets 15 and 20 are reconciled to resolved on that verified evidence.

Post-merge vehicle review caught an intake error in ticket 21's initial slicing: docs/SEAMS.md is protected on ticket PRs, so ticket 21 cannot own that edit either. This spec-kind PR therefore synchronizes the SEAMS provider row directly and narrows ticket 21 to an ARCHITECTURE.md §3.7-only documentation refactor, now ready-for-agent with Blocked by none. The initial assignment remains visible above as history; this section records the correction rather than hiding it or weakening G4/G8.

## 2026-12-28 — ticket 21 merge reconciliation and ticket 09 metadata correction

PR #11 merged ticket 21 as e86624f27a47830c98b24153e22329d0ca1b219f after green hosted CI and clean focused Standards/Spec exact-head reviews. Ticket 21 is reconciled to resolved on that verified merge and its recorded gate evidence; the claim was released only after verification.

Ticket 09's documentation implementation then exposed a pre-existing metadata blocker: its ticket declared Kind: chore, while G8 accepts only behavior, refactor, or knowledge, so pre-commit refused the otherwise documentation-only tree. WORKFLOW.md's Chore flow and the gate's ticket schema have drifted; that drift is flagged here rather than bypassed. Ticket 09 is corrected to Kind: refactor through this spec flow because its remaining work is a prose-only cross-reference with no behavior assertion. No acceptance criterion, Status, gate, or protected-path rule is changed by the metadata correction.

## 2026-12-28 — ticket 16 blocked on the compaction-buffer seam question

Ticket 16 (issues/16-change-threshold-race-notice.md) is blocked: its §3.11 notice needs OpenCode's
configured `compaction.buffer` at a server-side seam, and no existing frozen contract exposes it.
The decision, evidence, options and recommendation are recorded in
questions/01-compaction-buffer-seam.md (Status ready-for-agent, Answer unresolved), and the ticket's
Blocked by now selects this spec branch, spec/opencode-vibe-agent-rust--compaction-buffer-seam. The
helper and tests staged in the separate pr16 worktree are faithful but unwired (zero runtime
callers) and are preserved as a 284-line patch outside this branch; no unwired helper lands on this
spec branch, and runtime wiring waits for the question's Answer. No gate, protected-path rule,
source, test or design document is changed by this amendment.
