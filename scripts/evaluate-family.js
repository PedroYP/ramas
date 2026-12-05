// Reproduce the family benchmark with: node scripts/evaluate-family.js
// The oracle uses recorded parents and named roles, independently of the
// production query's common-ancestor paths. Synthetic data only.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import init, {RelateDb} from '@relate/relate-wasm';
import {evaluateKinship} from '../src/family/policy.js';
import {KINSHIP_PATHS, query} from '../src/family/queries.js';

function generator(seed) {
  let state = seed;
  return max => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * max);
  };
}

function makeFamily(seed) {
  const rand = generator(seed);
  const people = [];
  const edges = [];
  let previous = [];
  for (let generation = 0; generation < 4; generation++) {
    const current = [];
    const size = 4 + rand(4);
    for (let index = 0; index < size; index++) {
      const id = 'p' + people.length;
      const person = {id, name:id, sex:rand(2) ? 'm' : 'f', generation};
      people.push(person);
      current.push(id);
      if (!previous.length) continue;
      const choices = [...previous];
      const recorded = rand(5) === 0 ? 1 : 2;
      for (let parent = 0; parent < recorded; parent++) {
        const [selected] = choices.splice(rand(choices.length), 1);
        edges.push({parent:selected, child:id, kind:rand(8) ? 'biological' : 'adoptive'});
      }
    }
    previous = current;
  }
  return {people, edges};
}

function namedRoleOracle(a, b, parentSets) {
  const pa = parentSets.get(a), pb = parentSets.get(b);
  if (pa.has(b) || pb.has(a)) return 1;
  let possible = false;
  let degree = Infinity;
  function compareSiblings(first, second, extended) {
    const left = parentSets.get(first), right = parentSets.get(second);
    const common = [...left].filter(p => right.has(p)).length;
    if (!common) return;
    if (left.size < 2 || right.size < 2) { possible = true; return; }
    if (common === 2) degree = Math.min(degree, extended ? 2 : 1);
    else if (!extended) degree = Math.min(degree, 2);
  }
  compareSiblings(a,b,false);
  for (const parent of pa) {
    if (parentSets.get(parent).has(b)) degree = Math.min(degree, 2);
    compareSiblings(parent,b,true);
  }
  for (const parent of pb) {
    if (parentSets.get(parent).has(a)) degree = Math.min(degree, 2);
    compareSiblings(a,parent,true);
  }
  return Number.isFinite(degree) ? degree : possible ? 'unknown' : 'outside';
}

function undirectedThreeHops(subject, links) {
  const reached = new Set([subject]);
  let frontier = [subject];
  for (let distance = 0; distance < 3; distance++) {
    const next = new Set();
    for (const id of frontier) for (const other of links.get(id)) {
      if (!reached.has(other)) { reached.add(other); next.add(other); }
    }
    frontier = next;
  }
  reached.delete(subject);
  return reached;
}

const count = Number(process.argv[2] ?? 1000);
const streamCorpus = process.argv.includes('--stream');
if (!Number.isInteger(count) || count < 1 || count > 10000) throw new Error('Choose between 1 and 10,000 families.');
await init({module_or_path:await readFile(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm')))});
const pairQuery = KINSHIP_PATHS.replace('(subject:Person {id:$subject})', '(subject:Person)')
  .replace('RETURN relative.id AS id', 'RETURN subject.id AS subject, relative.id AS id');
const db = new RelateDb();
const report = {
  engine:'Relate WASM 1.4.0',
  oracle:'Independent named-role enumeration from documented biological parents',
  scope:'Synthetic four-generation pedigrees, 4-7 people per generation. Parents come from the prior generation. Topologies count distinct labeled edge sets. This measures software agreement for the demo policy, not clinical validity or population performance.',
  families:count, distinctTopologies:0, seedFrom:1, seedTo:count, orderedPairs:0,
  eligible:0, unknown:0, outside:0, matched:0,
  falseInclusions:0, falseExclusions:0, wrongDegree:0, wrongAbstention:0,
  baseline:'undirected, biological edges, at most three hops',
  baselineFalseInclusions:0, baselineIncludesUnknown:0, baselineFalseExclusions:0,
};
const topologies = new Set();
const firstDifferences = [];
try {
  for (let seed = 1; seed <= count; seed++) {
    db.reset();
    const {people, edges} = makeFamily(seed);
    const labeledEdges = edges.map(e => [e.parent,e.child,e.kind].join('/')).sort();
    topologies.add(createHash('sha256').update(JSON.stringify(labeledEdges)).digest('hex'));
    query(db, 'UNWIND $people AS person CREATE (:Person {id:person.id})', {people});
    query(db, `UNWIND $edges AS edge
      MATCH (p:Person {id:edge.parent}), (c:Person {id:edge.child})
      CREATE (p)-[:PARENT_OF {kind:edge.kind}]->(c)`, {edges});
    const pathsBySubject = new Map(people.map(p => [p.id, []]));
    for (const row of query(db, pairQuery)) pathsBySubject.get(row.subject).push(row);
    const parents = new Map(people.map(p => [p.id,new Set()]));
    const neighbors = new Map(people.map(p => [p.id,new Set()]));
    const classifications = [];
    for (const edge of edges) if (edge.kind === 'biological') {
      parents.get(edge.child).add(edge.parent);
      neighbors.get(edge.child).add(edge.parent);
      neighbors.get(edge.parent).add(edge.child);
    }
    for (const person of people) {
      const subject = person.id;
      const result = evaluateKinship({subject, people, edges, paths:pathsBySubject.get(subject)});
      const values = new Map(result.candidates.map(v => [v.id,v.degree]));
      for (const item of result.excluded) values.set(item.id, item.code === 'unknown_history' ? 'unknown' : 'outside');
      const baseline = undirectedThreeHops(subject, neighbors);
      for (const other of people) {
        if (other.id === subject) continue;
        const actual = values.get(other.id);
        if (streamCorpus) classifications.push(actual === 'outside' ? 'O' : actual === 'unknown' ? 'U' : actual);
        const expected = namedRoleOracle(subject, other.id, parents);
        const isEligible = typeof expected === 'number';
        report.orderedPairs++;
        report[isEligible ? 'eligible' : expected]++;
        if (baseline.has(other.id) && !isEligible) {
          report[expected === 'unknown' ? 'baselineIncludesUnknown' : 'baselineFalseInclusions']++;
        }
        if (!baseline.has(other.id) && isEligible) report.baselineFalseExclusions++;
        if (actual === expected) { report.matched++; continue; }
        if (firstDifferences.length < 8) firstDifferences.push({seed, subject, other:other.id, actual, expected});
        if (typeof actual === 'number' && !isEligible) report.falseInclusions++;
        else if (typeof actual !== 'number' && isEligible) report.falseExclusions++;
        else if (isEligible) report.wrongDegree++;
        else report.wrongAbstention++;
      }
    }
    if (streamCorpus) console.log(JSON.stringify({
      seed, ids:people.map(person => person.id), edges, classifications:classifications.join('')
    }));
  }
} finally { db.free(); }
report.distinctTopologies = topologies.size;
console.log(streamCorpus ? JSON.stringify({report}) : JSON.stringify(report,null,2));
if (firstDifferences.length) {
  console.error(JSON.stringify(firstDifferences));
  process.exitCode = 1;
}
