import { describe, expect, test } from "bun:test"
import type {
  LanguageModelV3CallOptions,
  LanguageModelV3FunctionTool,
  LanguageModelV3Prompt,
} from "@ai-sdk/provider"
import { BRIDGE_SERVER, STORAGE_SESSION } from "../src/config.ts"
import { running } from "../src/runtime/process.ts"
import {
  conversation,
  finish,
  harness,
  MemoryStorage,
  MemorySynthetic,
  text,
  toolContinuation,
  userPrompt,
  waitFor,
  type DriveOptions,
  type Harness,
  type HarnessOptions,
  type LiveTurn,
} from "./lib/harness.ts"

const WIRE = BRIDGE_SERVER.replaceAll(/[^A-Za-z0-9_]/g, "_")
const BRIDGED_SUBAGENT = `mcp_${WIRE}.subagent`
const HOST_CALL = /^[0-9a-z]{9}-host-\d+$/

const SUBAGENT_INPUT = { agent: "general", description: "probe", prompt: "do the thing" }
const TODO_INPUT = { todos: [{ content: "ship 0.2.0", status: "pending", priority: "high" }] }

const SUBAGENT_TOOL: LanguageModelV3FunctionTool = {
  type: "function",
  name: "subagent",
  description: "Spawns an agent in a child session to work on the specified task.",
  inputSchema: { type: "object", properties: { agent: { type: "string" }, prompt: { type: "string" } } },
}

const TODO_TOOL: LanguageModelV3FunctionTool = {
  type: "function",
  name: "todowrite",
  description: "Replace the todo list",
  inputSchema: { type: "object", properties: { todos: { type: "array" } }, required: ["todos"] },
}

const STORM_TOOLS: LanguageModelV3CallOptions["tools"] = [SUBAGENT_TOOL, TODO_TOOL]

function injected(turn: { parts: ReadonlyArray<{ type: string; toolCallId?: string }> }): string | undefined {
  return turn.parts.find(
    (part) => part.type === "tool-call" && part.toolCallId !== undefined && HOST_CALL.test(part.toolCallId),
  )?.toolCallId
}

async function parked(turn: LiveTurn): Promise<string> {
  return await waitFor(() => injected(turn), 20_000)
}

async function driven(h: Harness, options: DriveOptions & { readonly expected: string }): Promise<LiveTurn> {
  const turn = h.driveLive(options)
  await waitFor(() => (text(turn.parts) === options.expected ? true : undefined), 20_000)
  return turn
}

async function expectSettled(
  h: Harness,
  prompt: LanguageModelV3Prompt,
  sessionID: string,
  expected: string,
): Promise<void> {
  const result = await h.settle({ prompt, sessionID })
  expect(result.error).toBeUndefined()
  expect(text(result.parts)).toBe(expected)
}

async function expectDrained(turns: readonly LiveTurn[], expected: readonly string[]): Promise<void> {
  const results = await Promise.all(turns.map((turn) => turn.done))
  expect(results).toHaveLength(expected.length)
  results.forEach((result, index) => {
    expect(result.error).toBeUndefined()
    expect(text(result.parts)).toBe(expected[index] ?? "")
    expect(finish(result.parts)?.finishReason.unified).toBe("stop")
  })
}

function journalPerSession(h: Harness): number[] {
  const counts = new Map<string, number>()
  for (const entry of h.entries("journal")) {
    const sessionId = String(entry.sessionId)
    counts.set(sessionId, (counts.get(sessionId) ?? 0) + 1)
  }
  return [...counts.values()].sort()
}

function expectSixTurns(h: Harness): void {
  expect(h.prompts()).toHaveLength(6)
  expect(h.entries("journal")).toHaveLength(6)
  expect(journalPerSession(h)).toEqual([2, 2, 2])
}

interface McpResult {
  readonly isError?: boolean
  readonly content: ReadonlyArray<{ readonly type?: string; readonly text?: string }>
}

function mcpResults(h: Harness): McpResult[] {
  return h.entries<McpResult>("mcp-result").map((entry) => entry.result)
}

