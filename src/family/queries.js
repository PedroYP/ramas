// Ascend from the index to a common ancestor, then descend to a relative.
// Two straight legs of at most three edges cover the demonstrator's named
// first/second-degree relationships and its third-degree control cases.
export const KINSHIP_PATHS = `
MATCH up = (ancestor:Person)-[:PARENT_OF*0..3]->(subject:Person {id:$subject})
MATCH down = (ancestor)-[:PARENT_OF*0..3]->(relative:Person)
WHERE relative.id <> subject.id
  AND all(edge IN relationships(up) WHERE edge.kind = 'biological')
  AND all(edge IN relationships(down) WHERE edge.kind = 'biological')
  AND none(n IN tail(nodes(up)) WHERE n IN tail(nodes(down)))
RETURN relative.id AS id, [n IN nodes(up) | n.id] AS up,
       [n IN nodes(down) | n.id] AS down
`;

// The benchmark follows biological parentage in either direction for three hops.
// Keep one shortest example route per person for the comparison in the tree.
export const UNDIRECTED_PATHS = `
MATCH path = (subject:Person {id:$subject})-[:PARENT_OF*1..3]-(relative:Person)
WHERE relative.id <> subject.id
  AND all(edge IN relationships(path) WHERE edge.kind = 'biological')
WITH relative.id AS id, [n IN nodes(path) | n.id] AS route
ORDER BY size(route), route
WITH id, collect(route)[0] AS path
RETURN id, path ORDER BY id
`;

export const PEOPLE = `
MATCH (p:Person)
RETURN p.id AS id, p.name AS name, p.sex AS sex, p.generation AS generation,
       p.birthYear AS birthYear, coalesce(p.deceased, false) AS deceased, p.ageAtDeath AS ageAtDeath,
       coalesce(p.ancestry, []) AS ancestry, p.heightCm AS heightCm, p.weightKg AS weightKg
ORDER BY p.generation, p.id`;

export const EDGES = `
MATCH (p:Person)-[e:PARENT_OF]->(c:Person)
RETURN p.id AS parent, c.id AS child, e.kind AS kind
ORDER BY parent, child`;

export const PARTNERS = `
MATCH (p:Person)-[:PARTNER_OF]->(q:Person)
RETURN p.id AS left, q.id AS right`;

// The index person's hereditary condition and the cascade rule it triggers.
export const CASE_EVIDENCE = `
MATCH (p:Person {id:$subject})-[e:HAS]->(c:Condition)<-[:TRIGGERED_BY]-(r:Rule {tier:'cascade'})
MATCH (r)-[:CITES]->(g:Guideline {id:'fh-contact-v1'})
RETURN e.confirmed AS confirmed, e.source AS source, c.label AS condition, c.id AS conditionId,
       r.id AS rule, r.notice AS notice, g.title AS title, g.url AS url`;

// Four layers in one statement. Layer 4: a rule COUNTS a condition. Layer 3: the
// ontology widens it through IS_A. Layer 2: a relative's recorded history is OF
// that condition. Layer 1: the relative is reached through biological parentage,
// up to a common ancestor and down again, never sideways through a partner.
export const SIGNAL_EVIDENCE = `
MATCH (rule:Rule {tier:'signal'})-[:COUNTS]->(counted:Condition)
MATCH ontology = (counted)<-[:IS_A*0..2]-(condition:Condition)
MATCH (condition)<-[:OF]-(history:HealthObservation)<-[:REPORTED_HISTORY]-(relative:Person)
MATCH up = (ancestor:Person)-[:PARENT_OF*0..3]->(subject:Person {id:$subject})
MATCH down = (ancestor)-[:PARENT_OF*0..3]->(relative)
WHERE relative.id <> subject.id
  AND coalesce(history.privateRequest, false) = false
  AND all(edge IN relationships(up) WHERE edge.kind = 'biological')
  AND all(edge IN relationships(down) WHERE edge.kind = 'biological')
  AND none(n IN tail(nodes(up)) WHERE n IN tail(nodes(down)))
RETURN rule.id AS rule, relative.id AS relative, relative.sex AS sex,
       condition.id AS condition, counted.id AS counted, history.id AS observation,
       history.onsetAge AS onsetAge, [n IN nodes(ontology) | n.id] AS ontology,
       [n IN nodes(up) | n.id] AS up, [n IN nodes(down) | n.id] AS down
ORDER BY rule, relative, observation`;

