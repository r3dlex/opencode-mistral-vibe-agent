import { readFileSync } from "node:fs"
import { describe, expect, test } from "bun:test"
import { Option, Schema } from "effect"
import { decideAllowance } from "../src/acp/sessions.ts"

const VectorRow = Schema.Struct({
  name: Schema.String,
  usageKind: Schema.Literals(["number", "null", "absent"]),
  usageValue: Schema.String,
  resetKind: Schema.Literals(["string", "empty", "null", "absent"]),
  resetValue: Schema.String,
  payg: Schema.String,
  expectedUsage: Schema.String,
  expectedReset: Schema.String,
  expectedPayg: Schema.Literals(["true", "false", "-"]),
  expectedJsRefusal: Schema.String,
  expectedRustRefusal: Schema.String,
})

type Vector = typeof VectorRow.Type

type BudgetInput = {
  usagePercentage?: number | null
  resetAt?: string | null
  paygEnabled?: boolean | null | string
}

type ExpectedBalance = {
  usage?: number
  reset?: string
  payg: boolean
}

const literalBoolean = (value: string): boolean => {
  if (value !== "true" && value !== "false") throw new Error("invalid vector boolean: " + value)
  return value === "true"
}

const vectorFrom = (line: string): Vector => {
  const fields = line.split("\t")
  const [name, usageKind, usageValue, resetKind, resetValue, payg, expectedUsage, expectedReset, expectedPayg, expectedJsRefusal, expectedRustRefusal] = fields
  if (
    fields.length !== 11 ||
    name === undefined ||
    usageKind === undefined ||
    usageValue === undefined ||
    resetKind === undefined ||
    resetValue === undefined ||
    payg === undefined ||
    expectedUsage === undefined ||
    expectedReset === undefined ||
    expectedPayg === undefined ||
    expectedJsRefusal === undefined ||
    expectedRustRefusal === undefined
  ) {
    throw new Error("invalid budget vector: " + line)
  }
  const vector = Option.getOrUndefined(Schema.decodeUnknownOption(VectorRow)({
    name,
    usageKind,
    usageValue,
    resetKind,
    resetValue,
    payg,
    expectedUsage,
    expectedReset,
    expectedPayg,
    expectedJsRefusal,
    expectedRustRefusal,
  }))
  if (vector === undefined) throw new Error("invalid budget vector: " + line)
  return vector
}

const vectors: Vector[] = readFileSync(new URL("./fixtures/budget-vectors.tsv", import.meta.url), "utf8")
  .trimEnd()
  .split("\n")
  .map(vectorFrom)

const accountFor = (vector: Vector) => {
  const budget: BudgetInput = {}
  if (vector.usageKind === "number") budget.usagePercentage = Number(vector.usageValue)
  if (vector.usageKind === "null") budget.usagePercentage = null
  if (vector.resetKind === "string") budget.resetAt = vector.resetValue
  if (vector.resetKind === "empty") budget.resetAt = ""
  if (vector.resetKind === "null") budget.resetAt = null
  switch (vector.payg) {
    case "true":
    case "false":
      budget.paygEnabled = literalBoolean(vector.payg)
      break
    case "null":
      budget.paygEnabled = null
      break
    case "-":
      break
    default:
      budget.paygEnabled = vector.payg
  }
  return {
    status: "ready",
    plan: { kind: "chat", name: "PRO", title: "Pro" },
    apiKey: null,
    budget,
  }
}

const expectedFor = (vector: Vector): ExpectedBalance | null => {
  if (vector.expectedPayg === "-") return null
  const expected: ExpectedBalance = { payg: literalBoolean(vector.expectedPayg) }
  if (vector.expectedUsage !== "-") expected.usage = Number(vector.expectedUsage)
  if (vector.expectedReset !== "-") expected.reset = vector.expectedReset
  return expected
}

const refusalMessage = (vector: Vector): string | undefined => {
  try {
    decideAllowance(accountFor(vector))
  } catch (error) {
    return (error as Error).message
  }
  return undefined
}

describe("shared budget vectors", () => {
  for (const vector of vectors) {
    test(vector.name, () => {
      const expected = expectedFor(vector)
      if (expected === null) {
        expect(refusalMessage(vector)).toBe(vector.expectedJsRefusal)
        return
      }
      expect(decideAllowance(accountFor(vector))).toEqual(expected)
    })
  }
})
