import { readFileSync } from "node:fs"
import { describe, expect, test } from "bun:test"
import { decideAllowance } from "../src/acp/sessions.ts"

type UsageKind = "number" | "null" | "absent"
type ResetKind = "string" | "empty" | "null" | "absent"

type Vector = {
  name: string
  usageKind: UsageKind
  usageValue: string
  resetKind: ResetKind
  resetValue: string
  payg: boolean
  expectedUsage: string
  expectedReset: string
  expectedPayg: boolean
}

const usageKinds: UsageKind[] = ["number", "null", "absent"]
const resetKinds: ResetKind[] = ["string", "empty", "null", "absent"]
const optionalBoolean = (value: string): boolean => {
  if (value !== "true" && value !== "false") throw new Error("invalid vector boolean: " + value)
  return value === "true"
}

const vectors: Vector[] = readFileSync(new URL("./fixtures/budget-vectors.tsv", import.meta.url), "utf8")
  .trimEnd()
  .split("\n")
  .map((line): Vector => {
    const fields = line.split("\t")
    const [name, usageKind, usageValue, resetKind, resetValue, payg, expectedUsage, expectedReset, expectedPayg] = fields
    if (
      fields.length !== 9 ||
      name === undefined ||
      usageKind === undefined ||
      usageValue === undefined ||
      resetKind === undefined ||
      resetValue === undefined ||
      payg === undefined ||
      expectedUsage === undefined ||
      expectedReset === undefined ||
      expectedPayg === undefined ||
      !usageKinds.includes(usageKind as UsageKind) ||
      !resetKinds.includes(resetKind as ResetKind)
    ) {
      throw new Error("invalid budget vector: " + line)
    }
    return {
      name,
      usageKind: usageKind as UsageKind,
      usageValue,
      resetKind: resetKind as ResetKind,
      resetValue,
      payg: optionalBoolean(payg),
      expectedUsage,
      expectedReset,
      expectedPayg: optionalBoolean(expectedPayg),
    }
  })

const accountFor = (vector: Vector): Record<string, unknown> => {
  const budget: Record<string, unknown> = { paygEnabled: vector.payg }
  if (vector.usageKind === "number") budget.usagePercentage = Number(vector.usageValue)
  if (vector.usageKind === "null") budget.usagePercentage = null
  if (vector.resetKind === "string") budget.resetAt = vector.resetValue
  if (vector.resetKind === "empty") budget.resetAt = ""
  if (vector.resetKind === "null") budget.resetAt = null
  return {
    status: "ready",
    plan: { kind: "chat", name: "PRO", title: "Pro" },
    apiKey: null,
    budget,
  }
}

const expectedFor = (vector: Vector): Record<string, unknown> => {
  const expected: Record<string, unknown> = {}
  if (vector.expectedUsage !== "-") expected.usage = Number(vector.expectedUsage)
  if (vector.expectedReset !== "-") expected.reset = vector.expectedReset
  expected.payg = vector.expectedPayg
  return expected
}

describe("shared budget vectors", () => {
  for (const vector of vectors) {
    test(vector.name, () => {
      expect(decideAllowance(accountFor(vector))).toEqual(expectedFor(vector))
    })
  }
})
