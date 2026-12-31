import { readFileSync } from "node:fs"
import { describe, expect, test } from "bun:test"
import { requireIdentity, Refused } from "../src/acp/sessions.ts"

type IdKind = "string" | "absent" | "null" | "number" | "boolean" | "object" | "array"

type Vector = {
  name: string
  kind: IdKind
  value: string
  expected: string
}

const KINDS: IdKind[] = ["string", "absent", "null", "number", "boolean", "object", "array"]

const vectors: Vector[] = readFileSync(new URL("./fixtures/identity-vectors.tsv", import.meta.url), "utf8")
  .trimEnd()
  .split("\n")
  .map((line): Vector => {
    const fields = line.split("\t")
    const [name, kind, value, expected] = fields
    if (
      fields.length !== 4 ||
      name === undefined ||
      kind === undefined ||
      value === undefined ||
      expected === undefined ||
      !KINDS.includes(kind as IdKind)
    ) {
      throw new Error("invalid identity vector: " + line)
    }
    return { name, kind: kind as IdKind, value, expected }
  })

const identityOf = (vector: Vector): Record<string, unknown> => {
  switch (vector.kind) {
    case "string":
      return { id: vector.value === "-" ? "" : vector.value }
    case "absent":
      return {}
    case "null":
      return { id: null }
    case "number":
      return { id: 42 }
    case "boolean":
      return { id: true }
    case "object":
      return { id: { nested: true } }
    case "array":
      return { id: ["x"] }
  }
}

describe("shared identity vectors", () => {
  for (const vector of vectors) {
    test(vector.name, () => {
      let thrown: unknown
      try {
        requireIdentity(identityOf(vector))
      } catch (error) {
        thrown = error
      }
      if (vector.expected === "ok") {
        expect(thrown).toBeUndefined()
        return
      }
      expect(thrown).toBeInstanceOf(Refused)
      expect((thrown as Error).message).toBe(vector.expected)
    })
  }
})