describe("concurrent sessions through one registry", () => {
  test("three sessions held mid-turn interleave, deliver exactly once and never cross", async () => {
    const h = harness({
      turns: [
        [{ text: "a1" }, { gate: "hold-a1" }, { text: "a1-end" }],
        [{ text: "b1" }, { gate: "hold-b1" }, { text: "b1-end" }],
        [{ text: "c1" }],
        [{ text: "a2" }],
        [{ text: "b2" }],
        [{ text: "c2" }],
      ],
    })
    try {
      const a1 = await driven(h, { prompt: userPrompt("a1"), sessionID: "session-a", expected: "a1" })
      const b1 = await driven(h, { prompt: userPrompt("b1"), sessionID: "session-b", expected: "b1" })
      await expectSettled(h, userPrompt("c1"), "session-c", "c1")
      h.open("hold-a1")
      h.open("hold-b1")
      await expectDrained([a1, b1], ["a1a1-end", "b1b1-end"])
      await expectSettled(h, conversation("a1", "a2"), "session-a", "a2")
      await expectSettled(h, conversation("b1", "b2"), "session-b", "b2")
      await expectSettled(h, conversation("c1", "c2"), "session-c", "c2")
      expectSixTurns(h)
      expect(h.entries("start")).toHaveLength(3)
      expect(h.entries("recv").filter((entry) => entry.method === "session/new")).toHaveLength(3)
    } finally {
      await h.dispose()
    }
  }, 60_000)

  test("a cancel mid-turn under load settles only its own session", async () => {
    const h = harness({
      turns: [
        [{ text: "a1" }, { gate: "hold-a1" }, { text: "a1-end" }],
        [{ text: "b1" }, { afterMs: 60_000 }, { text: "b1-end" }],
        [{ text: "c1" }, { gate: "hold-c1" }, { text: "c1-end" }],
        [{ text: "b2" }],
        [{ text: "a2" }],
        [{ text: "c2" }],
      ],
    })
    try {
      const a1 = await driven(h, { prompt: userPrompt("a1"), sessionID: "session-a", expected: "a1" })
      const abort = new AbortController()
      const b1 = await driven(h, {
        prompt: userPrompt("b1"),
        sessionID: "session-b",
        signal: abort.signal,
        expected: "b1",
      })
      const c1 = await driven(h, { prompt: userPrompt("c1"), sessionID: "session-c", expected: "c1" })
      abort.abort()
      const b1Done = await b1.done
      expect(text(b1Done.parts)).toBe("b1")
      expect(finish(b1Done.parts)?.finishReason.raw).toBe("cancelled")
      expect(finish(b1Done.parts)?.finishReason.unified).toBe("stop")
      expect(h.entries("cancel")).toHaveLength(1)
      h.open("hold-a1")
      h.open("hold-c1")
      await expectDrained([a1, c1], ["a1a1-end", "c1c1-end"])
      await expectSettled(h, conversation("b1", "b2"), "session-b", "b2")
      await expectSettled(h, conversation("a1", "a2"), "session-a", "a2")
      await expectSettled(h, conversation("c1", "c2"), "session-c", "c2")
      expectSixTurns(h)
    } finally {
      await h.dispose()
    }
  }, 60_000)
})

