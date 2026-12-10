import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import initRelate, { RelateDb } from '@relate/relate-wasm';
import { DEMO_STATEMENTS } from '../src/family/seed.js';
import { CARE_ADVICE, CARE_DIAGNOSED, CARE_FAMILY, CARE_RISK_FACTORS, CARE_RULES, KINSHIP_PATHS, OWN_RISK_FACTORS, SIGNAL_EVIDENCE, query } from '../src/family/queries.js';
import { FamilyRepository } from '../src/family/repository.js';
import { AS_OF_YEAR, STORED_CARE, STORED_KIN, STORED_SIGNALS, answerStatements, buildAnswers } from '../src/family/answers.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundled = join(root, '.venv', process.platform === 'win32' ? 'Scripts/relate.exe' : 'bin/relate');
const cli = process.env.RAMAS_RELATE_CLI || (existsSync(bundled) ? bundled : 'relate');
const storeDir = join(root, 'stores');
const destination = join(storeDir, 'family-demo.rl');
const inspect = process.argv.includes('--inspect');
const candidate = inspect ? destination : join(storeDir, 'family-' + randomUUID() + '.rl');

function nativeQuery(args, statement) {
  // The CLI returns at most 100 rows unless told otherwise; the stored kinship has more.
  const run = spawnSync(cli, ['query', '--database', candidate, '--json', '--max-rows', '100000', ...args], {
    input: statement.trim() + ';\n', encoding: 'utf8', env: { ...process.env, DO_NOT_TRACK: '1' }
  });
  if (run.error) throw new Error('Install the Relate CLI 1.6.0 or set RAMAS_RELATE_CLI.', { cause: run.error });
  if (run.status !== 0) throw new Error(run.stderr || run.stdout || 'Relate CLI failed');
  return JSON.parse(run.stdout).data;
}

function sortedPaths(rows) {
  return rows.map(({ id, up, down }) => JSON.stringify([id, up, down])).sort();
}

// Stored answers compare with their observation lists in a fixed order.
function storedRows(rows) {
  return sortedRows(rows.map(row => row.observations ? {...row, observations:[...row.observations].sort()} : row));
}

// The app's own engine on a fresh in-memory copy of the example computes the answers.
async function computeAnswers() {
  const db = new RelateDb();
  const inboxes = [];
  const openInbox = async () => { const inbox = new RelateDb(); inboxes.push(inbox); return {execute:inbox.execute.bind(inbox), free() {}}; };
  try {
    const repo = new FamilyRepository(db, openInbox, 'memory');
    await repo.init();
    return buildAnswers(repo, {year:AS_OF_YEAR});
  } finally {
    db.free();
    for (const inbox of inboxes) inbox.free();
  }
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
  // Each person's verdicts and kinship, stored so Relate's own MCP server can read them.
  const answers = await computeAnswers();
  const statements = answerStatements(answers);
  if (!inspect) for (const statement of statements) nativeQuery([], statement);
  const nativeStored = nativeQuery(['--read-only'], STORED_SIGNALS);
  const nativeKin = nativeQuery(['--read-only'], STORED_KIN);
  const nativeCare = nativeQuery(['--read-only'], STORED_CARE);
  // The care layer's path queries, for a person with signals and one with her own diagnoses.
  const carePaths = [['rosa', CARE_DIAGNOSED], ['ramon', CARE_DIAGNOSED], ['ramon', CARE_RISK_FACTORS], [null, CARE_RULES], [null, CARE_FAMILY], [null, CARE_ADVICE]]
    .map(([subject, statement]) => ({subject, statement, rows:nativeQuery(['--read-only', ...(subject ? ['--param', 'subject=' + subject] : [])], statement)}));
  const wasm = new RelateDb();
  try {
    for (const statement of DEMO_STATEMENTS) query(wasm, statement);
    for (const statement of statements) query(wasm, statement);
    // With --inspect this also proves the packaged answers match what the engine computes today.
    assert.deepEqual(storedRows(nativeStored), storedRows(query(wasm, STORED_SIGNALS)));
    assert.deepEqual(storedRows(nativeKin), storedRows(query(wasm, STORED_KIN)));
    assert.deepEqual(storedRows(nativeCare), storedRows(query(wasm, STORED_CARE)));
    for (const {subject, statement, rows} of carePaths) {
      assert.deepEqual(storedRows(rows), storedRows(query(wasm, statement, subject ? {subject} : {})));
    }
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
  assert.equal(nativeStored.length, answers.signals.length);
  assert(nativeStored.some(row => row.person === 'mia' && row.rule === 'hboc-fhs7' && row.verdict === 'signal'));
  assert(nativeKin.some(row => row.from === 'rosa' && row.to === 'luis' && row.status === 'no_documented_path'));
  assert(nativeKin.some(row => row.from === 'rosa' && row.to === 'irene' && row.status === 'unknown_history'));
  if (!inspect) {
    renameSync(candidate, destination);
    writeFileSync(join(storeDir, 'family-paths.cypher'), KINSHIP_PATHS.trim() + ';\n');
    writeFileSync(join(storeDir, 'family-signals.cypher'), SIGNAL_EVIDENCE.trim() + ';\n');
    writeFileSync(join(storeDir, 'family-risk-factors.cypher'), OWN_RISK_FACTORS.trim() + ';\n');
  }
  console.log('Verified', native.length, 'matching biological paths from Rosa in native Relate and WASM.');
  console.log('Verified', nativeFactors.ramon.length, 'matching own risk factor rows for Ramón.');
  console.log('Verified', nativeStored.length, 'stored verdicts and', nativeKin.length, 'kinship links (as of ' + AS_OF_YEAR + ') in native Relate and WASM.');
  console.log('Verified', nativeCare.length, 'stored care recommendations and', carePaths.reduce((sum, item) => sum + item.rows.length, 0), 'care path rows in native Relate and WASM.');
  assert(nativeCare.some(row => row.person === 'ramon' && row.advice === 'review-average-blood-sugar' && row.basis === 'diagnosis'));
  for (const row of native.filter(row => row.id === 'ana')) {
    console.log([...row.up].reverse().concat(row.down.slice(1)).join(' → '));
  }
  for (const [subject, rows] of Object.entries(nativeSignals)) {
    console.log('Verified', rows.length, 'matching four-layer signal rows for', subject + '.');
  }
} finally {
  if (!inspect && existsSync(candidate)) rmSync(candidate);
}
