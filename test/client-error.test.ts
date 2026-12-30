// What a child's own error becomes at the boundary (ARCHITECTURE §5, §3.1).
//
// A `session/prompt` the runtime rejects carries a code, a message and sometimes a `data`
// bag. The code is read: `PRE_ADMISSION` and `refusedBeforeAdmission` decide from it whether
// a turn started, and that decides whether the in-flight marker is cleared. The message is
// shown, so it is sanitised. The `data` bag is read by nothing, and the ACP SDK notes it can
// carry MCP environment and header values — a credential with no reader is a credential that
// should not be copied into an Error the host keeps.

import { describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { running } from "../src/runtime/process.ts"
import { harness, userPrompt } from "./lib/harness.ts"

describe("an error a child raised", () => {
  test("its code survives, because admission reads it, and its data does not", async () => {
    const h = harness({
      turns: [
        [
          {
            failPrompt: "upstream refused the turn",
            failCode: -32000,
            failData: { apiKey: "sk-abc123def456", mcp: { Authorization: "bearer abcdef" } },
          },
        ],
      ],
    })
    try {
      const result = await h.settle({ prompt: userPrompt("go") })
      expect(result.error).toBeDefined()
      // SAFETY: `translate` builds the error this provider rejects a turn with, and this is
      // the shape it publishes: `code` when ACP gave one, and nothing else of its own.
      const error = result.error as Error & { code?: number; data?: unknown }
      // The code is a fact about where the failure happened and what may run next.
      expect(error.code).toBe(-32000)
      // Nothing reads the bag, and it can hold what the runtime put in an MCP environment.
      expect(error.data).toBeUndefined()
      expect(Object.keys(error)).toEqual(["code"])
    } finally {
      await h.dispose()
    }
  }, 30_000)

  test("a credential printed into the message is redacted, at any length", async () => {
    // A live 401 printed the key itself. The message is what reaches the user, so the shape
    // rule has to catch it even though nothing named it and it is short (§5).
    const h = harness({
      turns: [[{ failPrompt: "upstream 401: sk-abc123def456 rejected by the gateway", failCode: -32000 }]],
    })
    try {
      const result = await h.settle({ prompt: userPrompt("go") })
      const message = String(result.error)
      expect(message).toContain("[redacted]")
      expect(message).not.toContain("sk-abc123def456")
    } finally {
      await h.dispose()
    }
  }, 30_000)

  test.each([
    [
      "an expired OIDC token is not reported as signed out",
      "unauthorized: OIDC token expired",
      ["vibe-acp session/prompt failed"],
      ["not signed in", "vibe --setup"],
    ],
    [
      "an unrelated credential path is not a sign-in failure",
      "could not read /tmp/credential-helper/config",
      ["vibe-acp session/prompt failed"],
      ["not signed in", "vibe --setup"],
    ],
    [
      "an explicitly missing API key keeps the setup guidance",
      "missing api key",
      ["not signed in", "vibe --setup"],
      [],
    ],
  ])("%s", async (_name, failure, expected, rejected) => {
    const h = harness({
      turns: [[{ failPrompt: failure, failCode: -32000 }]],
    })
    try {
      const result = await h.settle({ prompt: userPrompt("go") })
      const message = String(result.error)
      for (const text of expected) expect(message).toContain(text)
      for (const text of rejected) expect(message).not.toContain(text)
    } finally {
      await h.dispose()
    }
  }, 30_000)

  test("auth-like text in stderr does not trigger the sign-in classifier", async () => {
    // The classifier reads the RPC error message, never the child's stderr: a runtime that
    const h = harness({
      turns: [[{ failPrompt: "upstream refused the turn", failCode: -32000, failStderr: "warning: missing api key in environment" }]],
    })
    try {
      const result = await h.settle({ prompt: userPrompt("go") })
      const message = String(result.error)
      expect(message).toContain("vibe-acp session/prompt failed")
      expect(message).not.toContain("not signed in")
      expect(message).not.toContain("vibe --setup")
    } finally {
      await h.dispose()
    }
  }, 30_000)
})

describe("a child that cannot start", () => {
  test("a stale cached binary path names the directory and the reason, with nothing left running", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vibe-stale-binary-"))
    const stale = join(dir, "deleted-vibe-acp")
    const escaped: unknown[] = []
    const listener = (error: Error) => escaped.push(error)
    process.on("uncaughtException", listener)
    const h = harness(
      { turns: [[{ text: "never delivered" }]] },
      {
        launcherBinary: stale,
        contain: () => ({ active: () => 0, terminate: () => {}, close: () => {} }),
      },
    )
    try {
      const result = await h.settle({ prompt: userPrompt("go") })
      expect(result.error).toBeDefined()
      const message = result.error instanceof Error ? result.error.message : String(result.error)
      expect(message).toContain("vibe-acp could not start")
      expect(message).toMatch(/ENOENT|Executable not found/)
      expect(escaped).toHaveLength(0)
      expect(running()).toBe(0)
    } finally {
      process.off("uncaughtException", listener)
      await h.dispose()
      rmSync(dir, { recursive: true, force: true })
    }
  }, 30_000)
})
