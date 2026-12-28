// Where the bridge's endpoint lives (ARCHITECTURE §4.6). A unix socket path is capped by
// `sun_path`: 104 bytes including its NUL on macOS, which is shorter than Linux's 108 and
// is what a path has to fit. macOS also puts `os.tmpdir()` under `/var/folders/…/T` (48
// bytes), so a deep temp directory plus a generated name can exceed the cap — and a
// runtime that silently truncates such a path leaves a bridge nothing can connect to.
//
//
// The rule is pure, so the arithmetic is pinned here rather than inferred from a listener
// that may or may not have bound: the generated name stays short, the platform's own temp
// directory is used whenever the result fits, and `/tmp` with a private directory is the
// fallback. The bytes are what counts, not the characters.

import { describe, expect, test } from "bun:test"
import { bridgeEndpoint, SOCKET_PATH_MAX } from "../src/acp/bridge.ts"

/** The longest temp directory this ever runs under: macOS's own, 48 characters. */
const MACOS_TEMP = `/var/folders/2b/${"x".repeat(30)}/T`
/** The shape of the generated name: 8 random bytes as hex. */
const NAME = "0123456789abcdef"

describe("the bridge endpoint", () => {
  test("on Windows it is a named pipe, which has no path limit", () => {
    expect(bridgeEndpoint("win32", "C:/tmp", NAME)).toEqual({
      path: `\\\\.\\pipe\\r3dlex-mistral-acp-bridge-${NAME}`,
    })
  })

  test("on macOS the socket always lives inside a private directory under the platform temp", () => {
    const endpoint = bridgeEndpoint("darwin", MACOS_TEMP, NAME)
    // Ticket 03: even when the bare socket path would fit, the socket goes inside a
    expect(endpoint.directory).toBe(`${MACOS_TEMP}/r3dlex-mistral-acp-${NAME}`)
    expect(endpoint.path).toBe(`${MACOS_TEMP}/r3dlex-mistral-acp-${NAME}/s.sock`)
    expect(Buffer.byteLength(endpoint.path)).toBeLessThanOrEqual(SOCKET_PATH_MAX)
  })

  test("a temp directory too deep for sun_path falls back to a private directory under /tmp", () => {
    const deep = `/${"x".repeat(90)}`
    const endpoint = bridgeEndpoint("linux", deep, NAME)
    expect(endpoint.path).toBe(`/tmp/r3dlex-mistral-acp-${NAME}/s.sock`)
    expect(endpoint.directory).toBe(`/tmp/r3dlex-mistral-acp-${NAME}`)
    expect(Buffer.byteLength(endpoint.path)).toBeLessThanOrEqual(SOCKET_PATH_MAX)
  })

  test("the cap is bytes, not characters: a non-ASCII temp directory counts its encoded length", () => {
    // 40 `é` are 80 bytes: the path fits by character count and not by the measure the
    // kernel uses.
    const accented = `/${"é".repeat(40)}`
    const endpoint = bridgeEndpoint("linux", accented, NAME)
    expect(endpoint.path).toBe(`/tmp/r3dlex-mistral-acp-${NAME}/s.sock`)
    expect(endpoint.directory).toBe(`/tmp/r3dlex-mistral-acp-${NAME}`)
  })

  test("a trailing slash on the temp directory does not double the separator", () => {
    const endpoint = bridgeEndpoint("linux", "/tmp/", NAME)
    expect(endpoint.directory).toBe(`/tmp/r3dlex-mistral-acp-${NAME}`)
    expect(endpoint.path).toBe(`/tmp/r3dlex-mistral-acp-${NAME}/s.sock`)
  })

  test("the private directory shape always matches the sweep pattern", () => {
    // The sweep in bridge.ts matches ENDPOINT_DIRECTORY = /^r3dlex-mistral-acp-[0-9a-f]{16}$/
    for (const platform of ["darwin", "linux"] as const) {
      const endpoint = bridgeEndpoint(platform, MACOS_TEMP, NAME)
      expect(endpoint.directory).toMatch(/r3dlex-mistral-acp-[0-9a-f]{16}$/)
      expect(endpoint.path).toBe(`${endpoint.directory}/s.sock`)
    }
  })
})
