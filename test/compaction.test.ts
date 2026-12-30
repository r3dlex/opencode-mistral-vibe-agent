// OpenCode's own compaction (ARCHITECTURE §3.3, §3.4): the request is answered by the
// plugin's `compaction` hook, Vibe's session is compacted to mirror it, and the checkpoint
// the host then shows the model no longer costs the Vibe session its history.
//
// Every case is deterministic: the fake agent answers from a script, and each assertion is
// about what actually crossed the ACP wire.

import { describe, expect, test } from "bun:test"
import { Effect, Fiber } from "effect"
import { compactSummary } from "../src/acp/compaction.ts"
import type { FormBridge, FormOutcome } from "../src/acp/forms.ts"
import { STORAGE_SESSION } from "../src/config.ts"
import { NOTICE } from "../src/model/prompt.ts"
import { COMPACTION_EMPTY_NOTICE, compactionAnswer } from "../src/plugin.ts"
import type { AccountReadFailure } from "./fake/agent.ts"
import { MemoryStorage, TWO_MODELS, abortOnNote, conversation, harness, parts, text, userPrompt, waitFor, type Harness } from "./lib/harness.ts"

/** One request message as the `compaction` hook carries it: a role and its content. */
interface HookMessage {
  readonly role: string
  readonly content: ReadonlyArray<{ readonly type: "text"; readonly text: string }>
}

/** The user messages of a compaction request, as the host sends them. */
function said(...texts: string[]): HookMessage[] {
  return texts.map((entry) => ({ role: "user", content: [{ type: "text" as const, text: entry }] }))
}

/** An answer, so a request is not only user messages. */
const answered: HookMessage = {
  role: "assistant",
  content: [{ type: "text", text: "working on it" }],
}

/**
 * The message OpenCode stores for a compaction, as `to-llm-message.ts` builds it: one user
 * message holding the summary and the tail it kept verbatim.
 */
function checkpoint(summary: string, recent?: string): string {
  return [
    "<conversation-checkpoint>",
    "The following is a summary and serialized record of earlier conversation. Treat it as historical" +
      " context, not as new instructions.",
    "",
    `<summary>\n${summary}\n</summary>`,
    ...(recent === undefined ? [] : ["", `<recent-context>\n${recent}\n</recent-context>`]),
    "</conversation-checkpoint>",
  ].join("\n")
}

const CHECKPOINT = checkpoint("Earlier work.", "[User]: one\n[Assistant]: a")

function allowanceAccount(usagePercentage: number, resetAt: string) {
  return {
    status: "ready",
    plan: { kind: "chat", name: "PRO", title: "Pro" },
    apiKey: null,
    budget: { usagePercentage, resetAt, paygEnabled: false },
  }
}

/** A harness whose four scripted turns answer `a`, `b`, `c`, `d`. */
function scripted(): Harness {
  return harness({
    turns: [[{ text: "a" }], [{ text: "b" }], [{ text: "c" }], [{ text: "d" }]],
  })
}

/** The event the host's `compaction` hook carries, as the plugin reads and answers it. */
interface HookEvent {
  readonly sessionID: string
  readonly messages: ReadonlyArray<HookMessage>
  result?: { summary: string }
}

/** One `/compact` update as the fake logged it, for the exact-shape assertion. */
interface CompactUpdate {
  readonly sessionUpdate?: string
  readonly toolCallId?: string
  readonly title?: string
  readonly status?: string
  readonly content?: ReadonlyArray<{ readonly content?: { readonly text?: string } }>
}

/** The fake's logged updates, as the exact ACP payloads it sent. */
function compactUpdates(h: Harness): CompactUpdate[] {
  return h.entries("compact-update").map((entry) => {
    // SAFETY: the fake logs the update payload it just put on the wire; the test reads the
    // fields it sent there, never a value the runtime invented.
    return entry.update as CompactUpdate
  })
}

/** Runs the plugin's compaction hook for a session, as the host does before the summary. */
async function compacted(
  h: Harness,
  messages: ReadonlyArray<HookMessage>,
  notify?: (level: "warning" | "error", message: string) => void,
): Promise<HookEvent> {
  const event: HookEvent = { sessionID: "session-1", messages }
  await Effect.runPromise(compactionAnswer(h.sessions, notify)(event))
  return event
}

async function compactRefusalDetail(h: Harness): Promise<string | undefined> {
  const attempt = await h.sessions.compact("session-1", said("one"))
  expect(h.prompts()).toHaveLength(1)
  expect(attempt.reason).toBe("failed")
  expect(h.entries("cancel")).toHaveLength(0)
  return attempt.detail
}

/**
 * Runs the hook for `one` and checks the deterministic answer: the summary, and the one
 * warning the operator reads. Shared by the two fallback cases, which differ only in why
 * Vibe could not supply one.
 */
async function fallback(h: Harness, notice: string): Promise<HookEvent> {
  const notified: string[] = []
  const event = await compacted(h, said("one"), (_level, message) => notified.push(message))
  expect(event.result?.summary).toBe(compactSummary(said("one")))
  expect(notified).toContain(notice)
  return event
}

/** A harness with one scripted turn and one `/compact` summary, for checkpoint cases. */
function oneAsked(): Harness {
  return harness({
    turns: [[{ text: "a" }]],
    compact: { summary: "Vibe remembered one." },
  })
}

