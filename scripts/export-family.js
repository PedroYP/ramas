import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import initRelate, { RelateDb } from '@relate/relate-wasm';
import { DEMO_STATEMENTS } from '../src/family/seed.js';
import { KINSHIP_PATHS, OWN_RISK_FACTORS, SIGNAL_EVIDENCE, query } from '../src/family/queries.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundled = join(root, '.venv', process.platform === 'win32' ? 'Scripts/relate.exe' : 'bin/relate');
const cli = process.env.RAMAS_RELATE_CLI || (existsSync(bundled) ? bundled : 'relate');
const storeDir = join(root, 'stores');
const destination = join(storeDir, 'family-demo.rl');
const inspect = process.argv.includes('--inspect');
const candidate = inspect ? destination : join(storeDir, 'family-' + randomUUID() + '.rl');

function nativeQuery(args, statement) {
  const run = spawnSync(cli, ['query', '--database', candidate, '--json', ...args], {
    input: statement.trim() + ';\n', encoding: 'utf8', env: { ...process.env, DO_NOT_TRACK: '1' }
  });
  if (run.error) throw new Error('Install the Relate CLI 1.6.0 or set RAMAS_RELATE_CLI.', { cause: run.error });
  if (run.status !== 0) throw new Error(run.stderr || run.stdout || 'Relate CLI failed');
  return JSON.parse(run.stdout).data;
}

function sortedPaths(rows) {
  return rows.map(({ id, up, down }) => JSON.stringify([id, up, down])).sort();
}

function sortedRows(rows) {
  return rows.map(row => JSON.stringify(Object.keys(row).sort().map(key => [key, row[key]]))).sort();
}

mkdirSync(storeDir, { recursive: true });
try {
  // People and parentage, the condition catalog, ontology and rules, then history.
  if (!inspect) for (const statement of DEMO_STATEMENTS) nativeQuery([], statement);
  const native = nativeQuery(['--read-only', '--param', 'subject=rosa'], KINSHIP_PATHS);
  const nativeSignals = Object.fromEntries(['rosa', 'ana'].map(subject =>
    [subject, nativeQuery(['--read-only', '--param', 'subject=' + subject], SIGNAL_EVIDENCE)]));
  // A person's own risk factors, read through RISK_FACTOR_FOR and IS_A (Ramón's own heart disease).
  const nativeFactors = Object.fromEntries(['rosa', 'ramon'].map(subject =>
    [subject, nativeQuery(['--read-only', '--param', 'subject=' + subject], OWN_RISK_FACTORS)]));
  await initRelate({ module_or_path: readFileSync(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm'))) });
  const wasm = new RelateDb();
  try {
    for (const statement of DEMO_STATEMENTS) query(wasm, statement);
    assert.deepEqual(sortedPaths(native), sortedPaths(query(wasm, KINSHIP_PATHS, { subject: 'rosa' })));
    for (const [subject, rows] of Object.entries(nativeSignals)) {
      assert.deepEqual(sortedRows(rows), sortedRows(query(wasm, SIGNAL_EVIDENCE, { subject })));
    }
    for (const [subject, rows] of Object.entries(nativeFactors)) {
      assert.deepEqual(sortedRows(rows), sortedRows(query(wasm, OWN_RISK_FACTORS, { subject })));
    }
  } finally { wasm.free(); }
  assert(native.some(row => row.id === 'ana'));
  assert(!native.some(row => row.id === 'luis'));
  assert(nativeSignals.ana.some(row => row.rule === 'lynch-amsterdam-ii' && row.relative === 'irene'));
  assert(!nativeSignals.ana.some(row => row.relative === 'luis'));
  assert(nativeFactors.ramon.some(row => row.rule === 't2d-fdr' && row.condition === 'heart-disease' && row.factor === 'ascvd'));
  if (!inspect) {
    renameSync(candidate, destination);
    writeFileSync(join(storeDir, 'family-paths.cypher'), KINSHIP_PATHS.trim() + ';\n');
    writeFileSync(join(storeDir, 'family-signals.cypher'), SIGNAL_EVIDENCE.trim() + ';\n');
    writeFileSync(join(storeDir, 'family-risk-factors.cypher'), OWN_RISK_FACTORS.trim() + ';\n');
  }
  console.log('Verified', native.length, 'matching biological paths from Rosa in native Relate and WASM.');
  console.log('Verified', nativeFactors.ramon.length, 'matching own risk factor rows for Ramón.');
  for (const row of native.filter(row => row.id === 'ana')) {
    console.log([...row.up].reverse().concat(row.down.slice(1)).join(' → '));
  }
  for (const [subject, rows] of Object.entries(nativeSignals)) {
    console.log('Verified', rows.length, 'matching four-layer signal rows for', subject + '.');
  }
} finally {
  if (!inspect && existsSync(candidate)) rmSync(candidate);
}
