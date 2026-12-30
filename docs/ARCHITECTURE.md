# Architecture

The design contract this package is written against. Source and test comments cite it as `ARCHITECTURE §x.y`, so section
numbers are stable: a new section is appended, and nothing is renumbered.

Each section states its rules first and gives the reason where the code alone does not show it. Paths under `vibe/` and
`harness/` are in Mistral Vibe, and paths under `packages/` are in OpenCode. The user-facing description is in
[README.md](../README.md), [CONFIGURATION.md](CONFIGURATION.md), [USAGE.md](USAGE.md) and
[TROUBLESHOOTING.md](TROUBLESHOOTING.md).

Terms used throughout:

| Term | Meaning |
| --- | --- |
| child | the `vibe-acp` process that serves one OpenCode session |
| spare | an initialized child that no session has adopted yet |
| seed | the first prompt of a new Vibe session, carrying the visible OpenCode history as text |
| row | what plugin storage keeps for one OpenCode session |
| marker | the row's `inflight` field, written before a prompt is sent |
| bridge | the MCP server that lets Vibe call OpenCode's tools |
| park | one bridged call waiting for OpenCode's result |
| fence | the plugin stopping a turn: its stream ends and nothing more is sent for it |
| wake | a background result delivered to Vibe as a new message |

## 1. Product

An OpenCode V2 provider plugin that runs Mistral's official Vibe runtime, `vibe-acp`, over ACP. Vibe keeps its own agent
loop, context, `AGENTS.md` handling, sessions, compaction and caching. `toolMode` decides whose tools it uses (§4.6):

- `"opencode"`, the default, switches Vibe's tools off and bridges every OpenCode tool into its loop.
- `"vibe"` keeps Vibe's shell, file, search, skill and MCP tools and bridges the OpenCode tools Vibe lacks.

The plugin does the integration OpenCode cannot do itself: provider registration, model and level discovery, permission
relay, streaming, usage, cancellation, the tool bridge and process cleanup. Optional Vibe configuration stays with the
user, through Vibe's own mechanisms.

Out of scope: enforced read-only roles (§4.5), importing or syncing Vibe configuration, `generate` requests (§3.3),
organisation-managed deployments (§5), and the ACP client's filesystem and terminal capabilities (§3.1).

## 2. Principles

1. Prefer official Vibe and OpenCode behaviour over reproducing it. A documented instruction beats custom code when the
   practical result is the same.
2. The plugin writes no Vibe configuration file and never answers a permission request with a session or permanent
   grant.
3. OpenCode evaluates every approval request Vibe sends (§4). Nothing is presented as enforced that is not enforced, and
   what bypasses OpenCode is documented at setup.
4. Fail closed only for credentials and billing (§5) and containment (§3.5). Everything else fails softly, with an
   explanation. `containment: "taskkill"` is the one opt-out: it exists only on Windows and gives up the guarantee that
   a crashed host takes the process tree with it.
5. No second permission engine, no agent harness, no dormant flags or modes.

## 3. Architecture

### 3.1 Process and session

#### Finding the runtime

- The runtime is resolved once per activation, in this order: the `binary` setting in `r3dlex-mistral-acp.json`, `VIBE_ACP_PATH`, the absolute entries
  of `PATH`, then uv's directories. Those are uv's executable directory (`UV_TOOL_BIN_DIR`, else `XDG_BIN_HOME`,
  `$XDG_DATA_HOME/../bin`, `~/.local/bin`) and, when `UV_TOOL_DIR` is set, the tool's own `bin` (`Scripts` on Windows).
- Another application's private copy is not searched, because its version is that application's to manage. `binary` can
  point at it.
- The resolved path and its `--version` are logged once. The minimum is 3.2.2 (`MIN_VIBE_VERSION`), the first release
  whose `/compact` returns its summary over ACP. A version that cannot be parsed is logged and accepted.
- No runtime, one below the minimum, a `binary` that is not a usable path, and an `args` that is not a list of strings
  are resolution failures. A bad `binary` does not fall through to `PATH`: that would run an install the user did not
  choose.
- A resolution failure does not fail activation. The provider publishes one placeholder model,
  `r3dlex-mistral-acp/vibe-not-installed` or `r3dlex-mistral-acp/vibe-outdated`, and skips discovery and the
  catalogue cache. A request to it streams the fix as assistant text and finishes with `stop`, and the TUI shows the
  same sentence as a toast (§3.10). Nothing is downloaded.
- Resolution also runs `import cryptography.exceptions` in the launcher's interpreter. An install without that module
  starts, but disables every MCP server, the bridge included. Only that exact `ModuleNotFoundError` raises an `error`
  notice, which names `uv tool install --force mistral-vibe`. Any other probe result is ignored, and the runtime stays
  in use either way.

#### Children

- Each OpenCode session has one child, spawned on demand and kept across turns. It is inside a Windows Job Object
  (kill-on-close) or a POSIX process group before the first ACP byte (§3.5).
- A spawn that cannot start is a soft failure that names the directory and the reason. No spare is started for a
  directory that does not exist.
- A connection that closes under a live child retires the child as an exit does. An ACP connection never reopens, so the
  next turn spawns a child and reopens the session with `session/load`.
- The child uses the user's own Vibe home (`~/.vibe` or `VIBE_HOME`). The plugin generates no home, tool policy or trust
  store.
- Its environment is OpenCode's, then the settings file's `env` (§3.12), then the variables `"opencode"` mode sets
  (§4.6), minus `MISTRAL_API_KEY`. Vibe selects the credential itself, possibly from its own `.env`, and §5 checks what
  it selected.
- `clientCapabilities` advertises no filesystem or terminal. The only capability advertised is `elicitation.form`, when
  the child can show a form in OpenCode's question dock (§4.7).

#### Idle children

- A child with nothing to do for `idleTimeout` minutes is ended through the normal teardown (§3.5). The default is five;
  `0` or `false` means never.
- "Nothing to do" means no turn running or queued, no parked call (§4.6), no open question (§4.7) and no undelivered
  background notification (§3.9). A notification whose message a compaction already summarized does not count.
- The conditions are checked again when the clock fires, so a session that picked up work keeps its child.
- The entry keeps its Vibe session id, delivered counts and journal, so the next turn reopens the session with
  `session/load`. This is also the only end a child gets after `opencode run`, which exits without deleting its session.
- If that `session/load` fails, the turn starts a new Vibe session from a seed and one warning says so, because the
  plugin is what ended the child.

#### The spare

- Unless `prestart` is `false`, the activation keeps one initialized child ready for its directory. It starts after the
  runtime resolves and any catalogue refresh ends.
- A session adopts the spare when both name the same normalised absolute path, compared without case on Windows. Links,
  junctions and 8.3 names count as different directories. A spare still initializing is awaited. One that exited, lost
  its connection or failed its handshake is never adopted.
- A replacement is warmed right after an adoption. When a session spawns in another directory, the spare is closed and a
  new one is started for that directory once the old tree is gone, so an activation never holds two.
- Nothing else starts a spare. One that fails is replaced only by the next real spawn, so a broken runtime is not
  restarted in a loop.
- The spare has the same `idleTimeout`, counted from when it takes the slot. Retiring one (`child.spare-idle-retired`)
  warms nothing.
- A spare's updates, permission requests and questions are dropped until a session adopts it.

#### The Vibe session

- One persistent ACP session per OpenCode session, with `cwd` set to the session's directory.
- Prompts for one session are serialised. Different sessions share the Vibe home through Vibe's own leases. Two sessions
  in one checkout are the user's responsibility; worktrees separate them.

#### The stored row

| Field | Holds |
| --- | --- |
| `vibeSessionId` | the Vibe session that serves this OpenCode session |
| `seen` | the count and hash of the user messages delivered |
| `messages` | how many user messages the Vibe session accepted; a command adds none (§3.2) |
| `journal` | `{ id, covers }` per Vibe journal entry: its id in the last replay, and how many OpenCode user messages it carries (§3.4) |
| `foreign` | ids of other providers' assistant messages this Vibe session received (§3.4) |
| `wakes`, `pending` | delivered and undelivered background notification ids (§3.9) |
| `cost` | the dollars spent and the meter reading they came from (§3.6) |
| `inflight` | the marker of a prompt whose delivery is not proven yet |

A row holds ids, counts and hashes, never message text.

#### Proving delivery

- The marker is written before a prompt is sent. It carries the `messages` count it starts from, the wake ids and, when
  the prompt adds a journal entry, the hash of the dispatched text. If it cannot be written, the turn is refused before
  anything is sent.
- The new counts replace it at Vibe's first notification that can only follow an accepted prompt. Vibe journals the
  message before it runs anything, so a turn cut off later still leaves a row that says what was delivered.
