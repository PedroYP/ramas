// Saves each published family as its own Relate single-file store, next to Rosa's:
//   node scripts/export-published.js            writes stores/published/<id>.rl
//   node scripts/export-published.js --inspect  checks the packaged files instead
// The app's own engine seeds each family in Relate WASM, exactly as the browser does,
// and stores each person's verdicts, kinship and care as of the report's year. The graph
// is then copied node by node into a native file with the Relate CLI, and the native
// file must give the same four-layer signal rows and stored answers as WASM.
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import initRelate, { RelateDb } from '@relate/relate-wasm';
import { CATALOG_STATEMENTS, cypherLiteral as lit } from '../src/family/catalog.js';
import { SIGNAL_EVIDENCE, query } from '../src/family/queries.js';
import { FamilyRepository } from '../src/family/repository.js';
import { STORED_KIN, STORED_SIGNALS, answerStatements, buildAnswers } from '../src/family/answers.js';
import { PUBLISHED_FAMILIES } from '../src/family/published/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundled = join(root, '.venv', process.platform === 'win32' ? 'Scripts/relate.exe' : 'bin/relate');
const cli = process.env.RAMAS_RELATE_CLI || (existsSync(bundled) ? bundled : 'relate');
const storeDir = join(root, 'stores', 'published');
const inspect = process.argv.includes('--inspect');

function native(database, statement, args = []) {
  const run = spawnSync(cli, ['query', '--database', database, '--json', '--max-rows', '100000', ...args], {
    input: statement.trim() + ';\n', encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, DO_NOT_TRACK: '1' }
  });
  if (run.error) throw new Error('Install the Relate CLI 1.6.0 or set RAMAS_RELATE_CLI.', { cause: run.error });
  if (run.status !== 0) throw new Error(run.stderr || run.stdout || 'Relate CLI failed');
  return JSON.parse(run.stdout).data;
}
const sorted = rows => rows.map(row => JSON.stringify(Object.keys(row).sort().map(key => [key, Array.isArray(row[key]) ? [...row[key]].sort() : row[key]]))).sort();
const chunks = (items, size) => Array.from({length:Math.ceil(items.length / size)}, (_, i) => items.slice(i * size, i * size + size));
const NAME = /^[A-Za-z][A-Za-z0-9_]*$/;

// The family exactly as the browser opens it, with the answers an agent can read.
async function computed(family) {
  const db = new RelateDb();
  const inboxes = [];
  const openInbox = async () => { const inbox = new RelateDb(); inboxes.push(inbox); return {execute:inbox.execute.bind(inbox), free() {}}; };
  const repo = new FamilyRepository(db, openInbox, 'memory', 'published', family, {stage:'after'});
  await repo.init();
  for (const statement of answerStatements(buildAnswers(repo, {year:family.asOfYear}))) query(db, statement);
  return {db, free() { db.free(); for (const inbox of inboxes) inbox.free(); }};
}

// Every node and relationship, as literal Cypher the CLI can replay.
function copyStatements(db) {
  const nodes = query(db, 'MATCH (n) RETURN id(n) AS k, labels(n) AS labels, properties(n) AS props');
  const links = query(db, 'MATCH (a)-[r]->(b) RETURN id(a) AS a, type(r) AS type, properties(r) AS props, id(b) AS b');
  const statements = [];
  const byLabels = Map.groupBy(nodes, node => node.labels.join(':'));
  for (const [labels, group] of byLabels) {
    assert(labels.split(':').every(name => NAME.test(name)), 'Unexpected label ' + labels);
    for (const rows of chunks(group.map(({k, props}) => ({k, props})), 40)) {
      statements.push(`UNWIND ${lit(rows)} AS row CREATE (n:${labels}) SET n += row.props, n.copyKey = row.k`);
    }
  }
  for (const [type, group] of Map.groupBy(links, link => link.type)) {
    assert(NAME.test(type), 'Unexpected relationship type ' + type);
    for (const rows of chunks(group.map(({a, b, props}) => ({a, b, props})), 80)) {
      statements.push(`UNWIND ${lit(rows)} AS row MATCH (a {copyKey:row.a}), (b {copyKey:row.b}) CREATE (a)-[r:${type}]->(b) SET r += row.props`);
    }
  }
  statements.push('MATCH (n) REMOVE n.copyKey');
  // The condition picker's full-text index, as in the browser.
  statements.push(...CATALOG_STATEMENTS.filter(statement => /FULLTEXT INDEX/.test(statement)));
  return {statements, nodes:nodes.length, links:links.length};
}

await initRelate({ module_or_path: readFileSync(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm'))) });
mkdirSync(storeDir, {recursive:true});
for (const family of PUBLISHED_FAMILIES) {
  const destination = join(storeDir, family.id + '.rl');
  const candidate = inspect ? destination : join(storeDir, family.id + '-' + randomUUID() + '.rl');
  const wasm = await computed(family);
  try {
    const copy = copyStatements(wasm.db);
    if (!inspect) for (const statement of copy.statements) native(candidate, statement);
    const read = statement => native(candidate, statement, ['--read-only', '--param', 'subject=index']);
    assert.deepEqual(sorted(read(SIGNAL_EVIDENCE)), sorted(query(wasm.db, SIGNAL_EVIDENCE, {subject:'index'})), family.id + ': signal rows differ');
    assert.deepEqual(sorted(read(STORED_SIGNALS)), sorted(query(wasm.db, STORED_SIGNALS)), family.id + ': stored verdicts differ');
    assert.deepEqual(sorted(read(STORED_KIN)), sorted(query(wasm.db, STORED_KIN)), family.id + ': stored kinship differs');
    const [{nodes, links}] = read('MATCH (n) OPTIONAL MATCH (n)-[r]->() RETURN count(DISTINCT n) AS nodes, count(r) AS links');
    assert.equal(nodes, copy.nodes, family.id + ': node count');
    assert.equal(links, copy.links, family.id + ': relationship count');
    const [publication] = read('MATCH (p:Publication) RETURN p.citation AS citation, p.doi AS doi');
    if (!inspect) renameSync(candidate, destination);
    console.log(`${family.id}.rl · ${nodes} nodes, ${links} relationships · ${publication.citation} doi:${publication.doi}`);
  } finally {
    wasm.free();
    if (!inspect && existsSync(candidate)) rmSync(candidate);
  }
}
console.log(`Verified ${PUBLISHED_FAMILIES.length} published family stores in native Relate and WASM.`);
