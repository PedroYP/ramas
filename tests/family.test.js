import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import init, {RelateDb} from '@relate/relate-wasm';
import {evaluateKinship} from '../src/family/policy.js';
import {FamilyRepository} from '../src/family/repository.js';
import {FamilyWorkspaces} from '../src/family/workspaces.js';
import {KINSHIP_PATHS, query} from '../src/family/queries.js';
import {relationText, uncertainSibling} from '../src/ui/stage/graph-stage.js';

await init({module_or_path:await readFile(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm')))});

async function fixture(t) {
  const family = new RelateDb();
  const inboxes = new Map();
  const openInbox = async id => {
    if (!inboxes.has(id)) inboxes.set(id, new RelateDb());
    const db = inboxes.get(id);
    return {execute:db.execute.bind(db), free() {}};
  };
  t.after(() => {
    family.free();
    for (const db of inboxes.values()) db.free();
  });
  const repo = new FamilyRepository(family, openInbox, 'memory');
  await repo.init();
  return {repo, family, inboxes, openInbox};
}

test('Relate resolves directed biological paths, deduplicates siblings, and abstains on missing history', async t => {
  const {repo} = await fixture(t);
  const state = await repo.init(); // retrying bootstrap must not duplicate the case
  // Luis's family and Mía's adoptive sister Sofía join the example without new routes from Rosa.
  assert.equal(state.people.length, 12);
  assert.deepEqual(state.candidates.map(p => [p.id, p.degree]), [
    ['elena',1], ['mateo',1], ['mia',1], ['tomas',1], ['ana',2],
  ]);
  assert.deepEqual(state.candidates.find(p => p.id === 'ana').paths, [
    ['rosa','elena','tomas','ana'], ['rosa','mateo','tomas','ana'],
  ]);
  assert.deepEqual(state.excluded.map(p => [p.id, p.code]), [
    ['gloria','no_documented_path'], ['ramon','no_documented_path'], ['irene','unknown_history'],
    ['lucia','no_documented_path'], ['luis','no_documented_path'], ['sofia','no_documented_path'],
  ]);
});

test('a mixed unauthorized selection writes nothing and an empty selection delivers nothing', async t => {
  const {repo, inboxes} = await fixture(t);
  await assert.rejects(repo.approve(['ana','luis']), /ineligible recipient/);
  await assert.rejects(repo.approve(['irene']), /ineligible recipient/);
  assert.deepEqual((await repo.approve([])).notices, []);
  assert.equal(inboxes.size, 0);
});

test('repeat approval and revocation are idempotent, mailbox carries no pedigree', async t => {
  const {repo, inboxes} = await fixture(t);
  await repo.approve(['ana','ana']);
  await repo.approve(['ana']);
  const inbox = await repo.getInbox('ana');
  assert.equal(inbox.length, 1);
  assert.deepEqual(Object.keys(inbox[0]).sort(), ['id','message','source']);
  assert.deepEqual(query(inboxes.get('ana'), 'MATCH (p:Person) RETURN p.id AS id'), []);
  assert.deepEqual(await repo.getInbox('mia'), []);
  assert.deepEqual((await repo.revoke(['ana'])).notices, [{recipientId:'ana', status:'revoked', synced:true}]);
  await repo.revoke(['ana']);
  assert.deepEqual(await repo.getInbox('ana'), []);
});

test('editing a filiation invalidates an out-of-scope notice and restoring it requires a new approval', async t => {
  const {repo} = await fixture(t);
  await repo.approve(['ana','mia']);
  const adopted = await repo.toggleFiliation();
  assert.equal(adopted.filiation, 'adoptive');
  assert.equal(adopted.candidates.some(p => p.id === 'ana'), false);
  assert.deepEqual(await repo.getInbox('ana'), []);
  assert.equal((await repo.getInbox('mia')).length, 1);
  await repo.toggleFiliation();
  assert.deepEqual(await repo.getInbox('ana'), []);
  await repo.approve(['ana']);
  assert.equal((await repo.getInbox('ana')).length, 1);
});

test('each new authorization keeps its approved text and source through retries and later wording changes', async t => {
  const {repo, family, openInbox} = await fixture(t);
  const choices = repo.getState().noticeOptions;
  const general = choices.find(option => option.value === 'general').notice;
  const condition = choices.find(option => option.value === 'condition').notice;
  await assert.rejects(repo.approve(['ana'],'unrecognized'), /available notice texts/);
  assert.deepEqual(repo.getState().notices, []);
  repo.openInbox = async () => {throw new Error('storage interrupted');};
  await assert.rejects(repo.approve(['ana'],'general'), /storage interrupted/);
  const reopened = new FamilyRepository(family, openInbox, 'memory');
  await reopened.init();
  await reopened.approve(['ana','mia'],'condition');
  assert.deepEqual(await reopened.getInbox('ana'), [general]);
  assert.deepEqual(await reopened.getInbox('mia'), [condition]);
  await reopened.revoke(['ana']);
  await reopened.approve(['ana'],'condition');
  assert.deepEqual(await reopened.getInbox('ana'), [condition]);
  query(family, "MATCH (s:Person {id:'rosa'}), (r:Person {id:'mateo'}) CREATE (s)-[:NOTICE {status:'approved',synced:false}]->(r)");
  assert.deepEqual(await reopened.getInbox('mateo'), [condition]);
});

test('muting is stored by the recipient, blocks delivery and only restores a still-authorized notice', async t => {
  const {repo, family, inboxes, openInbox} = await fixture(t);
  await repo.setInboxMuted('ana', true);
  await repo.approve(['ana','mia'],'general');
  assert.deepEqual(await repo.getInboxView('ana'), {muted:true,notices:[]});
  assert.deepEqual(query(inboxes.get('ana'), 'MATCH (n:EducationalNotice) RETURN n.id AS id'), []);
  assert.equal((await repo.getInbox('mia')).length, 1);
  assert.deepEqual(query(family, 'MATCH (s:InboxSettings) RETURN s.muted AS muted'), []);
  const reopened = new FamilyRepository(family, openInbox, 'memory');
  await reopened.init();
  const allowed = await reopened.setInboxMuted('ana', false);
  assert.deepEqual(allowed, {muted:false,notices:await reopened.getInbox('mia')});
  await reopened.setInboxMuted('ana', true);
  await reopened.toggleFiliation(); // Adoption withdraws the active notice even while muted.
  assert.deepEqual(await reopened.setInboxMuted('ana', false), {muted:false,notices:[]});
  await reopened.setInboxMuted('ana', true);
  await reopened.reset();
  assert.deepEqual(await reopened.getInboxView('ana'), {muted:true,notices:[]});
  await assert.rejects(reopened.setInboxMuted('missing',true), /unavailable/);
});

test('interrupted outbox delivery is recovered by a fresh repository, including a revocation', async t => {
  const {repo, family, openInbox} = await fixture(t);
  repo.openInbox = async () => { throw new Error('temporary storage failure'); };
  await assert.rejects(repo.approve(['ana','mia']), /storage failure/);
  assert.ok(repo.getState().notices.every(n => !n.synced));
  const reopened = new FamilyRepository(family, openInbox, 'memory');
  await reopened.init();
  assert.equal((await reopened.getInbox('ana')).length, 1);
  assert.equal((await reopened.getInbox('mia')).length, 1);
  reopened.openInbox = repo.openInbox;
  await assert.rejects(reopened.revoke(['ana']), /storage failure/);
  const recovered = new FamilyRepository(family, openInbox, 'memory');
  await recovered.init();
  assert.deepEqual(await recovered.getInbox('ana'), []);
  assert.deepEqual((await recovered.reset()).notices, []);
  assert.deepEqual(await recovered.getInbox('mia'), []);
});

test('documented half siblings are degree two while a half uncle is outside the selected scope', async t => {
  const {repo, family} = await fixture(t);
  query(family, `MATCH (irene:Person {id:'irene'})
    CREATE (x:Person {id:'other-parent',name:'Other parent',generation:0,sex:'m'}),
           (x)-[:PARENT_OF {kind:'biological'}]->(irene)`);
  const fromRosa = repo.getState();
  assert.equal(fromRosa.candidates.find(p => p.id === 'irene').degree, 2);
  const fromAna = query(family, KINSHIP_PATHS, {subject:'ana'});
  const relativeToAna = evaluateKinship({...fromRosa, subject:'ana', paths:fromAna});
  assert.equal(relativeToAna.excluded.find(p => p.id === 'irene').code, 'outside_scope');
});

test('two cousin branches do not elevate the recipient into the FH notification rule', async t => {
  const {family, repo} = await fixture(t);
  query(family, `MATCH (luis:Person {id:'luis'}), (ana:Person {id:'ana'})
    CREATE (parent:Person {id:'lucia',name:'Lucía',sex:'f',generation:1}),
           (p:Person {id:'victor',name:'Víctor',sex:'m',generation:0}),
           (q:Person {id:'eva',name:'Eva',sex:'f',generation:0}),
           (p)-[:PARENT_OF {kind:'biological'}]->(luis),
           (q)-[:PARENT_OF {kind:'biological'}]->(luis),
           (p)-[:PARENT_OF {kind:'biological'}]->(parent),
           (q)-[:PARENT_OF {kind:'biological'}]->(parent),
           (parent)-[:PARENT_OF {kind:'biological'}]->(ana)`);
  const paths = query(family, KINSHIP_PATHS, {subject:'ana'});
  assert.equal(paths.filter(row => row.id === 'mia').length, 4);
  const verdicts = evaluateKinship({...repo.getState(), subject:'ana', paths});
  const excluded = verdicts.excluded.find(p => p.id === 'mia');
  assert.equal(excluded.code, 'outside_scope');
  assert.equal(excluded.paths.length, 4);
});

test('a relationship without confirmed index evidence withholds and revokes simulated notices', async t => {
  const {repo, family} = await fixture(t);
  await repo.approve(['ana']);
  query(family, "MATCH (:Person {id:'rosa'})-[e:HAS]->(:Condition {id:'fh'}) SET e.confirmed = false");
  const state = await repo.refresh();
  assert.equal(state.candidates.length, 0);
  assert.equal(state.excluded.find(p => p.id === 'ana').code, 'case_unconfirmed');
  assert.deepEqual(await repo.getInbox('ana'), []);
  await assert.rejects(repo.approve(['ana']), /ineligible recipient/);
});

test('the English copy upgrade preserves edits, names and consent and resumes interrupted mailbox updates', async t => {
  const {repo, family, inboxes, openInbox} = await fixture(t);
  await repo.approve(['ana','mia']);
  await repo.toggleFiliation(); // Ana is now ineligible and her notice is revoked.
  query(family, "MATCH (c:DemoCase {id:'ramas-family'}) SET c.version = 1");
  query(family, "MATCH (c:Condition {id:'fh'}) SET c.label = 'legacy condition label'");
  query(family, "MATCH (g:Guideline {id:'fh-contact-v1'}) SET g.title = 'legacy guideline title'");
  query(inboxes.get('mia'), "MATCH (n:EducationalNotice) SET n.message = 'legacy notice copy'");

  const interrupted = new FamilyRepository(family, async () => { throw new Error('temporary storage failure'); }, 'memory');
  await assert.rejects(interrupted.init(), /temporary storage failure/);
  const reopened = new FamilyRepository(family, openInbox, 'memory');
  const upgraded = await reopened.init();
  assert.equal(upgraded.filiation, 'adoptive');
  assert.equal(upgraded.people.find(p => p.id === 'mia').name, 'Mía');
  assert.equal(upgraded.evidence.condition, 'Familial hypercholesterolemia');
  assert.match(upgraded.guideline.title, /Sharing a family health condition/);
  assert.deepEqual(upgraded.notices, [
    {recipientId:'ana', status:'revoked', synced:true},
    {recipientId:'mia', status:'approved', synced:true},
  ]);
  assert.deepEqual(await reopened.getInbox('ana'), []);
  const messages = await reopened.getInbox('mia');
  assert.equal(messages.length, 1);
  assert.equal(messages[0].id, 'family-education-v1');
  assert.match(messages[0].message, /A family member has shared/);
  await reopened.init();
  assert.deepEqual(await reopened.getInbox('mia'), messages);
});

function personalFixture(t) {
  const stores = new Map();
  const prefs = {value:null, async read() { return this.value; }, async write(value) { this.value = value; }};
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new RelateDb());
    const db = stores.get(name);
    return {execute:db.execute.bind(db), reset:db.reset.bind(db), free() {}};
  };
  t.after(() => { for (const db of stores.values()) db.free(); });
  return {stores, prefs, open, manager:new FamilyWorkspaces(open, prefs, 'memory')};
}

test('personal trees, active selection and inboxes remain separate when switching workspaces', async t => {
  const {manager, open, prefs} = personalFixture(t);
  assert.equal((await manager.init()).hasPersonal, false);
  await manager.repo.approve(['ana']);
  const created = await manager.switchTo('personal', {name:'Morgan'});
  assert.equal(created.profile, 'index');
  assert.equal(created.hasPersonal, true);
  assert.deepEqual(created.people.map(p => p.name), ['Morgan']);
  assert.equal(created.evidence.confirmed, false);
  await assert.rejects(manager.switchTo('personal', {name:'Someone else'}), /already exists/);
  const added = await manager.repo.addPerson({name:'Sam', relativeTo:'index', relation:'child', sex:'unspecified'});
  const id = added.createdPersonId;
  assert.equal(added.relationships[0].relationship, 'child');
  assert.deepEqual(added.candidates, []);
  await assert.rejects(manager.repo.approve([id]), /ineligible/);
  assert.deepEqual((await manager.repo.setEvidence('confirmed')).candidates.map(p => p.id), [id]);
  await manager.repo.approve([id]);
  const restored = await manager.switchTo('demo');
  assert.equal(restored.people.length, 12);
  assert.equal((await manager.repo.getInbox('ana')).length, 1);
  await assert.rejects(manager.repo.getInbox(id), /unavailable/);
  await manager.switchTo('personal');
  const reopened = new FamilyWorkspaces(open, prefs, 'memory');
  assert.equal((await reopened.init()).workspace, 'personal');
  assert.equal((await reopened.repo.getInbox(id)).length, 1);
  await reopened.repo.setEvidence('unknown');
  assert.deepEqual(await reopened.repo.getInbox(id), []);
  await assert.rejects(reopened.repo.reset(), /example tree/);
});

test('personal link writes validate cycles, biological parents, duplicate links and member IDs atomically', async t => {
  const {manager} = personalFixture(t);
  await manager.init();
  await manager.switchTo('personal', {name:'Index'});
  const repo = manager.repo;
  const add = (name, relation, relativeTo = 'index', kind = 'biological') => repo.addPerson({name, relation, relativeTo, kind});
  const first = (await add('First parent','parent')).createdPersonId;
  await add('Second parent','parent');
  await assert.rejects(add('Third parent','parent'), /Two biological parents/);
  await add('Adoptive parent','parent','index','adoptive');
  const child = (await add('Child','child')).createdPersonId;
  await assert.rejects(repo.linkPeople({personId:child,relativeTo:first,relation:'parent'}), /own ancestor/);
  await assert.rejects(repo.linkPeople({personId:first,relativeTo:'index',relation:'parent'}), /already have a parent link/);
  await assert.rejects(repo.linkPeople({personId:first,relativeTo:first,relation:'partner'}), /different people/);
  await assert.rejects(add('Orphan','partner','missing'), /Choose someone/);
  await assert.rejects(add('\n','partner'), /Enter a name/);
  const partner = (await add('Partner','partner')).createdPersonId;
  await repo.linkPeople({personId:partner,relativeTo:child,relation:'parent'});
  await assert.rejects(repo.linkPeople({personId:'index',relativeTo:partner,relation:'partner'}), /already have a partner link/);
  assert.equal(repo.getState().people.length, 6);
  assert.equal(repo.getState().edges.length, 5);
  assert.equal(repo.getRelationships(child).find(p => p.id === first).relationship, 'grandparent');
});

test('reported observations can be corrected or hidden and never independently authorize outreach', async t => {
  const {manager} = personalFixture(t);
  await manager.init();
  await manager.switchTo('personal', {name:'Morgan'});
  const repo = manager.repo;
  const input = {personId:'index', condition:'fh', source:'record-reviewed', onsetAge:24, visible:true};
  const saved = await repo.saveObservation(input);
  assert.equal(saved.evidence.confirmed, false);
  const {id} = saved.observations[0];
  assert.deepEqual(saved.observations, [{id,...input,privateRequest:false}]);
  const corrected = await repo.saveObservation({...input, id, condition:'high-cholesterol', onsetAge:null, visible:false});
  assert.equal(corrected.observations.length, 1);
  assert.equal(corrected.observations[0].visible, false);
  assert.equal(corrected.observations[0].onsetAge, null);
  await assert.rejects(repo.saveObservation({...input, personId:'missing'}), /Choose someone/);
  await assert.rejects(repo.saveObservation({...input, onsetAge:-1}), /age at onset/);
  await assert.rejects(repo.saveObservation({...input, source:'unknown'}), /Choose a source/);
  assert.deepEqual((await repo.removeObservation(id)).observations, []);
});

test('correcting a person and their parent link preserves their identity and recalculates consent', async t => {
  const {manager} = personalFixture(t);
  await manager.init();
  await manager.switchTo('personal', {name:'Lee'});
  const repo = manager.repo;
  const relative = await repo.addPerson({name:'Jan',relation:'parent',relativeTo:'index'});
  const parent = relative.createdPersonId;
  await repo.setEvidence('confirmed');
  await repo.approve([parent]);
  const edited = await repo.updatePerson({id:parent, name:'Jane', sex:'f'});
  assert.equal(edited.candidates[0].relationship, 'mother');
  assert.equal(edited.candidates[0].name, 'Jane');
  assert.equal((await repo.getInbox(parent)).length, 1);
  await repo.updateParentLink({parent, child:'index', kind:'adoptive'});
  assert.deepEqual(await repo.getInbox(parent), []);
  await repo.addPerson({name:'Mo',relation:'parent',relativeTo:'index'});
  await repo.addPerson({name:'Lou',relation:'parent',relativeTo:'index'});
  await assert.rejects(repo.updateParentLink({parent,child:'index',kind:'biological'}), /Two biological parents/);
  assert.equal(repo.getState().edges.find(e => e.parent === parent).kind, 'adoptive');
});

test('restricting a branch retains alternate routes and revokes inaccessible inboxes', async t => {
  const {repo} = await fixture(t);
  await repo.approve(['ana','mia']);
  const limited = await repo.setBranches(['mateo']);
  assert.deepEqual(limited.candidates.find(p => p.id === 'ana').paths, [['rosa','mateo','tomas','ana']]);
  assert.equal(limited.excluded.find(p => p.id === 'mia').code, 'restricted_branch');
  assert.equal((await repo.getInbox('ana')).length, 1);
  assert.deepEqual(await repo.getInbox('mia'), []);
  await assert.rejects(repo.setBranches(['ana']), /connected/);
  assert.deepEqual((await repo.setBranches([])).candidates, []);
  assert.deepEqual(await repo.getInbox('ana'), []);
  await assert.rejects(repo.approve(['ana']), /ineligible/);
  const restored = await repo.setBranches(null);
  assert.deepEqual(restored.candidates.find(p => p.id === 'ana').paths, [
    ['rosa','elena','tomas','ana'], ['rosa','mateo','tomas','ana']
  ]);
  assert.equal(restored.notices.find(n => n.recipientId === 'ana').status, 'revoked');
  assert.deepEqual(await repo.getInbox('ana'), []);
  await repo.approve(['ana']);
  assert.equal((await repo.getInbox('ana')).length, 1);
});


test('a caregiver or clinician keeps several family trees, each with its own store and inboxes', async t => {
  const {manager, open, prefs} = personalFixture(t);
  await manager.init();
  const mine = await manager.createTree({name:'Morgan', title:'My family', role:'self'});
  assert.equal(mine.treeId, 'personal');
  const patient = await manager.createTree({name:'Avery', title:'Avery Quispe', role:'clinician'});
  assert.match(patient.treeId, /^t-[a-f0-9]{16}$/);
  assert.deepEqual(patient.trees.map(tree => [tree.title, tree.role]), [['My family', 'self'], ['Avery Quispe', 'clinician']]);
  assert.deepEqual(patient.people.map(person => person.name), ['Avery']);
  const child = (await manager.repo.addPerson({name:'Kim', relation:'child', relativeTo:'index'})).createdPersonId;
  await manager.repo.setEvidence('confirmed', 'lynch');
  await manager.repo.approve([child]);
  const back = await manager.switchTo('personal');
  assert.deepEqual(back.people.map(person => person.name), ['Morgan']);
  await assert.rejects(manager.repo.getInbox(child), /unavailable/);
  const renamed = await manager.renameTree(patient.treeId, {title:'Quispe family'});
  assert.equal(renamed.trees.find(tree => tree.id === patient.treeId).title, 'Quispe family');
  const reopened = new FamilyWorkspaces(open, prefs, 'memory');
  await reopened.init();
  const again = await reopened.switchTo(patient.treeId);
  assert.equal(again.evidence.conditionId, 'lynch');
  assert.equal((await reopened.repo.getInbox(child)).length, 1);
  await assert.rejects(manager.createTree({name:'X', role:'boss'}), /whose family tree/);
});

test('a sibling joins through the parents already recorded, as a full or half sibling', async t => {
  const {manager} = personalFixture(t);
  await manager.init();
  await manager.createTree({name:'Index', title:'Siblings'});
  const repo = manager.repo;
  await assert.rejects(repo.addPerson({name:'Early', relation:'sibling', relativeTo:'index'}), /Add a parent of Index first/);
  const mother = (await repo.addPerson({name:'Mother', relation:'parent', relativeTo:'index', sex:'f'})).createdPersonId;
  await repo.addPerson({name:'Father', relation:'parent', relativeTo:'index', sex:'m'});
  const full = (await repo.addPerson({name:'Full', relation:'sibling', relativeTo:'index', sex:'f', birthYear:1990})).createdPersonId;
  const half = (await repo.addPerson({name:'Half', relation:'sibling', relativeTo:'index', siblingType:'half', sharedParent:mother})).createdPersonId;
  const state = repo.getState();
  assert.equal(state.edges.filter(edge => edge.child === full).length, 2);
  assert.deepEqual(state.edges.filter(edge => edge.child === half).map(edge => edge.parent), [mother]);
  assert.equal(repo.getRelationships('index').find(person => person.id === full).relationship, 'sister');
  // With only one recorded parent, Ramas cannot tell a half sibling from a full one, so it asks for more history.
  assert.equal(state.excluded.find(person => person.id === half).code, 'unknown_history');
  assert.equal(state.people.find(person => person.id === full).birthYear, 1990);
});

test('relatives read through a nearer person, and a sibling with an unrecorded parent reads as sister or half-sister', async t => {
  const {repo} = await fixture(t);
  const state = repo.getState();
  const person = id => state.people.find(item => item.id === id);
  assert.equal(relationText(person('irene'), state, true), 'Elena’s daughter · Rosa’s sister or half-sister (father not recorded)');
  assert.equal(relationText(person('irene'), state), 'Elena’s daughter');
  assert.equal(uncertainSibling(person('tomas'), state), null);
  assert.equal(relationText(person('gloria'), state, true), 'Luis’s mother · Rosa’s mother-in-law');
  // The kinship rule itself is unchanged: Irene still waits for her father to be recorded.
  assert.equal(state.excluded.find(item => item.id === 'irene').code, 'unknown_history');
});
