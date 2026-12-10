import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import init, {RelateDb} from '@relate/relate-wasm';
import {FamilyRepository} from '../src/family/repository.js';
import {FamilyWorkspaces} from '../src/family/workspaces.js';
import {query, read, transaction} from '../src/family/queries.js';
import {SEED_QUERY} from '../src/family/seed.js';
import {buildVisit, visitSignals} from '../src/care/summary.js';
import {kinRings} from '../src/care/kin-rings.js';
import {observationsFor} from '../src/care/summary.js';

await init({module_or_path:await readFile(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm')))});

async function demo(t) {
  const family = new RelateDb();
  const inboxes = new Map();
  const openInbox = async id => {
    if (!inboxes.has(id)) inboxes.set(id, new RelateDb());
    const db = inboxes.get(id);
    return {execute:db.execute.bind(db), free() {}};
  };
  t.after(() => { family.free(); for (const db of inboxes.values()) db.free(); });
  const repo = new FamilyRepository(family, openInbox, 'memory');
  await repo.init();
  return {repo, family};
}

async function personal(t, name = 'Index') {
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
  await manager.switchTo('personal', {name, sex:'f'});
  const repo = manager.repo;
  const add = async (who, relation, relativeTo = 'index', sex = 'unspecified', kind = 'biological') =>
    (await repo.addPerson({name:who, relation, relativeTo, sex, kind})).createdPersonId;
  const history = (personId, condition, onsetAge = null) =>
    repo.saveObservation({personId, condition, onsetAge, source:'family-reported', visible:true});
  return {repo, add, history};
}

const signal = (result, id) => result.signals.find(item => item.id === id);
const verdicts = result => Object.fromEntries(result.signals.map(item => [item.id, item.verdict]));

test('one statement crosses rule, ontology, history and kinship layers for Rosa', async t => {
  const {repo} = await demo(t);
  const rosa = repo.getSignals('rosa');
  assert.match(rosa.query, /\[:COUNTS\][\s\S]*\[:IS_A\*0\.\.2\][\s\S]*\[:OF\][\s\S]*\[:PARENT_OF\*0\.\.3\]/);
  assert.ok(rosa.rowCount > 0);
  assert.deepEqual(verdicts(rosa), {
    'ascvd-premature-fdr':'signal', 'crc-fdr':'signal', 'hboc-fhs7':'signal',
    'lynch-amsterdam-ii':'signal', 't2d-fdr':'signal',
  });
  // Rosa is 51 and records an ancestry ADA lists as higher risk: testing from 35 applies.
  assert.equal(signal(rosa, 't2d-fdr').detail.reason, 'age');
  const heart = signal(rosa, 'ascvd-premature-fdr').evidence[0];
  assert.equal(heart.relative, 'mateo');
  assert.deepEqual(heart.ontology, ['heart-disease', 'ascvd']);
  assert.deepEqual(heart.path, ['rosa', 'mateo']);
  // Two affected parents and siblings: ten years before Tomás's diagnosis at 47.
  assert.equal(signal(rosa, 'crc-fdr').detail.startAge, 37);
  const lynch = signal(rosa, 'lynch-amsterdam-ii');
  assert.equal(lynch.pattern.hub, 'elena');
  assert.deepEqual([...lynch.pattern.affected].sort(), ['elena', 'irene', 'tomas']);
  assert.ok(lynch.missing.some(item => /pathology/i.test(item)));
  assert.ok(signal(rosa, 'hboc-fhs7').answers[6].positive);
  for (const item of rosa.signals) {
    assert.equal(item.review, 'not-clinically-reviewed');
    assert.ok(item.guidelines.length > 0 && item.guidelines.every(g => /^https:\/\//.test(g.url)));
  }
});

test('the same family reads differently for Ana, Mía and Luis', async t => {
  const {repo} = await demo(t);
  const ana = repo.getSignals('ana');
  assert.equal(signal(ana, 'ascvd-premature-fdr').verdict, 'no_signal');
  assert.match(signal(ana, 'ascvd-premature-fdr').summary, /Mateo \(grandfather\)/);
  assert.equal(signal(ana, 'crc-fdr').detail.startAge, 37);
  assert.deepEqual(signal(ana, 'crc-fdr').evidence.map(item => item.relative), ['tomas']);
  assert.equal(signal(ana, 'lynch-amsterdam-ii').verdict, 'signal');
  const mia = repo.getSignals('mia');
  assert.equal(signal(mia, 'crc-fdr').verdict, 'no_signal');
  assert.equal(signal(mia, 'lynch-amsterdam-ii').verdict, 'signal');
  // Luis shares a daughter with Rosa, not ancestry: Rosa's family history never reaches him,
  // while his own parents' history does.
  const luis = repo.getSignals('luis');
  assert.ok(luis.rows.every(row => !['elena', 'mateo', 'tomas', 'irene'].includes(row.relative)));
  assert.deepEqual(signal(luis, 'ascvd-premature-fdr').evidence.map(item => item.relative), ['ramon']);
  assert.equal(signal(luis, 'crc-fdr').verdict, 'no_signal');
});

test('Mía reads both sides of her family and Sofía, adopted, reads neither', async t => {
  const {repo} = await demo(t);
  const mia = repo.getSignals('mia');
  assert.equal(signal(mia, 'lynch-amsterdam-ii').verdict, 'signal');
  const hboc = signal(mia, 'hboc-fhs7');
  assert.equal(hboc.verdict, 'signal');
  assert.ok(hboc.founder, 'USPSTF ancestry criterion for Ashkenazi Jewish ancestry');
  assert.ok(hboc.answers[4].positive, 'Gloria had breast cancer before 50');
  assert.ok(hboc.answers[5].positive, 'Gloria and Lucía: two relatives with breast or ovarian cancer');
  assert.equal(signal(mia, 'ascvd-premature-fdr').verdict, 'no_signal', 'Ramón is her grandfather');
  const sofia = repo.getSignals('sofia');
  assert.equal(sofia.context.adoptiveOnly, true);
  assert.equal(sofia.rowCount, 0);
  assert.ok(sofia.signals.filter(item => item.id !== 't2d-fdr').every(item => item.verdict === 'no_signal'));
});

test('changing any single layer changes the verdict and its explanation', async t => {
  const {repo, family} = await demo(t);
  // Layer 1: Ana's parent link becomes adoptive, so no biological route reaches her family history.
  await repo.toggleFiliation();
  const adopted = repo.getSignals('ana');
  assert.equal(signal(adopted, 'crc-fdr').verdict, 'no_signal');
  assert.equal(signal(adopted, 'lynch-amsterdam-ii').verdict, 'no_signal');
  await repo.toggleFiliation();
  // Layer 2: the age at onset crosses the guideline threshold for men.
  const entry = {id:'demo-mateo-heart', personId:'mateo', condition:'heart-disease', source:'family-reported', visible:true};
  await repo.saveObservation({...entry, onsetAge:54});
  assert.equal(signal(repo.getSignals('rosa'), 'ascvd-premature-fdr').verdict, 'signal');
  await repo.saveObservation({...entry, onsetAge:55});
  assert.equal(signal(repo.getSignals('rosa'), 'ascvd-premature-fdr').verdict, 'no_signal');
  await repo.saveObservation({...entry, onsetAge:null});
  const unknown = signal(repo.getSignals('rosa'), 'ascvd-premature-fdr');
  assert.equal(unknown.verdict, 'incomplete');
  assert.match(unknown.missing[0], /Age at onset for Mateo/);
  await repo.saveObservation({...entry, onsetAge:52});
  // Layer 3: without the ontology link, a heart attack no longer counts as ASCVD.
  query(family, "MATCH (:Condition {id:'heart-disease'})-[r:IS_A]->(:Condition {id:'ascvd'}) DELETE r");
  assert.equal(signal(repo.getSignals('rosa'), 'ascvd-premature-fdr').verdict, 'no_signal');
  query(family, "MATCH (a:Condition {id:'heart-disease'}), (b:Condition {id:'ascvd'}) CREATE (a)-[:IS_A {source:'acc-aha-2019'}]->(b)");
  // Layer 4: the threshold is a property of the rule node, not a constant in code.
  query(family, "MATCH (r:Rule {id:'ascvd-premature-fdr'}) SET r.maleOnsetBefore = 50");
  assert.equal(signal(repo.getSignals('rosa'), 'ascvd-premature-fdr').verdict, 'no_signal');
  query(family, "MATCH (r:Rule {id:'ascvd-premature-fdr'}) SET r.maleOnsetBefore = 55");
  assert.equal(signal(repo.getSignals('rosa'), 'ascvd-premature-fdr').verdict, 'signal');
});

test('a relative’s privacy request removes their entry from every signal', async t => {
  const {repo} = await demo(t);
  await repo.hideReviewedObservation({id:'demo-mateo-heart', personId:'mateo'});
  assert.equal(signal(repo.getSignals('rosa'), 'ascvd-premature-fdr').verdict, 'no_signal');
});

test('premature cardiovascular disease uses the female threshold of 65', async t => {
  const {repo, add, history} = await personal(t);
  const mother = await add('Mother', 'parent', 'index', 'f');
  await history(mother, 'stroke', 64);
  const early = signal(repo.getSignals('index'), 'ascvd-premature-fdr');
  assert.equal(early.verdict, 'signal');
  assert.deepEqual(early.evidence[0].ontology, ['stroke', 'ascvd']);
  const saved = repo.getState().observations[0];
  await repo.saveObservation({...saved, onsetAge:65});
  assert.equal(signal(repo.getSignals('index'), 'ascvd-premature-fdr').verdict, 'no_signal');
});

test('colorectal screening follows the age and number of affected first-degree relatives', async t => {
  const {repo, add, history} = await personal(t);
  const father = await add('Father', 'parent', 'index', 'm');
  await history(father, 'colorectal-cancer', 64);
  const older = signal(repo.getSignals('index'), 'crc-fdr');
  assert.equal(older.verdict, 'signal');
  assert.equal(older.detail.startAge, 40);
  const [entry] = repo.getState().observations;
  await repo.saveObservation({...entry, onsetAge:59});
  assert.equal(signal(repo.getSignals('index'), 'crc-fdr').detail.startAge, 40);
  await repo.saveObservation({...entry, onsetAge:45});
  assert.equal(signal(repo.getSignals('index'), 'crc-fdr').detail.startAge, 35);
  await repo.saveObservation({...entry, onsetAge:null});
  assert.equal(signal(repo.getSignals('index'), 'crc-fdr').verdict, 'incomplete');
  // A grandparent alone does not meet the first-degree criterion.
  await repo.removeObservation(entry.id);
  const grandparent = await add('Grandparent', 'parent', father, 'f');
  await history(grandparent, 'colorectal-cancer', 50);
  const distant = signal(repo.getSignals('index'), 'crc-fdr');
  assert.equal(distant.verdict, 'no_signal');
  assert.match(distant.summary, /grandmother/);
});

test('Amsterdam II requires two successive generations, not three affected siblings', async t => {
  const {repo, add, history} = await personal(t);
  const mother = await add('Mother', 'parent', 'index', 'f');
  const father = await add('Father', 'parent', 'index', 'm');
  const sister = await add('Sister', 'child', mother, 'f');
  await repo.linkPeople({personId:father, relativeTo:sister, relation:'parent'});
  const brother = await add('Brother', 'child', mother, 'm');
  await repo.linkPeople({personId:father, relativeTo:brother, relation:'parent'});
  await history('index', 'endometrial-cancer', 44);
  await history(sister, 'colorectal-cancer', 52);
  await history(brother, 'small-bowel-cancer', 61);
  const siblings = signal(repo.getSignals('index'), 'lynch-amsterdam-ii');
  assert.equal(siblings.verdict, 'no_signal');
  assert.equal(siblings.criteria.find(item => /generations/.test(item.criterion)).met, false);
  await history(mother, 'colorectal-cancer', 66);
  const family = signal(repo.getSignals('index'), 'lynch-amsterdam-ii');
  assert.equal(family.verdict, 'signal');
  assert.equal(family.pattern.affected.length, 4);
});

test('FHS-7 counts a man with breast cancer and asks for what it cannot check', async t => {
  const {repo, add, history} = await personal(t);
  const aunt = await add('Aunt', 'child', await add('Grandmother', 'parent', await add('Mother', 'parent', 'index', 'f'), 'f'), 'f');
  await history(aunt, 'breast-cancer', null);
  const unknown = signal(repo.getSignals('index'), 'hboc-fhs7');
  assert.equal(unknown.verdict, 'incomplete');
  assert.ok(unknown.missing.some(item => /both breasts/.test(item)));
  const uncle = await add('Uncle', 'child', repo.getState().people.find(p => p.name === 'Grandmother').id, 'm');
  await history(uncle, 'breast-cancer', 61);
  const male = signal(repo.getSignals('index'), 'hboc-fhs7');
  assert.equal(male.verdict, 'signal');
  assert.ok(male.answers[2].positive);
  assert.ok(male.answers[5].positive);
});

test('type 2 diabetes testing follows ADA age, weight and ancestry criteria', async t => {
  const {repo, add, history} = await personal(t);
  await history(await add('Mother', 'parent', 'index', 'f'), 'type2-diabetes', 50);
  const unknown = signal(repo.getSignals('index'), 't2d-fdr');
  assert.equal(unknown.verdict, 'incomplete');
  assert.deepEqual(unknown.missing, ['Year of birth', 'Height and weight']);
  const year = new Date().getFullYear();
  await repo.updatePerson({id:'index', name:'Index', sex:'f', birthYear:year - 30, heightCm:165, weightKg:60});
  const lean = signal(repo.getSignals('index'), 't2d-fdr');
  assert.equal(lean.verdict, 'no_signal');
  assert.match(lean.summary, /below the 25 that the American Diabetes Association \(ADA\) uses/);
  // With Asian ancestry ADA lowers the threshold to 23: 64 kg at 165 cm is a body-mass index of 23.5.
  await repo.updatePerson({id:'index', name:'Index', sex:'f', weightKg:64, ancestry:['asian']});
  const asian = signal(repo.getSignals('index'), 't2d-fdr');
  assert.equal(asian.verdict, 'signal');
  assert.equal(asian.detail.threshold, 23);
  await repo.updatePerson({id:'index', name:'Index', sex:'f', weightKg:60, ancestry:[], birthYear:year - 40});
  const older = signal(repo.getSignals('index'), 't2d-fdr');
  assert.equal(older.verdict, 'signal');
  assert.equal(older.detail.reason, 'age');
  await repo.updatePerson({id:'index', name:'Index', sex:'f', birthYear:year - 12});
  assert.equal(signal(repo.getSignals('index'), 't2d-fdr').verdict, 'incomplete');
});

test('the index condition can be any tier 1 syndrome and changing it withdraws named notices', async t => {
  const {repo, add} = await personal(t);
  const child = await add('Child', 'child', 'index', 'f');
  const hboc = await repo.setEvidence('confirmed', 'hboc');
  assert.equal(hboc.evidence.conditionId, 'hboc');
  assert.equal(hboc.evidence.rule, 'cascade-hboc');
  assert.match(hboc.noticePreview.message, /hereditary breast and ovarian cancer/);
  await repo.approve([child]);
  assert.match((await repo.getInbox(child))[0].message, /hereditary breast and ovarian cancer/);
  const lynch = await repo.setEvidence('confirmed', 'lynch');
  assert.equal(lynch.evidence.conditionId, 'lynch');
  assert.equal(lynch.notices.find(n => n.recipientId === child).status, 'revoked');
  assert.deepEqual(await repo.getInbox(child), []);
  await assert.rejects(repo.setEvidence('confirmed', 'stroke'), /cascade rule/);
});

test('a version 2 store gains the clinical layers without losing its history', async t => {
  const family = new RelateDb();
  t.after(() => family.free());
  query(family, SEED_QUERY.replace("version:3", "version:2"));
  query(family, `MATCH (p:Person {id:'elena'}) CREATE (p)-[:REPORTED_HISTORY]->(:HealthObservation
    {id:'legacy', condition:'stroke', source:'family-reported', onsetAge:60, visible:true, privateRequest:false})`);
  const repo = new FamilyRepository(family, async () => ({execute() { return '{"rows":[]}'; }, free() {}}), 'memory');
  const state = await repo.init();
  assert.equal(query(family, "MATCH (c:DemoCase) RETURN c.version AS v")[0].v, 4);
  assert.equal(query(family, "MATCH (:HealthObservation {id:'legacy'})-[:OF]->(c) RETURN c.id AS id")[0].id, 'stroke');
  assert.equal(state.observations.length, 9);
  assert.equal(state.people.length, 12);
  assert.equal(state.candidates.find(p => p.id === 'ana').paths.length, 2);
  // Reopening does not reseed history the family already has.
  await repo.removeObservation('demo-irene-endometrial');
  await new FamilyRepository(family, repo.openInbox, 'memory').init();
  assert.equal(repo.getState().observations.length, 8);
});

test('conditions are found by any common name, tolerating typos, inside Relate', async t => {
  const {repo} = await demo(t);
  assert.equal(repo.searchConditions('colon')[0].id, 'colorectal-cancer');
  assert.equal(repo.searchConditions('herat attack')[0].id, 'heart-disease');
  assert.equal(repo.searchConditions('BRCA2')[0].id, 'hboc');
  assert.deepEqual(repo.searchConditions('ASCVD'), []);
});

test('removing a relative deletes their history and withdraws their notice, but never the index person', async t => {
  const {repo} = await demo(t);
  await repo.approve(['mia']);
  await assert.rejects(repo.removePerson('rosa'), /index person/);
  const after = await repo.removePerson('gloria');
  assert.equal(after.people.length, 11);
  assert.ok(!after.observations.some(item => item.personId === 'gloria'));
  assert.ok(!after.edges.some(edge => edge.parent === 'gloria' || edge.child === 'gloria'));
  await repo.removePerson('mia');
  assert.deepEqual(await repo.getInbox('mia').catch(() => []), []);
  assert.ok(!repo.getState().candidates.some(person => person.id === 'mia'));
});

test('every condition, rule, guideline and layer has a cited explanation', async () => {
  const {explain} = await import('../src/family/explanations.js');
  const {CONDITION_CATALOG, GUIDELINES, RULES} = await import('../src/family/catalog.js');
  const keys = [...CONDITION_CATALOG.map(item => 'condition:' + item.id), ...RULES.map(item => 'rule:' + item.id),
    ...GUIDELINES.map(item => 'guideline:' + item.id), 'layer:1', 'layer:2', 'layer:3', 'layer:4', 'layer:5',
    ...(await import('../src/family/care-catalog.js')).ADVICE.map(item => 'advice:' + item.id)];
  for (const key of keys) {
    const card = explain(key);
    assert.ok(card, key);
    assert.ok(card.what.length > 20, key + ' has plain words');
    assert.ok(card.pro.length > 0, key + ' has a professional note');
    for (const item of card.sources) assert.match(item.url, /^https:\/\//, key);
    if (!key.startsWith('layer:')) assert.ok(card.sources.length > 0, key + ' cites a source');
  }
  assert.equal(explain('condition:unknown'), null);
});

test('a person’s own risk factors, read from the ontology, count toward the ADA diabetes test', async t => {
  const {repo, history} = await personal(t);
  const year = new Date().getFullYear();
  // No relative with diabetes and no higher-risk ancestry: nothing to check.
  await repo.updatePerson({id:'index', name:'Index', sex:'f', birthYear:year - 30, heightCm:165, weightKg:74});
  assert.equal(signal(repo.getSignals('index'), 't2d-fdr').verdict, 'no_signal');
  // High blood pressure is a risk factor (RISK_FACTOR_FOR in the graph); with a BMI of 27 the test is due.
  await history('index', 'hypertension', 28);
  const pressure = signal(repo.getSignals('index'), 't2d-fdr');
  assert.equal(pressure.verdict, 'signal');
  assert.equal(pressure.detail.reason, 'bmi');
  assert.match(pressure.headline, /^Your high blood pressure: a diabetes test is due$/);
  assert.match(pressure.summary, /your own recorded high blood pressure/);
  assert.deepEqual(pressure.ownFactors.map(item => [item.factor, item.source]), [['hypertension', 'ada-2026-s2']]);
  // Below the BMI threshold and under 35, a risk factor alone is not enough.
  await repo.updatePerson({id:'index', name:'Index', sex:'f', weightKg:60});
  assert.equal(signal(repo.getSignals('index'), 't2d-fdr').verdict, 'no_signal');
  // Unknown age and weight: incomplete, never a guess.
  await repo.updatePerson({id:'index', name:'Index', sex:'f', birthYear:'', heightCm:'', weightKg:''});
  const unknown = signal(repo.getSignals('index'), 't2d-fdr');
  assert.equal(unknown.verdict, 'incomplete');
  assert.deepEqual(unknown.missing, ['Year of birth', 'Height and weight']);
});

test('heart disease of one’s own counts as a cardiovascular risk factor through IS_A, and a child is referred to other criteria', async t => {
  const {repo, history} = await personal(t);
  const year = new Date().getFullYear();
  await repo.updatePerson({id:'index', name:'Index', sex:'m', birthYear:year - 40});
  await history('index', 'heart-disease', 38);
  const heart = signal(repo.getSignals('index'), 't2d-fdr');
  assert.equal(heart.verdict, 'signal');
  assert.equal(heart.detail.reason, 'age');
  assert.deepEqual(heart.ownFactors.map(item => [item.condition, item.factor]), [['heart-disease', 'ascvd']]);
  await repo.updatePerson({id:'index', name:'Index', sex:'m', birthYear:year - 15});
  assert.equal(signal(repo.getSignals('index'), 't2d-fdr').verdict, 'incomplete');
  // The ontology carries the new relationship type with its guideline.
  const edges = query(repo.db, "MATCH (a:Condition)-[r:RISK_FACTOR_FOR]->(b:Condition) RETURN a.id AS from, b.id AS to, r.source AS source ORDER BY from, to");
  assert.deepEqual(edges.map(edge => edge.from + '>' + edge.to), [
    'ascvd>type2-diabetes', 'high-cholesterol>ascvd', 'hypertension>ascvd', 'hypertension>type2-diabetes', 'pcos>type2-diabetes', 'type2-diabetes>ascvd']);
});

test('the visit brief shares signals and a pedigree without names, and leaves out signals resting on hidden entries', async t => {
  const {repo} = await demo(t);
  const state = repo.getState();
  const {signals} = repo.getSignals('rosa');
  const relationships = repo.getRelationships('rosa');
  const brief = buildVisit({state, patientId:'rosa', relationships, selected:[], signals});
  const text = JSON.stringify(brief);
  for (const name of ['Elena', 'Mateo', 'Tomás', 'Irene', 'Gloria', 'Ramón', 'Lucía', 'Luis', 'Ana', 'Mía', 'Sofía']) {
    assert.ok(!new RegExp(`(?<!\\p{L})${name}(?!\\p{L})`, 'u').test(text), `${name} must not appear without consent`);
  }
  assert.ok(!/"(elena|mateo|tomas|irene|gloria|ramon|lucia|luis|ana|mia|sofia)"/.test(text), 'no internal ids in the brief');
  const lynch = brief.signals.find(item => item.label.includes('Lynch'));
  assert.ok(lynch.evidence.some(item => item.relative === 'Sister or half-sister'));
  assert.match(lynch.summary, /^[A-Z0-9]/);
  const father = brief.genogram.symbols.find(item => item.lines.includes('Father'));
  assert.ok(father.deceased && father.affected && father.sex === 'm');
  assert.ok(brief.genogram.symbols.some(item => item.patient && item.lines[0] === 'Rosa'));
  assert.ok(brief.genogram.symbols.some(item => item.lines.includes('Partner’s mother')));
  // Hiding Irene's entry removes every signal that rests on it from the brief.
  const hidden = {...state, observations:state.observations.map(entry => entry.personId === 'irene' ? {...entry, visible:false} : entry)};
  const {items, withheld} = visitSignals(signals, {state:hidden, patientId:'rosa'});
  assert.ok(!items.some(item => item.label.includes('Lynch')));
  assert.ok(withheld >= 1);
  // Names appear only when the person chooses to include them; old briefs without signals still build.
  assert.ok(JSON.stringify(buildVisit({state, patientId:'rosa', relationships, selected:[], signals, includeNames:true})).includes('Irene'));
  assert.equal(buildVisit({state, patientId:'rosa', relationships, selected:[]}).signals, undefined);
});

test('the visit rings place relatives by degree, mark an uncertain sibling and keep non-blood family apart', async t => {
  const {repo} = await demo(t);
  const state = repo.getState();
  const model = kinRings({state, patientId:'rosa', kinship:repo.getKinship('rosa'), entries:observationsFor(state)});
  const ring = key => model.rings.find(item => item.key === key)?.people.map(item => item.person.id).sort();
  assert.deepEqual(ring('first'), ['elena', 'mateo', 'mia', 'tomas']);
  assert.deepEqual(ring('second'), ['ana', 'irene']);
  assert.deepEqual(ring('other'), ['gloria', 'lucia', 'luis', 'ramon', 'sofia']);
  assert.equal(model.rings.find(item => item.key === 'second').people.find(item => item.person.id === 'irene').uncertain, true);
  assert.deepEqual(model.own.map(entry => entry.condition), ['fh']);
  // Centred on Ana, her cousins' generation appears on a further ring.
  const ana = kinRings({state, patientId:'ana', kinship:repo.getKinship('ana'), entries:observationsFor(state)});
  assert.ok(ana.rings.some(item => item.key === 'further'));
});

test('Relate 1.6: a what-if runs inside a rolled-back transaction, reads refuse writes and a failed transaction leaves nothing', async t => {
  const {repo, family} = await demo(t);
  const preview = repo.previewFiliation();
  assert.equal(preview.before.kind, 'biological');
  assert.equal(preview.after.kind, 'adoptive');
  assert.equal(preview.before.eligible, true);
  assert.equal(preview.after.eligible, false);
  assert.deepEqual(preview.lost.map(item => item.id).sort(), ['crc-fdr', 'hboc-fhs7', 'lynch-amsterdam-ii']);
  assert.equal(preview.rolledBack, true);
  // Nothing was saved: the stored link is still biological and Ana still qualifies.
  assert.equal(repo.getState().filiation, 'biological');
  assert.ok(repo.getState().candidates.some(person => person.id === 'ana'));
  // A read-only statement is refused when it would write.
  assert.throws(() => read(family, "CREATE (:Probe {id:'x'})"));
  assert.equal(query(family, "MATCH (p:Probe) RETURN count(p) AS n")[0].n, 0);
  // A transaction that fails half-way commits none of its statements.
  assert.throws(() => transaction(family, () => {
    query(family, "CREATE (:Probe {id:'first'})");
    throw new Error('stop');
  }), /stop/);
  assert.equal(query(family, "MATCH (p:Probe) RETURN count(p) AS n")[0].n, 0);
});
