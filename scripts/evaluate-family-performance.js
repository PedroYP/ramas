// Run from the project root with: node scripts/evaluate-family-performance.js
// The app and browser profiles are isolated from any running preview or personal tree.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';
import {mkdtemp, readdir, readFile, rm, stat, writeFile} from 'node:fs/promises';
import os from 'node:os';
import {basename, dirname, extname, join, resolve} from 'node:path';
import {chromium} from '@playwright/test';
import {build} from 'vite';

const seed = 20261202;
const coldRuns = 20;
const measuredRuns = 40;

function pedigree(size) {
  let random = seed;
  const people = [], edges = [];
  function person(generation) {
    const id = people.length === 2 ? 'index' : 'p' + people.length;
    people.push({id, name:'Person ' + people.length, sex:'unspecified', generation});
    return id;
  }
  const households = [[person(0), person(0), 0]];
  for (const [first, second, generation] of households) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    const children = 2 + random % 3;
    for (let i = 0; i < children && people.length < size; i++) {
      const child = person(generation + 1);
      for (const parent of [first, second]) edges.push({parent, child});
      if (people.length < size) households.push([child, person(generation + 1), generation + 1]);
    }
    if (people.length === size) break;
  }
  // Every incoming partner stays connected, including those without children.
  const allPartners = households.map(([first, second]) => ({first, second}));
  return {people, edges, partners:allPartners};
}

function distribution(values) {
  const rounded = values.map(value => Math.round(value * 100) / 100);
  const sorted = [...rounded].sort((a, b) => a - b);
  const nearestRank = percentile => sorted[Math.ceil(percentile * sorted.length) - 1];
  const middle = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
  return {runs:values.length, medianMs:Math.round(middle*100)/100, p95Ms:nearestRank(0.95), maxMs:sorted.at(-1), samplesMs:rounded};
}

async function measureFamilyScreen(context, base, expectedPeople) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    // Install the observer before navigation so external polling does not affect the timing.
    await page.addInitScript(expected => {
      const observe = new MutationObserver(() => {
        if (document.querySelectorAll('.genealogy [data-action="person"]').length !== expected ||
            !document.querySelector('[data-action="consent"]:not([disabled])')) return;
        observe.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => { window.ramasReadyMs = performance.now(); }));
      });
      observe.observe(document, {subtree:true, childList:true, attributes:true});
    }, expectedPeople);
    await page.goto(base + '/#family', {waitUntil:'domcontentloaded'});
    try {
      await page.waitForFunction(() => window.ramasReadyMs > 0);
    } catch (cause) {
      const state = await page.evaluate(() => ({
        nodes:document.querySelectorAll('.genealogy [data-action="person"]').length,
        title:document.querySelector('h1')?.textContent,
        alert:document.querySelector('[role="alert"]')?.textContent
      }));
      throw new Error(`Family screen did not render ${expectedPeople} people: ${JSON.stringify({state, errors})}`, {cause});
    }
    return await page.evaluate(() => window.ramasReadyMs);
  } finally { await page.close(); }
}

// This setup worker writes only generated records, in one isolated browser context.
// All measured reads use the production worker rather than the bulk loader.
async function seedWorker() {
  self.onmessage = async ({data: {origin, fixture}}) => {
    try {
      const {default:init, RelateDb} = await import(origin + '/relate/relate.js');
      await init();
      const db = await RelateDb.open('opfs://ramas_v1_family_personal');
      const run = (q, parameters) => {
        const response = JSON.parse(db.execute(q, JSON.stringify(parameters)));
        if (response.error) throw new Error(response.error.message);
      };
      try {
        run('UNWIND $people AS p CREATE (:Person {id:p.id,name:p.name,sex:p.sex,generation:p.generation})',
          {people:fixture.people.filter(p => p.id !== 'index')});
        run("MATCH (p:Person {id:'index'}) SET p.generation = 1", {});
        run(`UNWIND $edges AS edge MATCH (a:Person {id:edge.parent}), (b:Person {id:edge.child})
          CREATE (a)-[:PARENT_OF {kind:'biological'}]->(b)`, {edges:fixture.edges});
        run(`UNWIND $partners AS pair MATCH (a:Person {id:pair.first}), (b:Person {id:pair.second})
          CREATE (a)-[:PARTNER_OF]->(b)`, {partners:fixture.partners});
      } finally { db.free(); }
      self.postMessage({done:true});
    } catch (error) { self.postMessage({error:String(error)}); }
  };
}