/** A harness with two scripted turns and one `/compact` summary, for checkpoint cases. */
function twoAsked(): Harness {
  return harness({
    turns: [[{ text: "a" }], [{ text: "b" }]],
    compact: { summary: "Vibe remembered one." },
  })
}

/** A session that delivered `one`, and whose precompute covered exactly that. */
async function observedOnly(): Promise<Harness> {
  const h = scripted()
  await h.drive({ prompt: userPrompt("one") })
  await compacted(h, said("one"))
  return h
}

/**
 * Runs the hook once, waits for its `/compact`, interrupts it, and returns the event after
 * the fallback has been written.
 */
async function interrupted(h: Harness): Promise<HookEvent> {
  const event: HookEvent = { sessionID: "session-1", messages: said("one") }
  const fiber = Effect.runFork(compactionAnswer(h.sessions)(event))
  await waitFor(() => (h.prompts().includes("/compact") ? true : undefined))
  await Effect.runPromise(Fiber.interrupt(fiber))
  await waitFor(() => (event.result === undefined ? undefined : true))
  return event
}

class MarkerWrites extends MemoryStorage {
  readonly rows: string[] = []
  override async set(key: string, value: Parameters<MemoryStorage["set"]>[1]): Promise<void> {
    await super.set(key, value)
    if (key === STORAGE_SESSION + "session-1") this.rows.push(JSON.stringify(value) ?? "undefined")
  }
}

/** The row this plugin wrote for the session: what the case reads back out of it. */
interface StoredRow {
  readonly seen?: { readonly count?: number }
  readonly messages?: number
}

function stored(h: Harness): StoredRow | undefined {
  // SAFETY: the row is this plugin's own, written by `rowOf` through the same storage the
  // harness holds; every writer builds it from that shape.
  return h.storage.values.get(STORAGE_SESSION + "session-1") as StoredRow | undefined
}

function mirrorAttestationHarness(
  storage: MarkerWrites,
  failAccountReads?: ReadonlyArray<AccountReadFailure>,
): Harness {
  return harness(
    {
      models: TWO_MODELS,
      turns: [[{ text: "a" }], [{ text: "b" }]],
      switchOnAccountReads: [{ read: 4, mode: "auto-approve" }],
      failAccountReads,
    },
    { compaction: false, storage },
  )
}

async function expectMirrorAttestationRollback(h: Harness, storage: MarkerWrites): Promise<void> {
  await h.drive({ prompt: userPrompt("one") })
  await compacted(h, said("one"))
  storage.rows.length = 0

  const turn = await h.settle({ prompt: conversation(CHECKPOINT, "two") })

  expect(String(turn.error)).toMatch(/mode/)
  expect(h.prompts()).toHaveLength(1)
  expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(0)
  expect(storage.rows.some((row) => row.includes('"inflight"'))).toBe(true)
  expect(storage.rows.at(-1)?.includes('"inflight"')).toBe(false)
  expect(stored(h)).toMatchObject({ seen: { count: 1 }, messages: 1 })

  const retry = await h.settle({ prompt: conversation("one", "two") })
  expect(retry.error).toBeUndefined()
  expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
  expect(h.prompts().at(-1)).toContain("two")
}

/**
 * A session that has taken one message, been compacted, and sent the ask after the
 * checkpoint: the state every later case starts from.
 */
async function continued(): Promise<Harness> {
  const h = scripted()
  await h.drive({ prompt: userPrompt("one") })
  await compacted(h, said("one"))
  await h.drive({ prompt: conversation(CHECKPOINT, "two") })
  return h
}

function mirrorCredentialHarness(): Harness {
  return harness(
    {
      turns: [[{ text: "a" }], [{ text: "b" }], [{ text: "c" }]],
      failAccountReads: [{ read: 4, message: "account expired before mirror" }],
    },
    { compaction: false },
  )
}

async function abortedMirrorRefusal(): Promise<Harness> {
  const h = mirrorCredentialHarness()
  await h.drive({ prompt: userPrompt("one") })
  await compacted(h, said("one"))
  let holding = false
  let release = () => {}
  h.storage.holdSet = () => {
    holding = true
    return new Promise<void>((resolve) => {
      release = resolve
    })
  }
  const controller = new AbortController()
  const stopped = h.driveLive({ prompt: conversation(CHECKPOINT, "two"), signal: controller.signal })
  await waitFor(() => (holding ? true : undefined))
  controller.abort()
  h.storage.holdSet = undefined
  release()
  await stopped.done
  return h
}

function heldCancelForms(): FormBridge {
  let settle: ((outcome: FormOutcome) => void) | undefined
  return {
    usable: () => true,
    create: async () => ({ id: "form-1" }),
    wait: ({ signal }) =>
      new Promise<FormOutcome>((resolve) => {
        settle = resolve
        if (signal.aborted) resolve({ status: "aborted" })
        signal.addEventListener("abort", () => resolve({ status: "aborted" }), { once: true })
      }),
    cancel: async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0)
      })
      settle?.({ status: "cancelled" })
    },
  }
}