describe("the bridge child across a respawn", () => {
  test("a bridge child killed mid-turn lets the session finish, respawn and re-hello, delivered exactly once", async () => {
    const h = harness(
      {
        turns: [
          [{ text: "one" }],
          [{ gate: "kill-bridge" }, { mcpKill: true }, { text: "two" }],
          [{ text: "three" }],
        ],
      },
      { hostTools: ["subagent"], idleTimeoutMs: 2_000 },
    )
    try {
      await h.ready()
      const first = await h.settle({ prompt: userPrompt("one") })
      expect(first.error).toBeUndefined()
      expect(text(first.parts)).toBe("one")
      await waitFor(() => (h.entries("mcp-tools").length === 1 ? true : undefined), 20_000)
      expect(h.entries("mcp-spawn")).toHaveLength(1)
      const second = h.driveLive({ prompt: conversation("one", "two") })
      await waitFor(() => (h.prompts().length === 2 ? true : undefined), 20_000)
      h.open("kill-bridge")
      await waitFor(() => (h.entries("mcp-kill").length === 1 ? true : undefined), 20_000)
      const secondDone = await second.done
      expect(secondDone.error).toBeUndefined()
      expect(text(secondDone.parts)).toBe("two")
      expect(h.entries("mcp-spawn")).toHaveLength(1)
      expect(await waitFor(() => (running() === 0 ? true : undefined), 15_000)).toBe(true)
      const third = await h.settle({ prompt: conversation("one", "two", "three") })
      expect(third.error).toBeUndefined()
      expect(text(third.parts)).toBe("three")
      const created = h.entries("recv").find((entry) => entry.method === "session/new")
      const loaded = h.entries("recv").find((entry) => entry.method === "session/load")
      expect(loaded?.sessionId).toBe(created?.sessionId)
      expect(h.entries("start")).toHaveLength(2)
      expect(h.entries("mcp-spawn")).toHaveLength(2)
      await waitFor(() => (h.entries("mcp-tools").length === 2 ? true : undefined), 20_000)
      expect(h.prompts()).toHaveLength(3)
      expect(h.entries("journal")).toHaveLength(3)
    } finally {
      await h.dispose()
    }
  }, 60_000)
})

describe("a host-tool call storm", () => {
  test("eight concurrent bridged calls park one, refuse seven and lose no frame", async () => {
    const h = harness(
      {
        turns: [
          [
            { call: { id: "c1", tool: BRIDGED_SUBAGENT, input: SUBAGENT_INPUT } },
            { permission: { id: "c1" } },
            { mcpCallAsync: { tool: "subagent", input: SUBAGENT_INPUT } },
            { gate: "storm-calls" },
            ...Array.from({ length: 7 }, () => ({
              mcpCallAsync: { tool: "todowrite", input: TODO_INPUT },
            })),
            { gate: "storm-end" },
          ],
        ],
      },
      { hostTools: ["subagent", "todowrite"] },
    )
    try {
      await h.ready()
      const turn = h.driveLive({ prompt: userPrompt("storm"), tools: STORM_TOOLS })
      const toolCallId = await parked(turn)
      h.open("storm-calls")
      await waitFor(() => (h.entries("mcp-result").length >= 7 ? true : undefined), 20_000)
      expect(h.entries("mcp-result")).toHaveLength(7)
      for (const refusal of mcpResults(h)) {
        expect(refusal.isError).toBe(true)
        expect(refusal.content[0]?.text).toContain("a bridged call is already parked in this turn")
        expect(refusal.content[0]?.text).toContain(toolCallId)
      }
      expect(h.sessions.parkCount).toBe(1)
      expect(h.events.filter((entry) => entry.event === "park.refused")).toHaveLength(7)
      const answered = await h.settle({
        prompt: toolContinuation(["storm"], toolCallId, "subagent", SUBAGENT_INPUT, { type: "text", value: "ok" }),
        tools: STORM_TOOLS,
      })
      expect(answered.error).toBeUndefined()
      await waitFor(() => (h.entries("mcp-result").length === 8 ? true : undefined), 20_000)
      const delivered = mcpResults(h)[7]!
      expect(delivered.isError).toBeUndefined()
      expect(delivered.content).toEqual([{ type: "text", text: "ok" }])
      expect(h.sessions.parkCount).toBe(0)
      expect(h.entries("mcp-error")).toHaveLength(0)
      h.open("storm-end")
      const done = await turn.done
      expect(done.error).toBeUndefined()
      expect(finish(done.parts)?.finishReason.unified).toBe("tool-calls")
    } finally {
      await h.dispose()
    }
  }, 60_000)
})

