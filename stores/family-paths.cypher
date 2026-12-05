MATCH up = (ancestor:Person)-[:PARENT_OF*0..3]->(subject:Person {id:$subject})
MATCH down = (ancestor)-[:PARENT_OF*0..3]->(relative:Person)
WHERE relative.id <> subject.id
  AND all(edge IN relationships(up) WHERE edge.kind = 'biological')
  AND all(edge IN relationships(down) WHERE edge.kind = 'biological')
  AND none(n IN tail(nodes(up)) WHERE n IN tail(nodes(down)))
RETURN relative.id AS id, [n IN nodes(up) | n.id] AS up,
       [n IN nodes(down) | n.id] AS down;
