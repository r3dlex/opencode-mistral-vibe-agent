import { readFileSync } from "node:fs"
import { describe, expect, test } from "bun:test"
import { decideAllowance, Refused } from "../src/acp/sessions.ts"

type PlanFixture = {
  kind?: string | number | null
  name?: string
  title?: string | number | null
}

type ApiKeyFixture = {
  scope?: string | number | null
}

type EmptyPaygObject = {
  readonly unused?: never
}

type BudgetFixture = {
  usagePercentage?: number | string | null
  resetAt?: string | number | null
  paygEnabled?: boolean | number | string | EmptyPaygObject | readonly never[] | null
}

type AccountFixture = {
  status?: string | number | boolean | null
  plan?: PlanFixture | string | readonly never[] | null
  apiKey?: ApiKeyFixture | string | readonly never[] | null
  budget?: BudgetFixture | boolean | string | readonly never[] | null
}

type AdmittedBalance = {
  usage?: number
  reset?: string
  payg: boolean
}

type ExpectedDecision =
  | { readonly kind: "admitted"; readonly balance: AdmittedBalance }
  | { readonly kind: "refused"; readonly message: string }

type AllowanceCase = {
  readonly name: string
  readonly account: AccountFixture
  readonly expected: ExpectedDecision
}

const applyStatus = (target: AccountFixture, spec: string): void => {
  if (spec === "absent") return
  if (spec === "null") {
    target.status = null
    return
  }
  if (spec.startsWith("str:")) {
    target.status = spec.slice("str:".length)
    return
  }
  if (spec.startsWith("num:")) {
    target.status = Number(spec.slice("num:".length))
    return
  }
  if (spec === "bool:true") {
    target.status = true
    return
  }
  throw new Error(`unsupported status token: ${spec}`)
}

const applyPlan = (target: AccountFixture, spec: string): void => {
  if (spec === "absent") return
  if (spec === "null") {
    target.plan = null
    return
  }
  if (spec === "array") {
    target.plan = []
    return
  }
  if (spec.startsWith("str:")) {
    target.plan = spec.slice("str:".length)
    return
  }
  if (spec === "obj-no-kind") {
    target.plan = { title: "Pro" }
    return
  }
  if (spec === "obj-null-kind-team") {
    target.plan = { kind: null, title: "Team" }
    return
  }
  if (spec === "obj-num-kind") {
    target.plan = { kind: 1, title: "Pro" }
    return
  }
  if (spec.startsWith("kind:")) {
    target.plan = { kind: spec.slice("kind:".length), title: "Pro" }
    return
  }
  if (spec.startsWith("chat:")) {
    const titleSpec = spec.slice("chat:".length)
    const plan: PlanFixture = { kind: "chat", name: "PLAN" }
    if (titleSpec === "null") {
      plan.title = null
    } else if (titleSpec === "num") {
      plan.title = 1
    } else if (titleSpec !== "-") {
      plan.title = titleSpec
    }
    target.plan = plan
    return
  }
  throw new Error(`unsupported plan token: ${spec}`)
}

const applyApiKey = (target: AccountFixture, spec: string): void => {
  if (spec === "absent") return
  if (spec === "null") {
    target.apiKey = null
    return
  }
  if (spec === "array") {
    target.apiKey = []
    return
  }
  if (spec.startsWith("str:")) {
    target.apiKey = spec.slice("str:".length)
    return
  }
  if (spec === "obj-no-scope") {
    target.apiKey = {}
    return
  }
  if (spec === "obj-null-scope") {
    target.apiKey = { scope: null }
    return
  }
  if (spec === "obj-num-scope") {
    target.apiKey = { scope: 7 }
    return
  }
  if (spec.startsWith("scope:")) {
    target.apiKey = { scope: spec.slice("scope:".length) }
    return
  }
  throw new Error(`unsupported apiKey token: ${spec}`)
}

const buildReadableBudget = (payload: string): BudgetFixture => {
  const parts = payload.split("|")
  const [usageSpec, resetSpec, paygSpec] = parts
  if (parts.length !== 3 || usageSpec === undefined || resetSpec === undefined || paygSpec === undefined) {
    throw new Error(`invalid ok budget payload: ${payload}`)
  }
  const budget: BudgetFixture = {
    paygEnabled: paygSpec === "true",
  }
  if (paygSpec !== "true" && paygSpec !== "false") {
    throw new Error(`invalid ok budget payg: ${paygSpec}`)
  }
  if (usageSpec === "null") {
    budget.usagePercentage = null
  } else if (usageSpec !== "-") {
    budget.usagePercentage = Number(usageSpec)
  }
  if (resetSpec === "null") {
    budget.resetAt = null
  } else if (resetSpec === "empty") {
    budget.resetAt = ""
  } else if (resetSpec !== "-") {
    budget.resetAt = resetSpec
  }
  return budget
}

