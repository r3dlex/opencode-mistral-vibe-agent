// A real OpenCode and a real vibe-acp against a local model server with canned replies.
//
// No account, no allowance and no paid call: Vibe runs from a throwaway profile whose only
// provider is the server in this file. That server records every request, so a scenario asserts
// what Vibe sent to the model: a message undone in OpenCode has to be absent from it.
//
// The plugin runs from a copy that differs from the source in one place: `readIdentity` and
// `readAccount` are answered here, because a throwaway profile has no account for the check in
// ARCHITECTURE §5 to read. Sign-in, allowance, real answers, tool calls and background results
// are outside what a run shows.
//
//   node tools/acceptance/canned-live.mjs --vibe-acp <vibe-acp> --opencode <opencode> \
//     [--plugin-root <worktree>] [--only undo,two] [--out <dir>] [--port 4810] [--keep]
//
// Exits 1 when a check fails. The run directory is removed after a clean run; a failed run, or
// `--keep`, leaves it with the model requests, the plugin's log and the servers' output.

import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"
import { parseArgs } from "node:util"

const { values: args } = parseArgs({
  options: {
    "vibe-acp": { type: "string" },
    opencode: { type: "string" },
    "plugin-root": { type: "string", default: path.resolve(import.meta.dirname, "../..") },
    only: { type: "string" },
    out: { type: "string", default: path.join(os.tmpdir(), "vibe-canned-live") },
    port: { type: "string", default: "4810" },
    keep: { type: "boolean", default: false },
  },
})
for (const name of ["vibe-acp", "opencode"]) {
  if (args[name] === undefined || !fs.existsSync(args[name])) throw new Error(`--${name} must name an existing file`)
}

const MODEL = { providerID: "r3dlex-mistral-acp", id: "rig" }
const PASSWORD = "canned-live"
/** The provider's key, set only through `env` in `r3dlex-mistral-acp.json`: a request that carries it proves the setting. */
const PROVIDER_KEY = "from-r3dlex-mistral-acp-json"
const RESTART_NOTICE = /was restarted|re-sent/

const slash = (file) => file.replaceAll("\\", "/")
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const ok = (answer, what) => {
  if (answer.status >= 400) throw new Error(`${what}: ${answer.status} ${answer.text.slice(0, 300)}`)
  return answer
}
async function until(read, label, timeoutMs = 60_000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const value = await read()
    if (value) return value
    await sleep(250)
  }
  throw new Error(`timed out after ${timeoutMs} ms waiting for ${label}`)
}

// ------------------------------------------------------------------ the model server

const run = path.join(path.resolve(args.out), `run-${Date.now()}`)
fs.mkdirSync(run, { recursive: true })

/** Every chat request Vibe made, in order. */
const requests = []
/** The prompts whose answers wait until they are released, for a turn that has to be caught in flight. */
const held = new Map()

const modelServer = http.createServer((request, response) => {
  let received = ""
  request.on("data", (chunk) => (received += chunk))
  request.on("end", async () => {
    if (!request.url.includes("chat/completions")) {
      response.writeHead(404).end("{}")
      return
    }
    const body = JSON.parse(received)
    const index = requests.push({ authorization: request.headers.authorization, body }) - 1
    fs.appendFileSync(path.join(run, "model-requests.jsonl"), received + "\n")
    const asked = JSON.stringify(body.messages.at(-1))
    for (const [text, released] of held) if (asked.includes(text)) await released
    const content = `canned-reply-${index}`
    const answer = { id: `canned-${index}`, created: 1, model: body.model }
    const usage = { prompt_tokens: 1000, completion_tokens: 10, total_tokens: 1010 }
    if (!body.stream) {
      const choices = [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }]
      response.writeHead(200, { "content-type": "application/json" })
      response.end(JSON.stringify({ ...answer, object: "chat.completion", choices, usage }))
      return
    }
    response.writeHead(200, { "content-type": "text/event-stream" })
    const send = (chunk) =>
      response.write(`data: ${JSON.stringify({ ...answer, object: "chat.completion.chunk", ...chunk })}\n\n`)
    send({ choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason: null }] })
    send({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage })
    response.end("data: [DONE]\n\n")
  })
})
await new Promise((resolve) => modelServer.listen(0, "127.0.0.1", resolve))

