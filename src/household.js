const members = [
  { memberId: 'ana', label: 'Ana' },
  { memberId: 'tomas', label: 'Tomás' }
];
export const SYNDROMES = ['febrile', 'respiratory', 'gastrointestinal', 'rash'];
// Keep reports saved under the first release's vocabulary readable on this device.
const legacyCodes = new Map([
  ['febril', 'febrile'], ['respiratorio', 'respiratory'],
  ['digestivo', 'gastrointestinal'], ['exantematico', 'rash']
]);
const DAY = 86_400_000;
const prefix = 'ramas.synthetic-household.v1';

function limaDate() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return [fields.year, fields.month, fields.day].join('-');
}

// Sunday-to-Saturday epidemiological weeks; week 1 includes January 4.
export function epiWeek(isoDate) {
  const day = new Date(isoDate + 'T00:00:00Z');
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== isoDate) {
    throw new Error('Invalid report date.');
  }
  const start = day.getTime() - day.getUTCDay() * DAY;
  const year = new Date(start + 3 * DAY).getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const weekOne = jan4.getTime() - jan4.getUTCDay() * DAY;
  const week = 1 + Math.round((start - weekOne) / (7 * DAY));
  return { id: year + '-W' + String(week).padStart(2, '0'), start };
}

function validateChoice(memberId, syndromes, roster) {
  if (!roster.some(member => member.memberId === memberId)) throw new Error('Unknown household member.');
  if (!Array.isArray(syndromes) || syndromes.some(s => !SYNDROMES.includes(s))) {
    throw new Error('Choose an available symptom category.');
  }
}

function deviceStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export function createHouseholdClient({ storage = deviceStorage(), today = limaDate, roster = members, namespace = prefix, fullWeek = false } = {}) {
  const temporary = new Map();
  const key = (date, memberId) => [namespace, date, memberId].join('.');
  function read(date, memberId) {
    const id = key(date, memberId);
    const raw = storage ? storage.getItem(id) : temporary.get(id);
    if (raw == null) return null;
    const saved = JSON.parse(raw);
    const choices = Array.isArray(saved) ? saved.map(code => legacyCodes.get(code) ?? code) : saved;
    validateChoice(memberId, choices, roster);
    return choices;
  }
  function getState(date = today()) {
    const { id, start } = epiWeek(date);
    const weekly = new Map(SYNDROMES.map(syndrome => [syndrome, new Set()]));
    for (let offset = 0; offset < 7; offset++) {
      const day = new Date(start + offset * DAY).toISOString().slice(0, 10);
      if (day > (fullWeek ? today() : date)) break;
      for (const { memberId } of roster) {
        for (const syndrome of read(day, memberId) ?? []) weekly.get(syndrome).add(memberId);
      }
    }
    return {
      date, week: id, persistence: storage ? 'device' : 'memory',
      entries: roster.map(member => ({ ...member, syndromes: read(date, member.memberId) })),
      weekCounts: [...weekly].map(([syndrome, people]) => ({ syndrome, count: people.size }))
    };
  }
  function record(memberId, syndromes, date=today()) {
    epiWeek(date);
    validateChoice(memberId, syndromes, roster);
    const id = key(date, memberId);
    const value = JSON.stringify([...new Set(syndromes)]);
    if (storage) storage.setItem(id, value);
    else temporary.set(id, value);
    return getState(date);
  }
  function clear(memberId, date=today()) {
    epiWeek(date);
    validateChoice(memberId, [], roster);
    if (storage) storage.removeItem(key(date, memberId));
    else temporary.delete(key(date, memberId));
    return getState(date);
  }
  return { getState, record, clear };
}

const householdPrefix = 'ramas.personal-household.v1.';
const dateAfter = (date, days) => new Date(Date.parse(date+'T00:00:00Z') + days*DAY).toISOString().slice(0,10);

function sessionStore() {
  const items = new Map();
  return {getItem:key=>items.get(key) ?? null, setItem:(key,value)=>items.set(key,value), removeItem:key=>items.delete(key),
    get length() { return items.size; }, key:i=>[...items.keys()][i]};
}

