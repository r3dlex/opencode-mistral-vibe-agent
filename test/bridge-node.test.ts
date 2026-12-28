// The private bridge under the production runtime: the rest of the suite spawns
// `bridge.mjs` through the harness's own bun (the test runtime); this test runs
// it under `node` — the binary the plugin locates on `PATH` for production — and
// walks the wire protocol end to end: handshake, tool list, a parked `tools/call`.

import { describe, expect, test } from "bun:test"

import { spawn } from "node:child_process"

import { randomUUID } from "node:crypto"

import { readFileSync } from "node:fs"

import { createServer, type Server, type Socket } from "node:net"

import { tmpdir } from "node:os"

import { join } from "node:path"

import { createInterface } from "node:readline"

import { locateNode } from "../src/runtime/locate.ts"

import { BRIDGE_SCRIPT, waitFor } from "./lib/harness.ts"

import { bridgeSocketPath, SOCKET_ID_LENGTH } from "./lib/run-roots.ts"

const node = locateNode({ env: process.env })
const run = node === undefined ? test.skip : test

/** The manifest the bridge must identify itself by. */
// SAFETY: `package.json` is this package's own manifest, read for its version string.
const manifest = JSON.parse(readFileSync(join(import.meta.dir, "..", "package.json"), "utf8")) as { version: string }

interface Reply {
  result?: Record<string, unknown> & { tools?: Array<{ name: string }> }
  error?: unknown
}

/** One spawned `bridge.mjs` plus the fake plugin side of its pipe. */
const spawnBridge = async (env: Record<string, string> = {}) => {
  // A unix socket path is capped by `sun_path` (104 bytes with its NUL on macOS), and this
  // one sits under the run root: `./lib/run-roots.ts` keeps both names short, and
  // `temp-root.test.ts` pins the bound.
  const socketPath =
    process.platform === "win32"
      ? `\\\\.\\pipe\\r3dlex-mistral-acp-bridge-test-${randomUUID()}`
      : bridgeSocketPath(tmpdir(), randomUUID().slice(0, SOCKET_ID_LENGTH))
  const frames: string[] = []
  let plugin: Socket | undefined
  const server: Server = createServer((socket: Socket) => {
    plugin = socket
    // One frame per line, as the plugin reads them; `readline` keeps the splitting out of
    // this test, which is about what crosses the pipe, not how a buffer is cut.
    const reader = createInterface({ input: socket })
    reader.on("line", (line) => {
      const frame = line.trim()
      if (frame.length > 0) frames.push(frame)
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(socketPath, resolve)
  })
  // The token arrives in the environment of the MCP server entry, never in argv, which
  // a process listing would show.
  const child = spawn(node!, [BRIDGE_SCRIPT, `--socket=${socketPath}`, "--session=session-1"], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, VIBE_AGENT_BRIDGE_TOKEN: "tok", ...env },
  })
  let stdout = ""
  child.stdout!.setEncoding("utf8")
  child.stdout!.on("data", (chunk) => {
    stdout += chunk
  })
  let stderr = ""
  child.stderr!.setEncoding("utf8")
  child.stderr!.on("data", (chunk) => {
    stderr += chunk
  })
  const reply = (id: number): Reply | undefined => {
    const line = stdout.split("\n").find((candidate) => candidate.includes(`"id":${id}`))
    return line === undefined ? undefined : (JSON.parse(line) as Reply)
  }
  const frame = (kind: string): Record<string, unknown> | undefined => {
    const line = frames.find((candidate) => candidate.includes(`"${kind}"`))
    return line === undefined ? undefined : (JSON.parse(line) as Record<string, unknown>)
  }
  const parkedCall = (rpcId: string): Record<string, unknown> | undefined => {
    const line = frames.find(
      (candidate) => candidate.includes('"call"') && candidate.includes(`"rpcId":"${rpcId}"`),
    )
    return line === undefined ? undefined : (JSON.parse(line) as Record<string, unknown>)
  }
  const send = (message: Record<string, unknown>) => {
    child.stdin!.write(JSON.stringify(message) + "\n")
  }
  const answer = (result: Record<string, unknown>) => {
    plugin!.write(JSON.stringify(result) + "\n")
  }
  const dispose = async () => {
    child.kill()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
  return { send, reply, frame, parkedCall, answer, dispose, log: () => ({ stdout, stderr }) }
}

type BridgeProc = Awaited<ReturnType<typeof spawnBridge>>

const TOOLS_FRAME = {
  kind: "tools",
  tools: [{ name: "subagent", description: "spawn", inputSchema: { type: "object" } }],
}

const handshake = async (bridge: BridgeProc) => {
  bridge.send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } },
  })
  await waitFor(() => (bridge.reply(1) !== undefined && bridge.frame("hello") !== undefined ? true : undefined))
  // The plugin answers with the session's tools as soon as it has the hello.
  bridge.answer(TOOLS_FRAME)
}

