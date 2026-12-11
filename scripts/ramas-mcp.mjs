#!/usr/bin/env node
// ramas-engine: Ramas's rule engine as an MCP server (stdio, newline-delimited JSON-RPC,
// no SDK). Any agent can hand it a family (ramas-pedigree/1) and get back what the
// published family-history rules find, computed by Relate WASM in memory. Nothing is
// stored. Pair it with a literature connector: read a case report, build its pedigree,
// let Ramas check it.
//   node scripts/ramas-mcp.mjs
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import init, {RelateDb} from '@relate/relate-wasm';
import {RULES, RECORDABLE_CONDITIONS} from '../src/family/catalog.js';
import {PEDIGREE_FORMAT, SYNDROMES} from '../src/family/pedigree.js';
import {evaluatePedigree} from '../src/family/pedigree-eval.js';
import {PUBLISHED_FAMILIES, publishedFamily} from '../src/family/published/index.js';

await init({module_or_path:readFileSync(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm')))});
const createDb = () => new RelateDb();

const person = {type:'object', required:['id'], properties:{
  id:{type:'string', description:'Pedigree label, e.g. "III-5". Unique.'},
  role:{type:'string', description:'Relationship to the proband in words, e.g. "Mother". Optional.'},
  sex:{type:'string', enum:['f', 'm', 'unspecified']},
  age:{type:['integer', 'null'], description:'Age at the time of the report, if alive and known.'},
  deceased:{type:'boolean'}, ageAtDeath:{type:['integer', 'null']},
  test:{type:'string', enum:['carrier', 'non-carrier', 'obligate', 'untested'], description:'Published genetic test result, if any.'},
}};
const PEDIGREE_SCHEMA = {type:'object', required:['proband', 'people'], properties:{
  format:{const:PEDIGREE_FORMAT}, id:{type:'string'}, title:{type:'string'}, asOfYear:{type:'integer'},
  source:{type:'object', description:'citation, doi, pmcid, url, license of the case report'},
  proband:{type:'string', description:'id of the person the report is about'},
  people:{type:'array', items:person},
  parents:{type:'array', items:{type:'object', required:['parent', 'child'], properties:{parent:{type:'string'}, child:{type:'string'},
    kind:{type:'string', enum:['biological', 'adoptive']}}}, description:'Every drawn parent-child line. Siblings count as first-degree only when both parents are listed, so add unnamed parents if needed.'},
  partners:{type:'array', items:{type:'array', items:{type:'string'}, minItems:2, maxItems:2}},
  history:{type:'array', items:{type:'object', required:['person', 'condition'], properties:{
    person:{type:'string'}, condition:{type:'string', description:'A condition id or common name, e.g. "colorectal cancer", "endometrial cancer", "breast cancer", "ovarian cancer", "heart disease".'},
    onsetAge:{type:['integer', 'null'], description:'Age at diagnosis; null if not given.'},
    afterTesting:{type:'boolean', description:'True when the diagnosis came after the family’s genetic testing.'}}}},
  paper:{type:'object', description:'What the report found: syndrome, gene, criterion, carriers, nonCarriers, obligateCarriers (ids), finding.'},
}};

const TOOLS = [
  {name:'pedigree_format', description:'The ramas-pedigree/1 format, the condition names Ramas recognises and the published rules it applies. Read this before evaluate_family.',
    inputSchema:{type:'object', properties:{}}},
  {name:'evaluate_family', description:'Evaluate one family with Ramas: published family-history rules for the proband before any genetic test, the first- and second-degree relatives Ramas lists for a notice once the syndrome is confirmed, and, when the pedigree carries published test results, how many confirmed carriers Ramas reached. Deterministic; nothing is stored.',
    inputSchema:{type:'object', required:['pedigree', 'syndrome'], properties:{
      pedigree:PEDIGREE_SCHEMA, syndrome:{type:'string', enum:SYNDROMES, description:'The hereditary syndrome to check: lynch, hboc or fh.'}}}},
  {name:'list_published_families', description:'The real families from open-access case reports packaged with Ramas, as worked examples of the format.',
    inputSchema:{type:'object', properties:{}}},
  {name:'get_published_family', description:'One packaged published family, in ramas-pedigree/1.',
    inputSchema:{type:'object', required:['id'], properties:{id:{type:'string'}}}},
];

function formatGuide() {
  return {
    format:PEDIGREE_FORMAT, schema:PEDIGREE_SCHEMA, syndromes:SYNDROMES,
    conditions:RECORDABLE_CONDITIONS.map(item => ({id:item.id, label:item.label, aliases:item.aliases})),
    rules:RULES.map(rule => ({id:rule.id, tier:rule.tier, label:rule.label, technical:rule.technical ?? null})),
    notes:[
      'Ramas reads only family history. Test results in the pedigree are used to score, never by the rules.',
      'Conditions outside the catalog are kept apart and ignored by the rules.',
      'Siblings count as first-degree only when both biological parents are recorded for both.',
      'The rules transcribe published criteria and have not been clinically reviewed for Ramas. A signal suggests a conversation with a clinician, never a diagnosis.',
    ],
    example:publishedFamily('klancar-2020'),
  };
}

async function call(name, args = {}) {
  if (name === 'pedigree_format') return formatGuide();
  if (name === 'list_published_families') return PUBLISHED_FAMILIES.map(item => ({id:item.id, title:item.title, country:item.country,
    gene:item.paper.gene, syndrome:item.paper.syndrome, people:item.people.length, source:item.source}));
  if (name === 'get_published_family') {
    const family = publishedFamily(args.id);
    if (!family) throw new Error(`No published family ${args.id}. Use list_published_families.`);
    return family;
  }
  if (name === 'evaluate_family') {
    const pedigree = {...args.pedigree, paper:{...(args.pedigree?.paper ?? {}), syndrome:args.syndrome ?? args.pedigree?.paper?.syndrome}};
    const result = await evaluatePedigree(pedigree, {createDb});
    const {source, ...rest} = result;
    return rest;
  }
  throw new Error(`Unknown tool ${name}.`);
}

const send = message => process.stdout.write(JSON.stringify(message) + '\n');
createInterface({input:process.stdin}).on('line', async line => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  const {id, method, params = {}} = message;
  if (id === undefined) return; // notifications
  try {
    if (method === 'initialize') {
      send({jsonrpc:'2.0', id, result:{protocolVersion:params.protocolVersion ?? '2025-06-18', capabilities:{tools:{}},
        serverInfo:{name:'ramas-engine', version:'1.0.0'},
        instructions:'Ramas checks a family history against published criteria (Lynch, HBOC, familial hypercholesterolemia) on Relate. Call pedigree_format first, then evaluate_family.'}});
    } else if (method === 'ping') send({jsonrpc:'2.0', id, result:{}});
    else if (method === 'tools/list') send({jsonrpc:'2.0', id, result:{tools:TOOLS}});
    else if (method === 'tools/call') {
      try {
        const value = await call(params.name, params.arguments);
        send({jsonrpc:'2.0', id, result:{content:[{type:'text', text:JSON.stringify(value)}]}});
      } catch (error) {
        send({jsonrpc:'2.0', id, result:{content:[{type:'text', text:error.message}], isError:true}});
      }
    } else send({jsonrpc:'2.0', id, error:{code:-32601, message:`Method not found: ${method}`}});
  } catch (error) {
    send({jsonrpc:'2.0', id, error:{code:-32603, message:error.message}});
  }
});
