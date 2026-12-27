# Auto-compaction threshold race (research)

Status: investigated 2026-12-27, no production code changed. Config grep completed; live confirmation still open.

## Question

Auto-compaction appears not to work in long sessions. Can a general threshold around
40-50% of the model's context window be set?

## Findings

1. The threshold is configurable and already set. The operator's global OpenCode config
   carries top-level `compaction: { auto: true, buffer: "50%" }`, the correct V2 key
   path (opencode.ai/docs/compaction). ARCHITECTURE.md §6 records that project-level
   `session.compaction.buffer` "had no effect in either of two live workspaces"; that
   experiment used the wrong key path, so the note is stale and should be corrected.

2. OpenCode V2 trigger mechanics (packages/core/src/session/compaction.ts, dev source
   fetched 2026-12-27):
   - Window: `inputWindow(limit)` = min(limit.input, limit.context), or whichever one
     exists (compaction.ts:1284-1285). No window at all means no automatic compaction,
     only the once-on-overflow recovery.
   - Ceiling: `calculateCeiling` = window − buffer, buffer as a percentage or token
     count; default 15%, at least 16k free (compaction.ts:1262-1270, RESERVE_MIN 16_000,
     UNKNOWN_WINDOW 200_000).
   - Due: `due()` fires when total(estimate) >= ceiling (compaction.ts:475-484). The
     estimate anchors on the last assistant message whose tokens have
     input + cache.read + cache.write > 0 for the same providerID
     (`hasMeasuredPrompt`, compaction.ts:1291-1296), plus a character estimate of the
     messages after it (`estimatePrompt`, compaction.ts:1226-1255).

3. What the plugin publishes. `modelInfo` publishes `limit: { context, output }` only,
   no `limit.input` (src/plugin.ts:1723). The context comes from Vibe's
   `model_catalog_cache.json` `max_context_length` (src/model/limits.ts), read-only.
   The operator's catalogue lists 1,048,576 for mistral-5-0-flash, mistral-5-0-nano,
   mistral-large-4-0, zai-glm-5-3, zai-glm-5-3-flash and deepseek-v4-1-flash-1017, and
   262,144 for mistral-medium-latest.

4. Vibe's runtime compacts on its own threshold, and the catalogue supplies it. Each
   catalogue model carries `parameters.auto_compact_threshold`
   (vibe/core/model_catalog/models.py:37,69), mapped into the model config layer
   (vibe/core/config/layers/model_catalog.py:40,124); the built-in default model
   hard-codes the same 400,000 (vibe/core/config/vibe_schema.py:259-273). The operator's
   catalogue lists 400,000 for every 1M-window model and null for mistral-medium-latest.
   A global config key applies only to models without their own threshold
   (vibe_schema.py:2220-2235), so overriding the 1M models needs per-model config. The
   operator's config sets no `auto_compact_threshold` (a grep of ~/.vibe TOML/JSON
   found none outside the catalogue cache). Compilation bounds:
   mistralai_vibe_local_harness/vibe/completion_profile/bounds.py:18-28,42-60 and
   compile.py:102-106; an explicit out-of-range threshold is fitted with a warning
   rather than refused (vibe/app_server/_completion_facts.py:937-963); zero is refused,
   there is no "off" value (vibe/core/config/models.py:810-819).

5. The race, with the catalogue's numbers:
   - 1M-window models: Vibe compacts at 400,000; OpenCode's ceiling with buffer "50%"
     is 1,048,576 − 524,288 = 524,288. Vibe fires first, about 124k tokens earlier.
     That compaction is not mirrored into OpenCode's history (ARCHITECTURE §3.3) and the
     plugin treats its tool_call pair as bookkeeping, so measured occupancy drops and
     OpenCode's `due()` never fires.
   - mistral-medium-latest (262,144 window, catalogue threshold null): Vibe derives
     min(256,000, 262,144 − 60,000) = 202,144; OpenCode's ceiling is 131,072, so
     OpenCode fires first. The symptom is model-dependent, which matches the report.