function bridgedSteps(id: string, mode: "mcpCall" | "mcpCallAsync", tail: readonly unknown[] = []) {
  return [
    { call: { id, tool: BRIDGED_SUBAGENT, input: SUBAGENT_INPUT } },
    { permission: { id } },
    { [mode]: { tool: "subagent", input: SUBAGENT_INPUT } },
    ...tail,
  ]
}

async function parkedLive(h: Harness, prompt: LanguageModelV3Prompt, signal?: AbortSignal) {
  const live = signal === undefined ? h.driveLive({ prompt }) : h.driveLive({ prompt, signal })
  return { live, callId: await parked(live) }
}

async function sawEntry(h: Harness, event: string, count = 1) {
  await waitFor(() => (h.entries(event).length >= count ? true : undefined))
}

async function sawNote(
  h: Harness,
  event: string,
  match: (data: Harness["events"][number]["data"]) => boolean = () => true,
) {
  await waitFor(() => (h.events.some((entry) => entry.event === event && match(entry.data)) ? true : undefined))
}

function sawEvent(h: Harness, event: string) {
  return h.events.some((entry) => entry.event === event)
}

function notedEvents(h: Harness, event: string) {
  return h.events.filter((entry) => entry.event === event)
}

async function continueCall(h: Harness, texts: readonly string[], callId: string, value: string) {
  return await h.settle({
    prompt: toolContinuation(texts, callId, "subagent", SUBAGENT_INPUT, { type: "text", value }),
  })
}

function hostToolRig(synthetic: MemorySynthetic, bound: number, storage: MemoryStorage = new MemoryStorage()): HarnessOptions {
  return {
    hostTools: ["subagent"],
    toolMode: "opencode",
    backgroundAfterMs: bound,
    synthetic: synthetic.synthetic,
    storage,
  }
}

async function postedCall(synthetic: MemorySynthetic) {
  return await waitFor(() => (synthetic.calls.length > 0 ? synthetic.calls[0]! : undefined))
}

async function driveWake(h: Harness, result: string) {
  return await h.drive({ prompt: conversation("delegate this", result), wakes: ["msg_late"] })
}

describe("clean failure at the bridge seam", () => {
  test("a transport close mid-park abandons the park and a late result is discarded, never replayed", async () => {
    const h = harness(
      {
        turns: [
          bridgedSteps("c1", "mcpCallAsync", [
            { gate: "close-the-transport" },
            { mcpKill: true },
            { afterMs: 200 },
            { text: "done" },
          ]),
        ],
      },
      { hostTools: ["subagent"], cancelSettleMs: 300 },
    )
    try {
      await h.ready()
      const { live, callId } = await parkedLive(h, userPrompt("go"))
      h.open("close-the-transport")
      await sawEntry(h, "gate-open")
      await sawEntry(h, "mcp-kill")
      await sawNote(h, "park.abandoned", (data) => data?.reason === "client_disconnect")
      await live.done
      expect(h.entries("mcp-result")).toHaveLength(0)
      const late = await continueCall(h, ["go"], callId, "late native result")
      expect(sawEvent(h, "park.late_result")).toBe(true)
      expect(finish(late.parts)?.finishReason.raw).toBe("abandoned")
      expect(h.prompts()).toHaveLength(1)
      expect(h.entries("mcp-result")).toHaveLength(0)
    } finally {
      await h.dispose()
    }
  }, 60_000)

  test("a cancel mid-park fails the park closed and aborts the step", async () => {
    const h = harness(
      {
        turns: [
          bridgedSteps("c1", "mcpCall", [
            { update: { id: "c1", status: "completed", text: "working in the background" } },
            { text: "delegated" },
          ]),
        ],
      },
      { hostTools: ["subagent"], cancelSettleMs: 300 },
    )
    try {
      await h.ready()
      const abort = new AbortController()
      const { live } = await parkedLive(h, userPrompt("go"), abort.signal)
      abort.abort()
      const settled = await live.done
      const abandoned = await waitFor(() => {
        const entry = h.events.find(
          (event) => event.event === "park.abandoned" && String(event.data?.reason).includes("aborted"),
        )
        return entry === undefined ? undefined : String(entry.data?.text ?? "")
      })
      expect(abandoned).toContain("abandoned")
      expect(h.sessions.parkCount).toBe(0)
      expect(finish(settled.parts)?.finishReason.unified).toBe("tool-calls")
    } finally {
      await h.dispose()
    }
  }, 60_000)
})

