#!/usr/bin/env node
// One command for judges: every check that backs a claim in the README, ending in
// `judge: PASS` or naming the step that failed.
//   npm run judge                 all checks (needs Node, the Python .venv and the Relate CLI)
//   npm run judge -- --browser    also the Playwright suites (needs Chrome or Chromium)
//   npm run judge -- --links      also every cited source link (needs the network)
//   npm run judge -- --no-cli     skip the checks that need the Relate CLI (marked SKIP)
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openMcp, rowsOf } from './mcp-client.mjs';
import { relateCli } from './relate-mcp.mjs';
import { agentRecipes } from './agent-recipes.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const flags = new Set(process.argv.slice(2));
const temp = join(root, 'var', 'tmp');
mkdirSync(temp, {recursive:true});
const env = {...process.env, TMP:temp, TEMP:temp, DO_NOT_TRACK:'1'};
const node = process.execPath;
const python = process.env.RAMAS_PYTHON
  || [join(root, '.venv/Scripts/python.exe'), join(root, '.venv/bin/python')].find(existsSync)
  || (process.platform === 'win32' ? 'python' : 'python3');
const cli = relateCli();
const results = [];

function run(command, args, {timeout = 600000} = {}) {
  const out = spawnSync(command, args, {cwd:root, env, encoding:'utf8', timeout, maxBuffer:64 * 1024 * 1024});
  const text = (out.stdout || '') + (out.stderr || '');
  if (out.error) throw new Error(`${command} could not start: ${out.error.message}`);
  if (out.status !== 0) throw new Error(text.trim().split('\n').slice(-12).join('\n'));
  return text;
}

async function step(name, fn, {needsCli = false, enabled = true} = {}) {
  if (!enabled) return;
  if (needsCli && flags.has('--no-cli')) { results.push({name, status:'SKIP'}); console.log(`SKIP  ${name} (--no-cli)`); return; }
  const started = Date.now();
  try {
    const note = await fn();
    results.push({name, status:'PASS'});
    console.log(`PASS  ${name} · ${((Date.now() - started) / 1000).toFixed(1)} s${note ? ' · ' + note : ''}`);
  } catch (error) {
    results.push({name, status:'FAIL'});
    console.log(`FAIL  ${name}\n${String(error.message).replace(/^/gm, '      ')}`);
  }
}

const lf = text => text.replace(/\r\n/g, '\n');
const tests = readdirSync(join(root, 'tests')).filter(name => name.endsWith('.test.js')).map(name => join('tests', name));

console.log(`Ramas judge · Node ${process.version} · Python ${python} · Relate CLI ${cli}\n`);

await step('Unit and scenario tests (Relate WASM)', () => {
  const out = run(node, ['--test', ...tests]);
  return out.match(/ℹ pass (\d+)/)?.[1] + ' tests';
});

await step('Native store and WASM give the same paths, signals and stored answers', () => {
  const out = run(node, ['scripts/export-family.js', '--inspect']);
  return out.match(/Verified (\d+) stored verdicts and (\d+) kinship links/)?.slice(1).join(' verdicts, ') + ' kinship links';
}, {needsCli:true});

await step('Relate CLI answers from the packaged store', () => {
  const out = JSON.parse(run(cli, ['query', '--read-only', '--json', '--max-rows', '0', '--database', 'stores/family-demo.rl',
    "MATCH (:Person {id:'mia'})-[:HAS_SIGNAL]->(s:Signal {verdict:'signal'}) RETURN s.rule AS rule ORDER BY rule"]));
  const rules = out.data.map(row => row.rule).join(',');
  if (rules !== 'hboc-fhs7,lynch-amsterdam-ii') throw new Error('Unexpected signals for Mía: ' + rules);
  return 'Mía: ' + rules;
}, {needsCli:true});

await step('Relate’s own MCP server runs every AGENTS.md recipe', async () => {
  const servers = {};
  try {
    for (const recipe of agentRecipes()) {
      servers[recipe.store] ??= await openMcp(node, ['scripts/relate-mcp.mjs', recipe.store], {env});
      const out = await servers[recipe.store].call('read_cypher', {statement:recipe.statement});
      if (out.isError) throw new Error('A recipe failed: ' + out.text.slice(0, 300));
      if (!rowsOf(out.text).length) throw new Error('A recipe returned no rows:\n' + recipe.statement);
    }
    const schema = await servers.family.call('get_schema', {});
    if (schema.isError || !/Signal/.test(schema.text)) throw new Error('get_schema did not describe the stored answers.');
    const refused = await servers.family.call('read_cypher', {statement:"CREATE (:Probe)"});
    if (!refused.isError) throw new Error('The MCP server accepted a write.');
    return agentRecipes().length + ' recipes, writes refused';
  } finally {
    for (const server of Object.values(servers)) await server.close();
  }
}, {needsCli:true});

