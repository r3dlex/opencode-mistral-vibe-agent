import { describe, expect, test } from "bun:test"
import { spawn } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { STORAGE_SESSION } from "../src/config.ts"
import { waitFor } from "./lib/harness.ts"
import type { PeerConfig } from "./lib/turn-peer.ts"

const PEER = join(import.meta.dir, "lib", "turn-peer.ts")

interface PeerLine {
  readonly event: string
  readonly index?: number
  readonly error?: string
}

interface StoredRow {
  readonly vibeSessionId?: string
  readonly seen?: { readonly count: number }
  readonly inflight?: unknown
}

function peer(config: PeerConfig) {
  const dir = mkdtempSync(join(tmpdir(), "vibe-peer-"))
  const configPath = join(dir, "config.json")
  writeFileSync(configPath, JSON.stringify(config), "utf8")
  const child = spawn(process.execPath, [PEER, configPath], { stdio: ["ignore", "pipe", "pipe"] })
  const lines: PeerLine[] = []
  const reader = createInterface({ input: child.stdout! })
  reader.on("line", (line) => {
    const trimmed = line.trim()
    if (trimmed.length === 0) return
    lines.push(JSON.parse(trimmed))
  })
  let stderr = ""
  child.stderr!.setEncoding("utf8")
  child.stderr!.on("data", (chunk) => {
    stderr += chunk
  })
  const exited = new Promise<number>((resolve) => child.on("exit", (code) => resolve(code ?? 1)))
  return { lines, exited, stderr: () => stderr, child }
}

const SCRIPT = { turns: [[{ text: "a" }], [{ text: "b" }], [{ text: "c" }]] }

describe("two processes on one storage domain", () => {
  test("a marker write that finds the row moved refuses across real processes", async () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-xproc-"))
    const storageDir = join(root, "store")
    const stateDir = join(root, "state")
    const gates = join(root, "gates")
    mkdirSync(gates, { recursive: true })
    mkdirSync(stateDir, { recursive: true })
    const gate = (name: string) => join(gates, name)

    const a = peer({
      script: SCRIPT,
      storageDir,
      stateDir,
      prompts: [["one"], ["one", "two"]],
      waitForFile: { 1: gate("a-turn2") },
    })
    try {
      await waitFor(() => (a.lines.some((line) => line.event === "turn" && line.index === 0) ? true : undefined), 20000)
      const b = peer({
        script: SCRIPT,
        storageDir,
        stateDir,
        prompts: [["one", "two"]],
        parkHistoryOn: gate("b-history")
      })
      try {
        await waitFor(() => (b.lines.some((line) => line.event === "parked") ? true : undefined), 20000)
        writeFileSync(gate("a-turn2"), "go", "utf8")
        await waitFor(() => (a.lines.some((line) => line.event === "turn" && line.index === 1) ? true : undefined), 20000)
        writeFileSync(gate("b-history"), "go", "utf8")
        await waitFor(() => (b.lines.some((line) => line.event === "turn") ? true : undefined), 20000)

        const bTurn = b.lines.find((line) => line.event === "turn")!;
        expect(bTurn.error).toContain("another process moved this session")
        expect(a.lines.filter((line) => line.event === "turn").map((line) => line.error)).toEqual([undefined, undefined])

        const row: StoredRow = JSON.parse(readFileSync(join(storageDir, encodeURIComponent(STORAGE_SESSION + "session-1") + ".json"), "utf8"))
        expect(row.vibeSessionId).toBe("sess-1")
        expect(row.seen?.count).toBe(2)
        expect(row.inflight).toBeUndefined()

        const lines = readFileSync(join(stateDir, "journal.jsonl"), "utf8")
          .split("\n")
          .filter((line) => line.trim().length > 0)
        const journal = lines.map((line): { text?: string } => JSON.parse(line))
        expect(journal.filter((entry) => entry.text?.includes("two"))).toHaveLength(1)
      } finally {
        b.child.kill()
      }
    } finally {
      a.child.kill()
    }
  })
})
