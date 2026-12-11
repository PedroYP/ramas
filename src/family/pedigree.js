import {RECORDABLE_CONDITIONS, cypherLiteral} from './catalog.js';
import {FAMILY_CASE_VERSION} from './seed.js';

// ramas-pedigree/1: one family as plain data, the same format for the published cases
// packaged with the app, the agent tool that evaluates any family and the eval harness.
//   people:  {id, label, role, sex, age, deceased, ageAtDeath, test}
//   parents: {parent, child, kind}      partners: [left, right]
//   history: {person, condition, onsetAge, afterTesting, note}
//   paper:   {syndrome, gene, criterion, carriers, nonCarriers, obligateCarriers, finding}
// The proband becomes the index person, so the family opens like any tree in Ramas.
export const PEDIGREE_FORMAT = 'ramas-pedigree/1';
export const SYNDROMES = ['lynch', 'hboc', 'fh'];
// The family-history rules that look for each syndrome's pattern before any genetic test.
export const SYNDROME_RULES = {lynch:['lynch-amsterdam-ii', 'crc-fdr'], hboc:['hboc-fhs7'], fh:['ascvd-premature-fdr']};
const TESTS = new Set(['carrier', 'non-carrier', 'obligate', 'untested']);

const fold = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
// A condition by catalog id, label or any alias ("colon cancer", "CRC", "rectal cancer").
export function conditionId(value) {
  const text = fold(value);
  if (!text) return null;
  const hit = RECORDABLE_CONDITIONS.find(item => item.id === text || fold(item.label) === text || item.aliases.some(alias => fold(alias) === text));
  return hit?.id ?? null;
}

const integer = (value, min, max) => value === null || value === undefined || value === '' ? null
  : Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max ? Number(value) : NaN;