// ------------------------------------------------------------------ the isolated install

const at = (...parts) => {
  const directory = path.join(run, ...parts)
  fs.mkdirSync(directory, { recursive: true })
  return directory
}
const plugin = at("plugin")
for (const part of ["src", "skills", "node_modules", "package.json"]) {
  fs.cpSync(path.join(args["plugin-root"], part), path.join(plugin, part), { recursive: true })
}
const clientFile = path.join(plugin, "src/acp/client.ts")
const account = {
  status: "ready",
  plan: { kind: "chat", name: "INDIVIDUAL", title: "Pro" },
  budget: { usagePercentage: 1, resetAt: "2099-01-01T00:00:00Z", paygEnabled: false },
}
let client = fs.readFileSync(clientFile, "utf8")
for (const [method, answer] of [["_identity/read", { id: "canned" }], ["_account/read", account]]) {
  const call = `return this.request("${method}", { sessionId })`
  if (client.split(call).length !== 2) throw new Error(`the account patch no longer fits: ${call}`)
  client = client.replace(call, `return ${JSON.stringify(answer)}`)
}
fs.writeFileSync(clientFile, client)

const vibeHome = at("vibe-home")
fs.writeFileSync(
  path.join(vibeHome, "config.toml"),
  `active_model = "rig"
enable_telemetry = false

[[providers]]
name = "rig"
api_base = "http://127.0.0.1:${modelServer.address().port}/v1"
api_key_env_var = "CANNED_LIVE_KEY"

[[models]]
name = "rig-model"
provider = "rig"
alias = "rig"
`,
)

const work = at("work")
const opencodeConfig = at("xdg", "config", "opencode")
const model = `${MODEL.providerID}/${MODEL.id}`
const agents = ["general", "title", "compaction", "summary", "build", "plan", "explore"]
fs.writeFileSync(
  path.join(opencodeConfig, "opencode.json"),
  JSON.stringify({
    model,
    plugins: [{ package: slash(plugin) }],
    agents: Object.fromEntries(agents.map((agent) => [agent, { model }])),
  }),
)
// File-only settings (docs/adr/0006-project-settings-trust.md): the plugin reads `binary`,
// `bridgeBinary` and `env` from r3dlex-mistral-acp.json in this directory alone, never from
// plugin options; the pre-rename vibe-agent.json name is not read.
fs.writeFileSync(
  path.join(opencodeConfig, "r3dlex-mistral-acp.json"),
  JSON.stringify({
    binary: slash(args["vibe-acp"]),
    bridgeBinary: slash(process.execPath),
    env: { CANNED_LIVE_KEY: PROVIDER_KEY },
  }),
)

// The operator's own keys and OpenCode/Vibe variables stay out of the run.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/(API_KEY|TOKEN|SECRET|PASSWORD)$/i.test(name) && !/^(OPENCODE|VIBE|MISTRAL)/i.test(name),
  ),
)
Object.assign(env, {
  HOME: at("home"),
  USERPROFILE: at("home"),
  XDG_CONFIG_HOME: at("xdg", "config"),
  XDG_DATA_HOME: at("xdg", "data"),
  XDG_CACHE_HOME: at("xdg", "cache"),
  XDG_STATE_HOME: at("xdg", "state"),
  TMP: at("tmp"),
  TEMP: at("tmp"),
  TMPDIR: at("tmp"),
  OPENCODE_DISABLE_PROJECT_CONFIG: "1",
  OPENCODE_PASSWORD: PASSWORD,
  VIBE_HOME: vibeHome,
  VIBE_AGENT_DEBUG: "1",
})

// ------------------------------------------------------------------ the OpenCode servers

const servers = []
function stop() {
  for (const server of servers.splice(0)) {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"])
    else server.kill("SIGTERM")
  }
  modelServer.close()
  modelServer.closeAllConnections()
}
process.on("exit", stop)