const applyBudget = (target: AccountFixture, spec: string): void => {
  if (spec === "absent") return
  if (spec === "null") {
    target.budget = null
    return
  }
  if (spec === "bool:false") {
    target.budget = false
    return
  }
  if (spec === "bool:true") {
    target.budget = true
    return
  }
  if (spec.startsWith("str:")) {
    target.budget = spec.slice("str:".length)
    return
  }
  if (spec === "array") {
    target.budget = []
    return
  }
  if (spec === "bad-usage") {
    target.budget = { usagePercentage: "12.5", paygEnabled: false }
    return
  }
  if (spec === "bad-reset") {
    target.budget = { resetAt: 20261201, paygEnabled: true }
    return
  }
  if (spec === "payg-absent") {
    target.budget = { usagePercentage: 12.5 }
    return
  }
  if (spec === "payg-null") {
    target.budget = { usagePercentage: 12.5, paygEnabled: null }
    return
  }
  if (spec.startsWith("payg-str:")) {
    target.budget = { usagePercentage: 12.5, paygEnabled: spec.slice("payg-str:".length) }
    return
  }
  if (spec.startsWith("payg-num:")) {
    target.budget = { usagePercentage: 12.5, paygEnabled: Number(spec.slice("payg-num:".length)) }
    return
  }
  if (spec === "payg-obj") {
    target.budget = { usagePercentage: 12.5, paygEnabled: {} }
    return
  }
  if (spec === "payg-arr") {
    target.budget = { usagePercentage: 12.5, paygEnabled: [] }
    return
  }
  if (spec.startsWith("ok:")) {
    target.budget = buildReadableBudget(spec.slice("ok:".length))
    return
  }
  throw new Error(`unsupported budget token: ${spec}`)
}

const parseExpected = (spec: string): ExpectedDecision => {
  if (spec.startsWith("refused:")) {
    return { kind: "refused", message: spec.slice("refused:".length) }
  }
  if (spec.startsWith("balance:")) {
    const parts = spec.slice("balance:".length).split("|")
    const [usageSpec, resetSpec, paygSpec] = parts
    if (parts.length !== 3 || usageSpec === undefined || resetSpec === undefined || paygSpec === undefined) {
      throw new Error(`invalid expected balance: ${spec}`)
    }
    if (paygSpec !== "true" && paygSpec !== "false") {
      throw new Error(`invalid expected payg: ${paygSpec}`)
    }
    const balance: AdmittedBalance = { payg: paygSpec === "true" }
    if (usageSpec !== "-") balance.usage = Number(usageSpec)
    if (resetSpec !== "-") balance.reset = resetSpec
    return { kind: "admitted", balance }
  }
  throw new Error(`unsupported expected token: ${spec}`)
}

const parseCase = (line: string): AllowanceCase => {
  const columns = line.split("\t")
  const [name, statusSpec, planSpec, apiKeySpec, budgetSpec, expectedSpec] = columns
  if (
    columns.length !== 6 ||
    name === undefined ||
    statusSpec === undefined ||
    planSpec === undefined ||
    apiKeySpec === undefined ||
    budgetSpec === undefined ||
    expectedSpec === undefined
  ) {
    throw new Error(`invalid allowance case line: ${line}`)
  }
  const account: AccountFixture = {}
  applyStatus(account, statusSpec)
  applyPlan(account, planSpec)
  applyApiKey(account, apiKeySpec)
  applyBudget(account, budgetSpec)
  return {
    name,
    account,
    expected: parseExpected(expectedSpec),
  }
}

const cases: readonly AllowanceCase[] = readFileSync(
  new URL("./fixtures/allowance-vectors.tsv", import.meta.url),
  "utf8",
)
  .trimEnd()
  .split("\n")
  .map(parseCase)

describe("shared allowance gate cases", () => {
  for (const item of cases) {
    test(item.name, () => {
      if (item.expected.kind === "admitted") {
        expect(decideAllowance(item.account)).toEqual(item.expected.balance)
        return
      }
      let caught: Error | undefined
      try {
        decideAllowance(item.account)
      } catch (error) {
        if (!(error instanceof Refused)) throw error
        caught = error
      }
      expect(caught?.message).toBe(item.expected.message)
    })
  }
})
