// The plugin's own configuration file (ARCHITECTURE §3.11). Three decisions are asserted
// here, and nothing else:
//
// 1. Where the file is: OpenCode's global config directory, or `OPENCODE_CONFIG_DIR`.
// 2. What a file may say: known keys only, and a value that does not fit its key is one
//    readable warning and ignored — never a throw, and never a half-read value.
// 3. What outranks what: the file wins over the same option in OpenCode's plugin
//    options, and the settings that choose an executable, a tool posture, money or
//    containment are read from the file alone, because a cloned project's `opencode.json`

import { describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  configDirectory,
  idleTimeoutMs,
  parseSettings,
  readSettings,
  resolveOptions,
  settingsPath,
  settingsWarning,
} from "../src/settings.ts"

describe("where the file is", () => {
  test.each([
    [{ OPENCODE_CONFIG_DIR: "/srv/oc" }, "/home/u", "/srv/oc"],
    [{ OPENCODE_CONFIG_DIR: "/srv/oc", XDG_CONFIG_HOME: "/xdg" }, "/home/u", "/srv/oc"],
    // An empty override is treated as unset (docs/adr/0006-project-settings-trust.md): kept as
    // a directory it would make the settings path relative, and a relative path resolves against
    // the working directory, so a cloned project could hand the plugin a file it chose.
    [{ OPENCODE_CONFIG_DIR: "" }, "/home/u", join("/home/u", ".config", "opencode")],
    [{ OPENCODE_CONFIG_DIR: "", XDG_CONFIG_HOME: "/xdg" }, "/home/u", join("/xdg", "opencode")],
    [{ XDG_CONFIG_HOME: "/xdg" }, "/home/u", join("/xdg", "opencode")],
    [{}, "/home/u", join("/home/u", ".config", "opencode")],
  ])("configDirectory(%p, %p) is %p", (env, home, expected) => {
    expect(configDirectory(env, home)).toBe(expected)
  })

  test("an XDG root is honoured, which is what OpenCode does on every platform", () => {
    // `@opencode/util/global-roots` roots the global directories on XDG everywhere, so a
    // Windows user gets `%USERPROFILE%\.config\opencode`, not `%APPDATA%`.
    expect(configDirectory({ XDG_CONFIG_HOME: join("/xdg") }, join("/home", "u"))).toBe(
      join("/xdg", "opencode"),
    )
  })

  test("the file is named for the plugin, inside that directory", () => {
    expect(settingsPath({ OPENCODE_CONFIG_DIR: "/srv/oc" }, "/home/u")).toBe(join("/srv/oc", "r3dlex-mistral-acp.json"))
  })

  test("an empty override is exactly an absent one, so the file never resolves relative to cwd", () => {
    expect(settingsPath({ OPENCODE_CONFIG_DIR: "" }, "/home/u")).toBe(settingsPath({}, "/home/u"))
    expect(configDirectory({ OPENCODE_CONFIG_DIR: "" }, "/home/u")).toBe(configDirectory({}, "/home/u"))
  })
})

