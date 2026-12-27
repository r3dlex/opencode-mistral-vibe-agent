/// <reference path="../rules.d.ts" />

export interface LocalPipeHardeningContext {
  readonly readFile: (path: string) => Promise<string>;
  readonly report: Pick<RuleReport, "violation">;
}

const BRIDGE_TS = "src/acp/bridge.ts";
const BRIDGE_MJS = "src/bridge.mjs";

async function read(ctx: LocalPipeHardeningContext, file: string): Promise<string | undefined> {
  try {
    return await ctx.readFile(file);
  } catch {
    ctx.report.violation({
      message: `Required bridge file is unreadable: ${file}`,
      file,
      fix: "Restore the file or update ARC-004 through the spec flow",
    });
    return undefined;
  }
}

export async function checkLocalPipeHardening(ctx: LocalPipeHardeningContext): Promise<void> {
  const bridgeTs = await read(ctx, BRIDGE_TS);
  if (bridgeTs !== undefined) {
    if (/return\s*\{\s*path:\s*nested\s*\}/u.test(bridgeTs)) {
      ctx.report.violation({
        message: "bridgeEndpoint can return a bare socket path without a private directory",
        file: BRIDGE_TS,
        fix: "Always return { path, directory } from bridgeEndpoint on non-Windows (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
    if (!/return\s*\{[^}]*directory[^}]*\}/u.test(bridgeTs)) {
      ctx.report.violation({
        message: "bridgeEndpoint does not return a private directory on non-Windows",
        file: BRIDGE_TS,
        fix: "Return { path, directory } from bridgeEndpoint for every non-Windows platform (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
    if (!/mkdirSync\([^,]+,\s*\{\s*mode:\s*0o700\s*\}\)/u.test(bridgeTs)) {
      ctx.report.violation({
        message: "The endpoint directory is not created with mode 0o700",
        file: BRIDGE_TS,
        fix: "Create the private directory with mkdirSync(directory, { mode: 0o700 }) (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
    if (!/chmodSync\([^,]+,\s*0o600\)/u.test(bridgeTs)) {
      ctx.report.violation({
        message: "The socket is not chmod 0600 after bind",
        file: BRIDGE_TS,
        fix: "Add chmodSync(this.path, 0o600) after server.listen on non-Windows (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
    if (!/export const MAX_FRAME_BYTES/u.test(bridgeTs)) {
      ctx.report.violation({
        message: "MAX_FRAME_BYTES is not exported from bridge.ts",
        file: BRIDGE_TS,
        fix: "Export MAX_FRAME_BYTES as the bounded NDJSON frame size (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
    if (!/buffer\.length\s*>\s*MAX_FRAME_BYTES/u.test(bridgeTs)) {
      ctx.report.violation({
        message: "The plugin-side NDJSON buffer has no MAX_FRAME_BYTES bound check",
        file: BRIDGE_TS,
        fix: "After draining complete lines, destroy the socket when buffer.length > MAX_FRAME_BYTES (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
  }
  const bridgeMjs = await read(ctx, BRIDGE_MJS);
  if (bridgeMjs !== undefined) {
    if (!/const MAX_FRAME_BYTES/u.test(bridgeMjs)) {
      ctx.report.violation({
        message: "MAX_FRAME_BYTES is not defined in bridge.mjs",
        file: BRIDGE_MJS,
        fix: "Define MAX_FRAME_BYTES matching the plugin-side bound (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
    const socketBound = /buffer\.length\s*>\s*MAX_FRAME_BYTES/u.test(bridgeMjs);
    const stdinBound = /stdinBuffer\.length\s*>\s*MAX_FRAME_BYTES/u.test(bridgeMjs);
    if (!socketBound) {
      ctx.report.violation({
        message: "The bridge-side plugin socket buffer has no MAX_FRAME_BYTES bound check",
        file: BRIDGE_MJS,
        fix: "After draining complete lines, destroy the socket when buffer.length > MAX_FRAME_BYTES (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
    if (!stdinBound) {
      ctx.report.violation({
        message: "The bridge-side stdin buffer has no MAX_FRAME_BYTES bound check",
        file: BRIDGE_MJS,
        fix: "After draining complete lines, exit when stdinBuffer.length > MAX_FRAME_BYTES (docs/adr/0007-local-pipe-hardening.md)",
      });
    }
  }
}


export default {
  rules: {
    "local-pipe-hardening": {
      description:
        "The bridge socket always lives in a private 0700 directory with mode 0600, and both sides bound their NDJSON buffers at MAX_FRAME_BYTES",
      async check(ctx) {
        await checkLocalPipeHardening(ctx);
      },
    },
  },
} satisfies RuleSet;
