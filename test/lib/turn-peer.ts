import { existsSync, readFileSync } from "node:fs"
import { conversation, harness, type HarnessOptions } from "./harness.ts"
import { FileStorage } from "./file-store.ts"

export interface PeerConfig {
  readonly script: unknown
  readonly storageDir: string
  readonly stateDir: string
  readonly prompts: ReadonlyArray<ReadonlyArray<string>>
  readonly waitForFile?: Readonly<Record<number, string>>
  readonly parkHistoryOn?: string
}

const config: PeerConfig = JSON.parse(readFileSync(process.argv[2] ?? "", "utf8"))

const waitForFile = async (path: string): Promise<void> => {
  while (!existsSync(path)) await new Promise((resolve) => setTimeout(resolve, 20))
}

const history = config.parkHistoryOn === undefined ? undefined : async () => {
  console.log(JSON.stringify({ event: "parked" }))
  await waitForFile(config.parkHistoryOn ?? "")
  return []
}

const base: HarnessOptions = { storage: new FileStorage(config.storageDir), state: config.stateDir }
const h = harness(config.script, history === undefined ? base : { ...base, history })

for (const [index, texts] of config.prompts.entries()) {
  const gate = config.waitForFile?.[index]
  if (gate !== undefined) await waitForFile(gate)
  const result = await h.settle({ prompt: conversation(...texts) })
  console.log(
    JSON.stringify({ event: "turn", index, error: result.error === undefined ? undefined : String(result.error) }),
  )
}
await h.dispose()