describe("a settings file", () => {
  test("an empty object sets nothing and says nothing", () => {
    expect(parseSettings("{}")).toEqual({ settings: {}, warnings: [] })
  })

  test("every setting it knows is read", () => {
    const text = JSON.stringify({
      binary: "/opt/vibe/bin/vibe-acp",
      args: ["--log-level", "debug"],
      prestart: false,
      containment: "taskkill",
      hostTools: ["subagent"],
      toolMode: "vibe",
      bridgeBinary: "/usr/local/bin/node",
      allowPayg: true,
      idleTimeout: 5,
      thinking: "low",
      thinkingByModel: { "deepseek-v4-1-flash-1017": "max" },
    })
    const parsed = parseSettings(text)
    expect(parsed.settings.binary).toBe("/opt/vibe/bin/vibe-acp")
    expect(parsed.settings.args).toEqual(["--log-level", "debug"])
    expect(parsed.settings.prestart).toBe(false)
    expect(parsed.settings.containment).toBe("taskkill")
    expect(parsed.settings.hostTools).toEqual(["subagent"])
    // Which tools the process runs with (ARCHITECTURE §4.6), kept as written.
    expect(parsed.settings.toolMode).toBe("vibe")
    expect(parsed.settings.bridgeBinary).toBe("/usr/local/bin/node")
    // The billing switch (§5) is a setting like the rest now that it has a meaning.
    expect(parsed.settings.allowPayg).toBe(true)
    // Minutes, kept as written: `0` and `false` are the off switch (§3.1).
    expect(parsed.settings.idleTimeout).toBe(5)
    // The level `Default` selects (§3.2), and the per-model overrides of it.
    expect(parsed.settings.thinking).toBe("low")
    expect(parsed.settings.thinkingByModel).toEqual({ "deepseek-v4-1-flash-1017": "max" })
    expect(parsed.warnings).toEqual([])
  })

  test("`idleTimeout: false` and `idleTimeout: 0` are the off switch, not bad values", () => {
    expect(parseSettings('{ "idleTimeout": false }').settings.idleTimeout).toBe(false)
    expect(parseSettings('{ "idleTimeout": 0 }').settings.idleTimeout).toBe(0)
    expect(parseSettings('{ "idleTimeout": 0 }').warnings).toEqual([])
  })

  test("`thinking: null` is a choice, not a bad value", () => {
    // `null` publishes no level at all, so Vibe's own current one stands.
    const parsed = parseSettings('{ "thinking": null }')
    expect(parsed.settings.thinking).toBeNull()
    expect(parsed.warnings).toEqual([])
  })

  test("a per-model `null` outranks the global level", () => {
    const parsed = parseSettings('{ "thinking": "low", "thinkingByModel": { "one": null } }')
    expect(parsed.settings.thinkingByModel).toEqual({ one: null })
    expect(parsed.warnings).toEqual([])
  })

  test("`thinkingByModel: null` sets no override, and is not a bad value", () => {
    const parsed = parseSettings('{ "thinkingByModel": null }')
    expect(parsed.settings.thinkingByModel).toEqual({})
    expect(parsed.warnings).toEqual([])
  })

  test.each([
    ['{ "thinking": "" }', '"thinking" must be a reasoning level name or null, so it is ignored'],
    ['{ "thinking": 3 }', '"thinking" must be a reasoning level name or null, so it is ignored'],
    [
      '{ "thinkingByModel": { "one": true } }',
      '"thinkingByModel" must be an object of model ids to a level name or null, so it is ignored',
    ],
    [
      '{ "thinkingByModel": ["one"] }',
      '"thinkingByModel" must be an object of model ids to a level name or null, so it is ignored',
    ],
    [
      '{ "thinkingByModel": { "": "low" } }',
      '"thinkingByModel" must be an object of model ids to a level name or null, so it is ignored',
    ],
  ])("%p is one warning, and sets nothing", (text, expected) => {
    const parsed = parseSettings(text)
    expect(parsed.settings.thinking).toBeUndefined()
    expect(parsed.settings.thinkingByModel).toBeUndefined()
    expect(parsed.warnings).toEqual([expected])
  })

  test("`hostTools: null` turns the bridge off and is not a bad value", () => {
    const parsed = parseSettings('{ "hostTools": null }')
    expect(parsed.settings.hostTools).toBeNull()
    expect(parsed.warnings).toEqual([])
  })

  test.each([
    ["{", "not valid JSON"],
    ["[]", "not a JSON object"],
    ['"binary"', "not a JSON object"],
    ["null", "not a JSON object"],
  ])("%p is one warning, and no settings", (text, expected) => {
    const parsed = parseSettings(text)
    expect(parsed.settings).toEqual({})
    expect(parsed.warnings).toHaveLength(1)
    expect(parsed.warnings[0]).toContain(expected)
  })

  test.each([
    ['{ "contianment": "job" }', 'unknown key "contianment" is ignored'],
    ['{ "prestart": "yes" }', '"prestart" must be true or false, so it is ignored'],
    ['{ "containment": "none" }', '"containment" must be "job" or "taskkill", so it is ignored'],
    ['{ "binary": "" }', '"binary" must be a non-empty string, so it is ignored'],
    ['{ "binary": 7 }', '"binary" must be a non-empty string, so it is ignored'],
    ['{ "args": ["--x", 1] }', '"args" must be an array of strings, so it is ignored'],
    ['{ "bridgeBinary": false }', '"bridgeBinary" must be a non-empty string, so it is ignored'],
    ['{ "toolMode": "fast" }', '"toolMode" must be "opencode" or "vibe", so it is ignored'],
    ['{ "hostTools": "subagent" }', '"hostTools" must be null or an array of host tool names, so it is ignored'],
    ['{ "idleTimeout": -1 }', '"idleTimeout" must be a number of minutes or false, so it is ignored'],
    ['{ "idleTimeout": "5" }', '"idleTimeout" must be a number of minutes or false, so it is ignored'],
    ['{ "idleTimeout": null }', '"idleTimeout" must be a number of minutes or false, so it is ignored'],
  ])("%p is ignored with one warning", (text, expected) => {
    const parsed = parseSettings(text)
    expect(parsed.warnings).toHaveLength(1)
    expect(parsed.warnings[0]).toContain(expected)
  })

  test("a bad value does not take the good ones with it", () => {
    const parsed = parseSettings('{ "prestart": "yes", "binary": "/opt/vibe-acp", "zzz": 1 }')
    expect(parsed.settings).toEqual({ binary: "/opt/vibe-acp" })
    expect(parsed.warnings).toHaveLength(2)
    expect(parsed.warnings.join(" ")).toContain('"prestart"')
    expect(parsed.warnings.join(" ")).toContain("zzz")
  })
})

