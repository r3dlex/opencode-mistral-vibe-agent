import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  AGENT_HEADER,
  KIND_HEADER,
  PACKAGE_NAME,
  PLUGIN_ID,
  PROVIDER_ID,
  PROVIDER_NAME,
  ROUTE_HEADER,
  SESSION_HEADER,
} from "../src/config.ts"
import { LOG_BACKUP, LOG_FILE } from "../src/log.ts"
import { COST_EVENT_TYPE, NOTICE_EVENT_TYPE, NOTICE_TITLE } from "../src/notices.ts"
import { settingsPath } from "../src/settings.ts"
import { LEGACY_SCRATCH, SCRATCH_PARENT } from "../src/temp.ts"
import { SKILL_URL } from "../src/skill.ts"
import { bridgeEndpoint } from "../src/acp/bridge.ts"

describe("the identities", () => {
  test("they are the Mistral ACP ones, never the upstream literals", () => {
    expect(PLUGIN_ID).toBe("opencode-r3dlex-mistral-acp")
    expect(PROVIDER_ID).toBe("r3dlex-mistral-acp")
    expect(PROVIDER_NAME).toBe("Mistral ACP")
    expect(PACKAGE_NAME).toBe("opencode-r3dlex-mistral-acp")
    expect(PLUGIN_ID).not.toBe("opencode-vibe-agent")
    expect(PROVIDER_ID).not.toBe("vibe-agent")
    expect(PROVIDER_NAME).not.toBe("Vibe Agent")
    expect(PACKAGE_NAME).not.toBe("opencode-vibe-agent")
  })
})

describe("the request and route headers", () => {
  test("they carry the opencode-r3dlex-mistral-acp namespace, and the session header stays core's", () => {
    expect(KIND_HEADER).toBe("x-opencode-r3dlex-mistral-acp-kind")
    expect(AGENT_HEADER).toBe("x-opencode-r3dlex-mistral-acp-agent")
    expect(ROUTE_HEADER).toBe("x-opencode-r3dlex-mistral-acp-generation")
    expect(KIND_HEADER).not.toBe("x-opencode-vibe-agent-kind")
    expect(AGENT_HEADER).not.toBe("x-opencode-vibe-agent-agent")
    expect(ROUTE_HEADER).not.toBe("x-opencode-vibe-agent-generation")
    expect(SESSION_HEADER).toBe("x-opencode-session-id")
  })
})

describe("the settings file and the log", () => {
  test("they are separate files, so neither plugin reads or rotates the other's", () => {
    expect(settingsPath({ OPENCODE_CONFIG_DIR: "/cfg" }, "/home/u")).toBe(join("/cfg", "r3dlex-mistral-acp.json"))
    expect(settingsPath({ OPENCODE_CONFIG_DIR: "/cfg" }, "/home/u")).not.toBe(join("/cfg", "vibe-agent.json"))
    expect(LOG_FILE).toBe("opencode-r3dlex-mistral-acp.log")
    expect(LOG_BACKUP).toBe("opencode-r3dlex-mistral-acp.log.1")
    expect(LOG_FILE).not.toBe("opencode-vibe-agent.log")
    expect(LOG_BACKUP).not.toBe("opencode-vibe-agent.log.1")
  })
})

describe("the RPC channels and the notice title", () => {
  test("they sit under this plugin's id, so one plugin's events are never the other's", () => {
    expect(NOTICE_EVENT_TYPE).toBe("rpc.opencode-r3dlex-mistral-acp.notice")
    expect(COST_EVENT_TYPE).toBe("rpc.opencode-r3dlex-mistral-acp.cost")
    expect(NOTICE_EVENT_TYPE).not.toBe("rpc.opencode-vibe-agent.notice")
    expect(COST_EVENT_TYPE).not.toBe("rpc.opencode-vibe-agent.cost")
    expect(NOTICE_TITLE).toBe("Mistral ACP")
    expect(NOTICE_TITLE).not.toBe("Vibe Agent")
  })
})

describe("the temp and discovery names", () => {
  test("the scratch parent, the fallback prefix and the bridge endpoints are this plugin's own", () => {
    expect(SCRATCH_PARENT).toBe("opencode-r3dlex-mistral-acp")
    expect(SCRATCH_PARENT).not.toBe("opencode-vibe-agent")
    expect(LEGACY_SCRATCH).toBe("r3dlex-mistral-acp-discovery-")
    expect(LEGACY_SCRATCH).not.toBe("vibe-agent-discovery-")
    const name = "0123456789abcdef"
    const endpoint = bridgeEndpoint("darwin", "/tmp", name)
    const socket = endpoint.path
    expect(endpoint.directory).toBe("/tmp/r3dlex-mistral-acp-" + name)
    expect(socket).toBe("/tmp/r3dlex-mistral-acp-" + name + "/s.sock")
    expect(socket).not.toBe("/tmp/vibe-agent-bridge-" + name + ".sock")
    const pipe = bridgeEndpoint("win32", "C:/tmp", name).path
    expect(pipe.endsWith("r3dlex-mistral-acp-bridge-" + name)).toBe(true)
    expect(pipe.includes("vibe-agent")).toBe(false)
  })
})

describe("the bundled skill", () => {
  test("it ships under the r3dlex-mistral-acp-host-tools id, not the upstream one", () => {
    expect(SKILL_URL.pathname.endsWith("skills/r3dlex-mistral-acp-host-tools/SKILL.md")).toBe(true)
    expect(SKILL_URL.pathname.endsWith("skills/vibe-agent-host-tools/SKILL.md")).toBe(false)
  })
})

describe("the process-wide symbol keys", () => {
  test("they are spelled exactly in this plugin's own namespace", () => {
    const processSource = readFileSync(join(import.meta.dir, "../src/runtime/process.ts"), "utf-8")
    const routerSource = readFileSync(join(import.meta.dir, "../src/runtime/router.ts"), "utf-8")
    expect(processSource).toContain('Symbol.for("opencode.r3dlex-mistral-acp.children")')
    expect(processSource).toContain('Symbol.for("opencode.r3dlex-mistral-acp.settled")')
    expect(routerSource).toContain('Symbol.for("opencode.r3dlex-mistral-acp.generations")')
    expect(processSource).not.toContain("opencode.vibe-agent")
    expect(routerSource).not.toContain("opencode.vibe-agent")
  })
})
