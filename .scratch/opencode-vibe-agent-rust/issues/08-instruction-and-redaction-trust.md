# instruction-and-redaction-trust: Align workspace instruction handling and secret redaction with zero-trust inputs.

**Blocked by:** none

**Status:** resolved

**Kind:** behavior

The workspace-trust status matrix is pinned, including the documented deliberate override. Off-shape secret fixtures are classified and either redacted or reported as a documented limitation. The unverified URL-elicitation refusal claim is confirmed in the actual handler.

## Acceptance criteria

- [x] Instruction and redaction tests pass; docs distinguish enforced behavior from residual risk; no credential or message body enters logs or storage.
- [x] Evidence names the public seam, red-before result and green-after result; no gate is skipped or suppressed.

## Evidence (ticket 08 work, this branch)

### 1. Workspace-trust status matrix — pinned

Public seam: `stripLoadedInstructions` (src/model/instructions.ts:198) via `instructionSources` (src/model/instructions.ts:83), fed by `workspaceTrust` (src/acp/client.ts:696).

Test: "the workspace-trust status matrix is pinned end to end" in test/instructions.test.ts. Enumerates all four wire statuses through the real strip path with real files on disk:

| Wire status | projectTrusted | Block outcome |
| --- | --- | --- |
| `trusted` | true | stripped |
| `session` | false | kept — **deliberate override**: Vibe's trust store counts a session decision as trusted (vibe/core/trusted_folders.py:359-374) so Vibe does load the file, but only the durable `trusted` report is accepted as proof; the cost is a duplicate, never a loss |
| `untrusted` | false | kept |
| absent | false | kept |

### 2. Off-shape secret fixtures — classified

Public seam: `sanitize` (src/redact.ts:48).

Red-before (unmodified code): 2 new tests failed —
- `{"api_key": "shortvalue123"}` leaked (closing quote breaks BEARER name-value adjacency; 13-char value below the 32-char TOKEN threshold)
- `https://user:secretpass123@example.com/path` leaked (no pattern matched URL-embedded credentials)

Green-after (src/redact.ts): two new patterns added —
- `JSON_SECRET` (src/redact.ts:30): `"name": "value"` where the key ends in a secret-naming word
- `URL_CRED` (src/redact.ts:36): `scheme://user:pass@host`

Documented residual: a short opaque token with no secret-naming word beside it (e.g. 16-char base64) matches no pattern. Redacting every mid-length alphanumeric string would flag hashes, ids and ordinary words. Recorded in docs/ARCHITECTURE.md §7 ("Verified controls to preserve") and pinned by the test "a short opaque token with no naming word is a documented limitation" in test/redact.test.ts.

### 3. URL-elicitation refusal — confirmed at the handler seam

Public seam: ACP wire `elicitation/create` → `elicitation` handler (src/acp/sessions.ts:5743) → `mapElicitation` (src/acp/elicitation.ts:47).

Red-before: the mapper-level test existed (test/elicitation.test.ts:336) but no handler-level test did. The first handler-level attempt was rejected by the ACP SDK's own schema validation (`elicitationId` is required for the URL variant), confirming the request never reached the handler.

Green-after: test/fake/agent.ts extended to send `mode: "url"` with the required `elicitationId` and `url` fields. New test "the handler declines a URL elicitation on the wire" (test/elicitation.test.ts:347) sends the request through the same ACP wire the real Vibe uses and asserts: the wire answer is `{ action: "decline" }`, no form was created, and the refusal was logged with the mapper's reason.

### Test results

- Red-before: test/redact.test.ts 13 pass / 2 fail; handler-level URL test could not reach the handler (SDK schema rejection)
- Green-after: 65 pass / 0 fail across test/instructions.test.ts, test/redact.test.ts, test/elicitation.test.ts (baseline was 60 pass)
- `bun run typecheck`: clean
- `bun run lint`: no new warnings in modified files (remaining warnings in src/redact.ts are pre-existing: no-control-regex on CONTROL, no-unknown-parameters and no-runtime-typeof on sanitize)
- The worker run saw test/sessions.test.ts timeouts (3 fail, 3 errors); they did not reproduce in the parent integrated run below.
- Parent independent focused run across instructions/redaction/elicitation/acceptance identity: 68 pass, 0 fail.
- Parent integrated `bun run check`: 1228 pass, 28 skip, 0 fail across 1256 tests in 49 files; strict Archgate 7/7. PR #3 later merged at 70d97df after green Ubuntu and Windows Verify legs; Status and acceptance boxes are reconciled in this spec PR. Live OpenCode/Vibe rigs remain unrun and are not claimed.

### Resolution evidence

All three required outcomes are delivered with red-before/green-after evidence at the real public seams. No gate was skipped or suppressed. PR #3 merged the implementation after green Ubuntu and Windows Verify legs; the freeze lift is recorded separately in docs/adr/0009-migration-freeze-lift.md.