describe("clean failure at the host-tool seam", () => {
  function stillRunningSentence(tool: string, id: string): string {
    return [
      "OpenCode is still running ",
      tool,
      " as call ",
      id,
      ": it is waiting for the user's approval or for the tool to finish. Its result will arrive later as a message <background-result kind=\"tool\" id=\"",
      id,
      "\" …>. Do not call ",
      tool,
      " again for it; end your turn unless your remaining work does not depend on it.",
    ].join("")
  }

  function backgroundResultEnvelope(state: string, id: string, body: string): string {
    return (
      "<background-result kind=\"tool\" id=\"" +
      id +
      "\" state=\"" +
      state +
      "\" tool=\"subagent\">\n" +
      body +
      "\n</background-result>"
    )
  }

  function declinedNotice(tool: string, id: string): string {
    return "r3dlex-mistral-acp: the user declined " + tool + " (" + id + "); Vibe continues its turn."
  }

  test("a declined parked call answers rejected by the user and the turn continues", async () => {
    const synthetic = new MemorySynthetic()
    const h = harness(
      { turns: [bridgedSteps("c1", "mcpCall", [{ text: "after" }])] },
      hostToolRig(synthetic, 5_000),
    )
    try {
      await h.ready()
      const { live, callId } = await parkedLive(h, userPrompt("delegate this"))
      await h.sessions.permissionAsked({
        sessionID: "session-1",
        action: "subagent",
        requestID: `per_${callId}`,
        toolCallId: callId,
      })
      h.sessions.permissionReplied({ sessionID: "session-1", requestID: `per_${callId}`, reply: "reject" })
      h.sessions.toolSettled({
        sessionID: "session-1",
        toolCallId: callId,
        error: { type: "aborted", message: "The user declined this tool call" },
      })
      await sawEntry(h, "mcp-result")
      const answer = mcpResults(h)[0]!
      expect(answer.isError).toBe(true)
      expect(answer.content).toEqual([{ type: "text", text: "rejected by the user" }])
      expect(sawEvent(h, "turn.fenced")).toBe(false)
      const notice = declinedNotice("subagent", callId)
      const posted = await postedCall(synthetic)
      expect(posted).toEqual({
        sessionID: "session-1",
        text: notice,
        description: notice,
        metadata: { source: "r3dlex-mistral-acp.carrier", callID: callId },
        resume: true,
      })
      await live.done
      const attached = await h.settle({ prompt: conversation("delegate this", notice) })
      expect(text(attached.parts)).toContain("after")
      expect(h.prompts()).toHaveLength(1)
      expect(h.sessions.parkCount).toBe(0)
    } finally {
      await h.dispose()
    }
  }, 60_000)

  test("a storm call answered as still running delivers exactly one wake keyed by its call id", async () => {
    const synthetic = new MemorySynthetic()
    const h = harness(
      {
        turns: [bridgedSteps("c1", "mcpCall", [{ text: "after" }]), [{ text: "woken" }]],
      },
      hostToolRig(synthetic, 100),
    )
    try {
      await h.ready()
      const { live, callId } = await parkedLive(h, userPrompt("delegate this"))
      await sawEntry(h, "mcp-result")
      await live.done
      const answer = mcpResults(h)[0]!
      expect(answer.isError).toBeUndefined()
      expect(answer.content).toEqual([{ type: "text", text: stillRunningSentence("subagent", callId) }])
      h.sessions.toolSettled({ sessionID: "session-1", toolCallId: callId, content: [{ type: "text", text: "late" }] })
      const result = backgroundResultEnvelope("completed", callId, "late")
      const posted = await postedCall(synthetic)
      expect(posted).toEqual({
        sessionID: "session-1",
        text: result,
        description: "subagent completed",
        metadata: { source: "r3dlex-mistral-acp", callID: callId, state: "completed" },
        resume: true,
      })
      h.sessions.inboxEvent("session.inbox.enqueued", {
        sessionID: "session-1",
        inboxID: "msg_late",
        item: { type: "synthetic", payload: { metadata: { source: "r3dlex-mistral-acp", callID: callId } } },
      })
      expect(h.sessions.wakeIdsFor("session-1", ["msg_late"])).toEqual(["msg_late"])
      const woken = await driveWake(h, result)
      const wire = h.prompts()
      expect(wire.at(-1)).toBe(`<user>\n${result}\n</user>`)
      expect(text(woken)).toBe("afterwoken")
      expect(h.sessions.parkCount).toBe(0)
    } finally {
      await h.dispose()
    }
  }, 60_000)
})