6. Secondary factor: occupancy reporting. Per ARCHITECTURE §3.6 and
   src/model/convert.ts, `inputTokens` is reported as context occupancy only when the
   usage_update snapshots reproduce Vibe's `used`; otherwise a lower bound, or no
   figure at all. Messages without a positive prompt figure are not measured anchors
   for OpenCode's estimate, which then leans on character estimates.

## Recommendations

1. Fix A, honoring the 40-50% intent: set a per-model `auto_compact_threshold` in
   ~/.vibe/config.toml above OpenCode's ceiling (for example 700,000; the allowed
   maximum for a 1M window is window − 24,000 headroom = 1,024,576) and keep buffer
   "50%". OpenCode then compacts at about 50% full, with history checkpoints, fork/undo
   lineage (§3.4) and the compaction hook answered by Vibe's `/compact` (§3.3); Vibe
   remains a backstop. A global key will not override the catalogue's per-model 400,000
   (vibe_schema.py:2230). Confirm the exact per-model TOML shape before applying.
2. Fix B, single-key alternative: `buffer: "65%"` in opencode.jsonc puts OpenCode's
   ceiling at about 367,000, below Vibe's 400,000, so OpenCode fires first at about 35%
   full. More aggressive than requested; touches no Vibe config.
3. Plugin tickets, through the spec flow and inside the migration freeze:
   - read `parameters.auto_compact_threshold` in src/model/limits.ts (the same
     catalogue file it already reads) and emit a §3.11 notice when Vibe's threshold
     sits below OpenCode's ceiling for the published window and configured buffer, so
     the lost race is visible instead of silent;
   - correct the stale §6 key-path note (`session.compaction.buffer` → top-level
     `compaction.buffer`);
   - publish `limit.input` alongside `limit.context` (the V2 docs recommend both);
   - harden occupancy reporting (§3.6).
4. Verify on a long live session by watching `session.compaction.*` events against
   Vibe's internal compaction tool_call pairs (`_meta.checkpoint_kind: "compaction"`).

## Applied fix (2026-12-27)

Fix A applied to the operator's ~/.vibe/config.toml (backed up first as
config.toml.bak-20261227-compaction-threshold): field-only [models.<id>] tables
set auto_compact_threshold = 700000 for the six 1M-window catalogue models
(mistral-large-4-0, mistral-5-0-flash, mistral-5-0-nano, zai-glm-5-3,
zai-glm-5-3-flash, deepseek-v4-1-flash-1017). mistral-medium-latest is unchanged
(OpenCode already fires first there). OpenCode's buffer "50%" is unchanged, so
its ceiling (~524k) now sits below Vibe's backstop (700k) and OpenCode compacts
first at ~50% full, with history checkpoints and the hook answered by Vibe's
/compact. Validated with Vibe's own functions: TOML parse,
normalize_model_configs map form, ModelConfig.model_validate on the simulated
catalogue deep-merge (all six models keep their catalogue fields and take
700000), and threshold_bounds/check_threshold (700000 within 50,000..1,024,576).
The full async orchestrator load was not exercised; the field-only write pattern
is the documented supported form (defines_model docstring, _model_aliases.py:79).
Rollback: cp ~/.vibe/config.toml.bak-20261227-compaction-threshold ~/.vibe/config.toml.

## Open verification items

- Live confirmation on a long session: OpenCode should now compact first at
  ~524k on 1M-window models (watch session.compaction.* events vs Vibe's
  internal compaction tool_call pairs).
- Catalogue models added later keep the catalogue default (400k) and the race
  returns for them; the plugin-side notice ticket covers visibility.
- Related verification from the same session: the acceptance rig
  (tools/acceptance/canned-live.mjs) was rerun after the eventual-delivery assertion
  fix and the makeRemovable cleanup fix; cancel, two and two-mid-turn all pass with a
  clean exit. The spec amendment recording this remains pending.
