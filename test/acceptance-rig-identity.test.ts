import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const rig = (name: string): string => readFileSync(join(root, "tools", "acceptance", name), "utf8")
const flat = (source: string): string => source.replaceAll("\\", "")

const SCANNED = [
  "canned-live.mjs",
  "live-0.3.0-scenario.mjs",
  "live-0.4.5-compaction.mjs",
  "live-drive.mjs",
  "live-session.mjs",
  "permissions.mjs",
  "run-acceptance.mjs",
  "README.md",
]

const RETIRED = [
  /\[vibe-agent\]/,
  /vibe-agent\//,
  /"vibe-agent"/,
  /vibe-agent-host-tools/,
  /vibe-agent-bridge-/,
  /vibe-agent-stderr-tap/,
  /from-vibe-agent-json/,
  /vibe-(?:usage|mcp|reload|log|refresh-models)/,
  /vibe-\*/,
]

const MARKER_RIGS = [
  "live-session.mjs",
  "live-drive.mjs",
  "run-acceptance.mjs",
  "live-0.3.0-scenario.mjs",
  "live-0.4.5-compaction.mjs",
]

const TAP_RIGS = ["live-session.mjs", "live-drive.mjs", "run-acceptance.mjs"]

describe("acceptance rig identity namespace", () => {
  test("no rig source carries a retired plugin-identity token", () => {
    const carries: string[] = []
    for (const name of SCANNED) {
      const source = flat(rig(name))
      for (const pattern of RETIRED) {
        if (pattern.test(source)) carries.push(name + ": " + pattern)
      }
    }
    expect(carries).toEqual([])
  })

  test("rigs consume the final identity namespace", () => {
    const missing: string[] = []
    const need = (name: string, token: string, flatten = false) => {
      const source = flatten ? flat(rig(name)) : rig(name)
      if (!source.includes(token)) missing.push(name + ": " + token)
    }
    need("canned-live.mjs", 'providerID: "r3dlex-mistral-acp"')
    need("canned-live.mjs", '"from-r3dlex-mistral-acp-json"')
    for (const name of ["live-session.mjs", "live-drive.mjs"]) {
      need(name, '"r3dlex-mistral-acp/deepseek-v4-1-flash-1017"')
    }
    for (const name of MARKER_RIGS) {
      need(name, "[r3dlex-mistral-acp]", true)
    }
    for (const name of TAP_RIGS) {
      need(name, '"r3dlex-mistral-acp-stderr-tap"')
    }
    need("run-acceptance.mjs", "r3dlex-mistral-acp-bridge-")
    need("run-acceptance.mjs", "`r3dlex-mistral-acp/${realProfileModel}`")
    need("live-0.3.0-scenario.mjs", '"r3dlex-mistral-acp-host-tools"')
    need("live-0.3.0-scenario.mjs", "Vibe's commands are the user's `/r3dlex-mistral-acp-*` commands.")
    need("live-0.3.0-scenario.mjs", '"r3dlex-mistral-acp-usage"')
    need("live-0.3.0-scenario.mjs", '"r3dlex-mistral-acp/deepseek-v4-1-flash-1017#low"')
    need("README.md", "--model r3dlex-mistral-acp/<explicit catalog id>")
    expect(missing).toEqual([])
  })

  test("keeps Vibe-owned, runtime and historical names unchanged", () => {
    const kept: string[] = []
    const keep = (name: string, token: string) => {
      if (!rig(name).includes(token)) kept.push(name + ": " + token)
    }
    keep("canned-live.mjs", "VIBE_AGENT_DEBUG")
    keep("canned-live.mjs", "vibe-acp")
    keep("canned-live.mjs", "vibe-agent.json")
    keep("live-session.mjs", "VIBE_AGENT_STDERR_LOG")
    keep("live-session.mjs", "--vibe-home")
    keep("live-0.3.0-scenario.mjs", "mcp_opencode_host")
    keep("live-0.3.0-scenario.mjs", "i-vibe-child")
    keep("live-0.3.0-scenario.mjs", "deepseek-v4-1-flash-1017")
    keep("run-acceptance.mjs", "mcp_opencode_host.subagent")
    keep("run-acceptance.mjs", "vibe-acp.exe")
    keep("README.md", "vibe-agent.json")
    keep("README.md", "--vibe-acp")
    expect(kept).toEqual([])
  })
})