describe("clean failure at shutdown", () => {
  test("a dispose mid-park fails the park closed with the dispose reason and fences the turn", async () => {
    const h = harness(
      { turns: [bridgedSteps("a1", "mcpCallAsync", [{ gate: "hold-for-dispose" }])] },
      { hostTools: ["subagent"], cancelSettleMs: 300 },
    )
    await h.ready()
    const { live, callId } = await parkedLive(h, userPrompt("go"))
    await h.dispose()
    const abandoned = h.events.find((entry) => entry.event === "park.abandoned" && entry.data?.toolCallId === callId)
    expect(abandoned?.data).toEqual({
      sessionID: "session-1",
      toolCallId: callId,
      reason: "dispose",
      text:
        "r3dlex-mistral-acp: the bridged call `subagent` (" +
        callId +
        ") was abandoned (dispose); its native execution is aborted with the step and any late result is discarded. Nothing may have run.",
    })
    const fenced = h.events.find((entry) => entry.event === "turn.fenced")
    expect(fenced?.data).toEqual({ sessionID: "session-1", reason: "bridged call abandoned (dispose)" })
    await live.done
    expect(h.sessions.parkCount).toBe(0)
    expect(h.prompts()).toHaveLength(1)
  }, 60_000)

  test("a dispose with a call still running in OpenCode warns once and records the park lost", async () => {
    const synthetic = new MemorySynthetic()
    const h = harness(
      { turns: [bridgedSteps("b1", "mcpCall", [{ text: "after" }])] },
      hostToolRig(synthetic, 100),
    )
    await h.ready()
    const { live, callId } = await parkedLive(h, userPrompt("park this call"))
    await sawEntry(h, "mcp-result")
    await live.done
    expect(h.sessions.parkCount).toBe(1)
    await h.dispose()
    expect(h.notified.filter((entry) => entry.level === "warning")).toEqual([
      {
        level: "warning",
        message: `r3dlex-mistral-acp: the plugin stopped while subagent (${callId}) was still running in OpenCode; its result will not reach Vibe. Vibe's output after that call was not shown.`,
      },
    ])
    expect(notedEvents(h, "park.lost")).toEqual([
      { event: "park.lost", data: { sessionID: "session-1", toolCallId: callId, tool: "subagent" } },
    ])
    expect(h.sessions.parkCount).toBe(0)
    expect(synthetic.calls).toHaveLength(0)
    expect(h.entries("mcp-result")).toHaveLength(1)
  }, 60_000)
})

