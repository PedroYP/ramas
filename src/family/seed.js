export const FAMILY_CASE_VERSION = 2;
export const CONDITION_LABEL = 'Familial hypercholesterolemia';
export const GUIDELINE_TITLE = 'Sharing a family health condition · CDC';

// One statement makes the synthetic case and its schema marker atomic.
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
