import { readFileSync } from "node:fs"
import { describe, expect, test } from "bun:test"
import { Tail, sanitize } from "../src/redact.ts"

type Operation = "sanitize" | "tail"
type Vector = {
  name: string
  operation: Operation
  limit: number | null
  cap: number | null
  chunks: string[]
  expected: string
}

const optionalNumber = (value: string): number | null => {
  if (value === "-") return null
  const parsed = Number(value)
  if (!Number.isInteger(parsed)) throw new Error("invalid vector number: " + value)
  return parsed
}

const vectors: Vector[] = readFileSync(new URL("./fixtures/redaction-vectors.tsv", import.meta.url), "utf8")
  .trimEnd()
  .split("\n")
  .map((line): Vector => {
    const fields = line.split("\t")
    const [name, operation, limit, cap, chunks, expected] = fields
    if (
      fields.length !== 6 ||
      name === undefined ||
      operation === undefined ||
      limit === undefined ||
      cap === undefined ||
      chunks === undefined ||
      expected === undefined ||
      (operation !== "sanitize" && operation !== "tail")
    ) {
      throw new Error("invalid redaction vector: " + line)
    }
    return {
      name,
      operation,
      limit: optionalNumber(limit),
      cap: optionalNumber(cap),
      chunks: chunks === "-" ? [] : chunks.split(","),
      expected,
    }
  })

const decode = (hex: string): string => {
  if (hex === "-") return ""
  if (hex.length % 4 !== 0) throw new Error("invalid UTF-16 hex length")
  let text = ""
  for (let offset = 0; offset < hex.length; offset += 4) {
    const digits = hex.slice(offset, offset + 4)
    if (!/^[0-9a-fA-F]{4}$/u.test(digits)) throw new Error("invalid UTF-16 hex digit")
    text += String.fromCharCode(Number.parseInt(digits, 16))
  }
  return text
}

const encode = (text: string): string => {
  if (text.length === 0) return "-"
  let hex = ""
  for (let index = 0; index < text.length; index += 1) {
    hex += text.charCodeAt(index).toString(16).padStart(4, "0")
  }
  return hex
}

describe("shared redaction vectors", () => {
  for (const vector of vectors) {
    test(vector.name, () => {
      if (vector.operation === "sanitize") {
        if (vector.chunks.length !== 1) throw new Error("sanitize vector needs one chunk")
        const input = decode(vector.chunks[0] ?? "-")
        const actual = vector.limit === null ? sanitize(input) : sanitize(input, vector.limit)
        expect(encode(actual)).toBe(vector.expected)
        return
      }
      const tail = vector.limit === null ? new Tail() : new Tail(vector.limit)
      for (const chunk of vector.chunks) tail.push(decode(chunk))
      const read = () => (vector.cap === null ? tail.read() : tail.read(vector.cap))
      expect(encode(read())).toBe(vector.expected)
      expect(encode(read())).toBe(vector.expected)
    })
  }
})

describe("JavaScript facade compatibility", () => {
  test("coerces unknown values before redaction", () => {
    expect(sanitize(undefined)).toBe("undefined")
    expect(sanitize(null)).toBe("null")
    expect(sanitize(42)).toBe("42")
    expect(sanitize({ toString: () => "token=abc" })).toBe("token=[redacted]")
  })

  test("contains hostile coercion", () => {
    const hostile = {
      toString() {
        throw new Error("no")
      },
    }
    expect(sanitize(hostile)).toBe("unprintable value")
    const error = new Error("boom")
    Object.defineProperty(error, "message", {
      get() {
        throw new Error("no")
      },
    })
    expect(sanitize(error)).toBe("unprintable value")
  })

  test("keeps tail state across reads and pushes", () => {
    const tail = new Tail(5)
    tail.push("ab")
    expect(tail.read()).toBe("ab")
    tail.push("cdef")
    expect(tail.read()).toBe("bcdef")
    expect(tail.read(2)).toBe("bc…")
    tail.push("g")
    expect(tail.read()).toBe("cdefg")
  })
})
