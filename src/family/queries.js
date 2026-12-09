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
RETURN p.id AS id, p.name AS name, p.sex AS sex, p.generation AS generation
ORDER BY p.generation, p.id`;

export const EDGES = `
MATCH (p:Person)-[e:PARENT_OF]->(c:Person)
RETURN p.id AS parent, c.id AS child, e.kind AS kind
ORDER BY parent, child`;

export const PARTNERS = `
MATCH (p:Person)-[:PARTNER_OF]->(q:Person)
RETURN p.id AS left, q.id AS right`;

export const CASE_EVIDENCE = `
MATCH (p:Person {id:$subject})-[e:HAS]->(c:Condition {id:'fh'})
      -[:EDUCATIONAL_SOURCE]->(g:Guideline {id:'fh-contact-v1'})
RETURN e.confirmed AS confirmed, e.source AS source, c.label AS condition,
       g.id AS rule, g.title AS title, g.url AS url`;

export function query(db, cypher, params = {}) {
  const result = JSON.parse(db.execute(cypher, JSON.stringify(params)));
  if (result.error) throw new Error(result.error.message ?? String(result.error));
  return result.rows;
}
