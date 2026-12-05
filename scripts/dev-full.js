import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const python = join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
if (!existsSync(python)) throw new Error('Set up the backend virtual environment first. See README.md.');
const seed = spawnSync(python, ['-m', 'backend.ramas', 'seed'], { cwd: root, stdio: 'inherit' });
if (seed.error || seed.status !== 0) throw new Error('Could not prepare the synthetic publication.', { cause: seed.error });

process.env.VITE_RAMAS_LIVE_API = '1';
const app = await createServer();
const api = spawn(python, ['-m', 'backend.ramas', 'serve', '--port', '8787'], {
  cwd: root, stdio: 'inherit', windowsHide: true
});
let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  api.kill();
  await app.close();
}
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
api.once('error', error => { console.error(error.message); void stop(1); });
api.once('exit', code => { if (!stopping) void stop(code || 1); });
try {
  await app.listen();
  app.printUrls();
} catch (error) {
  console.error(error.message);
  await stop(1);
}