await step('1,000 synthetic pedigrees reproduce the archived benchmark', () => {
  const out = run(node, ['scripts/evaluate-family.js', '1000']);
  if (lf(out) !== lf(readFileSync(join(root, 'eval/family-benchmark.json'), 'utf8'))) throw new Error('The benchmark differs from eval/family-benchmark.json.');
  return 'identical report';
});

await step('NetworkX agrees on all 456,130 kinship classifications', () => {
  const out = join(temp, 'judge-networkx.json');
  run(python, ['scripts/evaluate-family-networkx.py', '--families', '1000', '--output', out]);
  const fresh = JSON.parse(readFileSync(out, 'utf8'));
  const saved = JSON.parse(readFileSync(join(root, 'eval/family-networkx.json'), 'utf8'));
  if (fresh.disagreements !== 0 || fresh.corpusAndClassificationsSha256 !== saved.corpusAndClassificationsSha256) throw new Error('NetworkX disagreed or the SHA-256 changed.');
  return `${fresh.agreed.toLocaleString('en-US')} agreed, SHA ${fresh.corpusAndClassificationsSha256.slice(0, 12)}…`;
});

await step('Published families: Ramas finds what clinicians found (7 real pedigrees)', () => {
  const out = run(node, ['eval/published/run.mjs', '--check']);
  const totals = JSON.parse(readFileSync(join(root, 'eval/published/results.json'), 'utf8')).totals;
  if (!/reproduce their stored results/.test(out)) throw new Error('The published families no longer match their stored results.');
  return `${totals.patternFound}/${totals.families} patterns, ${totals.carriersOnNoticeList + totals.carriersReachedBySecondWave}/${totals.carriers} carriers reached`;
});

await step('Published family stores: native files match WASM (7 .rl files)', () => {
  const out = run(node, ['scripts/export-published.js', '--inspect']);
  if (!/Verified 7 published family stores/.test(out)) throw new Error('A published family store no longer matches the engine.');
  return 'signal rows, stored verdicts and kinship identical';
}, {needsCli:true});

await step('Ramas as an MCP tool: evaluate_family reproduces every published family', async () => {
  const {openMcp} = await import('./mcp-client.mjs');
  const {PUBLISHED_FAMILIES} = await import('../src/family/published/index.js');
  const saved = JSON.parse(readFileSync(join(root, 'eval/published/results.json'), 'utf8')).families;
  const mcp = await openMcp(node, ['scripts/ramas-mcp.mjs']);
  try {
    const tools = (await mcp.listTools()).map(tool => tool.name);
    if (!tools.includes('evaluate_family')) throw new Error('ramas-engine does not offer evaluate_family.');
    for (const family of PUBLISHED_FAMILIES) {
      const reply = await mcp.call('evaluate_family', {pedigree:family, syndrome:family.paper.syndrome});
      if (reply.isError) throw new Error(`${family.id}: ${reply.text}`);
      const metrics = JSON.parse(reply.text).metrics;
      const expected = saved.find(item => item.id === family.id).metrics;
      if (JSON.stringify(metrics) !== JSON.stringify(expected)) throw new Error(`${family.id}: the MCP answer differs from eval/published.`);
    }
  } finally { await mcp.close(); }
  return `${PUBLISHED_FAMILIES.length} families over stdio`;
});

await step('Public health evaluation reproduces (Relate Python binding)', () => {
  run(python, ['eval/territory/run.py', '--check']);
});

await step('Backend tests', () => {
  const out = run(python, ['-m', 'unittest', 'discover', '-s', 'backend/tests']);
  return out.match(/Ran (\d+) tests/)?.[1] + ' tests';
});

await step('Agent evaluation: questions match the engine and saved runs re-score', () => {
  run(node, ['eval/agent/build.mjs', '--check']);
  const out = run(node, ['eval/agent/run.mjs', '--check']);
  run(node, ['eval/agent/published.mjs', '--check']);
  return /No saved agent runs/.test(out) ? 'no saved runs yet' : 'saved runs re-scored, Rosa and published families';
});

await step('Build and judge kit (no private files, store readable from Python)', () => {
  run(node, ['node_modules/vite/bin/vite.js', 'build']);
  run(python, ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_judge_kit.py']);
});

await step('Browser suites (Playwright)', () => {
  const out = run(node, ['node_modules/@playwright/test/cli.js', 'test', '--reporter=line'], {timeout:1800000});
  return out.match(/(\d+) passed/)?.[0];
}, {enabled:flags.has('--browser')});

await step('Every cited source link responds', () => run(node, ['scripts/check-links.mjs']).trim().split('\n').at(-1),
  {enabled:flags.has('--links')});

const failed = results.filter(item => item.status === 'FAIL');
const skipped = results.filter(item => item.status === 'SKIP');
console.log(`\n${results.length - failed.length - skipped.length} passed, ${failed.length} failed, ${skipped.length} skipped.`);
console.log(failed.length ? `judge: FAIL (${failed.map(item => item.name).join('; ')})` : 'judge: PASS');
process.exit(failed.length ? 1 : 0);
