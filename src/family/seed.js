import {CATALOG_STATEMENTS, cypherLiteral} from './catalog.js';

// Version 3 added the clinical layers: history linked to a condition catalog, a
// disease ontology and rules as graph data. Version 4 extends the example with Luis's
// family, Mía's adoptive sister and optional profile details. Rosa's eight kinship
// paths are unchanged.
export const FAMILY_CASE_VERSION = 4;
export const CONDITION_LABEL = 'Familial hypercholesterolemia';
export const GUIDELINE_TITLE = 'Sharing a family health condition · CDC';

// One statement makes the synthetic family and its schema marker atomic.
// This same statement can be run with the native Relate CLI or WASM.
export const SEED_QUERY = `
CREATE (demo:DemoCase {id:'ramas-family', version:${FAMILY_CASE_VERSION}}),
       (condition:Condition {id:'fh', label:'${CONDITION_LABEL}'}),
       (guide:Guideline {id:'fh-contact-v1', title:'${GUIDELINE_TITLE}',
           url:'https://www.cdc.gov/cascade-testing/about/index.html'}),
       (rosa:Person {id:'rosa', name:'Rosa', sex:'f', generation:1}),
       (tomas:Person {id:'tomas', name:'Tomás', sex:'m', generation:1}),
       (ana:Person {id:'ana', name:'Ana', sex:'f', generation:2}),
       (elena:Person {id:'elena', name:'Elena', sex:'f', generation:0}),
       (mateo:Person {id:'mateo', name:'Mateo', sex:'m', generation:0}),
       (mia:Person {id:'mia', name:'Mía', sex:'f', generation:2}),
       (luis:Person {id:'luis', name:'Luis', sex:'m', generation:1}),
       (irene:Person {id:'irene', name:'Irene', sex:'f', generation:1}),
       (rosa)-[:HAS {source:'synthetic-clinical', confirmed:true}]->(condition),
       (condition)-[:EDUCATIONAL_SOURCE]->(guide),
       (elena)-[:PARENT_OF {kind:'biological'}]->(rosa),
       (mateo)-[:PARENT_OF {kind:'biological'}]->(rosa),
       (elena)-[:PARENT_OF {kind:'biological'}]->(tomas),
       (mateo)-[:PARENT_OF {kind:'biological'}]->(tomas),
       (elena)-[:PARENT_OF {kind:'biological'}]->(irene),
       (tomas)-[:PARENT_OF {kind:'biological'}]->(ana),
       (rosa)-[:PARENT_OF {kind:'biological'}]->(mia),
       (luis)-[:PARENT_OF {kind:'biological'}]->(mia),
       (rosa)-[:PARTNER_OF]->(luis)
`;

// Fictional family history for the example. No new people, so the eight
// kinship paths of the original case are unchanged.
export const DEMO_HISTORY = [
  {id:'demo-mateo-heart', person:'mateo', condition:'heart-disease', onsetAge:52},
  {id:'demo-elena-crc', person:'elena', condition:'colorectal-cancer', onsetAge:58},
  {id:'demo-tomas-crc', person:'tomas', condition:'colorectal-cancer', onsetAge:47},
  {id:'demo-irene-endometrial', person:'irene', condition:'endometrial-cancer', onsetAge:45},
].map(item => ({source:'family-reported', ...item}));

// Seeds the example history once. A later deletion in the example is not undone.
export const DEMO_HISTORY_QUERY = `
MATCH (d:DemoCase {id:'ramas-family'})
WHERE d.historySeeded IS NULL
SET d.historySeeded = true
WITH d
UNWIND ${cypherLiteral(DEMO_HISTORY)} AS h
MATCH (p:Person {id:h.person}), (c:Condition {id:h.condition})
MERGE (o:HealthObservation {id:h.id})
ON CREATE SET o.condition = h.condition, o.source = h.source, o.onsetAge = h.onsetAge,
              o.visible = true, o.privateRequest = false
MERGE (p)-[:REPORTED_HISTORY]->(o)
MERGE (o)-[:OF]->(c)`;