- The marker is removed, and the messages are sent again, only when the error proves nothing ran: a request rejected
  before dispatch (`-32600`, `-32601`, `-32602`), the stale-turn refusal below, or a pre-dispatch refusal or
  abort whose cleanup takes the marker back. An abort, a crash or an error inside a turn after dispatch leaves it for
  replay confirmation.
- A row with a marker is reopened with `session/load`, and the replay settles it. Delivery is proven when the replay
  holds one user message more than the marker started from and its last message matches the marker's hash. A marker
  without a hash is matched by recomputing the payload. A command's marker is proven by an unchanged count, because Vibe
  journals no message for one.
- A proven marker advances the counts, and the turn continues with only the messages it adds. An unproven one keeps the
  session refused with an explanation: a compacted or trimmed replay can lack the message, so absence does not prove it
  never arrived. A recovery that cannot be stored also refuses.
- Replayed updates are otherwise suppressed.

#### Reopening a session

| `session/load` fails because | The turn |
| --- | --- |
| the saved session is missing or unreadable | is refused with an explanation |
| the plugin retired the idle child | starts a new Vibe session from a seed, with one warning |
| Vibe answers `cannot be reconfigured after session creation` | the same, because every retry fails the same way |
| another process has the session open | is refused while the hold lasts; a retry once it ends reopens the session |

In every case an unproven marker refuses the turn instead, because a seed could repeat a message the old session is
running.

#### Two OpenCode processes on one database

- The desktop app and the background service can share a database, and plugin storage has no conditional write. A turn,
  compaction, fork or undo therefore reads the row again and compares it with the one this process last read or wrote.
- A row another process changed or removed replaces what this process holds. The stale child is retired and the stored
  session is reopened, or a seed starts a new one when the row is gone or Vibe will not reopen it — except a session
  another process holds open, which is refused rather than seeded over. Pending and committed notification ids, undo
  marks and the counted spend are kept.
- A marker write re-reads the row first and refuses the turn when another process moved it or the row cannot be read
  back, so a blind overwrite cannot erase the other process's marker; a marker take-back and the invalidation
  of a failed write leave a moved or unreadable row standing. The check and the write are still two operations, so a
  row that moves inside that window can still be overwritten: closing it needs a conditional write or an interprocess
  lock, both requiring a spec-flow contract decision (§6).
- A read that fails keeps what this process holds; the marker write is the fail-closed point, refusing the turn
  rather than writing blind over a row it could not read.
- A compaction of a moved session restarts the Vibe session from the summary on the next turn.
- Two turns running at the same moment in both processes are not coordinated.

#### A turn Vibe still calls running

- A child killed mid-turn leaves that turn active, and `session/load` reopens the session with it. Every prompt is then
  refused with "A turn is already running", before anything of it is admitted.
- The plugin sends `session/cancel` once and resends the identical prompt after 250 ms, 500 ms, 1 s, 2 s and 4 s while
  that refusal repeats. Fencing the turn ends the wait.
- ACP updates carry no turn id. From the first refusal until a resend goes out, updates about a turn belong to the
  abandoned one and are dropped. Session updates such as a title or a config option are still read.
- If the refusal outlasts the retries, it is reported unchanged and the request is fully undone: marker, counts and
  notification ids.

### 3.2 Turns

#### Model, level and mode

- While idle, the plugin applies `model`, then the thinking level, then `mode` with `set_config_option`, and checks the
  values Vibe returns.
- The first negotiation of each child writes the model and level even when they already match, because Vibe before 3.2.5
  keeps both in the shared user configuration and another session may have changed them. The level is written again
  after a model switch, a `session/load` or an unsolicited `config_option_update`. `mode` belongs to the session and is
  written only when it differs.
- The level goes to the option ACP categorises as `thought_level`, whatever its id, falling back to `thinking`.
- Before 3.2.5, Vibe stores the model and level as the user's own defaults (§6).
- On Windows, Vibe cannot replace `config.toml` while another process uses it. A write refused with
  `cannot write config file` is sent up to four more times, after 50, 100, 200 and 400 ms. Discovery does the same. Any
  other rejection is refused at once, and a stopped turn sends no further write.
- Immediately before every prompt dispatch, the effective model, mode and thinking level are attested against the latest
  options. A switch during the credential reads refuses that dispatch; compaction attests its stored session snapshot (§5).

#### What a prompt carries

- The first prompt carries the system block and then the user input. Later prompts carry every user message admitted
  since the last delivered one, in order. Vibe keeps the history, so the provider's prefix cache is reused.
