import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTerritoryClient } from '../src/territory.js';

const fixture = JSON.parse(readFileSync(new URL('../public/data/publication.json', import.meta.url)));
const json = value => new Response(JSON.stringify(value), {
  headers: { 'Content-Type': 'application/json' }
});

test('a valid API release is identified as live', async () => {
  const client = createTerritoryClient({ live: true, base: '/', fetcher: () => json(fixture) });
  assert.equal((await client.load()).source, 'api');
});

test('a malformed or unsafe live publication falls back to the packaged English release', async () => {
  const exposedCell = structuredClone(fixture);
  exposedCell.sectors.find(sector => sector.status === 'suppressed').count = 2;
  for (const invalid of [{}, exposedCell]) {
    const calls = [];
    const client = createTerritoryClient({
      live: true, base: '/',
      fetcher: url => { calls.push(url); return json(url === '/api/publication' ? invalid : fixture); }
    });
    const publication = await client.load();
    assert.deepEqual(calls, ['/api/publication', '/data/publication.json']);
    assert.equal(publication.source, 'snapshot');
    assert.equal(publication.sectors.find(sector => sector.status === 'suppressed').count, null);
  }
});

test('the archive returns the requested week and syndrome when the API returns a different release', async () => {
  const requested = {week:'2026-W46', syndrome:'respiratory'};
  const selected = JSON.parse(readFileSync(new URL('../public/data/archive/2026-W46_respiratory.json', import.meta.url)));
  const index = JSON.parse(readFileSync(new URL('../public/data/archive/index.json', import.meta.url)));
  const calls = [];
  const client = createTerritoryClient({live:true, base:'/', fetcher:url => {
    calls.push(url);
    if (url === '/api/publications') return json({releases:[{week:'invalid', syndrome:'unknown'}]});
    if (url === '/data/archive/index.json') return json(index);
    return json(url.includes('/api/') ? fixture : selected);
  }});
  assert.deepEqual(await client.catalog(), index.releases);
  assert.deepEqual(await client.load(requested), {...selected, source:'snapshot'});
  assert.deepEqual(calls, ['/api/publications', '/data/archive/index.json',
    '/api/publication?week=2026-W46&syndrome=respiratory', '/data/archive/2026-W46_respiratory.json']);
  await assert.rejects(client.load({week:'bad', syndrome:'respiratory'}), /Choose a week and syndrome/);
});

test('the scenario identifies its live or recorded source and verifies counts against the public graph', async () => {
  const variant = 'new-reporter';
  const recorded = JSON.parse(readFileSync(new URL('../public/data/scenarios/new-reporter.json', import.meta.url)));
  let liveResult = recorded;
  const client = createTerritoryClient({live:true, base:'/', fetcher:(url, request) => {
    if (url.startsWith('/api/')) {
      assert.equal(request.method,'POST');
      assert.deepEqual(JSON.parse(request.body), {variant});
      return json(liveResult);
    }
    assert.equal(url, '/data/scenarios/new-reporter.json');
    return json(recorded);
  }});
  assert.equal((await client.runScenario(variant)).method, 'api');
  liveResult = {...recorded, summary:{...recorded.summary, sectorCount:999}};
  const fallback = await client.runScenario(variant);
  assert.equal(fallback.method,'recorded');
  assert.equal(fallback.summary.sectorCount,8);
  await assert.rejects(client.runScenario('unknown'), /Choose an available scenario/);
});
