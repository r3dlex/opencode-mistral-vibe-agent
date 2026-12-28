// What the harness owes the file that uses it (CONTRIBUTING "Tests and the fake runtime").
//
// Every case drives a real contained child, and `running()` counts the process registry the
// whole run shares. A case that throws before its own `h.dispose()` — the failure mode of
// every assertion about a turn — used to leave its children there and fail every later
// `running()` assertion in the run, so one honest failure read as all of them. The net is the
// `afterEach` in `./lib/harness-net.ts` that `bunfig.toml` preloads, and these two cases are
// what say it is one: the first proves a case still sees its own children while it runs, the
// second proves the next case starts from none.

import { describe, expect, spyOn, test } from "bun:test"
import { running } from "../src/runtime/process.ts"
import {
  MemoryStorage,
  conversation,
  disposeAbandoned,
  driveTurn,
  harness,
  text,
  userPrompt,
  waitFor,
} from "./lib/harness.ts"

describe("the harness's cleanup net", () => {
  // What the file started with, so the pair states a delta and not an absolute: the run's
  // registry is shared, and only what these cases add is theirs to account for.
  let before = 0

  test("a case that never disposes still sees the child it started", async () => {
    before = running()
    const h = harness({ turns: [[{ text: "a" }]] })
    expect(text(await driveTurn(h.sessions, { prompt: userPrompt("one") }))).toBe("a")
    // Deliberately not disposed: the next case reads what `afterEach` did with it.
    expect(running()).toBe(before + 1)
  })

  test("the next case starts from no child at all", () => {
    expect(running()).toBe(before)
  })
})

describe("the net's bound", () => {
  test("a dispose that never finishes is bounded, and the run moves on", async () => {
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    let holding = false
    const storage = new MemoryStorage()
    storage.holdSet = () => {
      holding = true
      return held
    }
    const h = harness({ turns: [[{ text: "a" }]] }, { storage })
    const turn = h.settle({ prompt: userPrompt("one") })
    await waitFor(() => (holding ? true : undefined))
    const outcome = await Promise.race([
      disposeAbandoned(50).then(() => "returned"),
      new Promise<string>((resolve) => {
        setTimeout(() => resolve("hanging"), 5_000)
      }),
    ])
    release()
    await turn
    expect(outcome).toBe("returned")
    expect(running()).toBe(0)
  })
})

describe("waitFor's timeout", () => {
  test("a wait that times out points at the call that waited", async () => {
    const cause = await waitFor(() => undefined, 20).catch((error: Error) => error)
    if (!(cause instanceof Error)) throw new Error("waitFor did not throw")
    const frame = String(cause.stack).split("\n")[1] ?? ""
    expect(frame).toContain("harness.test.ts")
  })
})

describe("the fake's prompt answers", () => {
  test("a failed prompt is answered once, so no late response reaches the connection", async () => {
    const errors = spyOn(console, "error").mockImplementation(() => {})
    const h = harness({ turns: [[{ text: "a" }], [{ failPrompt: "it broke", failCode: -32000 }]] })
    await driveTurn(h.sessions, { prompt: userPrompt("one") })
    await h.settle({ prompt: conversation("one", "two") })
    await new Promise((resolve) => {
      setTimeout(resolve, 100)
    })
    const late = errors.mock.calls.filter((call) => String(call[0]).includes("unknown request"))
    errors.mockRestore()
    await h.dispose()
    expect(late).toHaveLength(0)
  })
})