async function benchPage(page, fixture, workerName) {
  return page.evaluate(async ({fixture, workerName, seeder, measuredRuns}) => {
    const nextPaint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    function connect() {
      const worker = new Worker('/assets/' + workerName, {type:'module'});
      const pending = new Map();
      let sequence = 0;
      worker.onmessage = ({data}) => {
        const {resolve, reject} = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) reject(new Error(data.error)); else resolve(data.value);
      };
      worker.onerror = event => {
        for (const call of pending.values()) call.reject(new Error(event.message));
        pending.clear();
      };
      function call(method, ...args) {
        const id = ++sequence;
        return new Promise((resolve, reject) => {
          pending.set(id, {resolve, reject});
          worker.postMessage({id, method, args});
        });
      }
      return {worker, call};
    }
    const asset = location.origin + '/relate/relate.js';
    const setup = connect();
    await setup.call('init', asset);
    await setup.call('createTree', {name:'Index', sex:'unspecified'});
    await setup.call('setEvidence', 'confirmed');
    setup.worker.terminate();
    const blob = URL.createObjectURL(new Blob(['(' + seeder + ')()'], {type:'text/javascript'}));
    try {
      await new Promise((resolve, reject) => {
        const loader = new Worker(blob, {type:'module'});
        loader.onmessage = ({data}) => {
          loader.terminate();
          if (data.error) reject(new Error(data.error)); else resolve();
        };
        loader.onerror = event => { loader.terminate(); reject(new Error(event.message)); };
        loader.postMessage({origin:location.origin, fixture});
      });
    } finally { URL.revokeObjectURL(blob); }
    const client = connect();
    try {
      const started = performance.now();
      const initial = await client.call('init', asset);
      const openMs = performance.now() - started;
      if (initial.persistence !== 'opfs' || initial.people.length !== 200 || !initial.candidates.length) {
        throw new Error('The 200-person OPFS fixture was not loaded');
      }
      const cascadeMs = [], relationsMs = [];
      // Fixed rotation across generations and unrelated incoming partners.
      const subjects = Array.from({length:10}, (_, i) => fixture.people[i * 19].id);
      for (let i = 0; i < measuredRuns + 10; i++) {
        const subject = subjects[i % subjects.length];
        const t1 = performance.now();
        await client.call('getRelationships', subject);
        const t2 = performance.now();
        const state = await client.call('getState');
        const t3 = performance.now();
        if (state.candidates.length !== initial.candidates.length) throw new Error('Eligibility changed during a read');
        if (i >= 10) { relationsMs.push(t2-t1); cascadeMs.push(t3-t2); }
      }
      return {openMs, subjects, eligible:initial.candidates.length, cascadeMs, relationsMs};
    } finally { client.worker.terminate(); await nextPaint(); }
  }, {fixture, workerName, seeder:seedWorker.toString(), measuredRuns});
}

const out = await mkdtemp(join(os.tmpdir(), 'ramas-family-benchmark-'));
let server, browser;
try {
  await build({build:{outDir:out}, logLevel:'error'});
  const workerName = (await readdir(join(out, 'assets'))).find(name => /^worker-.*\.js$/.test(name));
  assert(workerName, 'Production family worker was not emitted');
  const mime = {'.html':'text/html', '.js':'text/javascript', '.wasm':'application/wasm', '.css':'text/css',
    '.woff2':'font/woff2', '.json':'application/json', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml'};
  server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/bench') { res.writeHead(200, {'Content-Type':'text/html'}).end('<title>Local benchmark</title>'); return; }
    try {
      const file = path === '/' ? 'index.html' : path.substring(1);
      const body = await readFile(join(out, file));
      res.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream'}).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const channel = process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' && existsSync(chrome) ? 'chrome' : undefined);
  browser = await chromium.launch({channel});
  const cold = [];
  for (let i = 0; i < coldRuns; i++) {
    const context = await browser.newContext({viewport:{width:1440,height:960}});
    try {
      cold.push(await measureFamilyScreen(context, base, 12));
    } finally { await context.close(); }
  }
  const context = await browser.newContext({viewport:{width:1440,height:960}});
  const fixture = pedigree(200);
  const personalReopens = [];
  let timing;
  try {
    const page = await context.newPage();
    await page.goto(base + '/bench');
    timing = await benchPage(page, fixture, workerName);
    await page.close();
    for (let i = 0; i < coldRuns; i++) {
      personalReopens.push(await measureFamilyScreen(context, base, fixture.people.length));
    }
  } finally { await context.close(); }
  const report = {
    engine:'Relate WASM 1.6.0', storage:'OPFS', platform:os.platform()+' '+os.release()+' '+os.arch(),
    cpuModel:os.cpus()[0].model.trim(), logicalCpus:os.cpus().length, memoryGiB:Math.round(os.totalmem()/2**30),
    node:process.version, browser:browser.version(), viewport:'1440 × 960 CSS pixels', transport:'uncompressed HTTP over loopback',
    coldFamilyScreen:{meaning:'Navigation start to eight rendered Rosa nodes and an enabled consent control plus two animation frames. Each run has a fresh browser context and empty origin storage/cache in one warm browser process.',
      ...distribution(cold), wasmFileBytes:(await stat(join(out,'relate/relate_bg.wasm'))).size},
    syntheticPedigree:{seed, people:fixture.people.length, parentEdges:fixture.edges.length, partnerEdges:fixture.partners.length,
      shape:'One extended family with incoming partners; 2–4 biological children per expanded couple; one confirmed fictional index.',
      indexEligible:timing.eligible, warmedWorkerTrialsDiscarded:10, relationQuerySubjects:timing.subjects,
      firstPersonalWorkerOpenMs:Math.round(timing.openMs*100)/100,
      personalScreenReopen:{meaning:'Fresh document and production worker, same browser context with the 200-person OPFS pedigree. From navigation to all 200 rendered nodes, enabled consent control and two animation frames. Cached resources are available across opens.', ...distribution(personalReopens)},
      browserToWorkerRelationships:distribution(timing.relationsMs), browserToWorkerCascadeRefresh:distribution(timing.cascadeMs)},
    scope:'Round trips include worker scheduling, Cypher, named-role policy and structured cloning of the result. Refresh also reads consent and reconciles an unchanged outbox. Timings exclude delivery writes, UI repaint after a read, and individual medical risk inference. One local machine and topology.',
  };
  if (process.argv.includes('--write')) {
    await writeFile(new URL('../eval/family-performance.json', import.meta.url), JSON.stringify(report,null,2)+'\n');
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  if (dirname(resolve(out)) === resolve(os.tmpdir()) && basename(out).startsWith('ramas-family-benchmark-')) {
    await rm(out, {recursive:true, force:true});
  }
}
