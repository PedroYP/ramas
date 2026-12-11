# Ramas for agents

Ramas keeps a family’s health history as a graph in Relate. This guide lets an assistant answer questions about the packaged example, Rosa’s fictional family, through **Relate’s own MCP server**, with numbers it reads instead of inventing, and check **any family**, such as one from a published case report, with **Ramas’s rule engine as an MCP tool**.

## Connect

`.mcp.json` registers three servers. The first two are read-only and run the unmodified `relate serve --mcp stdio` on a packaged store loaded into memory; the third, `ramas-engine`, evaluates a family you give it (see [Evaluate any family](#evaluate-any-family-ramas-engine)):

| Server | Store | Contents |
| --- | --- | --- |
| `ramas-family` | `stores/family-demo.rl` | 12 people, their history, the disease ontology, 8 cited rules, and the **stored answers**: each person’s 5 verdicts and their kinship to everyone else |
| `ramas-public-health` | `backend/stores/2026-W46_febrile` | One sealed weekly public health release: sectors and shared places, never a person |

The launcher `scripts/relate-mcp.mjs` only locates the Relate CLI: `RAMAS_RELATE_CLI`, then `.venv`, then `PATH`. Without cloning, any MCP host can use this command instead:

```sh
relate serve --database :memory: --load https://github.com/PedroYP/ramas/raw/main/stores/family-demo.rl --mcp stdio
```

Relate copies the remote file to the temporary folder first; if Windows reports “access denied”, point `TMP` at a writable folder. The server offers two tools: `get_schema`, and `read_cypher` with the argument `statement`. Writes are refused. `relate skill install --agent claude-code` and `relate agent-context` add Relate’s own Cypher guide.

## The graph

| Layer | Nodes | Relationships |
| --- | --- | --- |
| Family | `Person {id, name, sex, birthYear, deceased, ageAtDeath, ancestry, heightCm, weightKg}` | `PARENT_OF {kind: 'biological' or 'adoptive'}`, `PARTNER_OF` |
| History | `HealthObservation {id, onsetAge, source, visible}` | `(Person)-[:REPORTED_HISTORY]->(HealthObservation)-[:OF]->(Condition)` |
| Ontology | `Condition {id, label, mondo, kind}` | `IS_A`, `PREDISPOSES_TO {source}` (an inherited syndrome), `RISK_FACTOR_FOR {source}` (a guideline risk factor) |
| Rules | `Rule {id, label, technical, action, thresholds…}`, `Guideline {title, url, year}` | `COUNTS`, `CITES`, `TRIGGERED_BY` |
| Care | `Advice {title, text, kind, audience, cadence, minAge, maxAge, sex, unless}`, `Guideline` | `(Advice)-[:FROM]->(Guideline)`, `(Advice)-[:HELPS_WITH {when}]->(Condition)`, `(Advice)-[:FOLLOWS]->(Rule)` |
| Stored answers | `Signal {rule, label, verdict, headline, action, summary, missing, technical, asOfYear}` | `(Person)-[:HAS_SIGNAL]->(Signal)-[:FROM_RULE]->(Rule)`, `(Signal)-[:BASED_ON]->(HealthObservation)`, `(Person)-[:KIN {status, relationship, degree, path, reason}]->(Person)`, `(Person)-[:RECOMMENDED {score, basis, why}]->(Advice)` |

- **The stored answers are computed by the app’s own engine**, the same code that runs in the browser, for the year 2026, and checked against WASM by `npm run inspect:family`. Read them rather than re-applying a rule.
- **`verdict`** is `signal` (a published criterion is met), `incomplete` (a missing detail could change it; `missing` says which) or `no_signal` (nothing in the recorded history).
- **`KIN.status`** has four values:
  - `in_scope`: a named biological relative of the first or second degree;
  - `unknown_history`: one parent is not recorded, so the relationship cannot be classified;
  - `outside_scope`: blood relative beyond the second degree;
  - `no_documented_path`: a partner, in-law or adoptive tie, with no biological route.
- **Ids** are lowercase ASCII (`mia`, `ramon`, `tomas`, `lucia`, `sofia`). Names keep their accents (`Mía`, `Ramón`).

## Recipes

Each recipe below runs on `ramas-family`. `npm run judge` executes all of them through the MCP server.

What should Mía discuss with a clinician, and on what source?

```cypher
MATCH (p:Person {id:'mia'})-[:HAS_SIGNAL]->(s:Signal)-[:FROM_RULE]->(r:Rule)
WHERE s.verdict <> 'no_signal'
OPTIONAL MATCH (r)-[:CITES]->(g:Guideline)
RETURN s.label AS check, s.verdict AS verdict, s.headline AS headline, s.action AS action, s.missing AS missing, collect(g.title) AS sources
ORDER BY check
```

Which relatives, and which entries, make Ana meet the Amsterdam II pattern?

```cypher
MATCH (:Person {id:'ana'})-[:HAS_SIGNAL]->(s:Signal {rule:'lynch-amsterdam-ii'})-[:BASED_ON]->(o:HealthObservation)-[:OF]->(c:Condition)
MATCH (who:Person)-[:REPORTED_HISTORY]->(o)
OPTIONAL MATCH (:Person {id:'ana'})-[k:KIN]->(who)
RETURN who.name AS relative, k.status AS kinship, k.relationship AS relationship, c.label AS condition, o.onsetAge AS onsetAge
ORDER BY onsetAge
```

How is Luis related to Rosa, and why is he not on her notice list?

```cypher
MATCH (:Person {id:'rosa'})-[k:KIN]->(:Person {id:'luis'})
RETURN k.status AS status, k.relationship AS relationship, k.degree AS degree, k.reason AS reason
```

Who may receive Rosa’s notice about her inherited condition?

```cypher
MATCH (rosa:Person {id:'rosa'})-[h:HAS]->(c:Condition)
MATCH (rosa)-[k:KIN {status:'in_scope'}]->(relative:Person)
RETURN c.label AS condition, h.confirmed AS confirmed, relative.name AS relative, k.relationship AS relationship, k.degree AS degree, k.path AS path
ORDER BY degree, relative
```

Which checks are incomplete for anyone in the family, and what is missing?

```cypher
MATCH (p:Person)-[:HAS_SIGNAL]->(s:Signal {verdict:'incomplete'})
RETURN p.name AS person, s.label AS check, s.missing AS missing
ORDER BY person, check
```

Who had atherosclerotic cardiovascular disease, counting heart attacks and strokes through the ontology?

```cypher
MATCH (p:Person)-[:REPORTED_HISTORY]->(o:HealthObservation)-[:OF]->(c:Condition)-[:IS_A*0..2]->(:Condition {id:'ascvd'})
RETURN p.name AS person, c.label AS condition, o.onsetAge AS onsetAge
ORDER BY onsetAge
```

Which rule cites the ACC/AHA 2019 guideline, and what are its age thresholds?

```cypher
MATCH (r:Rule {id:'ascvd-premature-fdr'})-[:CITES]->(g:Guideline)
RETURN r.label AS rule, r.technical AS criterion, r.maleOnsetBefore AS men, r.femaleOnsetBefore AS women, collect(g.title) AS sources
```

Which inherited syndromes predispose to ovarian cancer, and on what source?

```cypher
MATCH (s:Condition)-[e:PREDISPOSES_TO]->(:Condition {id:'ovarian-cancer'})
RETURN s.label AS syndrome, e.source AS source
ORDER BY syndrome
```

Which care advice suits Ramón best, why, and on what source? (`basis` is `diagnosis`, `family`, `risk`, `relative` or `everyone`.)

```cypher
MATCH (:Person {id:'ramon'})-[r:RECOMMENDED]->(a:Advice)-[:FROM]->(g:Guideline)
RETURN a.title AS advice, r.basis AS basis, r.why AS why, g.short AS source, g.url AS url
ORDER BY r.score DESC, advice LIMIT 5
```

Which conditions do guidelines list as risk factors for type 2 diabetes?

```cypher
MATCH (f:Condition)-[e:RISK_FACTOR_FOR]->(:Condition {id:'type2-diabetes'})
RETURN f.label AS riskFactor, e.source AS source
ORDER BY riskFactor
```

The family’s recorded history as a table, for a spreadsheet:

```cypher
MATCH (p:Person)-[:REPORTED_HISTORY]->(o:HealthObservation)-[:OF]->(c:Condition)
RETURN p.name AS person, p.sex AS sex, p.birthYear AS birthYear, c.label AS condition, o.onsetAge AS onsetAge, o.source AS source
ORDER BY person, condition
```

Who is adopted, and which history does an adoptive link not carry?

```cypher
MATCH (parent:Person)-[e:PARENT_OF {kind:'adoptive'}]->(child:Person)
OPTIONAL MATCH (child)-[:HAS_SIGNAL]->(s:Signal)
RETURN child.name AS child, collect(DISTINCT parent.name) AS adoptiveParents, collect(DISTINCT s.label + ': ' + s.verdict) AS checks
```

On `ramas-public-health`: which place connects the sectors in alert this week?

```cypher public-health
MATCH (s:Sector)-[:USES]->(p:Place) WHERE s.status='alert'
WITH p, collect(DISTINCT s.name) AS sectors WHERE size(sectors) >= 2
RETURN p.name AS place, sectors
```

For the live computation instead of the stored answer, `stores/family-signals.cypher` is the single statement that crosses rule, ontology, history and kinship. Pass `{"subject":"ana"}` as `parameters`.

## Evaluate any family: `ramas-engine`

`ramas-engine` (`node scripts/ramas-mcp.mjs`, no Relate CLI needed) runs Ramas’s rules on Relate WASM in memory and stores nothing. Its tools:

| Tool | What it does |
| --- | --- |
| `pedigree_format` | The `ramas-pedigree/1` schema, the condition names Ramas recognises, the 8 rules, and a worked example |
| `evaluate_family` | `{pedigree, syndrome}` with `syndrome` one of `lynch`, `hboc`, `fh`. Returns the proband’s checks before any genetic test (verdict, headline, what is missing), the notice list once the syndrome is confirmed, and, when the pedigree carries published test results, how many confirmed carriers Ramas reached directly or in a second round from each carrier |
| `list_published_families`, `get_published_family` | The 7 real families from open-access case reports packaged with Ramas |

A flow that pairs it with a literature connector such as PubMed:

1. Search for an open-access (CC BY) case report of a family with Lynch syndrome, HBOC or familial hypercholesterolemia.
2. Transcribe its pedigree: every drawn parent link, each cancer or heart disease with the age at diagnosis, and mark diagnoses made after the genetic test with `afterTesting`. Add unnamed parents so that siblings have both parents recorded.
3. Call `evaluate_family` and compare its answer with the paper: did the rules raise the pattern from the history alone, and were the relatives the authors confirmed as carriers on the notice list?

Each packaged family is also saved as a Relate file, `stores/published/<id>.rl`, with the same layers and stored answers as `family-demo.rl`, computed as of the report’s year. The proband’s id is `index`; every person carries `pedigreeLabel` (such as `II-5`) and, where the report gives one, `testResult` (`carrier`, `non-carrier`, `obligate`). Relate’s own MCP server opens any of them read-only: `relate serve --database :memory: --load stores/published/li-2019.rl --mcp stdio`.

`eval/published/RESULTS.md` shows the result for the 7 packaged families: 6 of 7 patterns before testing, and all 33 confirmed carriers reached (25 directly, 8 in a second round).

## How to answer

- Care advice is general, from the cited source, and for the living: present it as something to talk over with a clinician, never as a personal prescription.
- Say what a signal suggests: **a conversation with a clinician**. Never present it as a diagnosis, and never say "low risk": a `no_signal` means nothing was found in the recorded history.
- Name the source the rule cites. The rules transcribe published criteria and have **not been clinically reviewed** for Ramas.
- When a check is `incomplete`, say which detail is missing.
- The family is fictional. Real families stay in each person’s browser and are not reachable through MCP.
- Answers are as of 2026. An age-dependent check can change in another year.
- Travel, vaccines, medicines and anything else outside the graph come from your own knowledge: say so separately.
