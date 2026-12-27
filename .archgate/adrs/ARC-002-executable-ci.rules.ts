/// <reference path="../rules.d.ts" />

export interface CiContext {
  readonly glob: (pattern: string) => Promise<string[]>;
  readonly grep: (file: string, pattern: RegExp) => Promise<GrepMatch[]>;
  readonly readJSON: (path: "package.json") => Promise<PackageJson>;
  readonly report: Pick<RuleReport, "violation">;
}

const PIN = /^[0-9a-f]{40}$/u;
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u;

async function workflows(ctx: CiContext): Promise<string[]> {
  const files = new Set<string>();
  for (const pattern of [".github/workflows/*.yml", ".github/workflows/*.yaml"]) {
    for (const file of await ctx.glob(pattern)) files.add(file);
  }
  return [...files].sort();
}

function captured(line: string, pattern: RegExp): string | undefined {
  return pattern.exec(line)?.[1];
}

export async function checkCi(ctx: CiContext): Promise<void> {
  const manifest: PackageJson = await ctx.readJSON("package.json").catch(() => ({}));
  for (const file of await workflows(ctx)) {
    for (const match of await ctx.grep(file, /^\s*(?:-\s*)?uses:\s*\S+/u)) {
      const value = captured(match.content, /^\s*(?:-\s*)?uses:\s*([^\s#]+)/u);
      if (value === undefined || value.startsWith("./")) continue;
      const at = value.lastIndexOf("@");
      const revision = at < 0 ? "" : value.slice(at + 1);
      if (!PIN.test(revision)) {
        ctx.report.violation({
          message: "Remote action is not pinned to a full commit SHA: " + value,
          file,
          line: match.line,
          fix: "Resolve the upstream tag to its commit and record that SHA",
        });
      }
    }

    for (const match of await ctx.grep(file, /\bbun run\s+[A-Za-z0-9:_-]+/u)) {
      const script = captured(match.content, /\bbun run\s+([A-Za-z0-9:_-]+)/u);
      if (script !== undefined && manifest.scripts?.[script] === undefined) {
        ctx.report.violation({
          message: "Workflow references missing package script: " + script,
          file,
          line: match.line,
          fix: "Define the script in package.json or correct the workflow reference",
        });
      }
    }

    for (const match of await ctx.grep(file, /\bnpm install --global npm@\S+/u)) {
      const version = captured(match.content, /\bnpm install --global npm@([^\s]+)/u);
      if (version !== undefined && !EXACT_VERSION.test(version)) {
        ctx.report.violation({
          message: "Publish npm CLI must be an exact semantic version: " + version,
          file,
          line: match.line,
          fix: "Pin the reviewed npm CLI version, currently 11.15.0",
        });
      }
    }
  }
}

export default {
  rules: {
    "scripts-and-pins": {
      description: "Workflow scripts exist and remote actions and global npm tools are immutable",
      async check(ctx) {
        await checkCi(ctx);
      },
    },
  },
} satisfies RuleSet;