// The subject's own history, for family-level patterns that include them.
export const OWN_HISTORY = `
MATCH (rule:Rule {tier:'signal'})-[:COUNTS]->(counted:Condition)
MATCH ontology = (counted)<-[:IS_A*0..2]-(condition:Condition)
MATCH (condition)<-[:OF]-(history:HealthObservation)<-[:REPORTED_HISTORY]-(subject:Person {id:$subject})
RETURN rule.id AS rule, subject.id AS relative, subject.sex AS sex,
       condition.id AS condition, counted.id AS counted, history.id AS observation,
       history.onsetAge AS onsetAge, [n IN nodes(ontology) | n.id] AS ontology
ORDER BY rule, observation`;

// The subject's own recorded conditions that the ontology lists as a risk factor for
// what a signal rule counts, for rules whose node says they read them (usesOwnRiskFactors) (through IS_A, so a heart attack counts as cardiovascular
// disease). Which conditions are risk factors is data in the graph, not code.
export const OWN_RISK_FACTORS = `
MATCH (rule:Rule {tier:'signal', usesOwnRiskFactors:true})-[:COUNTS]->(target:Condition)<-[factorOf:RISK_FACTOR_FOR]-(factor:Condition)
MATCH (factor)<-[:IS_A*0..2]-(condition:Condition)<-[:OF]-(history:HealthObservation)<-[:REPORTED_HISTORY]-(subject:Person {id:$subject})
WHERE coalesce(history.privateRequest, false) = false
RETURN rule.id AS rule, target.id AS target, factor.id AS factor, condition.id AS condition,
       history.id AS observation, history.onsetAge AS onsetAge, factorOf.source AS source
ORDER BY rule, factor, observation`;

export const RULES = `
MATCH (rule:Rule)
OPTIONAL MATCH (rule)-[:CITES]->(g:Guideline)
WITH rule, g ORDER BY g.id
RETURN properties(rule) AS rule, collect(g {.id, .title, .short, .url, .year}) AS guidelines
ORDER BY rule.id`;

export const CONDITIONS = `
MATCH (c:Condition)
OPTIONAL MATCH (c)-[r:IS_A|PREDISPOSES_TO|RISK_FACTOR_FOR]->(target:Condition)
RETURN c.id AS id, c.label AS label, c.kind AS kind, c.mondo AS mondo,
       collect(CASE WHEN target IS NULL THEN null ELSE {type:type(r), to:target.id, source:r.source} END) AS links
ORDER BY id`;

export const CONDITION_SEARCH = `
MATCH (c:Condition)
SEARCH c IN (FULLTEXT INDEX conditionText FOR $text LIMIT 8)
SCORE AS score
WITH c, score WHERE c.recordable
RETURN c.id AS id, c.label AS label, score
ORDER BY score DESC`;

export function query(db, cypher, params = {}, options = null) {
  const result = JSON.parse(options ? db.execute(cypher, JSON.stringify(params), options) : db.execute(cypher, JSON.stringify(params)));
  if (result.error) throw new Error(result.error.message ?? String(result.error));
  return result.rows;
}

// Relate 1.6: a read runs under the read access mode, so a statement that would write is
// refused even on a writable store.
export function read(db, cypher, params = {}) {
  return query(db, cypher, params, {readOnly:true});
}

// Relate 1.6 classify: the plan of a statement without running it. 'r' is a read.
export function classify(db, cypher, params = {}) {
  if (typeof db.classify !== 'function') return null;
  try {
    const envelope = JSON.parse(db.classify(cypher, JSON.stringify(params)));
    return envelope.error ? null : {queryType:envelope.queryType ?? null, planMs:envelope.plan_ms ?? null};
  } catch { return null; }
}