export function createPersonalHouseholds({storage=deviceStorage(),today=limaDate} = {}) {
  const local=storage || sessionStore();
  const selectedKey=householdPrefix+'current';
  let selectedId;
  const homeKey=id=>householdPrefix+'home.'+id;
  function listKeys(start) {
    const results=[];
    for(let i=0;i<local.length;i++) {
      const key=local.key(i);
      if(key?.startsWith(start)) results.push(JSON.parse(local.getItem(key)));
    }
    return results.sort((a,b)=>a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en'));
  }
  function readHome(id=selectedId ?? local.getItem(selectedKey)) {
    const data=id && local.getItem(homeKey(id));
    if(!data) throw new Error('Choose a household first.');
    return JSON.parse(data);
  }
  function nameFor(value) {
    const name=String(value ?? '').trim();
    if(!name || name.length>80) throw new Error('Enter a name of 1 to 80 characters.');
    return name;
  }
  function create(name) {
    const home={id:crypto.randomUUID(),name:nameFor(name),mode:'paused'};
    local.setItem(homeKey(home.id),JSON.stringify(home));
    choose(home.id);
    return home.id;
  }
  function choose(id) {
    readHome(id);
    local.setItem(selectedKey,id);
    selectedId=id;
  }
  function addMember(name) {
    const home=readHome(), member={id:crypto.randomUUID(),name:nameFor(name)};
    local.setItem(householdPrefix+'member.'+home.id+'.'+member.id,JSON.stringify(member));
    return member.id;
  }
  function setMode(mode, settings={}) {
    const {id,name}=readHome();
    const home={id,name,mode};
    if(mode==='seasonal') {
      epiWeek(settings.start);
      epiWeek(settings.end);
      if(settings.end<settings.start) throw new Error('Choose an end date on or after the start.');
      Object.assign(home,{start:settings.start,end:settings.end});
    } else if(mode==='signal') {
      const sector=settings.release?.sectors.find(item=>item.id===settings.sector && item.status==='alert');
      if(!sector || !/^\d{4}-W\d{2}$/.test(settings.release?.week) || settings.release?.synthetic!==true) {
        throw new Error('Choose a sector with a published alert.');
      }
      Object.assign(home,{week:settings.release.week,sector:sector.id,sectorName:sector.name});
    } else if(mode!=='paused') throw new Error('Choose a participation mode.');
    local.setItem(homeKey(id),JSON.stringify(home));
  }
  function state(date=today()) {
    const households=listKeys(householdPrefix+'home.');
    const defaultSeason={start:today(),end:dateAfter(today(),89)};
    if(!households.length) return {households,today:today(),defaultSeason,persistence:storage?'device':'memory'};
    const home=households.find(item=>item.id===(selectedId ?? local.getItem(selectedKey))) || households[0];
    selectedId=home.id;
    const roster=listKeys(householdPrefix+'member.'+home.id+'.').map(({id,name})=>({memberId:id,label:name}));
    const register=createHouseholdClient({storage:local,today,namespace:householdPrefix+'day.'+home.id,roster,fullWeek:true});
    const log=register.getState(date);
    const open=date<=today() && (home.mode==='seasonal' ? date>=home.start && date<=home.end : home.mode==='signal' && log.week===home.week);
    return {households,home,today:today(),defaultSeason,log,open,persistence:storage?'device':'memory'};
  }
  function update(date,memberId,choices) {
    const snapshot=state(date);
    if(!snapshot.open) throw new Error('Open participation for this date before editing a check-in.');
    const roster=snapshot.log.entries;
    const register=createHouseholdClient({storage:local,today,namespace:householdPrefix+'day.'+snapshot.home.id,roster,fullWeek:true});
    if(choices===null) register.clear(memberId,date);
    else register.record(memberId,choices,date);
  }
  return {state,create,choose,addMember,setMode,update};
}
