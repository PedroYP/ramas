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
ORDER BY rule, relative, observation;
