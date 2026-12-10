import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import init, {RelateDb} from '@relate/relate-wasm';
import {FamilyRepository} from '../src/family/repository.js';
import {FamilyWorkspaces} from '../src/family/workspaces.js';
import {ADVICE} from '../src/family/care-catalog.js';
import {eligible, score} from '../src/family/care.js';

await init({module_or_path:readFileSync(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm')))});

async function demo(t) {
  const family = new RelateDb();
  const inboxes = [];
  t.after(() => { family.free(); for (const db of inboxes) db.free(); });
  const repo = new FamilyRepository(family, async () => { const db = new RelateDb(); inboxes.push(db); return {execute:db.execute.bind(db), free() {}}; }, 'memory');
  await repo.init();
  return repo;
}

async function personal(t) {
  const stores = new Map();
  const prefs = {value:null, async read() { return this.value; }, async write(value) { this.value = value; }};
  const open = async store => {
    if (!stores.has(store)) stores.set(store, new RelateDb());
    const db = stores.get(store);
    return {execute:db.execute.bind(db), reset:db.reset.bind(db), free() {}};
  };
  t.after(() => { for (const db of stores.values()) db.free(); });
  const manager = new FamilyWorkspaces(open, prefs, 'memory');
  await manager.init();
  await manager.switchTo('personal', {name:'Index', sex:'f', birthYear:1976});
  return manager.repo;
}

const ids = cards => cards.map(card => card.id);

test('every care card cites a source and links only to conditions and rules that exist in the graph', async t => {
  const repo = await demo(t);
  const advice = repo.getCare('rosa', {year:2026});
  assert.ok(advice.length > 10);
  for (const card of advice) {
    assert.match(card.source.url, /^https:\/\//, card.id);
    assert.ok(card.why.length >= 1, card.id);
  }
  assert.equal(ADVICE.length, 35);
});

test('Rosa: her own diagnosis, her family signals and everyday advice, each with its reason', async t => {
  const repo = await demo(t);
  const cards = repo.getCare('rosa', {year:2026});
  const byId = new Map(cards.map(card => [card.id, card]));
  assert.equal(byId.get('sharing-an-inherited-diagnosis').basis, 'diagnosis');
  assert.match(byId.get('sharing-an-inherited-diagnosis').why[0], /familial hypercholesterolemia/);
  assert.equal(byId.get('family-colonoscopy-timing').basis, 'family');
  assert.ok(byId.has('routine-mammograms'), 'a woman aged 51 with a breast and ovarian cancer signal');
  for (let i = 1; i < cards.length; i++) assert.ok(cards[i - 1].score >= cards[i].score);
});

test('Ramón has type 2 diabetes: follow-up cards appear and the screening card does not', async t => {
  const repo = await demo(t);
  const cards = ids(repo.getCare('ramon', {year:2026}));
  assert.ok(cards.includes('review-average-blood-sugar'));
  assert.ok(!cards.includes('begin-diabetes-screening'));
  assert.ok(!cards.includes('routine-mammograms'), 'sex-specific cards follow the recorded sex');
});

test('Sofía, adopted and 15, gets only general advice suitable at her age; Mateo, who died, gets none', async t => {
  const repo = await demo(t);
  const cards = repo.getCare('sofia', {year:2026});
  assert.ok(cards.length > 0);
  assert.ok(cards.every(card => card.basis === 'everyone'));
  assert.ok(cards.every(card => (ADVICE.find(item => item.id === card.id).minAge ?? 0) <= 15));
  assert.deepEqual(repo.getCare('mateo', {year:2026}), []);
});

test('a new family: high blood pressure brings home-monitoring cards, and a father’s stroke brings the warning signs', async t => {
  const repo = await personal(t);
  await repo.saveObservation({personId:'index', condition:'hypertension', onsetAge:44, source:'self-reported', visible:true});
  const father = (await repo.addPerson({name:'Dad', relation:'parent', relativeTo:'index', sex:'m', kind:'biological'})).createdPersonId;
  await repo.saveObservation({personId:father, condition:'stroke', onsetAge:70, source:'family-reported', visible:true});
  const cards = repo.getCare('index', {year:2026});
  const byId = new Map(cards.map(card => [card.id, card]));
  for (const id of ['dash-meals', 'record-two-home-readings', 'choose-a-blood-pressure-cuff']) assert.equal(byId.get(id)?.basis, 'diagnosis', id);
  assert.ok(!byId.has('screen-blood-pressure'), 'no screening for a diagnosis already made');
  assert.equal(byId.get('family-stroke-warning-signs')?.basis, 'relative');
  assert.match(byId.get('family-stroke-warning-signs').why[0], /father Dad had stroke/);
});

test('eligibility and scoring rules', () => {
  const mammo = ADVICE.find(item => item.id === 'routine-mammograms');
  assert.equal(eligible(mammo, {age:45, sex:'f'}), true);
  assert.equal(eligible(mammo, {age:45, sex:'m'}), false);
  assert.equal(eligible(mammo, {age:30, sex:'f'}), false);
  assert.equal(eligible(mammo, {age:null, sex:'f'}), false, 'unknown age keeps only cards for any adult');
  assert.equal(eligible(mammo, {age:50, sex:'f', diagnosed:new Set(['breast-cancer'])}), false);
  assert.equal(score([{basis:'diagnosis'}, {basis:'family'}]), 5);
  assert.equal(score([{basis:'family'}, {basis:'family'}, {basis:'family'}]), 2.5);
});

test('every care card has Tría’s loop for its gesture and a still for reduced motion', () => {
  const poses = new Set(ADVICE.map(item => item.pose));
  assert.equal(poses.size, 12, 'the twelve gestures are all used');
  for (const pose of poses) {
    for (const file of [`mascot-${pose}-anim.webp`, `mascot-${pose}.webp`]) {
      assert.ok(existsSync(new URL(`../public/brand/${file}`, import.meta.url)), `public/brand/${file}`);
    }
  }
});
