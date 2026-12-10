import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const target = process.env.RAMAS_API_ORIGIN || 'http://127.0.0.1:8787';
const apiProxy = { '/api': { target }, '/exchange': { target } };

function filesUnder(directory, prefix = '') {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const name = prefix + entry.name;
    return entry.isDirectory() ? filesUnder(join(directory, entry.name), name + '/') : [name];
  });
}

// Relate's worker uses the published wasm-bindgen glue and its relative imports.
function localRuntime() {
  const source = join(root, 'node_modules/@relate/relate-wasm');
  const destination = join(root, 'public/relate');
  const files = ['relate.js', 'relate_bg.wasm', 'trap.js',
    ...filesUnder(join(source, 'snippets'), 'snippets/')];
  // After an upgrade the glue imports a new snippets folder: drop files the package no
  // longer ships, so an older runtime never reaches dist, the offline cache or the judge kit.
  if (existsSync(destination)) {
    const keep = new Set(files);
    if (filesUnder(destination).some(name => !keep.has(name))) rmSync(destination, { recursive: true, force: true });
  }
  mkdirSync(destination, { recursive: true });
  for (const file of files) {
    const from = join(source, file), to = join(destination, file);
    if (existsSync(to) && readFileSync(to).equals(readFileSync(from))) continue;
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
  }
}

function offlineShell() {
  let output;
  return {
    name: 'ramas-offline-shell',
    apply: 'build',
    configResolved(config) { output = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const files = filesUnder(output).filter(name => name !== 'sw.js').sort();
      const template = readFileSync(join(root, 'scripts/service-worker.template.js'), 'utf8');
      const hash = createHash('sha256').update(template);
      for (const name of files) hash.update(name).update(readFileSync(join(output, name)));
      const worker = template.replace('__REVISION__', hash.digest('hex').slice(0, 16))
        .replace('/* PRECACHE */ []', JSON.stringify(files));
      writeFileSync(join(output, 'sw.js'), worker);
    }
  };
}

localRuntime();
export default defineConfig({
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: apiProxy,
    watch: { ignored: ['**/public/relate/**', '**/.ramas-data/**', '**/.venv/**', '**/var/**', '**/test-results/**'] } },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy: apiProxy },
  worker: { format: 'es' },
  plugins: [offlineShell()]
});
