MATCH (rule:Rule {tier:'signal', usesOwnRiskFactors:true})-[:COUNTS]->(target:Condition)<-[factorOf:RISK_FACTOR_FOR]-(factor:Condition)
MATCH (factor)<-[:IS_A*0..2]-(condition:Condition)<-[:OF]-(history:HealthObservation)<-[:REPORTED_HISTORY]-(subject:Person {id:$subject})
WHERE coalesce(history.privateRequest, false) = false
RETURN rule.id AS rule, target.id AS target, factor.id AS factor, condition.id AS condition,
       history.id AS observation, history.onsetAge AS onsetAge, factorOf.source AS source
ORDER BY rule, factor, observation;
