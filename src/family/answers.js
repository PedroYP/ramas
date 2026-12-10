import { cypherLiteral } from './catalog.js';

// Deterministic answers stored in the demo's native store, so an agent using Relate's
// own MCP server reads the verdict the app computes instead of re-applying the rules.
// Only the packaged example carries them; the app never writes them into a family.
// Ages depend on the year, so the answers are computed for a fixed one.
export const AS_OF_YEAR = 2026;

const KIN_STATUS = {unknown_history:'unknown_history', outside_scope:'outside_scope', no_documented_path:'no_documented_path'};

export function buildAnswers(repo, {year = AS_OF_YEAR} = {}) {
  const people = repo.getState().people;
  const signals = [];
  const kin = [];
  const care = [];
  for (const person of people) {
    for (const signal of repo.getSignals(person.id, {year}).signals) {
      const observations = [...new Set([...(signal.evidence || []).map(item => item.observation),
        ...(signal.ownFactors || []).map(item => item.observation)].filter(Boolean))].sort();
      signals.push({
        id:person.id + '/' + signal.id, person:person.id, rule:signal.id, label:signal.label, verdict:signal.verdict,
        headline:signal.headline ?? '', actionShort:signal.actionShort ?? '', action:signal.action ?? '',
        summary:signal.summary ?? '', missing:signal.missing ?? [], technical:signal.technical ?? '',
        asOfYear:year, observations,
      });
    }
    for (const card of repo.getCare(person.id, {year})) {
      care.push({person:person.id, advice:card.id, score:card.score, basis:card.basis, why:card.why});
    }
    const {candidates, excluded} = repo.getKinship(person.id);
    for (const item of candidates) {
      kin.push({from:person.id, to:item.id, status:'in_scope', relationship:item.relationship, degree:item.degree, path:item.path});
    }
    for (const item of excluded) {
      kin.push({from:person.id, to:item.id, status:KIN_STATUS[item.code] ?? item.code, relationship:null, degree:null,
        path:item.path ?? [], reason:item.reason});
    }
  }
  return {signals, kin, care};
}

// UNWIND over literal lists: the native CLI takes only scalar parameters.
function chunks(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function answerStatements({signals, kin, care = []}) {
  const signalRows = signals.map(({observations, ...rest}) => ({...rest, observations}));
  return [
    // Remove answers from an earlier export before writing the current ones.
    'MATCH (s:Signal) DETACH DELETE s',
    'MATCH (:Person)-[k:KIN]->(:Person) DELETE k',
    'MATCH (:Person)-[c:RECOMMENDED]->(:Advice) DELETE c',
    ...chunks(signalRows, 20).map(rows => `UNWIND ${cypherLiteral(rows)} AS row
MATCH (p:Person {id:row.person}), (r:Rule {id:row.rule})
CREATE (s:Signal {id:row.id, rule:row.rule, label:row.label, verdict:row.verdict, headline:row.headline,
  actionShort:row.actionShort, action:row.action, summary:row.summary, missing:row.missing,
  technical:row.technical, asOfYear:row.asOfYear})
CREATE (p)-[:HAS_SIGNAL]->(s)-[:FROM_RULE]->(r)
WITH s, row
UNWIND row.observations AS observation
MATCH (o:HealthObservation {id:observation})
CREATE (s)-[:BASED_ON]->(o)`),
    ...chunks(kin.map(row => ({...row, reason:row.reason ?? null})), 60).map(rows => `UNWIND ${cypherLiteral(rows)} AS row
MATCH (a:Person {id:row.from}), (b:Person {id:row.to})
CREATE (a)-[:KIN {status:row.status, relationship:row.relationship, degree:row.degree, path:row.path, reason:row.reason}]->(b)`),
    ...chunks(care, 60).map(rows => `UNWIND ${cypherLiteral(rows)} AS row
MATCH (p:Person {id:row.person}), (a:Advice {id:row.advice})
CREATE (p)-[:RECOMMENDED {score:row.score, basis:row.basis, why:row.why}]->(a)`),
  ];
}

// Read back what was stored, in a stable order, for the native/WASM parity check.
export const STORED_SIGNALS = `
MATCH (p:Person)-[:HAS_SIGNAL]->(s:Signal)-[:FROM_RULE]->(r:Rule)
OPTIONAL MATCH (s)-[:BASED_ON]->(o:HealthObservation)
WITH p, s, r, o ORDER BY o.id
RETURN p.id AS person, r.id AS rule, s.verdict AS verdict, s.headline AS headline, s.summary AS summary,
       s.missing AS missing, s.asOfYear AS asOfYear, collect(o.id) AS observations
ORDER BY person, rule`;

export const STORED_KIN = `
MATCH (a:Person)-[k:KIN]->(b:Person)
RETURN a.id AS from, b.id AS to, k.status AS status, k.relationship AS relationship, k.degree AS degree, k.path AS path
ORDER BY from, to`;

export const STORED_CARE = `
MATCH (p:Person)-[r:RECOMMENDED]->(a:Advice)
RETURN p.id AS person, a.id AS advice, r.score AS score, r.basis AS basis, r.why AS why
ORDER BY person, advice`;