// Luis's family adds a hereditary breast and ovarian cancer pattern on Mía's paternal side,
// a parent with early heart disease and diabetes for Luis, and Sofía, adopted by Rosa and
// Luis, whose recorded family carries no biological history. Profiles add the year of
// birth, self-identified ancestry and body measurements that some rules use.
export const DEMO_PEOPLE = [
  {id:'gloria', name:'Gloria', sex:'f', generation:0, birthYear:1950, ancestry:['ashkenazi']},
  {id:'ramon', name:'Ramón', sex:'m', generation:0, birthYear:1947, ancestry:['latino']},
  {id:'lucia', name:'Lucía', sex:'f', generation:1, birthYear:1977, ancestry:['latino', 'ashkenazi']},
  {id:'sofia', name:'Sofía', sex:'f', generation:2, birthYear:2011, ancestry:['latino']},
];
export const DEMO_PROFILES = [
  {id:'elena', birthYear:1946, ancestry:['latino']},
  {id:'mateo', birthYear:1944, ancestry:['latino'], deceased:true, ageAtDeath:71},
  {id:'tomas', birthYear:1971, ancestry:['latino']},
  {id:'rosa', birthYear:1975, ancestry:['latino'], heightCm:160, weightKg:58},
  {id:'luis', birthYear:1974, ancestry:['latino', 'ashkenazi'], heightCm:176, weightKg:84},
  {id:'irene', birthYear:1979, ancestry:['latino']},
  {id:'ana', birthYear:2001, ancestry:['latino'], heightCm:162, weightKg:54},
  {id:'mia', birthYear:2004, ancestry:['latino', 'ashkenazi']},
];
export const DEMO_LINKS = [
  {parent:'gloria', child:'luis', kind:'biological'}, {parent:'ramon', child:'luis', kind:'biological'},
  {parent:'gloria', child:'lucia', kind:'biological'}, {parent:'ramon', child:'lucia', kind:'biological'},
  {parent:'rosa', child:'sofia', kind:'adoptive'}, {parent:'luis', child:'sofia', kind:'adoptive'},
];
export const DEMO_EXTENDED_HISTORY = [
  {id:'demo-gloria-breast', person:'gloria', condition:'breast-cancer', onsetAge:44},
  {id:'demo-lucia-ovarian', person:'lucia', condition:'ovarian-cancer', onsetAge:51},
  {id:'demo-ramon-heart', person:'ramon', condition:'heart-disease', onsetAge:50},
  {id:'demo-ramon-t2d', person:'ramon', condition:'type2-diabetes', onsetAge:58},
].map(item => ({source:'family-reported', ...item}));

// Runs once per example store; a later edit in the example is not undone.
export const DEMO_EXTENSION_QUERIES = [
  `MATCH (d:DemoCase {id:'ramas-family'}) WHERE d.extended IS NULL
UNWIND ${cypherLiteral(DEMO_PEOPLE)} AS p
MERGE (person:Person {id:p.id})
ON CREATE SET person.name = p.name, person.sex = p.sex, person.generation = p.generation,
              person.birthYear = p.birthYear, person.ancestry = p.ancestry, person.deceased = false`,
  `MATCH (d:DemoCase {id:'ramas-family'}) WHERE d.extended IS NULL
UNWIND ${cypherLiteral(DEMO_PROFILES)} AS p
MATCH (person:Person {id:p.id})
SET person.birthYear = coalesce(person.birthYear, p.birthYear), person.ancestry = coalesce(person.ancestry, p.ancestry),
    person.heightCm = coalesce(person.heightCm, p.heightCm), person.weightKg = coalesce(person.weightKg, p.weightKg),
    person.deceased = coalesce(person.deceased, p.deceased, false), person.ageAtDeath = coalesce(person.ageAtDeath, p.ageAtDeath)`,
  `MATCH (d:DemoCase {id:'ramas-family'}) WHERE d.extended IS NULL
UNWIND ${cypherLiteral(DEMO_LINKS)} AS l
MATCH (parent:Person {id:l.parent}), (child:Person {id:l.child})
MERGE (parent)-[e:PARENT_OF]->(child)
ON CREATE SET e.kind = l.kind`,
  `MATCH (d:DemoCase {id:'ramas-family'}) WHERE d.extended IS NULL
MATCH (g:Person {id:'gloria'}), (r:Person {id:'ramon'})
MERGE (g)-[:PARTNER_OF]->(r)`,
  `MATCH (d:DemoCase {id:'ramas-family'}) WHERE d.extended IS NULL
SET d.extended = true
WITH d
UNWIND ${cypherLiteral(DEMO_EXTENDED_HISTORY)} AS h
MATCH (p:Person {id:h.person}), (c:Condition {id:h.condition})
MERGE (o:HealthObservation {id:h.id})
ON CREATE SET o.condition = h.condition, o.source = h.source, o.onsetAge = h.onsetAge,
              o.visible = true, o.privateRequest = false
MERGE (p)-[:REPORTED_HISTORY]->(o)
MERGE (o)-[:OF]->(c)`,
];

// Everything needed to build Rosa's example, in order, for WASM or the CLI.
export const DEMO_STATEMENTS = [SEED_QUERY, ...CATALOG_STATEMENTS, DEMO_HISTORY_QUERY, ...DEMO_EXTENSION_QUERIES];
