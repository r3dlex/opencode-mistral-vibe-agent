/// <reference path="../rules.d.ts" />

export interface SettingsTrustContext {
  readonly readFile: (path: string) => Promise<string>;
  readonly report: Pick<RuleReport, "violation">;
}

const SETTINGS_FILE = "src/settings.ts";
const TUI_FILE = "src/tui.ts";

const FILE_ONLY_KEYS = [
  "binary",
  "args",
  "bridgeBinary",
  "toolMode",
  "hostTools",
  "containment",
  "allowPayg",
  "thinking",
  "thinkingByModel",
  "env",
] as const;

const EXECUTABLE_AND_POSTURE_KEYS = ["binary", "args", "bridgeBinary", "toolMode", "hostTools"] as const;

async function read(ctx: SettingsTrustContext, file: string): Promise<string | undefined> {
  try {
    return await ctx.readFile(file);
  } catch {
    ctx.report.violation({
      message: `Required settings file is unreadable: ${file}`,
      file,
      fix: "Restore the file or update ARC-003 through the spec flow",
    });
    return undefined;
  }
}

export async function checkSettingsTrust(ctx: SettingsTrustContext): Promise<void> {
  const settings = await read(ctx, SETTINGS_FILE);
  if (settings !== undefined) {
    const declared = /const FILE_ONLY = \[([^\]]*)\]/u.exec(settings)?.[1] ?? "";
    for (const key of FILE_ONLY_KEYS) {
      if (!declared.includes(`"${key}"`)) {
        ctx.report.violation({
          message: `FILE_ONLY does not name "${key}", so a project option could set it`,
          file: SETTINGS_FILE,
          fix: "Add the key to FILE_ONLY in src/settings.ts (docs/adr/0006-project-settings-trust.md)",
        });
      }
    }
    for (const key of EXECUTABLE_AND_POSTURE_KEYS) {
      const copy = new RegExp(`draft\\.${key}\\s*=\\s*options\\.`, "u");
      if (copy.test(settings)) {
        ctx.report.violation({
          message: `resolveOptions still copies the plugin option "${key}" into the settings`,
          file: SETTINGS_FILE,
          fix: "Read the key from the settings file alone (docs/adr/0006-project-settings-trust.md)",
        });
      }
    }
    if (!/override\s*!==\s*undefined\s*&&\s*override\.length\s*>\s*0/u.test(settings)) {
      ctx.report.violation({
        message: "configDirectory does not treat an empty OPENCODE_CONFIG_DIR as unset",
        file: SETTINGS_FILE,
        fix: "Require a non-empty override so the settings path never resolves relative to cwd (docs/adr/0006-project-settings-trust.md)",
      });
    }
  }
  const tui = await read(ctx, TUI_FILE);
  if (tui !== undefined) {
    for (const key of EXECUTABLE_AND_POSTURE_KEYS) {
      const direct = new RegExp(`options\\.${key}\\b`, "u");
      if (direct.test(tui)) {
        ctx.report.violation({
          message: `the TUI entrypoint reads options.${key} directly, bypassing the file-only rule`,
          file: TUI_FILE,
          fix: "Read the key through resolveOptions and the settings file (docs/adr/0006-project-settings-trust.md)",
        });
      }
    }
  }
}

export default {
  rules: {
    "settings-trust": {
      description:
        "Project-sourced plugin options never select executables or tool posture, and an empty config override never resolves settings relative to cwd",
      async check(ctx) {
        await checkSettingsTrust(ctx);
      },
    },
  },
} satisfies RuleSet;