- The system block, `<opencode-system>`, holds the plugin's note (§4.6) followed by OpenCode's instructions. It travels
  in the user turn because ACP cannot append to Vibe's system prompt
  ([mistral-vibe#1703](https://github.com/mistralai/mistral-vibe/issues/1703)). The plugin never sets
  `system_prompt_id`, which would switch off Vibe's per-model prompt tuning.
- A request without a system message still seeds a block with the note alone in `"opencode"` mode, where the note is the
  only explanation of how to call a tool. In `"vibe"` mode it seeds no block.

#### Instruction files Vibe reads itself

OpenCode renders each instruction file as an `Instructions from: <path>` block. Two are left out because Vibe loads the
same files:

- `AGENTS.md` in the session's directory, only when the latest `session/new` or `session/load` answer reported
  `_meta.workspace_trust.status === "trusted"`. Vibe skips project files in an untrusted directory, so removing the
  block there would lose the instructions. Any other status keeps it, `session` trust included, at the cost of a
  duplicate.
- `AGENTS.md` in `VIBE_HOME`, which Vibe always reads.

A block is removed only when it matches the file's current content, ignoring line endings and a byte-order mark.
Everything else travels unchanged: a parent's or subdirectory's `AGENTS.md`, `CLAUDE.md`, and OpenCode's own
configuration `AGENTS.md`. The seed is rendered after the session opens, so the trust answer is known.

#### Sending the system block again

- The block is sent again when its hash changes, as after an agent switch, or when Vibe has compacted since it was sent
  (§3.3). It then opens with `This block replaces the earlier one sent in this session.` Tool names in the note are
  sorted, so a reordered list is not a change.
- A re-send merges all system messages into one block. A seed renders one block per system message.
- A command prompt carries no block, and a prompt with no user message is refused rather than sent as a block alone. The
  next prompt that can carry the block does.
- A note-only block follows the same rules but never replaces a block that carried OpenCode's instructions. That
  includes a block an untracked session may hold: one reopened from storage, forked or rewound.
- The hash and compaction count live in memory, so a plugin restart sends one block again. They are committed only when
  Vibe accepts the prompt. An undo or a lineage restart forgets them, and the next block after an undo is logged as
  `system.resent` with the reason `rewound`.
- The block is never a user message, so it does not change the lineage (§3.4).

#### Images

- A model advertises image input when the runtime reports `promptCapabilities.image` and Vibe's catalogue does not say
  `capabilities.vision: false` for it.
- A prompt carries the images of the messages it delivers. A catch-up (§3.4) carries only the images of its new
  messages, and a seed carries those still visible in the history.
- Limits match Vibe's: PNG, JPEG, GIF or WebP, 10 MiB decoded, eight per prompt. They are applied before sending because
  Vibe's refusal shares its code with an in-turn failure, so the plugin could not tell whether the prompt ran.
- The text always keeps an `[attachment: <media type>]` label. An unsupported image type adds
  `, not sent: unsupported type`. Size and count reasons stay out of the label, because it must render the same after
  the host drops the bytes. They are given once per file in a `warning` notice.

#### Commands

- Vibe runs a command only when the prompt opens with it. A lone user message whose first line is one of the four
  registered commands (`VIBE_COMMANDS`) is therefore sent as that line alone, without its `<user>` wrapper. Attachment
  labels and blank lines after it are dropped. A second line of text makes it ordinary chat.
- Two messages delivered together stay wrapped, and so does a session's first prompt. Vibe answers those as chat.
- Vibe journals no user message for a command. The delivered count advances and the accepted count does not. The lineage
  key stays that of the wrapped message.

### 3.3 Utility requests, and compaction

#### Titles and `generate`

- The `title` hook answers with the first line of the message, so OpenCode makes no model call. Vibe's own title arrives
  later as a `session_info_update` and is applied only while the session still carries a title this plugin wrote, so a
  user's rename wins. A title model the user configured is outside the hook's scope.
- The `model.request` hook marks each request's kind, agent and plugin generation (§3.8) in headers. A request of any
  other kind than a session's own turn that still reaches the provider is refused with an error that names the OpenCode
  setting to change.

#### OpenCode asks for a compaction

The `compaction` hook answers before OpenCode builds a model request:

- It sends `/compact` to the Vibe session and returns Vibe's summary, which OpenCode stores as its checkpoint. The
  summary is read from the completed `tool_call_update` that carries the id its start update announced. A retired child
  is started and its session reopened first.
- Immediately before that send, a fresh identity/account, settings and allowance gate runs against the stored effective
  options; compaction has no turn `Live` or host model input. A refusal returns `failed` with the refusal as detail and
  leaves the prior capture and held summary unchanged.
- An abort during that gate, or after it but before dispatch, answers `interrupted` without `session/cancel` or
  `/compact`. Only an abort after dispatch cancels; setup restores the prior capture.
- It records what the checkpoint covered, so the same Vibe session continues afterwards (§3.4).
- A running or queued turn, an undo still owed, a failed or interrupted `/compact`, one without text, and a runtime
  whose version did not parse get a deterministic fallback instead: the first ask, the latest asks and any earlier
  checkpoint's summary, all bounded. No history is lost, and a compaction without text raises one warning.
- There is no deadline on `/compact`. An interrupted hook sends `session/cancel` and answers once the prompt settles or
  the child is retired. A summary that arrived before the interrupt is still used.

OpenCode also runs the hook in the background to prepare a summary early, and the hook cannot tell the two apart. The
plugin keeps the last summary with the messages it covered:

- A later request reuses it while the delivered lineage has not moved and the request opens with the same messages.
  Newer asks are appended.
- A request after a delivered turn is a new checkpoint and is compacted again.
- A request whose history is already the checkpoint is answered from its own text.

A checkpoint the hook did not serve through Vibe is mirrored on the next turn: `/compact` is sent once before the
prompt, while Vibe still holds the history the checkpoint describes. Every mirror attempt runs its own fresh gate
immediately before that send (§5). A refusal leaves `mirrored` unchanged and records an independent pending intent
(§3.4). Credential and allowance refusals are swallowed. The outer turn continues to its own mark, fresh gate and
prompt when its own attestation passes. When the refusal left the effective options unavailable or changed, the outer
turn still writes its mark; its post-mark attestation refuses dispatch and pre-dispatch cleanup takes the mark back.
A fence propagates immediately
and leaves retry intent unrecorded. A later turn reopens and re-applies the settings before retrying that intent.
Lineage reconciliation remains independent (§3.4).

#### Vibe compacts by itself

- Vibe reports its own compaction as a `tool_call` and `tool_call_update` pair with
  `_meta.checkpoint_kind: "compaction"`. The plugin treats the pair as bookkeeping: it is never shown as a tool call or
  judged as a native one (§4.6).
- Only a success counts: `status: "completed"`, `outcome` absent or `"compacted"`, and no `error`. Each `toolCallId`
  counts once, including one the hook's own `/compact` produced. A replayed checkpoint does not count.
- Each counted compaction makes the next prompt carry the system block again (§3.2). A runtime that sends no checkpoint
  gives no sign, and its session may lose the instructions. Vibe does not document the checkpoint
  ([mistral-vibe#2039](https://github.com/mistralai/mistral-vibe/issues/2039)).
- A Vibe compaction is not mirrored into OpenCode's history. It happens inside a prompt, and no plugin surface can start
  a host compaction from inside a turn.

### 3.4 History lineage (native branch first, then the seed)

#### Choosing the path

| The request | The plugin |
| --- | --- |
| extends the delivered user messages | sends the new messages |
| extends them, after answers another provider gave | sends one catch-up prompt, then the new message |
| follows a host compaction whose messages extend the delivered lineage | continues the session with the messages after the checkpoint |
| is a fork or an undo | uses `session/fork` or `_rewind/to`, or a seed if that fails |
| changes history any other way, including an edited message or a different image | starts a new session from a seed |

`seen` counts and hashes one lineage key per user message. The key is the rendered text, plus a SHA-256 of each image,
so a replaced image under the same text is a change. The key is never sent.

#### Fork and undo

- The boundary comes from OpenCode's `context` hook, the only place its message ids appear, and Vibe's journal ids come
  from a `session/load` replay. The `k`-th user message maps to a journal entry through the stored `covers` counts, so
  repeated text still finds the right entry.
- A cut falls only on a prompt's edge. When one prompt carried several messages, the ones between the cut and the
  boundary are delivered again by the next request.
- A boundary may name an assistant message. `through` keeps the turn it ended; `before` and `rewind` keep everything
  shown before it.
- `session/fork` is used only when the runtime advertises it. `_rewind/to` has no capability flag. A runtime that lacks
  either, or answers with an unexpected payload, gets the seed.
- A fork child's first request carries OpenCode's `<fork-notice>` and waits a short grace
  (`FORK_NOTICE_GRACE_MS`, 2 s) for the durable `session.forked` event. When the grace expires with no
  event, the turn commits to its seed and a late event is skipped (`session.fork.skipped`, reason
  `notice lapsed`), so a fork can never surface on a later turn and re-deliver what the seeded session
  already answered. A first request without the notice keeps the old race: a late event can still apply
  mid-conversation (§6).
- OpenCode restores the workspace, so the rewind asks for `restoreFiles: false`. A fork touches no files. Edits made by
  Vibe's own tools are outside OpenCode's snapshots.

Undos are applied in order:

- One committed while a turn runs, is queued or is settling waits behind it, and the next prompt continues the same Vibe
  session. A turn with a parked call (§4.6) uses the seed instead.
- Waiting undos run oldest to newest, committed ones before a staged one, each against the history it was staged on.
- A prompt that arrives with an undo still staged applies it. The commit that follows for the same undo does nothing.
- One that cannot be placed or fails drops the others, and the turn seeds the visible history.
- While an undo is owed, the Vibe session still holds the undone messages. It is neither compacted nor forked
  (`session.fork.skipped`).

#### The seed

- The visible OpenCode messages are rendered as plain text into a new Vibe session. The first request is not cache-warm.
- The stream opens with a short notice that the Vibe session was restarted, emitted when the prompt is sent. A session
  that had received nothing is replaced without it.

#### Another provider's answers

- Other providers' turns leave the user messages unchanged, so the plugin reads the session's history on every turn and
  compares assistant message ids from other providers with `foreign`.
- An id Vibe has not received produces a catch-up: everything after the last delivered user message, with text, tool
  calls, results and undelivered user messages, followed by the new message, in one prompt.
- The boundary must be proven. Every visible user message has to render as the request renders it, in order, and the
  last delivered one must still be there. A shell result, a location switch or a checkpoint in the history cannot be
  reproduced, and causes a seed.
- Vibe's own answers and answers with nothing to read are skipped.
- A command cannot follow a catch-up, because it must open the prompt. It is sent alone, and a later request seeds once.
- A history read that fails is logged as `history.read-failed`, and the turn runs without the check.

#### After a host compaction

- When the compaction request's user messages extend the delivered lineage, everything delivered is behind the
  checkpoint. The next turn delivers any message the checkpoint swallowed before Vibe saw it, then the newer ones. If
  neither exists, it delivers the checkpoint itself.
- A credential, allowance or attestation refusal records an independent pending intent with its checkpoint identity
  and covered `seen` lineage. A fence propagates without recording that intent. The intent stands apart from
  `checkpoint`, `covers`, `compactedSeen` and `compacted`. While that lineage matches and no
  restart or seed is planned, the next turn retries with a fresh gate; success clears the intent. An accepted prompt that
  advances the lineage logs `session.compact.superseded` and clears it without a stale send. Dropping the session also clears it.
- Otherwise the turn seeds from the checkpoint's text and logs why.
- This is held in memory, so a plugin restart between the compaction and the next turn seeds.
- The checkpoint ends the journal mapping, so a later fork or undo in that session seeds.

#### What is recorded

- `seen` and `foreign` change only when Vibe accepts the prompt, and `foreign` lists only answers that prompt carried. A
  refused prompt is rendered and sent again.
- Nothing is truncated. A prompt too long for the runtime is refused on every request until the user starts a new
  session. A seed would not be shorter.
- A row from a version without `foreign` catches up once, and one without `journal` seeds on its first branch.

### 3.5 Cancellation and cleanup

#### Cancel

- The plugin sends `session/cancel` and waits up to 5 s for the prompt to settle. If it does not, or the job still has a
  member other than `vibe-acp`, or membership cannot be read, the job is terminated. The next turn respawns the child
  and loads the session.
- A prompt with an unknown outcome is never resubmitted, and the `retry` hook refuses every retry OpenCode would make of
  a turn, because the first attempt may already have run tools. A cancelled turn's external effects are not undone.

#### Steer

- A message enqueued with `delivery: "steer"` while a turn runs cancels that turn with `session/cancel` alone. The child
  and Vibe session stay, and the host's next request carries the message.
- `session.inbox.delivery.changed` to `steer` also cancels. The event names no item type, so this applies to any inbox
  item a client promotes.
- Nothing else cancels: not a queued message, an item that is not a user message, the message the turn is already
  serving, or a session with no live turn. A turn with a waiting or injected park is left alone too, because its
  continuation delivers the steer (§4.6).
- Vibe ignores `session/cancel` before the turn is active. A steer that arrives earlier is recorded and sent at the
  turn's first `session/update`. While a stale turn is being torn down (§3.1), its updates do not count.
- A recorded steer whose message the user withdraws is forgotten (`turn.steer_withdrawn`). The turn is cancelled only
  while at least one recorded steer remains.

#### Ending processes

- `session.deleted`, dispose and a child crash terminate the job. Kill-on-close covers a crash of the host. The plugin
  never signals a Vibe process it did not start.
- A child counts as gone only when its teardown is confirmed. Until then no replacement starts beside it: the next turn
  retries the teardown and is refused with the reason while it still fails (`teardown.unconfirmed`).
- A Windows child that cannot be assigned to a Job Object is never started.
- `containment: "taskkill"` is for a Windows host without `bun:ffi`. Every child, discovery included, starts without a
  job and is ended with `taskkill /PID <pid> /T /F`. It counts as gone only when its own exit was observed.
- That option gives up kill-on-close, so a crashed host leaves the tree running. `taskkill` works by pid, so if the
  child exits first it can reach an unrelated process that reused the number. Activation logs `containment.taskkill`.
  POSIX is unaffected.

### 3.6 Streaming and usage

Each ACP update becomes one OpenCode stream part: text, reasoning, provider-executed tool calls (announced on first
sight, settled on completion) and usage. A Vibe `plan` becomes a `todowrite` call, which is what OpenCode's todo panel
reads.

#### Tokens

OpenCode reads two different numbers from one message, so a turn reports two kinds:

- `inputTokens` is context occupancy, because OpenCode's meter and its automatic compaction use it that way
  (`packages/core/src/session/compaction.ts`). It is the prompt and cache read of the turn's last internal call, taken
  from the two `usage_update` snapshots around that call and accepted only when it reproduces Vibe's own
  `usage_update.used`.
- If that check fails, the prompt is reported as a lower bound: `used` minus the turn's output. A counter that went
  backwards cannot bracket a call, and the lower bound still stands. No prompt figure is reported when `used` is
  absent or reset to `0` (no measured call, as at `session/new`, `session/load` or a compaction) or when the turn's
  output is unknown.
- `outputTokens` is the turn's accumulated output, measured from a baseline: zero for a new session, the replayed
  counters for a reopened one. Without a baseline or a snapshot, the turn's own `PromptResponse.usage` supplies it.
- An absent `cachedReadTokens` means zero. Treating it as unknown would leave OpenCode's meter with no input figure.
- `usage_update` can arrive after the reply it belongs to. It then moves the next turn's baseline.
- A turn split at a parked call reports what it used so far, and the continuation reports the rest (§4.6).

Limits that follow: `cacheWrite` is never reported, because Vibe has no such counter. `usage_update.size` is Vibe's
compaction budget and is not shown as the context window. The accumulated input of a turn's internal calls is not
reported, because OpenCode has one `tokens` object per message.

#### Cost

- The plugin publishes no price list. OpenCode would price a turn from its last internal call, while one Vibe turn makes
  many.
- The row keeps the session's cost instead, as `{ usd, reading }`: the total, and the cumulative meter reading it came
  from. A reading at or above the last adds the difference. A lower one means the meter restarted, and counts in full.
- `usage_update.cost`, Vibe's own charge in USD, is used when present. Otherwise Vibe's cumulative counters are priced
  at the models.dev rate from OpenCode's `mistral` provider, which misprices earlier calls after a model switch.
- A `-vibe-free` model reports $0.00. A model with no known price reports nothing.
- The TUI shows the figure in the prompt footer as `Vibe ≈ $x`. That footer meters the Vibe runtime allowance, not
  the Mistral ACP provider display name, so the label stays unchanged. It arrives through the plugin's RPC (§3.10)
  and the host's reactive store. The element is built from the host's own `@opentui/core`, so the package has no
  rendering dependency. The desktop app shows no cost.

### 3.7 Models and efforts

#### What is published

- Models come from the installed runtime, through a throwaway session that sends no prompt. No model is hard-coded.
- Levels are exactly those Vibe reports for the model. `Default` selects the level from `thinkingByModel`, then
  `thinking` (§3.12), then the strongest one the model advertises. `null` publishes none, and Vibe's current level
  stays. A setting that names an unknown model or level is reported once, and the strongest level is used. An explicitly
  chosen variant wins over all of these.
- The context window is `max_context_length` in Vibe's `model_catalog_cache.json`, because ACP publishes none. Model
  info publishes `limit.context` from that figure and `limit.output` from OpenCode's models.dev data for `mistral`.
  It does not publish `limit.input` from `max_context_length` or the host default: neither is an independent input
  measurement. The fail-closed contract permits `limit.input` only when the models.dev mirror explicitly states a
  usable positive integer for the exact model id or a single unambiguous claim alias; conflict, unusable,
  alias-ambiguous, or absent data omits the field. The current implementation omits it rather than copying context,
  inferring `context - output`, or substituting the host default, leaving OpenCode's min(input, context) window
  unchanged. Context and output still match the exact id first, then an alias that names one model. Anything missing,
  malformed or ambiguous leaves OpenCode's default.

#### Discovery

- Before 3.2.5, Vibe stores every model a client selects as the user's default. Discovery therefore selects the model
  the session is already on, which loads the remote catalogue without changing the setting. If the runtime names no
  current model, the first advertised one is selected.
- Models that list their levels in `_meta.thinking_levels` need no further write. For any other, discovery selects the
  model, reads its levels, and afterwards restores the original model. A refused restore logs `discovery.restore`. A
  host abort can prevent the restore.

#### Refreshing

- The catalogue is cached for six hours (`CATALOG_TTL_MS`). A cache written by another `CATALOG_VERSION`, binary or
  runtime version is discarded.
- Four things start a refresh: activation, a six-hour timer, `/r3dlex-mistral-acp-refresh-models`, and a
  `Model unavailable: r3dlex-mistral-acp/<id>` session failure. They share one run, so two never start two
  runtimes.
- The failed request is not retried, but resending it works after the refresh. That failure event exists only for
  clients of the server API. The TUI and `opencode run` reject an unknown model themselves, so they need the command or
  the timer.
- The new list is set before the provider reloads. If the row cannot be written, the old list is restored. If the reload
  fails after the write, the next refresh retries it.
- A failed refresh keeps the current list and logs one line: `discovery.failed` with the cause, `catalog.empty` when no
  model came back, or `catalog.failed` when the list could not be stored or published. At activation an empty cache is
  normal and is not reported. A refresh stopped by teardown logs nothing.
- The command answers on every run with the ids that arrived or left, or `no change`. The answer is a notice, not a log
  line (§3.11).

#### Scratch directories

- Discovery runs in a directory under `<os temp>/opencode-r3dlex-mistral-acp/`. That parent is used only when it
  is a plain directory and, on POSIX, owned by this user and not writable by others. Otherwise discovery uses a
  `r3dlex-mistral-acp-discovery-*` directory in the temp root.
- The directory is removed before discovery reports, with five attempts over at most 750 ms, because a child on Windows
  can still hold it. A failure logs `discovery.cleanup` and does not withhold the catalogue.
- Each activation sweeps leftovers older than 30 minutes from both places, up to 200, one attempt each. Links and other
  users' directories are skipped.

### 3.8 Plugin reload and generation routing

- OpenCode caches one language model per location and keeps using it after a plugin reload
  (`packages/core/src/aisdk.ts`). The model therefore holds no runtime of its own.
- Each activation registers its runtime under a new generation id, in a map on the process under a `Symbol.for` key. A
  module-level map would be empty after a reload, which replaces the module.
- The `model.request` hook writes the live generation's id into a request header, and the language model resolves the
  runtime from it on every request. A request with no live generation is refused with a message saying nothing was sent.
- Each generation owns its children, permissions and storage. Disposal removes the generation before the runtime, and a
  late finalizer cannot remove a newer registration.
- A reload ends a running turn. Its stream is not resumed.

### 3.9 Wake delivery (host-tool bridge only)

OpenCode publishes each background result as a synthetic `session.inbox.enqueued` item: a backgrounded shell command, a
subagent, a code-mode job, generated media, or a bridged call this plugin answered as still running (§4.6). The plugin
delivers it to Vibe as a message.

- An item counts when its `source` is in `BACKGROUND_SOURCES`. Its text is never inspected. The set is the same in both
  tool modes.
- Its identity is the notification id. Nothing is deduplicated by content or child session.
- The id goes into the pending set, stored in the row. On each request the `context` hook publishes the pending ids that
  request carries, with the request's message ids, under `event.options["wakes"]`. `doStream` reads them back from
  `providerOptions["r3dlex-mistral-acp"]`.
- One request becomes one `session/prompt` carrying every pending block in order.
- An id leaves the pending set only when Vibe accepts a prompt that carried it, when a recovered marker proves it
  (§3.1), or when the user cancels the item. Accepted ids are stored in the row, so delivery survives a reload.
- A request that repeats a delivered id drops it (`wake.dropped`) and runs with the rest.
- An id whose message a `r3dlex-mistral-acp` compaction summarized stays pending, because the host may discard that
  summary. It no longer keeps an idle child alive.
- A row restored after the `context` hook ran cannot publish its ids in that request. They are still committed if the
  accepted prompt carried them. Otherwise a later request publishes them.
- With `hostTools` off, no ids are tracked. The hook stays registered because steering needs the message ids (§3.5).

### 3.10 TUI entrypoint

#### Entrypoints

- `exports["./tui"]` is `src/tui.ts`. OpenCode loads it for every active server plugin that has a `./tui` export, so the
  user installs nothing twice. A TUI entry that fails to resolve is skipped without an error.
- `exports["./gui-experimental"]` is a Psychoscript folder, `src/gui-experimental/`: `plugin.toml` and a hand-written
  `init.js` with no build step. It targets contract 1.21, so it needs OpenCode 2.6.0 or newer. Older desktop apps show
  no notices.
- The plugin id is `opencode-r3dlex-mistral-acp`. `opencode` is the host's own id namespace: `src/config.ts` records
  that the desktop app refuses an id equal to `opencode` or nested as `opencode.*`, so a hyphenated `opencode-…`
  package name is outside that namespace and allowed. The id is also the storage namespace, so changing it orphans
  the catalogue cache and every session row.

#### The channel

A server plugin has no surface of its own, so the server part registers an RPC that both surfaces use:

| Entry | Kind | Carries |
| --- | --- | --- |
| `notice` | event | every notice the activation accepts |
| `pending` | method | the last 50 notices, for a surface that started later |
| `cost` | event and method | what a session has spent (§3.6), read by the TUI only |

- The TUI asks for `pending` once, then follows `notice`. It also runs its own startup check, because the server may be
  unreachable. The check reads the same settings file and resolves the runtime the same way, since OpenCode passes a TUI
  entry no options.
- Both sides use the same sentence for the same problem, and the notice id is a digest of level and message, so a
  problem is shown once.
- The desktop window shows a toast and also a system notification, which the host displays only while the window is not
  in front and once per id across windows. It reads the current server at every use, and asks a newly selected server
  for its log. A failed answer is asked for again on the next notice or server change.

### 3.11 Diagnostics

#### Notices

- Every warning and error goes through one `Notifier` (`src/notify.ts`). It writes `[r3dlex-mistral-acp] <message>`
  to stderr and the log file, and publishes the notice to the surfaces (§3.10). It never throws.
- `info` is logged and never shown. A `warning` is shown for 8 s and an `error` for 20 s.
- A repeat of the same level and message is dropped. The last 256 ids are remembered.
- A command's answer (§3.7) is shown on every run and has no log line, because the refresh already wrote one if it
  failed.
- A notice whose text is prose carries a code for the log, such as `runtime.placeholder`.
- If no surface can be reached, the plugin logs `notices.unavailable` once.

#### The log file

- The file is `opencode-r3dlex-mistral-acp.log` in OpenCode's log directory,
  `<XDG_DATA_HOME|~/.local/share>/opencode/log` on every platform. The plugin writes its own file because OpenCode
  does not record a plugin's stderr.
- A line is `<ISO instant> [<pid>] [r3dlex-mistral-acp] <line>`. The pid separates OpenCode processes that share
  the file, and newlines inside a notice are escaped.
- At 1 MiB the file is renamed over `opencode-r3dlex-mistral-acp.log.1`. If another process blocks that on Windows,
  the file grows to 2 MiB and then takes no more lines until a rotation works. `log.rotation_blocked` is written to
  stderr once per process.
- Any other write failure disables the file for the process, after one `log.disabled` on stderr. A deleted log directory
  is recreated once per write.

#### Debug output

- `VIBE_AGENT_DEBUG=1` adds one line per lifecycle event, with ids, reasons and outcomes. It never includes prompts,
  file contents or credentials.
- A payload is sanitised and cut at 400 characters. An activation writes at most 200 debug lines and reports the rest as
  `debug.suppressed <n>` at dispose.

### 3.12 Plugin configuration file

- The file is `r3dlex-mistral-acp.json` in OpenCode's global config directory: `OPENCODE_CONFIG_DIR` when set and not
  empty, otherwise `<XDG_CONFIG_HOME|~/.config>/opencode`. Windows uses the same rule, not `%APPDATA%`. An empty
  `OPENCODE_CONFIG_DIR` is treated as unset: kept, it would make the settings path relative, and a relative path
  resolves against the working directory, so a project could hand the plugin a settings file it chose
  (docs/adr/0006-project-settings-trust.md).
- A missing file means defaults. An unreadable one raises a warning that says so.
- Only `prestart` and `idleTimeout` also work as plugin options in `opencode.json`, and the file wins over each. They
  time a child whose executable and tool posture the file already chooses, so they select no executable and weaken no
  permission posture. Every other setting is read from the file alone.

These are read from the file only, because a cloned project's `opencode.json` can set plugin options. The same key there
is ignored with a warning:

| Setting | Why |
| --- | --- |
| `binary`, `args` | choose the `vibe-acp` executable a project would run (§3.1) |
| `bridgeBinary` | chooses the JavaScript runtime that runs the host-tool bridge (§4.6) |
| `toolMode`, `hostTools` | choose the tool posture the project's sessions run with (§4.6) |
| `containment` | gives up kill-on-close (§3.5) |
| `allowPayg` | can spend money (§5) |
| `env` | can point Vibe at another home, configuration or endpoint |
| `thinking`, `thinkingByModel` | a project would override the user's own preference |

Accepted values:

| Setting | Value |
| --- | --- |
| `binary`, `bridgeBinary` | a non-empty string |
| `args` | an array of non-empty strings |
| `prestart`, `allowPayg` | a boolean |
| `containment` | `"job"` or `"taskkill"` |
| `toolMode` | `"opencode"` or `"vibe"` |
| `hostTools` | an array of tool names, or `null` |
| `idleTimeout` | minutes as a non-negative number, or `false` |
| `thinking` | a level name or `null` |
| `thinkingByModel` | an object of model ids to a level name or `null` |
| `env` | an object of variable names to strings |

- An unknown key or a value that does not fit is ignored. One warning lists every ignored entry, and the rest of the
  file applies. `thinkingByModel` and `env` are refused whole when one entry is wrong.
- `toolMode` is settled before `hostTools`, because it decides which names can be bridged (§4.6).
- `env` applies to every `vibe-acp` the activation starts, in the order §3.1 gives. On Windows a name replaces the
  host's whatever its case. Finding `vibe-acp` uses the host's environment only; finding `node` for the bridge uses the
  merged one.

## 4. Permissions

### 4.1 Ownership

Vibe runs its own tools and decides which operations need approval. This applies to `"vibe"` mode; §4.6 covers
`"opencode"` mode.

- Each `session/request_permission` is matched to its `tool_call` by session and `toolCallId`, and relayed to OpenCode's
  `ctx.permission.assert` with the effective agent and session. OpenCode applies its rules and saved approvals and shows
  its own prompt.
- A call from a Vibe sub-agent is not announced to the client, so its request carries the invocation itself. The session
  check still applies.
- The answer to Vibe is `allow_once` on allow, the reject option on a denial or decline, and cancelled on an abort.
  "Always" is stored by OpenCode as a project rule, never by Vibe.

### 4.2 Relay

| Vibe tool | OpenCode action | Resource |
| --- | --- | --- |
| `write_file`, `edit` | `edit` | path |
| `read_file` | `read` | path |
| `bash`, `git_bash`, `powershell`, `process.start` | `shell` | command |
| `grep` | `grep` | pattern |
| `web_fetch` | `webfetch` | URL |
| `web_search` | `websearch` | query |
| any other | `vibe` | tool name |

- A path outside the session directory, or a scope Vibe marks `outside_directory`, is checked as `external_directory`
  first.
- Resources are the call's own values, never Vibe's wider session patterns. Paths use forward slashes and are relative
  inside the session directory.
- A request is refused when a known action has no resource, the call is unknown or was already asked about, or the
  request names another session or tool.
- "Always" saves exactly the resource shown. A resource containing `*` or `?` saves nothing, because OpenCode would read
  it as a wildcard. An `external_directory` glob is saved as shown.

### 4.3 What OpenCode does and does not decide

In `"vibe"` mode OpenCode decides only the requests Vibe sends, on the resources they state. It does not repeat its own
tools' checks, such as shell parsing or redirect checks, and it never sees what Vibe runs without asking:

- reads and searches inside the workspace, allowlisted shell commands (even in `ask` mode), skills, todos, process
  output, listing and stopping, and scratchpad reads;
- anything the user's Vibe configuration, skills or MCP servers allow;
- whatever the approval mode approves by itself (§4.4).

README.md states this gap at setup, and USAGE.md lists it.

In `"opencode"` mode every bridged call goes through OpenCode's own tool and its permission check, so OpenCode's rules
decide.

### 4.4 Approval mode

The per-model option `mode` can be set per agent: `ask` (default), `accept-edits` (edits inside the workspace),
`smart-approve` (a Vibe utility model decides first) or `auto-approve` (everything). `smart-approve` may use another
provider and credential, outside §5's check.

### 4.5 Roles

There are no enforced read-only Vibe roles. In `"vibe"` mode, `ask` with OpenCode deny rules for `edit` and `shell`
refuses the edits and commands Vibe asks about. That is not a read-only guarantee (§4.3).

### 4.6 Host-tool bridge (on by default)

#### Which tools are bridged

- Each Vibe session is offered the tools OpenCode passed in that request, in OpenCode's order.
- `"vibe"` mode leaves out the names in `NATIVE_TOOL_NAMES`, because Vibe has its own: `bash`, `shell`, `read`, `write`,
  `edit`, `patch`, `multiedit`, `apply_patch`, `grep`, `webfetch`, `websearch` and `task`. `"opencode"` mode leaves out
  nothing.
- `hostTools` as an array is an allowlist. `[]` or `null` turns the bridge off. A name OpenCode does not pass has no
  effect. In `"vibe"` mode, naming a tool Vibe already has is refused with a warning, and the setting is ignored.
- In `"opencode"` mode an allowlist is the session's whole tool set. A list set while `toolMode` is not named raises the
  `hostTools.narrowed` warning, because under 0.4.x the same list only added tools to Vibe's own.
- A tool is skipped, with one `tools.skipped` note, when its name does not fit MCP's `^[A-Za-z0-9_-]{1,64}$` or its
  input schema is not an object.
- `question` is not bridged automatically when the child can show Vibe's own question (§4.7).
- The list is fixed when the Vibe session opens, because Vibe ignores `tools/list_changed`. A call for a tool the
  session does not advertise is refused.
- `tools.bridged <sessionID> <names>` records once per Vibe session what it was offered.

#### Tool descriptions and the skill

- In `"vibe"` mode, `todowrite`, `question` and `skill` are described as the ones to prefer over Vibe's, because they
  use OpenCode's interface and skill folders.
- `subagent` says in both modes that its child runs in the background, that the result arrives as a message after the
  turn ends, and that the model must not wait or poll. It also explains the `model` and `agent` arguments, and how to
  list models through `execute` after one was refused.
- `skills/r3dlex-mistral-acp-host-tools/SKILL.md` is registered on OpenCode's skill domain while the plugin is
  active. No file is written to a skill folder. A host without that domain costs a `skill.disabled` line.

#### The note

The note opens the system block (§3.2). It says that the model runs inside OpenCode, that approvals, titles, compaction
and slash commands belong to OpenCode, and that `/r3dlex-mistral-acp-*` commands are the user's. With the bridge on
it also explains how to call the tools.

`"opencode"` mode's note has to correct the tool list the model sees, because Vibe 3.2.x still lists `read_file`,
`write_file`, `edit`, `bash` and `skill` and denies every call to them
([mistral-vibe#1552](https://github.com/mistralai/mistral-vibe/issues/1552)). It therefore:

- names the denied tools, and every bridged tool with the Vibe tool it replaces;
- says that a top-level call to `mcp_opencode_host.<tool>` is refused by Vibe, and that the call runs inside
  `run_typescript` as `tools.mcp_opencode_host.<tool>`, with one literal example
  ([mistral-vibe#2037](https://github.com/mistralai/mistral-vibe/issues/2037));
- says that a program has 60 s, so a long shell or subagent call needs its own program;
- says that a background result arrives as a message.

In the forwarded system block, OpenCode's wording about the `skill` tool is rewritten to the bridged call. The rewrite
matches OpenCode 2.5.1's text, so a host that rewords it leaves a name the model cannot call.

#### `"opencode"` mode's environment

The mode belongs to the child, because its environment is fixed at spawn. The spare and discovery use the same one.
`"vibe"` mode adds nothing to the user's environment. `"opencode"` mode sets six variables (`OPENCODE_TOOL_ENV`):

| Variable | Value |
| --- | --- |
| `VIBE_ENABLED_TOOLS` | `["opencode_host_*"]`, which excludes the user's own MCP tools |
| `VIBE_DISABLED_TOOLS` | the 18 names of Vibe's own tools |
| `VIBE_ENABLE_SUBAGENTS`, `VIBE_ENABLE_BACKGROUND_PROCESSES`, `VIBE_ENABLE_CONNECTORS` | `false` |
| `VIBE_DISABLED_SKILLS` | `["*"]` |

- Both tool lists are needed. A Vibe agent profile replaces the allowlist, while the denylist is added to the profile's.
- Vibe's tools stay registered and are denied per call. Nothing available removes them from the session
  ([mistral-vibe#1552](https://github.com/mistralai/mistral-vibe/issues/1552)).
- `VIBE_ENABLE_MCP=false` is never set, because it would disable the bridge too. The user's own MCP servers therefore
  still start, and their connection errors appear in Vibe's output
  ([mistral-vibe#2038](https://github.com/mistralai/mistral-vibe/issues/2038)).

#### When the bridge is missing

- `"opencode"` mode has no tools without the bridge, so a turn is refused with the cause and the way back,
  `"toolMode": "vibe"`. The causes are `hostTools` turned off, no JavaScript runtime, an endpoint that could not be
  bound, and a bridge that does not connect.
- After `session/new`, a turn waits up to 10 s (`BRIDGE_HELLO_GRACE_MS`) for the bridge to say hello, once per session.
  Later turns are refused until a late hello arrives or the child is replaced.
- In `"vibe"` mode a bridge that cannot start logs `hostTools.disabled`, and turns run without it.

#### The connection

- Vibe spawns `src/bridge.mjs` as a stdio MCP server named `opencode-host`, declared in `session/new` and
  `session/load`. It forwards calls to the plugin over a named pipe, or a unix socket on other platforms.
- The endpoint name is random per generation. On non-Windows the unix socket always lives inside a private directory
  created mode 0700 (ticket 03, docs/adr/0007-local-pipe-hardening.md) — under the platform temp directory when the
  whole path fits 103 bytes, otherwise under `/tmp` — and the socket itself is chmod 0600 after bind. A socket
  directly in a shared temp root is never produced. Windows named pipes carry no mode bits; their default ACL grants
  access to the creating user only.
- The token is an HMAC of the session id under a per-generation secret. It travels only in the server's environment,
  never in its arguments, which other processes can list. A hello that names another session is refused.
- NDJSON frames are bounded at `MAX_FRAME_BYTES` (1 MiB) on both sides of the pipe (ticket 03). A peer that exceeds
  the bound without completing a line is disconnected — the plugin destroys the socket, the bridge destroys the plugin
  socket or exits on stdin overflow — and the close fails exactly the parks that transport carried.
- Every declaration has a new nonce in its arguments. Vibe caches discovered tools by command and arguments, and a cache
  hit would answer without starting the bridge.
- The session's precomputed list travels in the declaration's `R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS` environment
  entry; a valid list is answered immediately and the first valid list is fixed for that Vibe session. If the entry
  is absent, unreadable or too large for the spawn environment, the pipe's `tools` frame remains the fallback. A
  list that is still absent after the hold (2 s) is answered with a JSON-RPC error naming the wait, never an empty
  list: Vibe never re-lists, so an empty answer would cost the session its tools with no visible failure. A computed
  empty list is an explicit answer; a missing list is never converted into one. The same error answers a list still
  held when the plugin connection closes. A `tools/call` that arrives while no list has arrived is forwarded to
  the plugin when the pipe is connected; the plugin independently checks its `advertised()` list and refuses names
  outside it, while an advertised name with a live turn is parked. The `isError` refusal applies to list failure,
  an unadvertised name, or a disconnected pipe.
- A crashed host leaves its unix endpoint behind. Each activation removes those older than 30 minutes that belong to
  this user and answer no connection, up to 200.

#### One bridged call

1. Vibe asks permission for `mcp_opencode_host.<tool>`. The plugin answers `allow_once` for an advertised tool, because
   OpenCode's own check runs when the tool does.
2. The bridge forwards the call and the plugin parks it.
3. The park waits until every native call the step announced has settled, because OpenCode refuses a result for a call
   an earlier step announced.
4. The plugin emits the call as an ordinary tool call and ends the request's stream with `tool-calls`. The Vibe turn
   keeps running, detached. Keeping the stream open would deadlock, because OpenCode runs the tool only after the stream
   closes.
5. OpenCode runs the tool with its own permission check, and sends a new request that carries the result.
6. The plugin recognises that request because its last `role: "tool"` message holds the parked call's id. It resolves
   the park, and the request's stream carries the rest of the turn. No new prompt is sent.

Further rules:

- Only the last tool message is read, because OpenCode replays earlier results in every request.
- A user message in the same request, such as a steer or loaded instructions, is sent to Vibe after the running turn
  settles. Only the continuation that still owns the stream sends it.
- One park may be outstanding per turn. A second bridged call is refused and nothing runs. In `"opencode"` mode that
  includes a call made while an earlier one, already answered as still running, has not finished.
- Refusals and denials cross MCP as `isError: true` results. Vibe drops the text of a JSON-RPC error.
- A result for a call that is no longer parked is discarded. A tool that may have run is never run again.
- A closed connection, a cancel, an aborted step, the turn's end or dispose fails the park.

#### Approvals and slow calls in `"vibe"` mode

- Vibe abandons an MCP call after 60 s ([mistral-vibe#1692](https://github.com/mistralai/mistral-vibe/issues/1692)). The
  plugin adds no deadline of its own.
- An OpenCode rule of `ask` cannot approve a bridged tool here, because nothing tells the user about the 60 s limit. The
  plugin rejects the request, matched by the call id in `source.id`, and the call fails with a message to set the tool
  to `allow`. Requests for any other call are left alone.

#### Approvals and slow calls in `"opencode"` mode

- OpenCode's prompts are left to the user.
- A call with no result after 45 s (`BACKGROUND_AFTER_MS`) is answered as still running in OpenCode, and the model is
  told to end its turn. The result arrives later as a wake (§3.9). The number leaves a 15 s margin before Vibe's own
  limit, measured at 60.08 s from the start of the call. Parking the call takes up to 1.9 s of that.
- A call that was not started within 45 s is answered as not started, with a warning.
- A `run_typescript` program has its own 60 s budget. When it runs out, the program stops before its next call, but a
  call already running keeps its own time.

| State | Meaning |
| --- | --- |
| `waiting` | not emitted yet: a native call is unsettled, or no request is attached to the detached turn |
| `injected` | OpenCode is running it, and the continuation resolves it |
| `background` | answered as still running; one wake carries the outcome |
| `resolved` | the result was delivered |
| `failed` | declined, abandoned or never started; Vibe received an `isError` |

- The wake is `<background-result kind="tool" id="…" state="completed|error|rejected|cancelled" tool="…">`, posted
  through `ctx.session.synthetic`. If the host refuses it, one `error` notice says so.
- Call ids are nine random characters followed by `-host-<n>`. OpenCode cuts Mistral ids to nine alphanumerics, so the
  random part comes first. A chat that already contains duplicate ids from an older version is not repaired.
- A declined call is answered `rejected by the user`, and the turn continues. The plugin learns of the decline from
  `permission.replied`, not from the message text.
- A call the user stops is posted with `resume: false`, so its result waits for the next prompt.
- A session that ends or a plugin that is disposed loses its background call. One warning names it (`park.lost`).

#### Native Vibe calls in `"opencode"` mode

`session/new` reports no tool list, so the plugin sees a native call only when Vibe announces it, and judges it at its
last update:

| Outcome | Result |
| --- | --- |
| refused by Vibe: `tool_denied`, `invalid_tool_call` or `tool_arguments_contract_mismatch` | one failed part, and the turn continues |
| completed, or failed with any other code | the call ran, so the part says what ran and the turn ends with an error |
| asks for permission | rejected without showing the user, and the turn ends with an error |

A native call can run only when something above the environment allows it, such as an agent profile or an organisation's
configuration. `search_tool_functions` and `run_typescript` are exempt (`OPENCODE_META_TOOLS`), because bridged tools
are called through them.

### 4.7 User questions (elicitation)

Vibe's `ask_user_question` works only when the client advertises `elicitation.form`. The plugin maps it onto OpenCode's
own question form, so there is no second interface.

#### When it is available

- The child must be talking to its own host: the plugin finds the local OpenCode service and requires its pid to be this
  process. Otherwise the form would go to a database this session's interface never reads. A mismatch logs
  `elicitation.disabled`.
- This is settled for each child. Without it, `question` is bridged for that session instead, and the next child checks
  again.
- A runtime that refuses the handshake over the capability is retried once without it. If it closed the connection, the
  retry uses a new child after the old one is gone.
- When the native question is available, automatic `hostTools` leaves the bridged `question` out. An explicit list that
  names it keeps it.

#### Mapping

| Schema property | Form field |
| --- | --- |
| `string` with `oneOf` or `enum` | single choice |
| `array` of `anyOf` or `enum` items | multiple choice, at least one |
| `string` | free text |
| `number`, `integer`, `boolean` | the same type |

- The form's title is the ACP `message`. A field's label is its title, then its description, then its key.
- `metadata.kind` decides which dock shows the form: `question` when every field is a string or a choice,
  `mcp-elicitation` otherwise.
- A URL elicitation is refused, and so is a `string` with `format: "password"`. Nothing is guessed from the wording of a
  question.

#### Waiting for the answer

| Event | Answer to Vibe |
| --- | --- |
| answered | `accept` with the form's values |
| cancelled, or the request was aborted | `cancel` |
| a required field is missing, or a required choice is empty | `decline` |
| the host no longer knows the form | `decline` |

- The plugin follows the host's form events, and reads the form again when that stream ends or fails, at least 400 ms
  apart. A failed read is retried and is never treated as an answer.
- The wait is limited to 30 minutes. That limit, a cancelled turn, a deleted session, a disposed plugin and a lost
  connection all cancel the form.

## 5. Credentials and billing

#### Checks before a prompt

- Authentication stays in Vibe. The plugin never reads, stores or forwards a credential, identifies itself honestly to
  Vibe, and has no paid-API fallback.
- Before every prompt, the plugin reads `_identity/read` and `_account/read`. Everything here must hold, and
  anything missing, malformed or unknown refuses the prompt. No earlier check is reused: the credential may have
  expired since the last turn.
  - the identity has an id;
  - the account status is `ready`;
  - the plan kind is `chat`, and the plan is not `Team`, which is organisation-managed;
  - the API key view is absent or has the scope `vibe`;
  - the budget view has a `paygEnabled` that is a literal boolean.
- A workspace or organisation in the identity is not a refusal, because personal accounts report them too.
- Those reads, model/mode/thinking attestation and the allowance guard run immediately before every `client.prompt`:
  the initial dispatch after its marker and post-mark attestation, every stale-turn resend, compact and mirror. The
  earlier main-flow reading and post-mark attestation supplement the wire-send gate.
- A pre-dispatch refusal proves non-admission: no prompt crosses the wire. Initial and resend cleanup restores the
  identical payload, prior counts, journal covers, committed and pending wakes, and recovery flags, and takes back the
  marker. A first-send refusal also preserves the seed flag and emits no NOTICE. Take-back can fail:
  a moved, unreadable or unwritable row keeps the marker as unverified for the next prompt's confirmation (§3.1).
  Compact and mirror refusal semantics are in §§3.3 and 3.4.

#### Allowance

- `paygEnabled` is followed, not refused: a top-up the owner switched on is billed by Mistral once the subscription
  allowance is spent.
- `budget.usagePercentage` and `budget.resetAt` are read before every dispatch and again after every answered
  turn. The first reading at or past 100% with the top-up on raises one notice per allowance period. Without a reset
  date, it is raised once per plugin generation.
- `allowPayg: false` refuses a dispatch while its fresh reading is at or past 100%, and names the setting and the reset
  day. A reading whose reset day has passed is refreshed first, including before compact, and if that fails the refusal
  stands.
- The post-turn reading updates the next guard, and a turn can cross the limit while it runs. The setting provides an
  early refusal, and the runtime enforces the limit during the turn.
- With the top-up off, Mistral refuses an exhausted turn itself. The plugin replaces `You're out of Vibe allowance.`
  with a sentence that names the dashboard switch and the reset day. It matches the sentence because the plain rate
  limit has the same code, `-31001`.

## 6. Documented limitations

Both modes:

- Before 3.2.5, Vibe stores the chosen model and level as the user's defaults, so an OpenCode session changes the `vibe`
  command line's defaults ([mistral-vibe#1704](https://github.com/mistralai/mistral-vibe/issues/1704)).
- Vibe writes its logs and migrations to its own home, and reads the user's configuration and hooks from there.
- An assistant answer edited in place is not noticed, because the user messages do not change.
- History too long for the runtime is refused on every request (§3.4).
- A long conversation holds two summaries, because a Vibe compaction is not mirrored into OpenCode (§3.3).
- A fork or undo after a host compaction starts a new Vibe session from a seed (§3.4).
- A steer cancels the running turn. What it streamed stays, and the interrupted answer is not continued (§3.5).
- A plugin reload ends a running turn (§3.8).
- A session whose last delivery cannot be proven stays refused, to avoid running a message twice (§3.1).
- Discovery restores the model it captured before inspecting levels, and that restore can still overwrite a newer
  choice another process made meanwhile: ACP offers no conditional write and no read of the durable value, so closing
  it needs a contract change or an interprocess lock, both requiring a spec-flow contract decision (§3.7).
- The marker write's moved-row check and its write are two operations, so a row that moves inside that window
  can still be overwritten (§3.1).
- The acknowledgement and the settle of a taken turn write the delivered count without a moved-row check and are
  left unchanged: after Vibe accepted the prompt, skipping the write leaves the accepted delivery unrecorded, and
  the marker that would let a restart prove it may already be a foreign row's, while writing blind can erase
  a foreign row's marker. Choosing between the two needs a conditional write or an interprocess lock, both
  requiring a spec-flow contract decision (§3.1).
- A lineage restart removes the stored row without a moved-row check (§3.1).
- A model Vibe's catalogue does not describe keeps OpenCode's 200,000-token default window (§3.7).
- Project-level `session.compaction.buffer` had no effect in either of two live workspaces because the key path is
  wrong: OpenCode V2 reads top-level `compaction.buffer`. Automatic compaction also depends on the model's published
  limits and on Vibe's own `auto_compact_threshold` (catalogue default 400,000 on 1M-window models) compacting before
  OpenCode's ceiling when the configured buffer leaves a higher ceiling (§3.3, §3.7). Key path and trigger mechanics
  are recorded in `.scratch/opencode-vibe-agent-rust/research/auto-compaction-threshold-race.md` (findings 1-2).
- Skills OpenCode describes and skills Vibe discovers can both be listed to the model in `"vibe"` mode.
- Deliberate stops (`end_turn`, `cancelled`, `refusal`, `max_turn_requests`) finish with `stop`, and `max_tokens` with
  `length`. OpenCode would show `other` as a provider failure.
- A runtime whose version cannot be parsed runs, but its compactions use the fallback summary (§3.3).

`"vibe"` mode:

- OpenCode does not see operations Vibe runs without asking (§4.3), and no role is read-only (§4.5).
- An approval request is shown for the session, not next to its tool call.
- The user's Vibe skills and MCP servers affect every session.

`"opencode"` mode:

- A native Vibe call cannot be stopped before it starts, because no tool list is reported
  ([mistral-vibe#2036](https://github.com/mistralai/mistral-vibe/issues/2036)). The denylist covers only the tools this
  version knows.
- The user's own MCP servers still start, although their tools are hidden
  ([mistral-vibe#2038](https://github.com/mistralai/mistral-vibe/issues/2038)).
- Each bridged call costs one OpenCode request. A call answered at 45 s delivers its result one turn later, and is lost
  if the session ends or the plugin reloads.
- OpenCode's `edit` and `write` have no undo per call. Its session snapshots and revert still apply.

Not verified in a live run: the desktop app's notices (§3.10).

## 7. Zero-trust seams and enforcement

The migration freeze was lifted under docs/adr/0009-migration-freeze-lift.md; docs/SEAMS.md remains the canonical identity and existing-seam registry, and implementation movement still requires red-before/green-after evidence and exact-head review. This section appended the zero-trust review without renumbering the contracts above. A trust seam is a point where data or capability crosses between modules or principals with different trust. Origin alone never makes input authoritative.

| Seam | Hostile peer assumed | Required evidence |
| --- | --- | --- |
| OpenCode host and project options | A cloned project, host reload or another plugin | Project-reachable options cannot select executables or weaken permissions; ARC-001 separates identities. |
| Plugin to vibe-acp | A compromised runtime and its descendants | ACP input is parsed at the wire seam; credentials stay in Vibe; containment failure refuses spawn. |
| Vibe to stdio MCP bridge | The model and prompt-injected tool calls | Only advertised tools run; refusals are isError results; OpenCode permission remains authoritative. |
| Bridge to plugin pipe | Any local pipe client | Session-bound HMAC authentication, private 0700 directory with socket mode 0600, and bounded NDJSON frames are implemented (ticket 03, ARC-004). Same-uid stolen-token impersonation remains a documented residual — the token travels in the child's environment, which same-uid processes can read, and no available channel carries a secret a same-uid thief cannot also read. Ticket 03 stays blocked on this residual. |
| Plugin to storage | Another process or plugin | Plugin namespaces are distinct; delivery markers need atomic transitions and replay proof under ticket 05. |
| Settings and environment | Project files, cwd, direnv and writable PATH entries | File-only keys cannot be bypassed; empty config overrides cannot select cwd files; binary resolution is canonical. |
| CI and publishing | Runners, actions, npm and downloaded tools | ARC-002 requires defined scripts, commit-SHA actions and exact tool versions; native artifacts need recorded digests. |
| Workspace instructions | An untrusted repository and its instruction files | The workspace-trust matrix is pinned end to end under ticket 08: trusted strips the project block, session (the documented deliberate override — Vibe loads the file but only the durable trusted report is accepted as proof), untrusted and unreported all keep it. |
| Host shim to Rust core | A compromised or buggy sidecar and local peers | A versioned, authenticated, private NDJSON interface with golden tests is required before behavior moves. |

### Verified controls to preserve

- Windows Job Object assignment is verified before the child runs; containment failure kills the just-spawned child and refuses activation. POSIX containment owns the process group.
- Credential and billing views fail closed. The plugin never reads or copies the user's Vibe credential, and MISTRAL_API_KEY is removed from the final child environment.
- Permission relay uses allow_once, correlates session and tool-call IDs, and cancels mismatches. A disconnected bridge refuses the call.
- Unknown-outcome turns and unproven delivery markers refuse retry rather than risking duplicate execution.
- Storage rows contain ids, counts and hashes rather than message text. Logs are bounded and sanitised. Ticket 08 classified the off-shape secret fixtures: JSON-member secrets ("api_key": "value") and URL-embedded credentials (scheme://user:pass@host) are now redacted by dedicated patterns in src/redact.ts; a short opaque token with no secret-naming word beside it remains a documented residual — redacting every mid-length alphanumeric string would flag hashes, ids and ordinary words, so the doubt goes to the operator rather than guessing at the text.

### Host shim and Rust core

OpenCode continues to load the thin host shim because its current plugin contract evaluates TypeScript/JavaScript in process. The shim owns host registration, hooks, permission assertions and the LanguageModelV3 facade. Portable ACP, session, stream, containment and bridge behavior moves behind a versioned interface only after its golden tests pass.

The sidecar seam must not repeat the current pipe weaknesses: no env-only bearer authentication, no shared-temp endpoint, no unbounded frame and no relative binary path. Native binary resolution is canonical and release artifacts record their digests. Moving containment or redaction requires the same fail-closed behavior and golden cases, not merely equivalent-looking code.

### Enforcement map

- ADR 0003 and ARC-001 enforce Mistral ACP identity and mutable-namespace separation.
- ADR 0004 and ARC-002 enforce defined workflow scripts and immutable action/tool inputs.
- ARC-003 and docs/adr/0006-project-settings-trust.md enforce the file-only settings keys and the empty config override.
- Tickets 02 through 08 own the runtime and protocol evidence that static rules cannot prove. Their blocked status means the target is not represented as already enforced.
- AGENTS.md requires every agent to read scoped ADRs, run the staged architecture check and supply red-before/green-after fixtures. Current CI and Lefthook execute Archgate directly while Superman CI remains a draft.

A static namespace or workflow rule is necessary but not sufficient. Zero-trust acceptance requires the corresponding runtime evidence at the same seam.