// Relate 1.6 explicit transactions: every statement in fn commits together or not at all.
// Stores opened without the transaction methods (older test doubles) run fn directly.
export function transaction(db, fn) {
  if (typeof db.begin !== 'function') return fn();
  db.begin();
  try {
    const result = fn();
    db.commit();
    return result;
  } catch (error) {
    try { db.rollback(); } catch { /* the failed transaction is already closed */ }
    throw error;
  }
}

export const TOGGLE_FILIATION = `
MATCH (:Person {id:'tomas'})-[e:PARENT_OF]->(:Person {id:'ana'})
SET e.kind = CASE e.kind WHEN 'biological' THEN 'adoptive' ELSE 'biological' END`;

// Layer 5, care. Each statement returns one kind of path from a person to an Advice
// node; src/family/care.js weighs the paths and explains them.
export const CARE_ADVICE = `
MATCH (a:Advice)
OPTIONAL MATCH (a)-[:FROM]->(g:Guideline)
RETURN properties(a) AS advice, g {.id, .short, .title, .publisher, .year, .url} AS source
ORDER BY a.id`;

// A diagnosis of the person's own: a history entry, or the index person's confirmed condition.
export const CARE_DIAGNOSED = `
MATCH (:Person {id:$subject})-[:REPORTED_HISTORY]->(h:HealthObservation)-[:OF]->(c:Condition)-[:IS_A*0..2]->(t:Condition)<-[w:HELPS_WITH]-(a:Advice)
WHERE coalesce(h.privateRequest, false) = false AND w.when IN ['diagnosed', 'both']
RETURN DISTINCT a.id AS advice, c.id AS condition, t.id AS target
UNION
MATCH (:Person {id:$subject})-[:HAS {confirmed:true}]->(c:Condition)-[:IS_A*0..2]->(t:Condition)<-[w:HELPS_WITH]-(a:Advice)
WHERE w.when IN ['diagnosed', 'both']
RETURN DISTINCT a.id AS advice, c.id AS condition, t.id AS target`;

// A condition of the person's own that guidelines list as a risk factor for another.
export const CARE_RISK_FACTORS = `
MATCH (:Person {id:$subject})-[:REPORTED_HISTORY]->(h:HealthObservation)-[:OF]->(c:Condition)-[:IS_A*0..2]->(:Condition)-[:RISK_FACTOR_FOR]->(t:Condition)<-[w:HELPS_WITH]-(a:Advice)
WHERE coalesce(h.privateRequest, false) = false AND w.when IN ['at-risk', 'both']
RETURN DISTINCT a.id AS advice, c.id AS condition, t.id AS target`;

// What each rule calls for when it applies: advice that follows it, or that helps with
// a condition it counts. The engine decides which rules apply to the person.
export const CARE_RULES = `
MATCH (r:Rule)<-[:FOLLOWS]-(a:Advice)
RETURN r.id AS rule, a.id AS advice, null AS target
UNION
MATCH (r:Rule)-[:COUNTS|TRIGGERED_BY]->(:Condition)-[:IS_A*0..2]->(t:Condition)<-[w:HELPS_WITH]-(a:Advice)
WHERE w.when IN ['at-risk', 'both']
RETURN r.id AS rule, a.id AS advice, t.id AS target`;

// Advice for the family of someone who had a condition; the engine keeps first-degree relatives.
export const CARE_FAMILY = `
MATCH (a:Advice {audience:'family'})-[:HELPS_WITH]->(:Condition)<-[:IS_A*0..2]-(c:Condition)<-[:OF]-(h:HealthObservation)<-[:REPORTED_HISTORY]-(r:Person)
WHERE coalesce(h.privateRequest, false) = false
RETURN DISTINCT a.id AS advice, r.id AS relative, c.id AS condition`;