describe("reopen and respawn with a park in flight", () => {
  test("a plugin restart reopens with session/load, no respawn, and delivers a committed wake exactly once", async () => {
    const storage = new MemoryStorage()
    const synthetic = new MemorySynthetic()
    let result = ""
    const first = harness(
      {
        turns: [bridgedSteps("r1", "mcpCall", [{ text: "after" }]), [{ text: "woken" }]],
      },
      {
        hostTools: ["subagent"],
        toolMode: "opencode",
        backgroundAfterMs: 100,
        synthetic: synthetic.synthetic,
        storage,
      },
    )
    try {
      await first.ready()
      const { live, callId } = await parkedLive(first, userPrompt("delegate this"))
      await sawEntry(first, "mcp-result")
      await live.done
      first.sessions.toolSettled({ sessionID: "session-1", toolCallId: callId, content: [{ type: "text", text: "late" }] })
      const posted = await postedCall(synthetic)
      result = posted.text
      first.sessions.inboxEvent("session.inbox.enqueued", {
        sessionID: "session-1",
        inboxID: "msg_late",
        item: { type: "synthetic", payload: { metadata: { source: "r3dlex-mistral-acp", callID: callId } } },
      })
      expect(first.sessions.wakeIdsFor("session-1", ["msg_late"])).toEqual(["msg_late"])
      const woken = await driveWake(first, result)
      expect(first.prompts().at(-1)).toBe(`<user>\n${result}\n</user>`)
      expect(text(woken)).toBe("afterwoken")
      expect(first.sessions.parkCount).toBe(0)
    } finally {
      await first.dispose()
    }
    expect(storage.values.get(STORAGE_SESSION + "session-1")).toMatchObject({ wakes: ["msg_late"] })

    const revived = harness({ turns: [[{ text: "revived" }]] }, hostToolRig(new MemorySynthetic(), 100, storage))
    try {
      await revived.ready()
      const again = await revived.settle({
        prompt: conversation("delegate this", result, "next question"),
        wakes: ["msg_late"],
      })
      expect(again.error).toBeUndefined()
      expect(text(again.parts)).toBe("revived")
      expect(revived.prompts()).toHaveLength(1)
      expect(revived.prompts()[0]).toContain("<user>\nnext question\n</user>")
      expect(revived.prompts()[0]).not.toContain(result)
      expect(revived.prompts()[0]).not.toContain("delegate this")
      expect(notedEvents(revived, "wake.dropped").map((entry) => entry.data)).toEqual([
        { sessionID: "session-1", wakes: ["msg_late"] },
      ])
      const methods = revived.entries("recv").map((entry) => entry.method)
      expect(methods).toContain("session/load")
      expect(methods).not.toContain("session/new")
      expect(revived.entries("start")).toHaveLength(1)
      expect(revived.entries("mcp-spawn")).toHaveLength(1)
      expect(revived.sessions.parkCount).toBe(0)
      expect(revived.events.some((entry) => entry.event.startsWith("park."))).toBe(false)
      expect(storage.values.get(STORAGE_SESSION + "session-1")).toMatchObject({ wakes: ["msg_late"] })
    } finally {
      await revived.dispose()
    }
  }, 60_000)

  test("a crash mid-park reopens through the stale-turn ladder and takes the resent prompt exactly once", async () => {
    const storage = new MemoryStorage()
    const h = harness(
      {
        staleTurn: { refusals: 2 },
        turns: [bridgedSteps("d1", "mcpCallAsync", [{ gate: "crash-window" }, { exit: 1 }]), [{ text: "b" }]],
      },
      { storage, hostTools: ["subagent"] },
    )
    try {
      await h.ready()
      const { live, callId } = await parkedLive(h, userPrompt("one"))
      h.open("crash-window")
      const crashed = await live.done
      expect(crashed.error).toBeDefined()
      await sawNote(h, "child.exited")
      await sawNote(h, "park.abandoned", (data) => data?.toolCallId === callId)
      expect(h.sessions.parkCount).toBe(0)
      expect(h.entries("mcp-result")).toHaveLength(0)
      const reopened = await h.settle({ prompt: conversation("one", "two") })
      expect(reopened.error).toBeUndefined()
      expect(text(reopened.parts)).toBe("b")
      expect(h.entries("cancel")).toHaveLength(1)
      expect(h.entries("stale-refused")).toHaveLength(3)
      const wire = h.prompts()
      expect(wire).toHaveLength(5)
      expect(new Set(wire.slice(1)).size).toBe(1)
      expect(wire[1]).toContain("two")
      expect(h.entries("journal").filter((entry) => String(entry.text).includes("two"))).toHaveLength(1)
      const retries = notedEvents(h, "turn.orphan_retry").map((entry) => entry.data?.attempt)
      expect(retries).toEqual([1, 2, 3])
      const row = storage.values.get(STORAGE_SESSION + "session-1")
      expect(row).toMatchObject({ seen: { count: 2 }, messages: 2 })
      expect(notedEvents(h, "park.injected")).toHaveLength(1)
      expect(h.sessions.parkCount).toBe(0)
      expect(h.entries("mcp-result")).toHaveLength(0)
    } finally {
      await h.dispose()
    }
  }, 60_000)

  test("a bridge kill mid-park respawns cleanly: the dead park stays abandoned and the new generation parks a distinct call", async () => {
    const h = harness(
      {
        turns: [
          [{ text: "one" }],
          bridgedSteps("e1", "mcpCallAsync", [
            { gate: "sever-bridge" },
            { mcpKill: true },
            { afterMs: 200 },
            { text: "two" },
          ]),
          bridgedSteps("e2", "mcpCall", [{ text: "three" }]),
        ],
      },
      { hostTools: ["subagent"], idleTimeoutMs: 2_000 },
    )
    try {
      await h.ready()
      const opened = await h.settle({ prompt: userPrompt("one") })
      expect(opened.error).toBeUndefined()
      await sawEntry(h, "mcp-tools")
      expect(h.entries("mcp-spawn")).toHaveLength(1)
      const { live: killed, callId: deadCallId } = await parkedLive(h, conversation("one", "two"))
      h.open("sever-bridge")
      await sawEntry(h, "mcp-kill")
      await waitFor(() =>
        h.events.find((entry) => entry.event === "park.abandoned" && entry.data?.reason === "client_disconnect"),
      )
      await killed.done
      expect(h.entries("mcp-spawn")).toHaveLength(1)
      expect(h.entries("mcp-result")).toHaveLength(0)
      const drained = await waitFor(() => (running() === 0 ? true : undefined), 15_000)
      expect(drained).toBe(true)
      const { live: revived, callId: liveCallId } = await parkedLive(h, conversation("one", "two", "three"))
      expect(liveCallId).not.toBe(deadCallId)
      expect(HOST_CALL.test(liveCallId)).toBe(true)
      const wire = h.entries("recv")
      const createdId = wire.find((entry) => entry.method === "session/new")?.sessionId
      const loadedId = wire.find((entry) => entry.method === "session/load")?.sessionId
      expect(loadedId).toBe(createdId)
      expect(loadedId).toBeDefined()
      expect(h.entries("start")).toHaveLength(2)
      expect(h.entries("mcp-spawn")).toHaveLength(2)
      await sawEntry(h, "mcp-tools", 2)
      const continued = await continueCall(h, ["one", "two", "three"], liveCallId, "ok")
      expect(continued.error).toBeUndefined()
      expect(text(continued.parts)).toContain("three")
      await revived.done
      expect(h.entries("mcp-result")).toHaveLength(1)
      const delivered = mcpResults(h)[0]!
      expect(delivered.isError).toBeUndefined()
      expect(delivered.content).toEqual([{ type: "text", text: "ok" }])
      expect(notedEvents(h, "park.resolved")).toHaveLength(1)
      expect(h.sessions.parkCount).toBe(0)
      const late = await continueCall(h, ["one", "two", "three"], deadCallId, "late")
      const lateNote = h.events.find((entry) => entry.event === "park.late_result")
      expect(lateNote?.data?.toolCallId).toBe(deadCallId)
      expect(finish(late.parts)?.finishReason.raw).toBe("abandoned")
      expect(h.prompts()).toHaveLength(3)
      expect(h.entries("journal")).toHaveLength(3)
      expect(h.entries("mcp-result")).toHaveLength(1)
      expect(notedEvents(h, "park.abandoned")).toHaveLength(1)
      expect(notedEvents(h, "park.injected")).toHaveLength(2)
    } finally {
      await h.dispose()
    }
  }, 60_000)
})