const parkSubagent = async (bridge: BridgeProc, id: number) => {
  bridge.send({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: { name: "subagent", arguments: { agent: "general", description: "d", prompt: "p" } },
  })
  await waitFor(() => (bridge.parkedCall(String(id)) !== undefined ? true : undefined))
}

describe("bridge.mjs under node", () => {
  run("completes the MCP handshake and parks a tools/call over the pipe", async () => {
    const bridge = await spawnBridge()
    try {
      await handshake(bridge)
      expect(bridge.frame("hello")).toMatchObject({ kind: "hello", token: "tok", session: "session-1" })
      expect(bridge.reply(1)?.result).toMatchObject({ serverInfo: { name: "opencode-host-bridge" } })

      bridge.send({ jsonrpc: "2.0", id: 2, method: "tools/list" })
      await waitFor(() => (bridge.reply(2) !== undefined ? true : undefined))

      const tools = ((bridge.reply(2)?.result as { tools?: Array<{ name?: string }> } | undefined)?.tools ?? []).map(
        (tool) => tool.name,
      )
      expect(tools).toEqual(["subagent"])

      await parkSubagent(bridge, 3)
      expect(bridge.parkedCall("3")).toMatchObject({ kind: "call", rpcId: "3", tool: "subagent" })
      // The call stays parked: without a result frame the bridge never answers it.
      expect(bridge.reply(3)).toBeUndefined()
    } finally {
      await bridge.dispose()
    }
  })

  run("a tools/list is answered from the spawn's precomputed list without a pipe frame", async () => {
    const tools = [{ name: "subagent", description: "spawn", inputSchema: { type: "object" } }]
    const bridge = await spawnBridge({ R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS: JSON.stringify(tools) })
    try {
      bridge.send({ jsonrpc: "2.0", id: 2, method: "tools/list" })
      const reply = await waitFor(() => bridge.reply(2), 1000)
      expect(reply?.error).toBeUndefined()
      expect(reply?.result?.tools).toEqual(tools)
    } finally {
      await bridge.dispose()
    }
  })

  run("a later pipe list cannot replace the spawn's fixed list", async () => {
    const spawned = [{ name: "subagent", description: "spawn", inputSchema: { type: "object" } }]
    const replacement = [{ name: "todowrite", description: "replace", inputSchema: { type: "object" } }]
    const bridge = await spawnBridge({ R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS: JSON.stringify(spawned) })
    try {
      await waitFor(() => (bridge.frame("hello") !== undefined ? true : undefined))
      bridge.answer({ kind: "tools", tools: replacement })
      bridge.answer({ kind: "tools", tools: "not a list" })
      await waitFor(() => (bridge.log().stderr.includes("ignoring an unreadable tool list frame") ? true : undefined), 1000)
      bridge.send({ jsonrpc: "2.0", id: 2, method: "tools/list" })
      const reply = await waitFor(() => bridge.reply(2), 1000)
      expect(reply?.error).toBeUndefined()
      expect(reply?.result?.tools).toEqual(spawned)
    } finally {
      await bridge.dispose()
    }
  })

  run("an unreadable spawn list falls back to the pipe without becoming empty", async () => {
    const bridge = await spawnBridge({ R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS: "not json" })
    try {
      bridge.send({ jsonrpc: "2.0", id: 2, method: "tools/list" })
      await waitFor(() => (bridge.frame("hello") !== undefined ? true : undefined))
      bridge.answer(TOOLS_FRAME)
      const reply = await waitFor(() => bridge.reply(2), 1000)
      expect(reply?.error).toBeUndefined()
      expect(reply?.result?.tools).toEqual(TOOLS_FRAME.tools)
      expect(bridge.log().stderr).toContain("R3DLEX_MISTRAL_ACP_BRIDGE_TOOLS")
    } finally {
      await bridge.dispose()
    }
  })

  run("an unreadable pipe list fails explicitly instead of becoming empty", async () => {
    const bridge = await spawnBridge()
    try {
      await waitFor(() => (bridge.frame("hello") !== undefined ? true : undefined))
      bridge.answer({ kind: "tools", tools: "not a list" })
      bridge.send({ jsonrpc: "2.0", id: 2, method: "tools/list" })
      const reply = await waitFor(() => bridge.reply(2), 1000)
      expect(reply?.result).toBeUndefined()
      expect(JSON.stringify(reply?.error)).toContain("could not be read")
      expect(bridge.log().stderr).toContain("could not be read")
    } finally {
      await bridge.dispose()
    }
  })

  run("a tools/list the plugin does not answer fails explicitly, never with an empty list", async () => {
    const bridge = await spawnBridge()
    try {
      // No handshake answer, no tools frame: the hold is the only clock.
      bridge.send({ jsonrpc: "2.0", id: 2, method: "tools/list" })
      await waitFor(() => (bridge.reply(2) !== undefined ? true : undefined), 5000)
      // The expired hold is a JSON-RPC error naming the wait, not `{ tools: [] }`: Vibe
      // never re-lists, so an empty answer would cost the session its tools unnoticed.
      const reply = bridge.reply(2)
      expect(reply?.result).toBeUndefined()
      expect(JSON.stringify(reply?.error)).toContain("tool list")
      expect(bridge.log().stderr).toContain("tool list")
    } finally {
      await bridge.dispose()
    }
  })

  run("a tools/call after the list failed is refused, not parked through to the plugin", async () => {
    const bridge = await spawnBridge()
    try {
      bridge.send({ jsonrpc: "2.0", id: 2, method: "tools/list" })
      await waitFor(() => (bridge.reply(2)?.error !== undefined ? true : undefined), 5000)
      // A call after that failure is refused as an isError result; no call frame reaches the plugin.
      bridge.send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "subagent", arguments: {} } })
      await waitFor(() => (bridge.reply(3) !== undefined ? true : undefined), 5000)
      expect(bridge.reply(3)?.result).toMatchObject({ isError: true })
      expect(bridge.parkedCall("3")).toBeUndefined()
    } finally {
      await bridge.dispose()
    }
  })

  run("reports the package's own version as its server identity", async () => {
    const bridge = await spawnBridge()
    try {
      await handshake(bridge)
      // SAFETY: `initialize` answers a `serverInfo` object the bridge writes itself.
      const info = bridge.reply(1)?.result as { serverInfo?: { name?: string; version?: string } } | undefined
      expect(info?.serverInfo?.version).toBe(manifest.version)
    } finally {
      await bridge.dispose()
    }
  })

  run("an ok:false result without isError still surfaces as an isError MCP result", async () => {
    const bridge = await spawnBridge()
    try {
      await handshake(bridge)
      await parkSubagent(bridge, 2)
      // A non-conforming producer: ok:false but no isError. The refusal must not
      // surface as a success-shaped MCP result.
      bridge.answer({ kind: "result", rpcId: "2", ok: false, content: [{ type: "text", text: "refused" }] })
      await waitFor(() => (bridge.reply(2) !== undefined ? true : undefined))
      expect(bridge.reply(2)?.result).toMatchObject({
        content: [{ type: "text", text: "refused" }],
        isError: true,
      })
    } finally {
      await bridge.dispose()
    }
  })

  run("a result that omits ok, or carries a non-boolean ok, is answered as a refusal", async () => {
    const bridge = await spawnBridge()
    try {
      await handshake(bridge)
      // A peer that forgets `ok` entirely: only an explicit `ok: true` is a success.
      await parkSubagent(bridge, 2)
      bridge.answer({ kind: "result", rpcId: "2", content: [{ type: "text", text: "no ok" }] })
      await waitFor(() => (bridge.reply(2) !== undefined ? true : undefined))
      expect(bridge.reply(2)?.result).toMatchObject({
        content: [{ type: "text", text: "no ok" }],
        isError: true,
      })

      // A peer that sends `ok` as a string: still a refusal, never a success.
      await parkSubagent(bridge, 3)
      bridge.answer({ kind: "result", rpcId: "3", ok: "false", content: [{ type: "text", text: "string ok" }] })
      await waitFor(() => (bridge.reply(3) !== undefined ? true : undefined))
      expect(bridge.reply(3)?.result).toMatchObject({
        content: [{ type: "text", text: "string ok" }],
        isError: true,
      })
    } finally {
      await bridge.dispose()
    }
  })

  run("ok:false with isError stays a refusal and ok:true stays a plain success", async () => {
    const bridge = await spawnBridge()
    try {
      await handshake(bridge)
      await parkSubagent(bridge, 2)
      bridge.answer({
        kind: "result",
        rpcId: "2",
        ok: false,
        isError: true,
        content: [{ type: "text", text: "denied" }],
      })
      await waitFor(() => (bridge.reply(2) !== undefined ? true : undefined))
      expect(bridge.reply(2)?.result).toMatchObject({
        content: [{ type: "text", text: "denied" }],
        isError: true,
      })

      await parkSubagent(bridge, 3)
      bridge.answer({ kind: "result", rpcId: "3", ok: true, content: [{ type: "text", text: "done" }] })
      await waitFor(() => (bridge.reply(3) !== undefined ? true : undefined))
      const success = bridge.reply(3)?.result
      expect(success).toMatchObject({ content: [{ type: "text", text: "done" }] })
      expect(success?.isError).toBeUndefined()
    } finally {
      await bridge.dispose()
    }
  })
})
