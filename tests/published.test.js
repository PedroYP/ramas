import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import init, {RelateDb} from '@relate/relate-wasm';
import {PUBLISHED_FAMILIES, publishedFamily} from '../src/family/published/index.js';
import {conditionId, normalizePedigree} from '../src/family/pedigree.js';
import {evaluatePedigree, openPedigree} from '../src/family/pedigree-eval.js';

await init({module_or_path:readFileSync(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm')))});
const createDb = () => new RelateDb();

test('every published family is a valid ramas-pedigree/1 with a CC BY source and tested relatives', () => {
  assert.ok(PUBLISHED_FAMILIES.length >= 7);
  for (const family of PUBLISHED_FAMILIES) {
    const p = normalizePedigree(family);
    assert.match(family.source.license, /^CC BY/, family.id);
    assert.match(family.source.doi, /^10\./, family.id);
    assert.ok(p.paper.carriers.length >= 3, family.id);
    assert.ok(p.people.some(person => person.id === 'index' && person.test === 'carrier'), family.id);
    for (const id of [...p.paper.carriers, ...p.paper.nonCarriers]) assert.ok(p.people.some(person => person.id === id), `${family.id}: ${id}`);
  }
});

test('condition names map to the catalog by id, label or alias', () => {
  assert.equal(conditionId('colorectal-cancer'), 'colorectal-cancer');
  assert.equal(conditionId('Colon cancer'), 'colorectal-cancer');
  assert.equal(conditionId('rectal cancer'), 'colorectal-cancer');
  assert.equal(conditionId('lung cancer'), null);
  assert.throws(() => normalizePedigree({proband:'x', people:[{id:'x'}], paper:{syndrome:'gout'}}), /paper.syndrome/);
});

test('a published family opens as an example tree with its source and confirmed syndrome', async () => {
  const repo = await openPedigree(publishedFamily('klancar-2020'), {createDb});
  const state = repo.getState();
  assert.equal(state.workspace, 'published');
  assert.equal(state.publication.pmcid, 'PMC7140785');
  assert.equal(state.evidence.conditionId, 'lynch');
  assert.equal(state.evidence.confirmed, true);
  assert.ok(state.pedigree.some(person => person.label === 'III-1' && person.test === 'carrier'));
  await repo.reset();
  assert.equal(repo.getState().people.length, 15);
});

test('Klančar: Amsterdam II from the history alone, and both relatives who carry MLH1 are on the notice list', async () => {
  const result = await evaluatePedigree(publishedFamily('klancar-2020'), {createDb});
  assert.equal(result.proband.checks.find(item => item.rule === 'lynch-amsterdam-ii').verdict, 'signal');
  assert.deepEqual(result.carriers.map(item => [item.label, Boolean(item.notice)]), [['II-5', true], ['II-6', true]]);
});

test('Li: the two sisters diagnosed after the family test already had a signal and were on the notice list', async () => {
  const result = await evaluatePedigree(publishedFamily('li-2019'), {createDb});
  for (const label of ['III-9', 'III-11']) {
    const sister = result.carriers.find(item => item.label === label);
    assert.ok(sister.diagnosedAfterTest && sister.signal && sister.notice?.degree === 1, label);
  }
});

test('Cai: cousins who carry MLH1 are third-degree, and a second round from their carrier uncle reaches them', async () => {
  const result = await evaluatePedigree(publishedFamily('cai-2026'), {createDb});
  for (const label of ['III-1', 'III-7']) {
    const cousin = result.carriers.find(item => item.label === label);
    assert.equal(cousin.notice, null);
    assert.equal(cousin.excluded.code, 'outside_scope');
    assert.equal(cousin.secondWave.fromLabel, 'II-1');
  }
  assert.equal(result.metrics.carriersNotReached, 0);
});

test('Jia: the authors cite Amsterdam II, but no diagnosis came before 50; Ramas says so and still raises colorectal screening', async () => {
  const result = await evaluatePedigree(publishedFamily('jia-2018'), {createDb});
  assert.equal(result.criterionCheck.verdict, 'no_signal');
  assert.equal(result.proband.checks.find(item => item.rule === 'crc-fdr').verdict, 'signal');
});
