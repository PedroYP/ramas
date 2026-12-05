import test from 'node:test';
import assert from 'node:assert/strict';
import { createHouseholdClient, createPersonalHouseholds, epiWeek } from '../src/household.js';

test('epidemiological week boundaries use Sundays and span calendar years', () => {
  assert.equal(epiWeek('2025-01-01').id, '2025-W01');
  assert.equal(epiWeek('2024-12-29').id, '2025-W01');
  assert.equal(epiWeek('2026-01-03').id, '2025-W53');
  assert.equal(epiWeek('2026-01-04').id, '2026-W01');
  assert.throws(() => epiWeek('2026-02-31'));
});

test('daily corrections, reported wellbeing and missing reports are distinct', () => {
  const client = createHouseholdClient({ today: () => '2026-11-30', storage: null });
  assert.equal(client.getState().entries[0].syndromes, null);
  assert.deepEqual(client.record('ana', []).entries[0].syndromes, []);
  client.record('ana', ['febrile', 'febrile']);
  assert.equal(client.record('ana', ['respiratory']).weekCounts.find(s => s.syndrome === 'febrile').count, 0);
  assert.equal(client.clear('ana').entries[0].syndromes, null);
  assert.throws(() => client.record('ana', ['dengue']));
  assert.throws(() => client.record('unknown', []));
});

test('two days of fever from the same person contribute once per week', () => {
  let day = '2026-11-30';
  const client = createHouseholdClient({ today: () => day, storage: null });
  client.record('ana', ['febrile']);
  day = '2026-12-01';
  client.record('ana', ['febrile']);
  assert.equal(client.record('tomas', ['febrile']).weekCounts[0].count, 2);
  day = '2026-12-06';
  assert.equal(client.getState().weekCounts[0].count, 0);
});

test('reports saved with earlier symptom codes still count and can be corrected', () => {
  const key = 'ramas.synthetic-household.v1.2026-11-30.ana';
  const entries = new Map([[key, JSON.stringify(['febril', 'exantematico'])]]);
  const storage = {
    getItem: id => entries.get(id) ?? null,
    setItem: (id, value) => entries.set(id, value),
    removeItem: id => entries.delete(id)
  };
  const client = createHouseholdClient({ today: () => '2026-11-30', storage });
  assert.deepEqual(client.getState().entries[0].syndromes, ['febrile', 'rash']);
  assert.equal(client.getState().weekCounts.find(row => row.syndrome === 'rash').count, 1);
  client.record('ana', ['respiratory']);
  assert.deepEqual(JSON.parse(entries.get(key)), ['respiratory']);
});

function sharedStorage() {
  const entries = new Map();
  return {
    get length() { return entries.size; },
    key: index => [...entries.keys()][index],
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key)
  };
}

test('personal households retain their own active household and roster across open tabs', () => {
  const options = {storage:sharedStorage(), today:() => '2026-12-02'};
  const first = createPersonalHouseholds(options);
  const river = first.create('River');
  first.addMember('Robin');
  first.setMode('seasonal', {start:'2026-11-30',end:'2026-12-02'});
  const second = createPersonalHouseholds(options);
  assert.equal(second.state().home.id, river);
  second.create('Lake');
  second.addMember('Harper');
  const sam = first.addMember('Sam');
  first.update('2026-12-01', sam, ['febrile']);
  assert.equal(first.state().home.id, river);
  assert.deepEqual(first.state().log.entries.map(row => row.label), ['Robin','Sam']);
  assert.deepEqual(second.state().log.entries.map(row => row.label), ['Harper']);
  assert.equal(createPersonalHouseholds(options).state().home.name, 'Lake');
  second.choose(river);
  assert.deepEqual(second.state('2026-12-01').log.entries[1].syndromes, ['febrile']);
});

test('editable dates follow the season or published alert and corrections recalculate the entire week', () => {
  const homes = createPersonalHouseholds({today:() => '2026-12-02',storage:null});
  homes.create('River');
  const member = homes.addMember('Robin');
  assert.throws(() => homes.update('2026-11-30', member, []), /participation/);
  assert.throws(() => homes.setMode('seasonal',{start:'2026-12-01',end:'2026-11-30'}), /end date/);
  homes.setMode('seasonal',{start:'2026-11-30',end:'2026-12-03'});
  assert.equal(homes.state('2026-11-29').open, false);
  assert.equal(homes.state('2026-12-03').open, false);
  homes.update('2026-12-01',member,['febrile']);
  assert.equal(homes.state('2026-11-30').log.weekCounts[0].count, 1);
  homes.update('2026-11-30',member,['febrile']);
  homes.update('2026-12-01',member,[]);
  assert.equal(homes.state().log.weekCounts[0].count, 1);
  homes.update('2026-11-30',member,null);
  assert.equal(homes.state().log.weekCounts[0].count, 0);
  const release = {week:'2026-W46',synthetic:true,sectors:[{id:'lookout',name:'Lookout',status:'alert'}]};
  assert.throws(() => homes.setMode('signal', {release, sector:'unknown'}), /published alert/);
  homes.setMode('signal',{release,sector:'lookout'});
  assert.equal(homes.state('2026-11-15').open, true);
  assert.equal(homes.state('2026-11-22').open, false);
  assert.equal(homes.state().persistence, 'memory');
});
