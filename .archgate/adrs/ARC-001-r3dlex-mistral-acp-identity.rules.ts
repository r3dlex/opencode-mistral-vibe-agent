/// <reference path="../rules.d.ts" />

export interface PackageManifest {
  readonly name?: string;
}

export interface IdentityContext {
  readonly readFile: (path: string) => Promise<string>;
  readonly readJSON: (path: "package.json") => Promise<PackageManifest | undefined>;
  readonly glob: (pattern: string) => Promise<string[]>;
  readonly report: Pick<RuleReport, "violation">;
}

const DECLARATIONS = [
  { file: "src/config.ts", pattern: /export const PLUGIN_ID\s*=\s*"opencode-r3dlex-mistral-acp";?/u, name: "PLUGIN_ID" },
  { file: "src/config.ts", pattern: /export const PROVIDER_ID\s*=\s*"r3dlex-mistral-acp";?/u, name: "PROVIDER_ID" },
  { file: "src/config.ts", pattern: /export const PROVIDER_NAME\s*=\s*"Mistral ACP";?/u, name: "PROVIDER_NAME" },
  { file: "src/config.ts", pattern: /export const PACKAGE_NAME\s*=\s*"opencode-r3dlex-mistral-acp";?/u, name: "PACKAGE_NAME" },
  { file: "src/settings.ts", pattern: /const SETTINGS_FILE\s*=\s*"r3dlex-mistral-acp\.json";?/u, name: "SETTINGS_FILE" },
  { file: "src/log.ts", pattern: /export const LOG_FILE\s*=\s*"opencode-r3dlex-mistral-acp\.log";?/u, name: "LOG_FILE" },
  { file: "src/log.ts", pattern: /export const LOG_BACKUP\s*=\s*"opencode-r3dlex-mistral-acp\.log\.1";?/u, name: "LOG_BACKUP" },
  { file: "src/skill.ts", pattern: /skills\/r3dlex-mistral-acp-host-tools\/SKILL\.md/u, name: "SKILL_URL" },
] as const;

const SOURCE_GLOBS = ["src/**/*.ts", "src/**/*.mjs", "src/**/*.js"] as const;
const FORBIDDEN = [
  { pattern: /export const PLUGIN_ID\s*=\s*"opencode-vibe-agent"/u, message: "PLUGIN_ID reuses the upstream plugin identity" },
  { pattern: /export const PROVIDER_ID\s*=\s*"vibe-agent"/u, message: "PROVIDER_ID reuses the upstream provider identity" },
  { pattern: /const SETTINGS_FILE\s*=\s*"vibe-agent\.json"/u, message: "SETTINGS_FILE shares upstream settings" },
  { pattern: /export const LOG_FILE\s*=\s*"opencode-vibe-agent\.log"/u, message: "LOG_FILE shares the upstream log" },
  { pattern: /Symbol\.for\(\s*["']opencode\.vibe-agent[.-]/u, message: "Plugin-owned global keys must use the r3dlex-mistral-acp namespace" },
  { pattern: /rpc\.opencode-vibe-agent\./u, message: "RPC channels must use the opencode-r3dlex-mistral-acp namespace" },
  { pattern: /x-opencode-vibe-agent-/u, message: "Plugin-owned headers must use the opencode-r3dlex-mistral-acp namespace" },
  { pattern: /vibe-agent-bridge-/u, message: "Bridge endpoint prefixes must use the r3dlex-mistral-acp namespace" },
  { pattern: /export const PLUGIN_ID\s*=\s*"opencode-mistral-acp"/u, message: "PLUGIN_ID uses the unqualified Mistral ACP identity" },
  { pattern: /export const PROVIDER_ID\s*=\s*"mistral-acp"/u, message: "PROVIDER_ID conflicts with existing unqualified Mistral ACP providers" },
  { pattern: /Symbol\.for\(\s*["']opencode\.mistral-acp[.-]/u, message: "Global keys must not use the unqualified Mistral ACP namespace" },
  { pattern: /rpc\.opencode-mistral-acp\./u, message: "RPC channels must not use the unqualified Mistral ACP namespace" },
  { pattern: /x-opencode-mistral-acp-/u, message: "Headers must not use the unqualified Mistral ACP namespace" },
] as const;

async function read(ctx: IdentityContext, file: string): Promise<string | undefined> {
  try {
    return await ctx.readFile(file);
  } catch {
    ctx.report.violation({ message: `Required identity file is unreadable: ${file}`, file, fix: "Restore the file or update ARC-001 through the spec flow" });
    return undefined;
  }
}

export async function checkIdentity(ctx: IdentityContext): Promise<void> {
  const manifest = await ctx.readJSON("package.json").catch(() => undefined);
  if (manifest?.name !== "opencode-r3dlex-mistral-acp") {
    ctx.report.violation({ message: "package.json name must be opencode-r3dlex-mistral-acp", file: "package.json", fix: "Rename the package without reusing the upstream name" });
  }

  for (const declaration of DECLARATIONS) {
    const text = await read(ctx, declaration.file);
    if (text !== undefined && !declaration.pattern.test(text)) {
      ctx.report.violation({
        message: `${declaration.name} does not declare the Mistral ACP identity`,
        file: declaration.file,
        fix: "Use the identifier recorded in docs/adr/0003-isolate-r3dlex-mistral-acp-identity.md",
      });
    }
  }

  const sources = new Set<string>();
  for (const pattern of SOURCE_GLOBS) {
    for (const file of await ctx.glob(pattern)) sources.add(file);
  }
  for (const file of sources) {
    const text = await read(ctx, file);
    if (text === undefined) continue;
    for (const forbidden of FORBIDDEN) {
      if (forbidden.pattern.test(text)) {
        ctx.report.violation({ message: forbidden.message, file, fix: "Move the plugin-owned name to the Mistral ACP namespace" });
      }
    }
  }

  if ((await ctx.glob("skills/r3dlex-mistral-acp-host-tools/SKILL.md")).length !== 1) {
    ctx.report.violation({ message: "The bundled skill must be skills/r3dlex-mistral-acp-host-tools/SKILL.md", file: "src/skill.ts", fix: "Rename the skill directory and SKILL_URL together" });
  }
  if ((await ctx.glob("skills/vibe-agent-host-tools/SKILL.md")).length > 0) {
    ctx.report.violation({ message: "The upstream skill ID is still registered by this package", file: "skills/vibe-agent-host-tools/SKILL.md", fix: "Remove the old skill path after migrating its references" });
  }
  if ((await ctx.glob("skills/mistral-acp-host-tools/SKILL.md")).length > 0) {
    ctx.report.violation({ message: "The unqualified Mistral ACP skill ID is still registered", file: "skills/mistral-acp-host-tools/SKILL.md", fix: "Use only the r3dlex-mistral-acp-host-tools skill path" });
  }
}

export default {
  rules: {
    "identity-isolation": {
      description: "Mistral ACP does not reuse upstream plugin, provider or mutable global identities",
      async check(ctx) {
        await checkIdentity(ctx);
      },
    },
  },
} satisfies RuleSet;