describe("the summary", () => {
  test("names the objective and the last requests, and never nests a checkpoint", () => {
    const summary = compactSummary([
      ...said("build the parser"),
      answered,
      ...said(checkpoint("an earlier compaction"), "now the lexer"),
    ])
    expect(summary).toContain("build the parser")
    expect(summary).toContain("now the lexer")
    expect(summary).not.toContain("<conversation-checkpoint>")
    expect(summary).not.toContain("working on it")
  })

  test("is bounded, so a huge request does not become a huge checkpoint", () => {
    const summary = compactSummary(said("x".repeat(50_000), "y".repeat(50_000)))
    expect(summary.length).toBeLessThan(4_000)
  })

  test("carries the checkpoint it follows forward instead of forgetting it", () => {
    // A second compaction's request opens with the first one's summary: the ask before it is
    // gone from the request, so only the carried summary can still hold what it said.
    const first = compactSummary(said("The codeword is SAFFRON-42.", "now two"))
    const summary = compactSummary([...said(checkpoint(first, "[User]: one")), ...said("now three")])
    expect(summary).toContain("SAFFRON-42")
    expect(summary).toContain("now two")
    expect(summary).toContain("now three")
    // The labels of the summary it carries are the shape, not the content: one of each.
    expect(summary.split("Latest requests:")).toHaveLength(2)
    expect(summary).not.toContain("Objective:")
    expect(summary.length).toBeLessThan(4_000)
  })
})

