import { describe, expect, test } from "bun:test"
import type {
  LanguageModelV3CallOptions,
  LanguageModelV3FunctionTool,
  LanguageModelV3Prompt,
} from "@ai-sdk/provider"
import { BRIDGE_SERVER } from "../src/config.ts"
import { running } from "../src/runtime/process.ts"
import {
  conversation,
  finish,
  harness,
  text,
  toolContinuation,
  userPrompt,
  waitFor,
  type DriveOptions,
  type Harness,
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