const slug = value => fold(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

// Validates a pedigree and returns it in canonical form, with stable ids and generations.
// Entries for a condition outside the catalog are kept apart as `unrecorded`.
export function normalizePedigree(raw, {requireSyndrome = true} = {}) {
  const errors = [];
  if (!raw || typeof raw !== 'object') throw new Error('A pedigree must be an object.');
  if (raw.format && raw.format !== PEDIGREE_FORMAT) errors.push(`Use the ${PEDIGREE_FORMAT} format.`);
  const people = Array.isArray(raw.people) ? raw.people : [];
  if (!people.length) errors.push('Add at least one person.');
  const ids = new Map();
  for (const person of people) {
    const key = String(person?.id ?? '');
    const id = key === String(raw.proband) ? 'index' : slug(key);
    if (!id) errors.push(`Give every person an id (${JSON.stringify(person)}).`);
    else if ([...ids.values()].includes(id)) errors.push(`Two people share the id ${key}.`);
    ids.set(key, id);
  }
  if (!ids.has(String(raw.proband))) errors.push('Name the proband: the person the family history is about.');
  const idOf = (key, where) => {
    const id = ids.get(String(key));
    if (!id) errors.push(`${where} refers to ${JSON.stringify(key)}, who is not in people.`);
    return id;
  };

  const asOfYear = integer(raw.asOfYear, 1800, 2100);
  if (Number.isNaN(asOfYear)) errors.push('asOfYear must be a year.');
  const persons = people.map(person => {
    const id = ids.get(String(person.id));
    const sex = {f:'f', female:'f', woman:'f', m:'m', male:'m', man:'m'}[fold(person.sex)] ?? 'unspecified';
    const age = integer(person.age, 0, 130);
    const ageAtDeath = integer(person.ageAtDeath, 0, 130);
    if (Number.isNaN(age) || Number.isNaN(ageAtDeath)) errors.push(`Ages for ${person.id} must be whole years.`);
    const deceased = person.deceased === true || ageAtDeath !== null && !Number.isNaN(ageAtDeath);
    const test = person.test ? fold(person.test) : 'untested';
    if (!TESTS.has(test)) errors.push(`The test result for ${person.id} must be one of ${[...TESTS].join(', ')}.`);
    const label = String(person.label ?? person.id).slice(0, 24);
    const role = person.role ? String(person.role).slice(0, 40) : null;
    return {
      id, label, role, sex, deceased, test,
      name:label,
      age:Number.isNaN(age) ? null : age, ageAtDeath:Number.isNaN(ageAtDeath) ? null : ageAtDeath,
      birthYear:!deceased && age !== null && !Number.isNaN(age) && asOfYear ? asOfYear - age : null,
      note:person.note ? String(person.note).slice(0, 200) : null,
    };
  });

  const labels = persons.map(person => person.label);
  for (const label of new Set(labels.filter((label, index) => labels.indexOf(label) !== index))) errors.push(`Two people share the label ${label}.`);
  const parents = (Array.isArray(raw.parents) ? raw.parents : []).map(link => ({
    parent:idOf(link.parent, 'A parent link'), child:idOf(link.child, 'A parent link'),
    kind:link.kind === 'adoptive' ? 'adoptive' : 'biological',
  }));
  for (const child of new Set(parents.filter(link => link.kind === 'biological').map(link => link.child))) {
    if (parents.filter(link => link.child === child && link.kind === 'biological').length > 2) errors.push(`${child} has more than two biological parents.`);
  }
  const partners = (Array.isArray(raw.partners) ? raw.partners : []).map(pair => [idOf(pair[0], 'A partner link'), idOf(pair[1], 'A partner link')]);

  const history = [];
  const unrecorded = [];
  (Array.isArray(raw.history) ? raw.history : []).forEach((entry, index) => {
    const person = idOf(entry.person, 'A history entry');
    const condition = conditionId(entry.condition);
    const onsetAge = integer(entry.onsetAge, 0, 130);
    if (Number.isNaN(onsetAge)) errors.push(`The onset age of ${entry.condition} for ${entry.person} must be whole years.`);
    const item = {person, onsetAge:Number.isNaN(onsetAge) ? null : onsetAge, afterTesting:entry.afterTesting === true,
      note:entry.note ? String(entry.note).slice(0, 200) : null};
    if (condition) history.push({id:`h${index + 1}-${person}`, condition, ...item});
    else unrecorded.push({condition:String(entry.condition), ...item});
  });

  const paper = raw.paper ?? {};
  // A family written by a person may not name a syndrome yet; its tree then starts unconfirmed.
  const syndrome = SYNDROMES.includes(fold(paper.syndrome)) ? fold(paper.syndrome) : null;
  if (!syndrome && requireSyndrome) errors.push(`paper.syndrome must be one of ${SYNDROMES.join(', ')}.`);
  const list = (values, where) => (Array.isArray(values) ? values : []).map(key => idOf(key, where)).filter(Boolean);

  // Generations follow the parent links; partners without parents share their partner's row.
  const generation = new Map(persons.map(person => [person.id, 0]));
  for (let pass = 0; pass < persons.length; pass++) {
    let changed = false;
    for (const link of parents) {
      const next = (generation.get(link.parent) ?? 0) + 1;
      if (link.child && next > (generation.get(link.child) ?? 0)) { generation.set(link.child, next); changed = true; }
    }
    for (const [left, right] of partners) {
      const isRoot = id => !parents.some(link => link.child === id);
      for (const [a, b] of [[left, right], [right, left]]) {
        if (isRoot(a) && generation.get(a) < generation.get(b)) { generation.set(a, generation.get(b)); changed = true; }
      }
    }
    if (!changed) break;
  }
  if (errors.length) throw new Error('This pedigree cannot be read: ' + [...new Set(errors)].join(' '));
  return {
    format:PEDIGREE_FORMAT, id:slug(raw.id ?? 'family'), title:String(raw.title ?? 'Family').slice(0, 120),
    summary:raw.summary ? String(raw.summary).slice(0, 400) : null, country:raw.country ?? null, asOfYear,
    source:raw.source ?? null, proband:'index', probandLabel:persons.find(person => person.id === 'index').label,
    people:persons.map(person => ({...person, generation:generation.get(person.id)})),
    parents, partners, history, unrecorded,
    paper:{
      syndrome, gene:paper.gene ?? null, criterion:paper.criterion ?? null, finding:paper.finding ?? null,
      carriers:list(paper.carriers, 'paper.carriers'), nonCarriers:list(paper.nonCarriers, 'paper.nonCarriers'),
      obligateCarriers:list(paper.obligateCarriers, 'paper.obligateCarriers'), notes:paper.notes ?? [],
    },
  };
}

const lit = cypherLiteral;
// Statements that build the family in an empty store (WASM or the native CLI). stage
// 'before' leaves out diagnoses made after the genetic test, so a check sees the family
// as the clinicians first saw it. The catalog follows; seal() then records the case.
export function pedigreeStatements(input, {stage = 'after'} = {}) {
  const p = input.format === PEDIGREE_FORMAT && input.proband === 'index' ? input : normalizePedigree(input);
  const people = p.people.map(({id, name, sex, generation, birthYear, deceased, ageAtDeath, label, role, test}) =>
    ({id, name, sex, generation, birthYear, deceased, ageAtDeath, ancestry:[], pedigreeLabel:label, pedigreeRole:role, testResult:test}));
  const history = p.history.filter(item => stage === 'after' || !item.afterTesting)
    .map(({id, person, condition, onsetAge, afterTesting, note}) => ({id, person, condition, onsetAge, afterTesting, note}));
  const source = p.source ?? {};
  const publication = {
    id:p.id, title:p.title, summary:p.summary, country:p.country, asOfYear:p.asOfYear,
    citation:source.citation ?? null, articleTitle:source.title ?? null, journal:source.journal ?? null, year:source.year ?? null,
    doi:source.doi ?? null, pmcid:source.pmcid ?? null, url:source.url ?? null, license:source.license ?? null,
    syndrome:p.paper.syndrome, gene:p.paper.gene, criterion:p.paper.criterion, finding:p.paper.finding,
    carriers:p.paper.carriers, nonCarriers:p.paper.nonCarriers, obligateCarriers:p.paper.obligateCarriers,
    unrecorded:p.unrecorded.map(item => `${p.people.find(person => person.id === item.person)?.label ?? item.person}: ${item.condition}${item.onsetAge === null ? '' : ' at ' + item.onsetAge}`),
    stage,
  };
  return [
    `CREATE (:DemoCase {id:'ramas-family', version:${FAMILY_CASE_VERSION}, publication:${lit(p.id)}})`,
    `UNWIND ${lit(people)} AS p CREATE (n:Person) SET n += p`,
    `UNWIND ${lit(p.parents)} AS l MATCH (a:Person {id:l.parent}), (b:Person {id:l.child}) CREATE (a)-[:PARENT_OF {kind:l.kind}]->(b)`,
    `UNWIND ${lit(p.partners.map(([left, right]) => ({left, right})))} AS l MATCH (a:Person {id:l.left}), (b:Person {id:l.right}) CREATE (a)-[:PARTNER_OF]->(b)`,
    `UNWIND ${lit(history)} AS h MATCH (p:Person {id:h.person})
CREATE (p)-[:REPORTED_HISTORY]->(o:HealthObservation) SET o += h, o.source = 'record-reviewed', o.visible = true, o.privateRequest = false
REMOVE o.person`,
    `CREATE (n:Publication) SET n += ${lit(publication)}`,
  ];
}

// After the catalog exists: the proband's syndrome, confirmed by the published test
// (stage 'after') or not yet known (stage 'before').
export function sealStatement(p, {stage = 'after', confirmed = stage === 'after' && Boolean(p.paper.syndrome)} = {}) {
  return `MATCH (p:Person {id:'index'}), (c:Condition {id:${lit(p.paper.syndrome ?? 'fh')}})
CREATE (p)-[:HAS {confirmed:${confirmed}, source:${lit(p.source ? 'published-case' : 'unrecorded')}}]->(c)`;
}

export const PUBLICATION_QUERY = 'MATCH (n:Publication) RETURN properties(n) AS publication LIMIT 1';
export const PEDIGREE_PEOPLE = `MATCH (p:Person) WHERE p.pedigreeLabel IS NOT NULL
RETURN p.id AS id, p.pedigreeLabel AS label, p.pedigreeRole AS role, p.testResult AS test ORDER BY p.id`;
