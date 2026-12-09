import {CATALOG_STATEMENTS, cypherLiteral} from './catalog.js';

// Version 3 adds the clinical layers: history linked to a condition catalog,
// a disease ontology and rules as graph data. People and parentage are unchanged.
export const FAMILY_CASE_VERSION = 3;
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

// Everything needed to build Rosa's example, in order, for WASM or the CLI.
export const DEMO_STATEMENTS = [SEED_QUERY, ...CATALOG_STATEMENTS, DEMO_HISTORY_QUERY];