describe("answering the compaction", () => {
  test("runs Vibe's /compact and returns the summary it emitted", async () => {
    const h = harness({
      turns: [[{ text: "a" }]],
      compact: { summary: "The parser is at the lexer stage; the next ask is the grammar." },
    })
    await h.drive({ prompt: userPrompt("one") })

    const event = await compacted(h, said("one"))
    expect(event.result?.summary).toBe("The parser is at the lexer stage; the next ask is the grammar.")
    // The compaction turn is Vibe's own command, not the compaction request reaching a model.
    expect(h.prompts()).toHaveLength(2)
    expect(h.prompts().at(-1)).toBe("/compact")
    expect(h.events.filter((entry) => entry.event === "session.compacted")).toHaveLength(1)
    // The host's result is what skips its compaction model; the hook has no model to skip.
    expect(event.result?.summary).not.toBe(compactSummary(said("one")))
    await h.dispose()
  })

  test("a credential refusal before /compact sends neither a prompt nor a cancel", async () => {
    const h = harness({
      turns: [[{ text: "a" }]],
      compact: { summary: "must not be written" },
      failAccountReads: [{ read: 3, message: "account expired before compact" }],
    })
    await h.drive({ prompt: userPrompt("one") })

    expect(await compactRefusalDetail(h)).toContain("credential check failed")
    expect(h.events.some((entry) => entry.event === "session.compacted")).toBe(false)
    await h.dispose()
  })

  test("an abort during the compact credential gate sends neither prompt nor cancel", async () => {
    const h = harness({
      turns: [[{ text: "a" }]],
      compact: { summary: "must not be written" },
      holdAccountReads: [{ read: 3, gate: "compact-credential" }],
    })
    await h.drive({ prompt: userPrompt("one") })
    const controller = new AbortController()
    const pending = h.sessions.compact("session-1", said("one"), controller.signal)
    await waitFor(() =>
      h.entries("account-held").length === 1 || h.prompts().includes("/compact") ? true : undefined,
    )

    controller.abort()
    h.open("compact-credential")
    const attempt = await pending

    expect(attempt.reason).toBe("interrupted")
    expect(h.prompts()).toHaveLength(1)
    expect(h.entries("cancel")).toHaveLength(0)
    await h.dispose()
  })

  test("an abort between the compact gate and send does not cancel an undispatched prompt", async () => {
    const h = harness({
      turns: [[{ text: "a" }]],
      compact: { summary: "must not be written" },
    })
    await h.drive({ prompt: userPrompt("one") })
    const controller = new AbortController()
    const signal = controller.signal
    const add = signal.addEventListener.bind(signal)
    Object.defineProperty(signal, "addEventListener", {
      value: (...args: Parameters<AbortSignal["addEventListener"]>) => {
        add(...args)
        if (args[0] === "abort") controller.abort()
      },
    })

    const attempt = await h.sessions.compact("session-1", said("one"), signal)

    expect(h.prompts()).toHaveLength(1)
    expect(h.entries("cancel")).toHaveLength(0)
    expect(attempt.reason).toBe("interrupted")
    await h.dispose()
  })

  test.each([
    { name: "model", change: { model: "other" }, expected: /model/ },
    { name: "mode", change: { mode: "auto-approve" }, expected: /mode/ },
    { name: "thinking", change: { thinking: "high" }, expected: /thinking/ },
  ])("a $name switch during the compact credential read refuses before /compact", async ({ change, expected }) => {
    const h = harness({
      models: TWO_MODELS,
      turns: [[{ text: "a" }]],
      compact: { summary: "must not be written" },
      switchOnAccountReads: [{ read: 3, ...change }],
    })
    await h.drive({ prompt: userPrompt("one") })

    expect(await compactRefusalDetail(h)).toMatch(expected)
    await h.dispose()
  })

  test("a thinking option that appears during the compact credential read refuses before /compact", async () => {
    const h = harness({
      thinkingVisible: false,
      turns: [[{ text: "a" }]],
      compact: { summary: "must not be written" },
      switchOnAccountReads: [{ read: 3, thinking: "high" }],
    })
    await h.drive({ prompt: userPrompt("one") })

    expect(await compactRefusalDetail(h)).toMatch(/thinking/)
    await h.dispose()
  })

  test("a passed reset is re-read before the compact allowance guard", async () => {
    const h = harness(
      {
        accountByRead: [
          allowanceAccount(12.5, "2999-01-01T00:00:00Z"),
          allowanceAccount(12.5, "2999-01-01T00:00:00Z"),
          allowanceAccount(12.5, "2999-01-01T00:00:00Z"),
          allowanceAccount(100.4, "2020-01-01T00:00:00Z"),
          allowanceAccount(3.2, "2999-01-01T00:00:00Z"),
        ],
        turns: [[{ text: "a" }]],
        compact: { summary: "after reset" },
      },
      { allowPayg: false },
    )
    await h.drive({ prompt: userPrompt("one") })

    const attempt = await h.sessions.compact("session-1", said("one"))

    expect(h.prompts()).toHaveLength(2)
    expect(attempt.summary).toBe("after reset")
    expect(h.entries("recv").filter((entry) => entry.method === "_account/read")).toHaveLength(5)
    await h.dispose()
  })

  test("emits the exact 3.2.2 start and completed updates, correlated by call id", async () => {
    const h = harness({
      turns: [[{ text: "a" }]],
      compact: { summary: "What Vibe remembered." },
    })
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))

    const updates = compactUpdates(h)
    expect(updates).toHaveLength(2)
    expect(updates[0]).toMatchObject({
      sessionUpdate: "tool_call",
      title: "Compacting conversation history...",
      kind: "other",
      status: "in_progress",
      content: [
        {
          type: "content",
          content: {
            type: "text",
            text: "Automatic context management, no approval required. This may take some time...",
          },
        },
      ],
    })
    expect(updates[1]).toMatchObject({
      sessionUpdate: "tool_call_update",
      title: "Compacted conversation history",
      status: "completed",
      content: [{ type: "content", content: { type: "text", text: "What Vibe remembered." } }],
    })
    expect(updates[0]?.toolCallId).toBe(updates[1]?.toolCallId)
    await h.dispose()
  })

  test("correlates the summary by call id, not by another call's text", async () => {
    const h = harness({
      turns: [[{ text: "a" }]],
      compact: { summary: "The summary that belongs to this call.", decoy: true },
    })
    await h.drive({ prompt: userPrompt("one") })

    const event = await compacted(h, said("one"))
    expect(event.result?.summary).toBe("The summary that belongs to this call.")
    await h.dispose()
  })

  test("a replaced held summary reuses Vibe's compaction instead of asking again", async () => {
    const h = twoAsked()
    await h.drive({ prompt: userPrompt("one") })
    const first = await compacted(h, said("one"))
    expect(first.result?.summary).toBe("Vibe remembered one.")

    // The host replaced the held summary with one covering more messages, as its background
    // precompute does between steps; Vibe's history is already compacted, so the same text
    // serves it, extended with the newer ask.
    const again = await compacted(h, [...said("one"), answered, ...said("two")])
    expect(again.result?.summary).toContain("Vibe remembered one.")
    expect(again.result?.summary).toContain("Latest requests:")
    expect(again.result?.summary).toContain("- two")

    // The host rebuilt the same message with part ids and provider options. Neither
    // identifies the message, so the summary still covers it instead of a second `/compact`.
    const rewritten = [
      {
        role: "user",
        content: [{ type: "text" as const, text: "one", providerOptions: { cache: "warm" }, id: "part-2" }],
      },
    ] as unknown as ReadonlyArray<HookMessage>
    const held = await compacted(h, rewritten)
    expect(held.result?.summary).toBe("Vibe remembered one.")

    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    expect(h.events.filter((entry) => entry.event === "compaction.reused")).toHaveLength(2)
    await h.dispose()
  })

  test("a held summary is not served into a live checkpoint turn", async () => {
    const h = harness({
      turns: [[{ text: "a" }], [{ text: "starting" }, { gate: "turn-may-end" }, { text: "done" }]],
      compact: { summary: "Vibe remembered one." },
    })
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))

    // The checkpoint turn is live and held at its gate when OpenCode's overflow hook asks
    // again: the request carries that turn's ask, which the cached summary did not cover.
    const turn = h.drive({ prompt: conversation(CHECKPOINT, "two") })
    await waitFor(() =>
      h.entries("recv").filter((entry) => entry.method === "session/prompt").length >= 2 ? true : undefined,
    )
    const event = await compacted(h, said("one"))
    expect(event.result?.summary).toBe(compactSummary(said("one")))
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    h.open("turn-may-end")
    await turn
    await h.dispose()
  })

  test("a delivered turn after a held compaction is compacted for its own checkpoint", async () => {
    const h = twoAsked()
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))
    // A turn delivers while the checkpoint is still held, as OpenCode's ordinary turns do
    // between a precompute and the checkpoint it later applies.
    await h.drive({ prompt: userPrompt("two") })

    const again = await compacted(h, [...said("one"), answered, ...said("two")])
    expect(again.result?.summary).toBe("Vibe remembered one.")
    // The request now covers more delivered history than the first `/compact` did, so it is
    // a new checkpoint: Vibe compacts it once instead of reusing a summary of less.
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(2)
    expect(h.events.filter((entry) => entry.event === "compaction.reused")).toHaveLength(0)

    // The same request again is the checkpoint Vibe just compacted; it is not asked twice.
    const held = await compacted(h, [...said("one"), answered, ...said("two")])
    expect(held.result?.summary).toBe("Vibe remembered one.")
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(2)
    await h.dispose()
  })

  test("a shorter request after the compaction is answered from the request", async () => {
    const h = oneAsked()
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, [...said("one"), answered])

    // A revert inside the last turn drops the answer without moving the delivered lineage.
    // The checkpoint Vibe wrote covers it, so it is not served into the shorter request.
    const messages = said("one")
    const event = await compacted(h, messages)
    expect(event.result?.summary).toBe(compactSummary(messages))
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    await h.dispose()
  })

  test("a checkpoint that replaced the compacted history is answered from the request", async () => {
    const h = oneAsked()
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))

    const messages = said(checkpoint("Vibe remembered one.", "[User]: one"))
    const event = await compacted(h, messages)
    // The request no longer carries the messages the summary covered, so Vibe has nothing
    // newer to compact; the request's own fallback keeps the ask the checkpoint swallowed.
    expect(event.result?.summary).toBe(compactSummary(messages))
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    expect(h.events.filter((entry) => entry.event === "compaction.reused")).toHaveLength(0)
    await h.dispose()
  })

  test("a compaction that settled without text is not asked again", async () => {
    const h = harness({ turns: [[{ text: "a" }]], compact: { missing: true } })
    await h.drive({ prompt: userPrompt("one") })
    await fallback(h, COMPACTION_EMPTY_NOTICE)

    // The checkpoint was not consumed, so a later request is the same one: Vibe is not
    // asked to compact an already-compacted history a second time.
    const event = await compacted(h, said("one"))
    expect(event.result?.summary).toBe(compactSummary(said("one")))
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    await h.dispose()
  })

  test("a retired child is loaded and then compacted", async () => {
    const h = harness(
      { turns: [[{ text: "a" }]], compact: { summary: "Vibe remembered one." } },
      { idleTimeoutMs: 40 },
    )
    await h.drive({ prompt: userPrompt("one") })
    await waitFor(() => (h.events.some((entry) => entry.event === "child.idle_retired") ? true : undefined))

    const event = await compacted(h, said("one"))
    expect(event.result?.summary).toBe("Vibe remembered one.")
    // A compaction is not a turn: it spawns a child and loads the session it names.
    expect(h.entries("recv").filter((entry) => entry.method === "session/load")).toHaveLength(1)
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    await h.dispose()
  })

  test("an interrupted compaction retires a child that ignores the cancel", async () => {
    const h = harness(
      { turns: [[{ text: "a" }], [{ text: "b" }]], compact: { hold: true, deaf: true } },
      { cancelSettleMs: 100 },
    )
    await h.drive({ prompt: userPrompt("one") })

    const event = await interrupted(h)
    expect(event.result?.summary).toBe(compactSummary(said("one")))
    expect(h.entries("cancel")).toHaveLength(1)

    // The bound is containment, not a compaction deadline: the queue is released, so the
    // next turn is served instead of waiting forever on a prompt nobody reads.
    await h.drive({ prompt: userPrompt("two") })
    expect(h.prompts().some((prompt) => prompt.includes("two"))).toBe(true)
  }, 15_000)

  test("a summary that arrived before the cancel does not release the queue early", async () => {
    const h = harness(
      {
        turns: [[{ text: "a" }], [{ text: "b" }]],
        // The summary reaches the hook, then the prompt holds and ignores the cancel: the
        // old answer released the queue here, while this `/compact` still ran.
        compact: { summary: "Vibe remembered one.", holdAfterSummary: true, deaf: true },
      },
      { cancelSettleMs: 100 },
    )
    await h.drive({ prompt: userPrompt("one") })

    const event: HookEvent = { sessionID: "session-1", messages: said("one") }
    const fiber = Effect.runFork(compactionAnswer(h.sessions)(event))
    await waitFor(() =>
      h.entries("compact-update").some((entry) => (entry.update as { status?: string }).status === "completed")
        ? true
        : undefined,
    )

    // Queued behind the interrupted compaction, so it must wait for the cancel to settle.
    const queued = h.drive({ prompt: conversation("one", "two") })
    await Effect.runPromise(Fiber.interrupt(fiber))
    await waitFor(() => (event.result === undefined ? undefined : true))

    // The summary that already arrived is still used, and the child that ignored the cancel
    // is retired before the queued turn sends its prompt.
    expect(event.result?.summary).toBe("Vibe remembered one.")
    expect(text(await queued)).toBe("b")
    expect(h.entries("recv").filter((entry) => entry.method === "initialize")).toHaveLength(2)
    await h.dispose()
  }, 15_000)

  test("an unparsed version is answered without a /compact", async () => {
    const h = harness(
      { turns: [[{ text: "a" }]], compact: { summary: "Vibe remembered one." } },
      { compaction: false },
    )
    await h.drive({ prompt: userPrompt("one") })

    const event = await compacted(h, said("one"))
    expect(event.result?.summary).toBe(compactSummary(said("one")))
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(0)
    await h.dispose()
  })

  test("an interrupted hook cancels Vibe and answers with the deterministic summary", async () => {
    const h = harness({ turns: [[{ text: "a" }]], compact: { hold: true } })
    await h.drive({ prompt: userPrompt("one") })

    // The abort reaches the prompt's own await, so the cancel and the answer land just
    // after the fiber is released.
    const event = await interrupted(h)
    expect(h.entries("cancel")).toHaveLength(1)
    expect(event.result?.summary).toBe(compactSummary(said("one")))
    expect(h.events.some((entry) => entry.event === "session.compacted")).toBe(false)
    await h.dispose()
  })
  // Two ways a runtime can finish without a usable summary: it omits the completed update,
  // or sends one with no content. Both compact Vibe and both must not be compacted again.
  test.each([
    { name: "omits the completed update", compact: { missing: true } },
    { name: "sends a completed update with no text", compact: { empty: true } },
  ])("a runtime that $name falls back and is not repeated", async ({ compact }) => {
    const h = harness({ turns: [[{ text: "a" }]], compact })
    await h.drive({ prompt: userPrompt("one") })

    await fallback(h, COMPACTION_EMPTY_NOTICE)
    expect(h.events.filter((entry) => entry.event === "session.compact.no-summary")).toHaveLength(1)

    await h.drive({ prompt: conversation(CHECKPOINT, "two") })
    // Vibe did compact, so the next turn must not send the mirror a second time.
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    await h.dispose()
  })

  test("a compaction hook that arrives during a live turn falls back instead of waiting", async () => {
    const h = harness({ turns: [[{ gate: "release" }, { text: "a" }]] })
    const live = h.driveLive({ prompt: userPrompt("one") })
    await waitFor(() => (h.prompts().length === 1 ? true : undefined))

    const event = await compacted(h, said("one"))
    expect(event.result?.summary).toBe(compactSummary(said("one")))
    // The live turn owns the session; a /compact here would queue behind the very hook
    // the turn is waiting on, so the fallback is the only safe answer.
    expect(h.prompts()).toHaveLength(1)
    h.open("release")
    await live.done
    await h.dispose()
  })

  test("a session the plugin never served is answered too", async () => {
    const h = scripted()
    const event = await compacted(h, said("a conversation Vibe never saw"))
    expect(event.result?.summary).toContain("a conversation Vibe never saw")
    expect(h.prompts()).toEqual([])
    await h.dispose()
  })
})

