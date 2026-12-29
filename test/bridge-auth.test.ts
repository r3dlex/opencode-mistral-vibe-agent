// The bridge's authentication (ARCHITECTURE §4.6): the endpoint name is random and carries no
// secret, the token a session's bridge presents arrives in the environment of the MCP server
// entry — never in argv, which any process can read — and it is bound to that session, so a
// connection cannot name a session it was not issued for.

import { describe, expect, test } from "bun:test"
import { connect } from "node:net"
import { lstatSync } from "node:fs"
import { Bridge, type BridgeTransport, type McpServerEntry, MAX_FRAME_BYTES } from "../src/acp/bridge.ts"

const SCRIPT = "C:/plugin/src/bridge.mjs"

/** One bridge with a handler set the test can watch. */
async function started(): Promise<{
  bridge: Bridge
  heard: string[]
  tools: string[]
  stop: () => Promise<void>
}> {
  const heard: string[] = []
  const tools: string[] = []
  const bridge = new Bridge(
    { binary: "C:/node/node.exe", script: SCRIPT },
    {
      onHello: (sessionID: string, transport: BridgeTransport) => {
        heard.push(sessionID)
        transport.tools([{ name: "subagent" }])
      },
      onCall: () => {},
      onCancel: () => {},
      onClose: () => {},
    },
  )
  await bridge.start()
  return { bridge, heard, tools, stop: () => bridge.stop() }
}

/** The token the descriptor of one session carries. */
function tokenOf(entry: McpServerEntry): string | undefined {
  return entry.env.find((variable) => variable.name === "VIBE_AGENT_BRIDGE_TOKEN")?.value
}

/** One connection that records what it read, and whether the far end closed it. */
function open(path: string) {
  const socket = connect(path)
  socket.setEncoding("utf8")
  let received = ""
  socket.on("data", (chunk) => {
    received += chunk
  })
  socket.on("error", () => {})
  const closed = new Promise<void>((resolve) => socket.on("close", () => resolve()))
  return {
    socket,
    closed,
    lines: () => received.split("\n").filter((line) => line.length > 0),
  }
}

describe("bridge authentication", () => {
  test("the endpoint sits inside a private 0700 directory and the socket is mode 0600", async () => {
    if (process.platform === "win32") return
    const { bridge, stop } = await started()
    try {
      // The socket path must be inside a directory, not directly in the temp root.
      const dir = bridge.path.substring(0, bridge.path.lastIndexOf("/"))
      expect(dir).toMatch(/r3dlex-mistral-acp-[0-9a-f]{16}$/)
      const dirStat = lstatSync(dir)
      expect(dirStat.isDirectory()).toBe(true)
      // Ticket 03: the directory is 0700 — only this user can enter it.
      expect(dirStat.mode & 0o777).toBe(0o700)
      // Ticket 03: the socket itself is 0600 after bind.
      const sockStat = lstatSync(bridge.path)
      expect(sockStat.isSocket()).toBe(true)
      expect(sockStat.mode & 0o777).toBe(0o600)
    } finally {
      await stop()
    }
  })

  /** Sends `write` to a fresh connection and asserts the far end closes it unheard. */
  async function expectClosedUnheard(
    write: (socket: ReturnType<typeof open>["socket"]) => void,
  ): Promise<void> {
    const { bridge, heard, stop } = await started()
    try {
      const greedy = open(bridge.path)
      await new Promise<void>((resolve) => greedy.socket.on("connect", () => resolve()))
      write(greedy.socket)
      await greedy.closed
      expect(heard).toEqual([])
    } finally {
      await stop()
    }
  }

  test("a connection that sends an oversized frame is closed before it binds", async () => {
    if (process.platform === "win32") return
    await expectClosedUnheard((socket) => socket.write("x".repeat(MAX_FRAME_BYTES + 1)))
  })

  test("a connection that sends many frames totalling over the bound is closed", async () => {
    if (process.platform === "win32") return
    await expectClosedUnheard((socket) => {
      const chunk = "x".repeat(4096)
      for (let i = 0; i < Math.ceil(MAX_FRAME_BYTES / 4096) + 1; i++) {
        socket.write(chunk)
      }
    })
  })

  test("the descriptor carries a per-session token, with the token only in env", async () => {
    const { bridge, stop } = await started()
    try {
      const first = bridge.servers("session-a", [])[0]!
      const second = bridge.servers("session-a", [])[0]!
      expect(tokenOf(first)).toMatch(/^[0-9a-f]{64}$/)
      expect(tokenOf(second)).toBe(tokenOf(first))
      // Vibe keys its MCP descriptor cache on the command and argv, not on env values:
      // a second declaration of the same session must not resolve to the cached server.
      expect(second.args).not.toEqual(first.args)
      for (const entry of [first, second]) {
        expect(entry.args).toContain(`--socket=${bridge.path}`)
        expect(entry.args).toContain("--session=session-a")
        expect(entry.args.join(" ")).not.toContain(tokenOf(entry)!)
        expect(entry.args.some((arg) => arg.startsWith("--token="))).toBe(false)
      }
    } finally {
      await stop()
    }
  })

  test("a token that belongs to no session of this generation is refused too", async () => {
    const { bridge, heard, stop } = await started()
    try {
      const forged = open(bridge.path)
      await new Promise<void>((resolve) => forged.socket.on("connect", () => resolve()))
      // A hex digest of the right shape, issued by nobody.
      forged.socket.write(`${JSON.stringify({ kind: "hello", token: "0".repeat(64), session: "session-a" })}\n`)
      await forged.closed
      expect(heard).toEqual([])
      // A frame before `hello` has no session to bind to: it is dropped, never guessed.
      const early = open(bridge.path)
      await new Promise<void>((resolve) => early.socket.on("connect", () => resolve()))
      early.socket.write(`${JSON.stringify({ kind: "call", rpcId: "1", tool: "subagent", input: {} })}\n`)
      await Bun.sleep(50)
      expect(early.lines()).toEqual([])
      early.socket.destroy()
      await early.closed
    } finally {
      await stop()
    }
  })

  // Ticket 03 residual — STOLEN TOKEN, SAME UID. This test documents the exact residual
  // rather than claiming acceptance. It is skipped because the behavior it asserts
  // (refusal) is not yet implementable safely cross-platform; see the ticket and
  // docs/adr/0007-local-pipe-hardening.md for the full analysis.
  test.skip("RESIDUAL ticket-03: a same-uid thief who steals the token from the environment is refused", async () => {
    const { bridge, heard, stop } = await started()
    try {
      const entry = bridge.servers("session-a", [])[0]!
      const stolen = tokenOf(entry)!
      const thief = open(bridge.path)
      await new Promise<void>((resolve) => thief.socket.on("connect", () => resolve()))
      thief.socket.write(`${JSON.stringify({ kind: "hello", token: stolen, session: "session-a", pid: 99999 })}\n`)
      await Bun.sleep(50)
      expect(heard).toEqual([])
    } finally {
      await stop()
    }
  })
})