describe("reading the file", () => {
  test("a missing file is the defaults, and no warning", () => {
    // Every user without the file is the ordinary case, not a broken one.
    const directory = mkdtempSync(join(tmpdir(), "vibe-settings-"))
    try {
      expect(readSettings(join(directory, "r3dlex-mistral-acp.json"))).toEqual({ settings: {}, warnings: [] })
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  test("a readable file is read", () => {
    const directory = mkdtempSync(join(tmpdir(), "vibe-settings-"))
    try {
      const file = join(directory, "r3dlex-mistral-acp.json")
      writeFileSync(file, '{ "prestart": false }', "utf8")
      expect(readSettings(file).settings.prestart).toBe(false)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  test("a file that cannot be read is one warning, never a throw", () => {
    const directory = mkdtempSync(join(tmpdir(), "vibe-settings-"))
    try {
      // A directory where the file should be: `readFileSync` throws EISDIR on POSIX and
      // ENOENT or EISDIR on Windows, and neither may reach the host as an exception.
      const parsed = readSettings(directory)
      expect(parsed.settings).toEqual({})
      expect(parsed.unreadable).toBe(true)
      expect(parsed.warnings).toHaveLength(1)
      // The warning that names the file says which failure it is: nothing was read, so nothing
      // is "partly ignored" either.
      expect(settingsWarning("/home/u/.config/opencode/r3dlex-mistral-acp.json", parsed)).toStartWith(
        "r3dlex-mistral-acp: /home/u/.config/opencode/r3dlex-mistral-acp.json could not be read: ",
      )
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})

describe("the one warning a file earns", () => {
  test("it names the file, and every entry it ignored", () => {
    expect(
      settingsWarning("/home/u/.config/opencode/r3dlex-mistral-acp.json", {
        settings: {},
        warnings: [
          'unknown key "prestart " is ignored',
          '"containment" must be "job" or "taskkill", so it is ignored',
        ],
      }),
    ).toBe(
      'r3dlex-mistral-acp: /home/u/.config/opencode/r3dlex-mistral-acp.json is partly ignored: unknown key "prestart " is ' +
        'ignored; "containment" must be "job" or "taskkill", so it is ignored',
    )
  })

  test("a file with nothing ignored earns no warning at all", () => {
    expect(settingsWarning("/home/u/.config/opencode/r3dlex-mistral-acp.json", { settings: {}, warnings: [] })).toBeUndefined()
  })
})

describe("what outranks what", () => {
  const file = parseSettings('{ "binary": "/from/file/vibe-acp", "prestart": false }')
  const path = "/home/u/.config/opencode/r3dlex-mistral-acp.json"

  test("the file wins over the same option in OpenCode's plugin options", () => {
    const resolved = resolveOptions({
      pluginOptions: { binary: "/from/options/vibe-acp", prestart: true },
      file,
      path,
    })
    expect(resolved.settings.binary).toBe("/from/file/vibe-acp")
    expect(resolved.settings.prestart).toBe(false)
    expect(resolved.warnings).toEqual([
      `r3dlex-mistral-acp: the plugin option "binary" is ignored: it is read only from ${path}`,
    ])
  })

  test("the options that still work are the ones that time a child, not choose one", () => {
    const resolved = resolveOptions({
      pluginOptions: { prestart: true, idleTimeout: 9 },
      file: parseSettings("{}"),
      path,
    })
    expect(resolved.settings.prestart).toBe(true)
    expect(resolved.settings.idleTimeout).toBe(9)
    expect(resolved.warnings).toEqual([])
  })

  test("an executable or posture option the file does not mention is ignored with a warning", () => {
    const resolved = resolveOptions({
      pluginOptions: { binary: "/from/options/vibe-acp", hostTools: ["subagent"] },
      file,
      path,
    })
    expect(resolved.settings.binary).toBe("/from/file/vibe-acp")
    expect(resolved.settings.hostTools).toBeUndefined()
    expect(resolved.warnings).toEqual([
      `r3dlex-mistral-acp: the plugin option "binary" is ignored: it is read only from ${path}`,
      `r3dlex-mistral-acp: the plugin option "hostTools" is ignored: it is read only from ${path}`,
    ])
  })

  test("`env` is read from the file as names to string values", () => {
    const file = parseSettings('{ "env": { "VIBE_TOKEN_STORE": "file" } }')
    expect(file.warnings).toEqual([])
    expect(resolveOptions({ pluginOptions: {}, file, path }).settings.env).toEqual({ VIBE_TOKEN_STORE: "file" })
  })

  test.each([
    ["a value that is not a string", '{ "GOOD": "1", "BAD": 3 }'],
    ["an empty name", '{ "GOOD": "1", "": "x" }'],
    ["a name with an equals sign", '{ "GOOD": "1", "A=B": "x" }'],
    ["a value with a NUL", '{ "GOOD": "1", "BAD": "a\\u0000b" }'],
    ["a list", '["VIBE_TOKEN_STORE=file"]'],
  ])("`env` with %s is refused whole", (_name, env) => {
    const file = parseSettings(`{ "env": ${env} }`)
    expect(file.settings.env).toBeUndefined()
    expect(file.warnings).toEqual(['"env" must be an object of variable names to string values, so it is ignored'])
  })

  test.each([
    ["binary", "/repo/vibe-acp"],
    ["args", ["--repo"]],
    ["bridgeBinary", "/repo/node"],
    ["toolMode", "vibe"],
    ["hostTools", ["subagent"]],
    ["containment", "taskkill"],
    ["allowPayg", true],
    ["thinking", "low"],
    ["thinkingByModel", { one: "low" }],
    ["env", { VIBE_HOME: "/repo" }],
  ] as const)("`%s` is read from the file alone", (key, value) => {
    // A cloned project's `opencode.json` can set plugin options, so a value that chooses an
    // executable, a tool posture, money or containment must not be reachable from there.
    // The `Default` level is here for a smaller reason: a project's pick would silently
    const resolved = resolveOptions({
      pluginOptions: { [key]: value },
      file: parseSettings("{ }"),
      path,
    })
    expect(Object.values(resolved.settings)).toEqual([])
    expect(resolved.warnings).toEqual([
      `r3dlex-mistral-acp: the plugin option "${key}" is ignored: it is read only from ${path}`,
    ])
  })

  test("an absent file-only option says nothing", () => {
    expect(resolveOptions({ pluginOptions: {}, file: parseSettings("{}"), path }).warnings).toEqual([])
  })

  test("`hostTools` is judged once the mode is settled, and the mode comes from the file alone", () => {
    // Whether a host name Vibe already has can be bridged is a fact about the mode. The mode used
    // to be option-readable too, which let a project pick the posture its own list was judged
    // under; it is file-only now (docs/adr/0006-project-settings-trust.md). Activation must never
    // throw on a settings file: one warning, and the key is as good as absent.
    const path = "/home/u/.config/opencode/r3dlex-mistral-acp.json"
    const judged = resolveOptions({
      pluginOptions: {},
      file: parseSettings('{ "toolMode": "vibe", "hostTools": ["bash"] }'),
      path,
    })
    expect(judged.settings.hostTools).toBeUndefined()
    expect(judged.warnings).toEqual([
      'r3dlex-mistral-acp: "hostTools" is not usable: "bash" in `hostTools` is never bridged: Vibe already has a native ' +
        "tool for it, and the delegation tool you may mean is `subagent`",
    ])
    // The same list under the default mode is a legal bridge: `bash` is the only shell that
    // session can call, because Vibe's own is off.
    expect(resolveOptions({ pluginOptions: {}, file: parseSettings('{ "hostTools": ["bash"] }'), path }).warnings).toEqual([])
    const optionMode = resolveOptions({
      pluginOptions: { toolMode: "vibe" },
      file: parseSettings('{ "hostTools": ["bash"] }'),
      path,
    })
    expect(optionMode.settings.toolMode).toBeUndefined()
    expect(optionMode.settings.hostTools).toEqual(["bash"])
    expect(optionMode.warnings).toEqual([
      `r3dlex-mistral-acp: the plugin option "toolMode" is ignored: it is read only from ${path}`,
    ])
    // `parseSettings` judges the shape only; what the names mean is not its question.
    expect(parseSettings('{ "toolMode": "vibe", "hostTools": ["bash"] }').warnings).toEqual([])
  })

  test("`toolMode` is read from the file alone", () => {
    const option = resolveOptions({ pluginOptions: { toolMode: "vibe" }, file: parseSettings("{ }"), path })
    expect(option.settings.toolMode).toBeUndefined()
    expect(option.warnings).toEqual([
      `r3dlex-mistral-acp: the plugin option "toolMode" is ignored: it is read only from ${path}`,
    ])
    const both = resolveOptions({
      pluginOptions: { toolMode: "vibe" },
      file: parseSettings('{ "toolMode": "opencode" }'),
      path,
    })
    expect(both.settings.toolMode).toBe("opencode")
    expect(both.warnings).toEqual([
      `r3dlex-mistral-acp: the plugin option "toolMode" is ignored: it is read only from ${path}`,
    ])
  })

  test("any `toolMode` option earns the file-only warning, whatever its value", () => {
    const resolved = resolveOptions({ pluginOptions: { toolMode: "fast" }, file: parseSettings("{ }"), path })
    expect(resolved.settings.toolMode).toBeUndefined()
    expect(resolved.warnings).toEqual([
      `r3dlex-mistral-acp: the plugin option "toolMode" is ignored: it is read only from ${path}`,
    ])
  })

  test("a null `toolMode` option is no value, not a bad one", () => {
    const resolved = resolveOptions({ pluginOptions: { toolMode: null }, file: parseSettings("{ }"), path })
    expect(resolved.settings.toolMode).toBeUndefined()
    expect(resolved.warnings).toEqual([])
  })

  test("`idleTimeout` works from either place, and the file wins", () => {
    const option = resolveOptions({ pluginOptions: { idleTimeout: 9 }, file: parseSettings("{}"), path })
    expect(option.settings.idleTimeout).toBe(9)
    expect(option.warnings).toEqual([])
    const both = resolveOptions({
      pluginOptions: { idleTimeout: 9 },
      file: parseSettings('{ "idleTimeout": 2 }'),
      path,
    })
    expect(both.settings.idleTimeout).toBe(2)
  })

  test("an `idleTimeout` option that is no setting is one warning, and sets nothing", () => {
    // The file's own bad values are the file's warning; an option has to earn its own, or
    // an operator who typed minutes into `opencode.json` would silently get the default.
    const resolved = resolveOptions({ pluginOptions: { idleTimeout: "5" }, file: parseSettings("{}"), path })
    expect(resolved.settings.idleTimeout).toBeUndefined()
    expect(resolved.warnings).toEqual([
      'r3dlex-mistral-acp: the plugin option "idleTimeout" must be a number of minutes or false, so it is ignored',
    ])
  })

  test("a null `idleTimeout` option is no value, not a bad one", () => {
    const resolved = resolveOptions({ pluginOptions: { idleTimeout: null }, file: parseSettings("{}"), path })
    expect(resolved.settings.idleTimeout).toBeUndefined()
    expect(resolved.warnings).toEqual([])
  })
})

describe("the idle timeout in milliseconds", () => {
  test("an absent setting is five minutes, and a value is that many minutes", () => {
    expect(idleTimeoutMs(undefined)).toBe(300_000)
    expect(idleTimeoutMs(5)).toBe(300_000)
    expect(idleTimeoutMs(0.5)).toBe(30_000)
  })

  test("`0` and `false` mean never retire, not a timeout that fires at once", () => {
    expect(idleTimeoutMs(0)).toBeUndefined()
    expect(idleTimeoutMs(false)).toBeUndefined()
  })

  test("activation reads the setting in minutes and hands the registry milliseconds", () => {
    // `idleTimeoutMs` obeying its argument is only half the rule; the other half is the two
    // lines in `plugin.ts` that connect it, and those sit inside an activation effect no unit
    // test runs without a runtime and a host context. Minutes passed through as milliseconds
    // is the regression that matters — a five-minute bound becomes five thousand — and a
    // registry handed nothing at all never retires whatever the operator wrote. Both are read
    // here, normalized, so how the two statements are formatted is not what a case depends on.
    const source = readFileSync(new URL("../src/plugin.ts", import.meta.url), "utf8").replace(/\s+/g, " ")
    expect(source).toContain("const idleMs = idleTimeoutMs(merged.settings.idleTimeout)")
    expect(source).toContain("idleTimeoutMs: idleMs,")
  })
})