async function makeRemovable(root) {
  const stat = await fs.promises.lstat(root)
  if (stat.isSymbolicLink()) return
  if (stat.isDirectory()) {
    await fs.promises.chmod(root, stat.mode | 0o700)
    for (const entry of await fs.promises.readdir(root)) await makeRemovable(path.join(root, entry))
  } else if (process.platform === "win32") {
    await fs.promises.chmod(root, stat.mode | 0o600)
  }
}

/** One OpenCode server on the shared database, once it lists the plugin's model. */
async function start(index) {
  const port = Number(args.port) + index
  const server = spawn(args.opencode, ["serve", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: work,
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  })
  servers.push(server)
  const log = fs.createWriteStream(path.join(run, `opencode-${index}.log`))
  server.stdout.pipe(log, { end: false })
  server.stderr.pipe(log, { end: false })
  const authorization = `Basic ${Buffer.from(`opencode:${PASSWORD}`).toString("base64")}`
  const api = async (method, route, body) => {
    const response = await fetch(`http://127.0.0.1:${port}/api${route}`, {
      method,
      signal: AbortSignal.timeout(60_000),
      headers: { authorization, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    let data
    try {
      data = JSON.parse(text).data
    } catch {
      // A route that answers no JSON is read by its status.
    }
    return { status: response.status, text, data }
  }
  // Asking for the models is what makes OpenCode load the plugin for this directory.
  await until(
    async () => {
      if (server.exitCode !== null) throw new Error(`OpenCode ${index} exited with ${server.exitCode}`)
      const models = await api("GET", "/model").catch(() => undefined)
      return models?.data?.some((entry) => entry.providerID === MODEL.providerID)
    },
    `the model list of OpenCode ${index}`,
    120_000,
  )
  return api
}

// ------------------------------------------------------------------ what a scenario does

const messages = async (api, session) => ok(await api("GET", `/session/${session}/message`), "messages").data
const idle = (list) => list[0]?.type === "idle"

async function create(api, title) {
  const session = ok(await api("POST", "/session", { title }), "create").data.id
  ok(await api("POST", `/session/${session}/model`, { model: MODEL }), "model")
  return session
}
const send = async (api, session, text) => ok(await api("POST", `/session/${session}/prompt`, { text }), text)

/** Sends one prompt and waits for its turn; the messages after it, newest first, and its outcome. */
async function settle(api, session, text) {
  await send(api, session, text)
  const list = await until(async () => {
    const now = await messages(api, session)
    return idle(now) && now.find((message) => message.type === "user")?.text === text && now
  }, `the end of ${text}`)
  return { list, error: list[0].outcome === "failed" ? JSON.stringify(list[0].error) : undefined }
}
async function turn(api, session, text) {
  const { list, error } = await settle(api, session, text)
  if (error !== undefined) throw new Error(`${text} failed: ${error}`)
  return JSON.stringify(list)
}
async function turns(api, session, ...texts) {
  for (const text of texts) await turn(api, session, text)
}
async function undo(api, session, text) {
  const target = (await messages(api, session)).find((message) => message.type === "user" && message.text === text)
  ok(await api("POST", `/session/${session}/revert/stage`, { messageID: target.id, files: false }), `undo ${text}`)
}
/** Runs OpenCode's `/compact`; the summary it stored. */
async function compact(api, session) {
  const compactions = async () => (await messages(api, session)).filter((message) => message.type === "compaction")
  const before = (await compactions()).length
  ok(await api("POST", `/session/${session}/compact`, {}), "compact")
  const stored = await until(async () => {
    const now = await compactions()
    return now.length > before && now[0].status !== "running" && now[0]
  }, "the compaction")
  return stored.summary
}
/** Holds the answer to `text`, sends it, and returns once Vibe has asked the model; call the result to let it answer. */
async function sendHeld(api, session, text) {
  const { promise, resolve } = Promise.withResolvers()
  held.set(text, promise)
  await send(api, session, text)
  await until(() => contextOf(text) !== "", `the model request for ${text}`)
  return () => {
    held.delete(text)
    resolve()
  }
}
async function interrupt(api, session) {
  ok(await api("POST", `/session/${session}/interrupt?resume=false`), "interrupt")
  await until(async () => idle(await messages(api, session)), "the cancelled turn")
}

/** The last model request that carries `text`, as the string its messages serialise to. */
const contextOf = (text) =>
  requests.map((entry) => JSON.stringify(entry.body.messages)).findLast((context) => context.includes(text)) ?? ""
const deliveriesOf = (text) =>
  requests.filter((entry) => {
    const latest = entry.body.messages.findLast((message) => message.role === "user")
    return JSON.stringify(latest?.content ?? "").includes(text)
  }).length

const pluginLogFile = path.join(run, "xdg", "data", "opencode", "log", "opencode-r3dlex-mistral-acp.log")

const runtimeChildPid = (notBeforeMs) => {
  const active = path.join(vibeHome, "logs", "session", "active")
  const unified = path.join(vibeHome, "logs", "session", "unified")
  const bornThisScenario = (uuid) => {
    try {
      const stat = fs.statSync(path.join(unified, uuid))
      return (stat.birthtimeMs || stat.ctimeMs) >= notBeforeMs
    } catch {
      return false
    }
  }
  const fail = (reason) => ({ pid: undefined, reason })
  let names
  try {
    names = fs.readdirSync(active)
  } catch (error) {
    return fail(`lease directory unreadable: ${error.message}`)
  }
  const candidates = []
  for (const name of names) {
    if (!name.endsWith(".lock.json")) continue
    const uuid = name.slice(0, -".lock.json".length)
    const related = bornThisScenario(uuid)
    let lease
    try {
      lease = JSON.parse(fs.readFileSync(path.join(active, name), "utf8"))
    } catch {
      if (related) return fail(`malformed lease of a session opened in this scenario: ${name}`)
      continue
    }
    const pid = Number(lease?.process_id)
    const acquired = Date.parse(lease?.acquired_at)
    const sessionId = String(lease?.session_id ?? "")
    const claimed = related || bornThisScenario(sessionId)
    if (!Number.isInteger(pid) || pid <= 0 || !Number.isFinite(acquired) || sessionId !== uuid) {
      if (claimed) return fail(`malformed lease claiming a session opened in this scenario: ${name}`)
      continue
    }
    if (acquired < notBeforeMs) continue
    if (!bornThisScenario(sessionId)) return fail(`lease acquired in this scenario but owned by an earlier session: ${name}`)
    candidates.push({ pid, name })
  }
  if (candidates.length === 0) return fail("no lease acquired by a session opened in this scenario")
  if (candidates.length > 1) return fail(`ambiguous leases: ${candidates.map((candidate) => candidate.name).join(", ")}`)
  return { pid: candidates[0].pid, reason: candidates[0].name }
}

function kill(pid) {
  try {
    process.kill(pid, "SIGKILL")
    return true
  } catch {
    return false
  }
}

function notesOf(session, event) {
  let text = ""
  try {
    text = fs.readFileSync(pluginLogFile, "utf8")
  } catch {
    return []
  }
  return text.split("\n").filter((line) => line.includes(`[r3dlex-mistral-acp] ${event} `) && line.includes(session))
}

const renderedPrompt = (text) => `<user>\n${text}\n</user>`
const isTitleRequest = (entry) => String(entry.body.messages[0]?.content ?? "").includes("You name coding-agent sessions")
const promptRequests = () => requests.filter((entry) => !isTitleRequest(entry))
const promptContextOf = (text) => {
  const entry = promptRequests().findLast((candidate) => candidate.body.messages.some((message) => String(message.content ?? "").includes(renderedPrompt(text))))
  return entry ? entry.body.messages.map((message) => String(message.content ?? "")).join("\n") : ""
}
const promptDeliveriesOf = (text) =>
  promptRequests().filter((entry) => {
    const latest = entry.body.messages.findLast((message) => message.role === "user")
    const content = String(latest?.content ?? "")
    return content === renderedPrompt(text) || content.endsWith(`${renderedPrompt(text)}\n</opencode-transcript>`)
  }).length
function checkPromptContext(name, latest, expected) {
  const context = promptContextOf(latest)
  const got = Object.fromEntries(Object.keys(expected).map((text) => [text, context.split(renderedPrompt(text)).length - 1]))
  const same = Object.entries(expected).every(([text, count]) => got[text] === count)
  check(name, same, `got ${JSON.stringify(got)}, want ${JSON.stringify(expected)}`)
}
function checkPromptDeliveries(name, expected) {
  const got = Object.fromEntries(Object.keys(expected).map((text) => [text, promptDeliveriesOf(text)]))
  const same = Object.entries(expected).every(([text, want]) => got[text] === want)
  check(name, same, `got ${JSON.stringify(got)}, want ${JSON.stringify(expected)}`)
}

let failures = 0
function check(name, passed, evidence = "") {
  if (!passed) failures += 1
  console.log(passed ? `PASS ${name}` : `FAIL ${name}: ${String(evidence).slice(0, 600)}`)
}
/** Asserts how often each message is in the context `latest` was answered from. */
function checkContext(name, latest, expected) {
  const context = contextOf(latest)
  const got = Object.fromEntries(Object.keys(expected).map((text) => [text, context.split(text).length - 1]))
  const same = Object.entries(expected).every(([text, count]) => got[text] === count)
  check(name, same, `got ${JSON.stringify(got)}, want ${JSON.stringify(expected)}`)
}
function checkDeliveries(name, expected) {
  const got = Object.fromEntries(Object.keys(expected).map((text) => [text, deliveriesOf(text)]))
  const same = Object.entries(expected).every(([text, want]) =>
    Array.isArray(want) ? got[text] >= want[0] && got[text] <= want[1] : got[text] === want)
  check(name, same, `got ${JSON.stringify(got)}, want ${JSON.stringify(expected)}`)
}

// ------------------------------------------------------------------ the scenarios

/** `a` and `b` are two OpenCode processes on one database and one Vibe home. */
const SCENARIOS = {
  async undo(a) {
    const session = await create(a, "undo")
    await turns(a, session, "U-1", "U-2", "U-3")
    checkContext("three turns are in the context once each", "U-3", { "U-1": 1, "U-2": 1, "U-3": 1 })
    check("`env` in r3dlex-mistral-acp.json reaches Vibe", requests.every((entry) => entry.authorization === `Bearer ${PROVIDER_KEY}`))
    await undo(a, session, "U-2")
    await turn(a, session, "U-4")
    checkContext("undone turns leave the context", "U-4", { "U-1": 1, "U-2": 0, "U-3": 0, "U-4": 1 })
    await turn(a, session, "U-5")
    checkContext("and stay out of it", "U-5", { "U-1": 1, "U-2": 0, "U-3": 0, "U-4": 1, "U-5": 1 })
  },
  async "undo-twice"(a) {
    const session = await create(a, "undo-twice")
    await turns(a, session, "O-1", "O-2", "O-3", "O-4")
    await undo(a, session, "O-4")
    await undo(a, session, "O-2")
    await turn(a, session, "O-5")
    checkContext("two undos before one turn", "O-5", { "O-1": 1, "O-2": 0, "O-3": 0, "O-4": 0, "O-5": 1 })
    await undo(a, session, "O-5")
    await turn(a, session, "O-6")
    checkContext("an undo of the turn after them", "O-6", { "O-1": 1, "O-5": 0, "O-6": 1 })
  },
  async respawn(a) {
    const startedAt = Date.now()
    const session = await create(a, "respawn")
    await turn(a, session, "R-1")
    const lease = runtimeChildPid(startedAt)
    const child = lease.pid
    check("the session's runtime child is found from its Vibe lease", Number.isInteger(child), lease.reason)
    check("the runtime child is killed between turns", Number.isInteger(child) && kill(child), `${lease.reason} pid=${JSON.stringify(child ?? null)}`)
    const shown = await turn(a, session, "R-2")
    check("the turn after the respawn carries no restart notice", !RESTART_NOTICE.test(shown), shown)
    checkPromptContext("the reopened session keeps every prompt once", "R-2", { "R-1": 1, "R-2": 1 })
    checkPromptDeliveries("each prompt is delivered exactly once across the respawn", { "R-1": 1, "R-2": 1 })
    const loaded = notesOf(session, "session.loaded").length
    const created = notesOf(session, "session.created").length
    const restarted = notesOf(session, "session.restarted").length
    check("the session is reopened with session/load, never re-created or restarted", loaded >= 1 && created === 1 && restarted === 0, `loaded=${loaded} created=${created} restarted=${restarted}`)
    const advertised = notesOf(session, "tools.advertised").length
    check("the respawn re-declares the bridge and it says hello again", advertised >= 2, `tools.advertised=${advertised}`)
  },
  async "cancel-mid-turn"(a) {
    const cancelled = await create(a, "cancel-mid-turn-cancelled")
    const bystander = await create(a, "cancel-mid-turn-bystander")
    const releaseCancelled = await sendHeld(a, cancelled, "L-1")
    const releaseBystander = await sendHeld(a, bystander, "L-2")
    await interrupt(a, cancelled)
    releaseCancelled()
    releaseBystander()
    const bystanderDone = await until(async () => {
      const now = await messages(a, bystander)
      return idle(now) ? now : undefined
    }, "the bystander turn")
    const bystanderShown = JSON.stringify(bystanderDone)
    check("the cancel settles only its own session", bystanderDone[0].outcome !== "failed" && bystanderShown.includes("canned-reply-"), bystanderShown.slice(0, 400))
    const afterCancelled = await turn(a, cancelled, "L-3")
    const afterBystander = await turn(a, bystander, "L-4")
    check("neither follow-up carries a restart notice", !RESTART_NOTICE.test(afterCancelled) && !RESTART_NOTICE.test(afterBystander), `${afterCancelled.slice(0, 200)} ${afterBystander.slice(0, 200)}`)
    checkPromptContext("the cancelled session keeps its delivered prompt once", "L-3", { "L-1": 1, "L-3": 1 })
    checkPromptContext("the bystander keeps its own prompts once", "L-4", { "L-2": 1, "L-4": 1 })
    checkPromptDeliveries("every prompt is delivered exactly once, the cancelled one never resubmitted", { "L-1": 1, "L-2": 1, "L-3": 1, "L-4": 1 })
  },
  async compact(a) {
    const session = await create(a, "compact")
    await turns(a, session, "C-1", "C-2")
    const summary = await compact(a, session)
    check("OpenCode stores the summary Vibe's model wrote", /canned-reply-\d+/.test(summary), summary)
    const shown = await turn(a, session, "C-3")
    checkContext("the next turn runs from that summary", "C-3", { [summary.match(/canned-reply-\d+/)?.[0]]: 1, "C-3": 1 })
    check("without a restart notice", !RESTART_NOTICE.test(shown), shown)
  },
  async "undo-compact"(a) {
    const session = await create(a, "undo-compact")
    await turns(a, session, "K-1", "K-2")
    await undo(a, session, "K-2")
    const summary = await compact(a, session)
    check("an undone message is not in the summary", !summary.includes("K-2"), summary)
    await turn(a, session, "K-3")
    checkContext("nor in the next turn", "K-3", { "K-2": 0, "K-3": 1 })
  },
  async "undo-fork"(a) {
    const session = await create(a, "undo-fork")
    await turns(a, session, "F-1", "F-2")
    await undo(a, session, "F-2")
    const fork = ok(await a("POST", `/session/${session}/fork`, {}), "fork").data.id
    const shown = (await messages(a, fork)).filter((message) => message.type === "user").map((message) => message.text)
    await turn(a, fork, "F-3")
    const expected = Object.fromEntries(["F-1", "F-2"].map((text) => [text, shown.includes(text) ? 1 : 0]))
    checkContext("a fork's context is what OpenCode shows in it", "F-3", { ...expected, "F-3": 1 })
  },
  async cancel(a) {
    const answering = await create(a, "cancel-answering")
    const release = await sendHeld(a, answering, "X-1")
    await interrupt(a, answering)
    release()
    const afterAnswering = await turn(a, answering, "X-2")
    check("a turn after a cancelled answer has no restart notice", !RESTART_NOTICE.test(afterAnswering), afterAnswering)

    const unsent = await create(a, "cancel-unsent")
    await send(a, unsent, "Y-1")
    await interrupt(a, unsent)
    const afterUnsent = await turn(a, unsent, "Y-2")
    check("nor has one after a first prompt cancelled at once", !RESTART_NOTICE.test(afterUnsent), afterUnsent)
  },
  async two(a, b) {
    const session = await create(a, "two")
    await turn(a, session, "T-1")
    const before = requests.length
    const refused = await settle(b, session, "T-2")
    check("a second process refuses a session owned by a live process", refused.error?.includes("owned by another live process") ?? false, refused.error)
    check("the refused prompt reaches no model", requests.length === before, before + " -> " + requests.length)
    await turn(a, session, "T-3")
    checkContext("the owner continues with each prompt preserved once", "T-3", { "T-1": 1, "T-2": 1, "T-3": 1 })
    checkDeliveries("each prompt is eventually delivered exactly once", { "T-1": 1, "T-2": 1, "T-3": 1 })
  },
  async "two-mid-turn"(a, b) {
    const session = await create(a, "two-mid-turn")
    await turn(a, session, "M-1")
    const release = await sendHeld(a, session, "M-2")
    const other = settle(b, session, "M-3")
    await sleep(5_000)
    checkDeliveries("no prompt executes while the owner is held", { "M-3": 0 })
    release()
    const { error } = await other
    check("a mid-turn refusal names the owner when refused", error === undefined || error.includes("owned by another live process"), error)
    await until(async () => idle(await messages(a, session)), "the first process's held turn")
    await settle(b, session, "M-4")
    await turn(a, session, "M-5")
    checkContext("the owner preserves every prompt once without duplicate execution", "M-5", { "M-1": 1, "M-2": 1, "M-3": 1, "M-4": 1, "M-5": 1 })
    checkDeliveries("each prompt executes at most once after the handoff", { "M-1": 1, "M-2": 1, "M-3": [0, 1], "M-4": [0, 1], "M-5": 1 })
  },
  async "two-undo"(a, b) {
    const session = await create(a, "two-undo")
    await turns(a, session, "V-1", "V-2")
    await turn(b, session, "V-3")
    await undo(b, session, "V-2")
    await turn(a, session, "V-4")
    checkContext("an undo in one process reaches the other", "V-4", { "V-1": 1, "V-2": 0, "V-3": 0, "V-4": 1 })
  },
  async "two-compact"(a, b) {
    const session = await create(a, "two-compact")
    await turn(a, session, "W-1")
    await turn(b, session, "W-2")
    const summary = await compact(a, session)
    await turn(b, session, "W-3")
    // The start of the summary, escaped the way the recorded context is.
    const opening = JSON.stringify(summary.trim().slice(0, 60)).slice(1, -1)
    check("a compaction in one process reaches the other", contextOf("W-3").includes(opening), `${opening} not in ${contextOf("W-3")}`)
  },
}

// ------------------------------------------------------------------ the run

// Each once: a scenario finds its requests by its message texts, which a repeat would share.
const chosen = [...new Set(args.only?.split(",") ?? Object.keys(SCENARIOS))]
for (const name of chosen) if (!(name in SCENARIOS)) throw new Error(`no scenario "${name}": ${Object.keys(SCENARIOS)}`)
// One after the other: two runtimes that create one Vibe profile at the same moment collide.
const a = await start(0)
const b = await start(1)
// One at a time: sessions that open together write one Vibe profile, and on Windows a write can
// then fail with "cannot write config file", which says nothing about the scenario.
for (const name of chosen) {
  const started = Date.now()
  try {
    await SCENARIOS[name](a, b)
  } catch (error) {
    check(`${name} ran to its end`, false, error.message)
  }
  console.log(`--- ${name} done in ${Math.round((Date.now() - started) / 1000)} s`)
}
stop()
if (failures > 0 || args.keep) console.log(`the run is kept in ${run}`)
else {
  await makeRemovable(run)
  await fs.promises.rm(run, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
}
console.log(failures === 0 ? "every check passed" : `${failures} checks failed`)
process.exit(failures === 0 ? 0 : 1)