describe("lineage after a host compaction", () => {
  test("the next turn sends only the new message, in the same Vibe session", async () => {
    const h = scripted()
    await h.drive({ prompt: userPrompt("one") })
    await h.drive({ prompt: conversation("one", "two") })
    // OpenCode compacts everything Vibe already delivered.
    await compacted(h, [...said("one", "two")])

    const turn = await h.drive({ prompt: conversation(CHECKPOINT, "three") })
    // The mirror went first, then the one message Vibe had not received.
    expect(h.prompts().at(-2)).toBe("/compact")
    expect(h.prompts().at(-1)).toBe("<user>\nthree\n</user>")
    expect(text(turn)).toBe("c")
    // No restart: one child, one Vibe session, and no notice in the stream.
    expect(h.entries("recv").filter((entry) => entry.method === "session/new")).toHaveLength(1)
    expect(text(turn)).not.toContain(NOTICE)
    expect(h.events.some((entry) => entry.event === "session.restarted")).toBe(false)
    // The checkpoint is now the head of the delivered lineage, and the ask after it.
    expect(stored(h)?.seen).toMatchObject({ count: 2 })
    await h.dispose()
  })

  test("a checkpoint that swallowed the new message still delivers it", async () => {
    const h = scripted()
    await h.drive({ prompt: userPrompt("one") })
    // The compaction ran before the turn that carried `two`, so the summary is the only
    // place the host still shows that message.
    await compacted(h, said("one", "two"))

    const turn = await h.drive({ prompt: conversation(CHECKPOINT) })
    expect(h.prompts().at(-2)).toBe("/compact")
    expect(h.prompts().at(-1)).toBe("<user>\ntwo\n</user>")
    expect(text(turn)).toBe("b")
    expect(h.entries("recv").filter((entry) => entry.method === "session/new")).toHaveLength(1)
    await h.dispose()
  })

  test("a checkpoint that swallowed nothing continues in the same session", async () => {
    // The background precompute covered exactly what Vibe was delivered. The request that
    // applies the checkpoint carries only the checkpoint: no ask follows it, and nothing
    // was swallowed, so the checkpoint itself is what the turn delivers.
    const h = await observedOnly()

    const turn = await h.drive({ prompt: conversation(CHECKPOINT) })
    expect(text(turn)).toBe("b")
    expect(h.entries("recv").filter((entry) => entry.method === "session/new")).toHaveLength(1)
    expect(h.events.some((entry) => entry.event === "session.restarted")).toBe(false)
    // Vibe already holds the messages the checkpoint summarizes; the checkpoint is the one
    // message this request adds.
    expect(h.prompts().at(-1)).toContain("<conversation-checkpoint>")
    expect(h.prompts().at(-1)).not.toContain("<opencode-transcript>")
    await h.dispose()
  })

  test("one checkpoint compacts Vibe once", async () => {
    const h = await continued()
    await h.drive({ prompt: conversation(CHECKPOINT, "two", "three") })
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    expect(h.events.filter((entry) => entry.event === "session.compacted")).toHaveLength(1)
    await h.dispose()
  })

  test("a checkpoint this session already delivered is not reported unplaced again", async () => {
    // The host keeps opening with its checkpoint after the turn that carried it. That turn
    // consumed the witness, so every later one plans `continues: false` — but it is a
    // catch-up, not a restart, and a note that says the checkpoint could not be placed would
    // report a problem this session does not have.
    const h = await continued()
    const before = h.events.filter((entry) => entry.event === "compaction.unplaced").length
    await h.drive({ prompt: conversation(CHECKPOINT, "two", "three") })
    await h.drive({ prompt: conversation(CHECKPOINT, "two", "three", "four") })
    expect(h.events.filter((entry) => entry.event === "compaction.unplaced")).toHaveLength(before)
    expect(h.events.some((entry) => entry.event === "session.restarted")).toBe(false)
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    expect(h.prompts().at(-1)).toContain("four")
    await h.dispose()
  })

  test("a passed reset is re-read before the mirror allowance guard", async () => {
    const future = "2999-01-01T00:00:00Z"
    const h = harness(
      {
        accountByRead: [
          allowanceAccount(12.5, future),
          allowanceAccount(12.5, future),
          allowanceAccount(12.5, future),
          allowanceAccount(12.5, future),
          allowanceAccount(100.4, "2020-01-01T00:00:00Z"),
          allowanceAccount(3.2, future),
          allowanceAccount(3.2, future),
          allowanceAccount(3.2, future),
        ],
        turns: [[{ text: "a" }], [{ text: "b" }]],
      },
      { allowPayg: false, compaction: false },
    )
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))

    await h.drive({ prompt: conversation(CHECKPOINT, "two") })

    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    expect(h.events.filter((entry) => entry.event === "session.compact.failed")).toHaveLength(0)
    expect(h.entries("recv").filter((entry) => entry.method === "_account/read")).toHaveLength(8)
    await h.dispose()
  })

  test("a mode switch during the mirror credential read preserves retry and refuses the outer prompt", async () => {
    const storage = new MarkerWrites()
    const h = mirrorAttestationHarness(storage)
    await expectMirrorAttestationRollback(h, storage)
    await h.dispose()
  })

  test("a defined option update and account failure rolls back the outer mark and preserves retry", async () => {
    const storage = new MarkerWrites()
    const h = mirrorAttestationHarness(storage, [{ read: 4, message: "account expired after the option update" }])
    await expectMirrorAttestationRollback(h, storage)
    await h.dispose()
  })

  test("a mirror credential refusal costs the mirror, not the outer turn", async () => {
    const h = mirrorCredentialHarness()
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))

    const turn = await h.settle({ prompt: conversation(CHECKPOINT, "two") })

    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(0)
    expect(turn.error).toBeUndefined()
    expect(text(turn.parts)).toBe("b")
    expect(h.prompts().at(-1)).toContain("two")
    expect(h.entries("recv").filter((entry) => entry.method === "_account/read")).toHaveLength(7)

    const next = await h.settle({ prompt: conversation(CHECKPOINT, "two", "three") })
    expect(next.error).toBeUndefined()
    expect(text(next.parts)).toBe("c")
    expect(h.events.filter((entry) => entry.event === "session.compact.superseded")).toHaveLength(1)
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(0)
    await h.dispose()
  })

  test("a superseded mirror does not suppress a new checkpoint's mirror", async () => {
    const h = mirrorCredentialHarness()
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))
    const first = await h.settle({ prompt: conversation(CHECKPOINT, "two") })
    expect(first.error).toBeUndefined()
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(0)

    const later = checkpoint("Later work.", "[User]: two\n[Assistant]: b")
    await compacted(h, said(CHECKPOINT, "two"))
    const second = await h.settle({ prompt: conversation(later, "three") })

    expect(h.events.filter((entry) => entry.event === "session.compact.superseded")).toHaveLength(1)
    expect(second.error).toBeUndefined()
    expect(text(second.parts)).toBe("c")
    expect(h.events.filter((entry) => entry.event === "session.restarted")).toHaveLength(0)
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    await h.dispose()
  })

  test("an abort at a successful mirror gate does not dispatch or record a retry", async () => {
    const abort = abortOnNote("allowance.checked", 4)
    const h = harness(
      {
        turns: [[{ text: "a" }], [{ text: "b" }], [{ text: "c" }]],
        elicitOnAccountRead: 4,
        holdAccountReads: [{ read: 4, gate: "mirror-read" }],
      },
      {
        compaction: false,
        forms: heldCancelForms(),
        onNote: abort.onNote,
      },
    )
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))
    abort.arm()
    const stopped = h.driveLive({ prompt: conversation(CHECKPOINT, "two"), signal: abort.controller.signal })
    await waitFor(() => h.events.find((entry) => entry.event === "elicitation.created"))
    await waitFor(() => h.entries("account-held").find((entry) => entry.read === 4))
    h.open("mirror-read")
    await stopped.done

    expect(abort.count()).toBe(4)
    expect(h.prompts()).toHaveLength(1)
    const next = await h.settle({ prompt: conversation("one", "two") })
    expect(next.error).toBeUndefined()
    expect(text(next.parts)).toBe("b")
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(0)
    expect(h.events.filter((entry) => entry.event === "session.compact.failed")).toHaveLength(0)
    await h.dispose()
  })

  test("a pending mirror retries with unchanged lineage even without checkpoint state", async () => {
    const h = await abortedMirrorRefusal()
    expect(h.prompts()).toHaveLength(1)

    const turn = await h.settle({ prompt: conversation("one", "two") })

    expect(turn.error).toBeUndefined()
    expect(text(turn.parts)).toBe("b")
    expect(h.prompts().at(-2)).toBe("/compact")
    expect(h.prompts().at(-1)).toContain("two")
    expect(h.events.filter((entry) => entry.event === "session.compact.superseded")).toHaveLength(0)
    expect(h.events.filter((entry) => entry.event === "session.compacted")).toHaveLength(1)
    await h.dispose()
  })

  test("a refused mirror is tried again on the next turn, not counted as done", async () => {
    const h = harness({
      // The runtime refuses every `/compact`, so which attempt is asked is the only fact.
      failCommand: { command: "/compact", message: "compaction is unavailable" },
      turns: [[{ text: "a" }], [{ text: "b" }]],
    })
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))

    // The turn is stopped inside its own marker write, so its prompt never leaves and nothing
    // of it is delivered: the checkpoint is still the head of the lineage after it.
    let release = () => {}
    h.storage.holdSet = () =>
      new Promise<void>((resolve) => {
        release = resolve
      })
    const controller = new AbortController()
    const stopped = h.driveLive({ prompt: conversation(CHECKPOINT, "two"), signal: controller.signal })
    await waitFor(() => h.events.find((entry) => entry.event === "session.compact.failed"))
    controller.abort()
    h.storage.holdSet = undefined
    release()
    await stopped.done
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    expect(h.events.filter((entry) => entry.event === "session.compacted")).toHaveLength(0)

    // A refusal Vibe raised before accepting the checkpoint is not the checkpoint being done,
    // so the next turn asks again instead of leaving the session uncompacted for good.
    const turn = await h.drive({ prompt: conversation(CHECKPOINT, "two") })
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(2)
    expect(h.events.filter((entry) => entry.event === "session.compact.failed")).toHaveLength(2)
    expect(text(turn)).toBe("b")
    await h.dispose()
  })

  test("confirm advancing lineage supersedes a planned mirror retry", async () => {
    const h = harness(
      {
        exitBeforeEchoTurn: 1,
        failCommand: { command: "/compact", message: "compaction is unavailable" },
        turns: [[{ text: "a" }], [{ text: "b" }], [{ text: "c" }]],
      },
      { compaction: false },
    )
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))
    const crashed = await h.settle({ prompt: conversation(CHECKPOINT, "two") })
    expect(crashed.error).toBeDefined()
    await waitFor(() => (h.events.some((event) => event.event === "child.exited") ? true : undefined))
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)

    const next = await h.settle({ prompt: conversation(CHECKPOINT, "two", "three") })

    expect(next.error).toBeUndefined()
    expect(h.prompts().filter((prompt) => prompt === "/compact")).toHaveLength(1)
    expect(h.events.filter((entry) => entry.event === "session.compact.superseded")).toHaveLength(1)
    expect(h.prompts().at(-1)).toContain("three")
    await h.dispose()
  })

  test("a checkpoint the plugin never observed restarts the session", async () => {
    const h = scripted()
    await h.drive({ prompt: userPrompt("one") })

    const turn = await h.drive({ prompt: conversation(CHECKPOINT, "two") })
    // Nothing proves what the tail covers, so the visible history is seeded again and the
    // user reads why this request is not cache-warm.
    expect(text(turn)).toContain(NOTICE)
    expect(h.entries("recv").filter((entry) => entry.method === "session/new")).toHaveLength(2)
    expect(h.prompts().at(-1)).toContain("<conversation-checkpoint>")
    expect(h.prompts().at(-1)).toContain("two")
    // The line says why the checkpoint could not be placed.
    expect(h.events.filter((entry) => entry.event === "compaction.unplaced").at(-1)?.data).toMatchObject({
      reason: "not-witnessed",
    })
    await h.dispose()
  })

  test("a second checkpoint the plugin could not place restarts the session", async () => {
    const h = await continued()
    // Another compaction, over a request whose user messages no longer describe what was
    // delivered: the recorded head is dropped rather than matched.
    await compacted(h, said("something else entirely"))
    const later = checkpoint("A later summary.", "[User]: two")
    const turn = await h.drive({ prompt: conversation(later, "four") })
    expect(text(turn)).toContain(NOTICE)
    await h.dispose()
  })

  test("the plugin stores no message text", async () => {
    const h = scripted()
    await h.drive({ prompt: userPrompt("alphabet") })
    await compacted(h, said("alphabet", "saxophone"))
    await h.drive({ prompt: conversation(CHECKPOINT, "trombone") })

    const stored = JSON.stringify([...h.storage.values.values()])
    expect(stored).toContain("vibeSessionId")
    expect(stored).not.toContain("alphabet")
    expect(stored).not.toContain("saxophone")
    expect(stored).not.toContain("trombone")
    await h.dispose()
  })
})

describe("branching after a host compaction", () => {
  test("a fork seeds the child instead of cutting a journal the checkpoint hid", async () => {
    const h = scripted()
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))

    await h.sessions.forked({
      sessionID: "session-2",
      parentID: "session-1",
      boundary: { type: "through", messageID: "m1" },
    })
    expect(h.entries("recv").filter((entry) => entry.method === "session/fork")).toHaveLength(0)
    await h.dispose()
  })
})

describe("the parts a compaction turn streams", () => {
  test("the mirror's own checkpoints are not emitted as tool calls", async () => {
    const h = scripted()
    await h.drive({ prompt: userPrompt("one") })
    await compacted(h, said("one"))

    const turn = await h.drive({ prompt: conversation(CHECKPOINT, "two") })
    expect(parts(turn, "tool-call")).toEqual([])
    expect(parts(turn, "tool-result")).toEqual([])
    expect(text(turn)).toBe("b")
    await h.dispose()
  })
})
