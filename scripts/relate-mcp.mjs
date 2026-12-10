#!/usr/bin/env node
// Starts Relate's own MCP server, unchanged, on one of the packaged stores:
//   node scripts/relate-mcp.mjs family          (Rosa's family with stored answers)
//   node scripts/relate-mcp.mjs public-health   (the sealed weekly release)
// It only finds the Relate CLI: RAMAS_RELATE_CLI, then the project's .venv, then PATH.
// The store is loaded into memory, so the server is read-only and nothing is locked.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
export const STORES = {family:'stores/family-demo.rl', 'public-health':'backend/stores/2026-W46_febrile'};

export function relateCli() {
  const bundled = join(root, '.venv', process.platform === 'win32' ? 'Scripts/relate.exe' : 'bin/relate');
  return process.env.RAMAS_RELATE_CLI || (existsSync(bundled) ? bundled : 'relate');
}

export function serveArgs(name) {
  if (!STORES[name]) throw new Error('Choose a store: ' + Object.keys(STORES).join(', '));
  return ['serve', '--database', ':memory:', '--load', join(root, STORES[name]), '--mcp', 'stdio', '--query-timeout-secs', '10'];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const child = spawn(relateCli(), serveArgs(process.argv[2] ?? 'family'), {stdio:'inherit', env:{...process.env, DO_NOT_TRACK:'1'}});
  child.on('error', error => {
    process.stderr.write('Relate CLI not found (' + error.message + '). Install Relate 1.6 (https://relatedb.ai) or set RAMAS_RELATE_CLI to its path.\n');
    process.exit(1);
  });
  child.on('exit', code => process.exit(code ?? 0));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
}
