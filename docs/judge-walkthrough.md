# A two-minute tour of Ramas

Start the browser demo with the [setup instructions](../README.md#setup-and-run) and open the family workspace in a fresh profile. Every step can be repeated with **Reset case**.

| Time | Show | What it demonstrates |
| --- | --- | --- |
| 0–20 s | Rosa’s family graph opens with Ana selected and the route Rosa → Elena → Tomás → Ana lit. Choose **Via Mateo**: a pulse climbs from Rosa to Mateo and descends through Tomás to Ana. | Directed kinship through a common ancestor, computed by Relate WASM on this device |
| 20–35 s | Switch to **Naive walk**. | An undirected three-hop search reaches 7 people; the directed rule suggests 5. The red paths reach Luis, Rosa’s partner, through their daughter, and Irene, whose other parent is unknown |
| 35–60 s | Back in **Directed rule**, read Ana’s family history. Choose **Trace through the layers** on the Amsterdam II card. | One Cypher statement crosses rule, ontology, history and kinship. The panel lights each clause while the pulse follows Ana → Tomás → Elena → Irene |
| 60–75 s | Under **Ana’s parent link**, choose **Adoptive**. | The filament breaks; Ana’s colorectal and Lynch signals turn to no signal because no biological route reaches that history. Restore **Biological** |
| 75–90 s | Select Rosa, then Luis. | Rosa sees premature cardiovascular disease from her father Mateo at 52. Ana does not, because Mateo is her grandfather and the criterion counts first-degree relatives. Luis sees no signals: no route reaches any history |
| 90–105 s | Open **Layers 3D**. | The same graph separates into family, history, ontology and rules. Tracing a signal sends it down through all four layers |
| 105–120 s | Open **Review recipients**, authorize Ana and open her inbox. Then revoke. | The index person decides who receives a notice, and can withdraw it |

The **Clinical visit** workspace prepares a brief with the family relationship, source and age at onset, with relatives’ names hidden by default. The **Community network** shows the public health counterpart: a sealed weekly graph of sectors and shared places that never contains a person.

## Inspect the evidence independently

Run the following from the repository root with the backend virtual environment activated. The family command runs the same statements on the packaged native file and a freshly seeded WASM database. It checks the eight kinship paths and every four-layer signal row for Rosa and Ana.

```sh
npm run inspect:family
```

Query the rules and the signals directly with Relate CLI 1.4.0:

```sh
relate query --read-only --database stores/family-demo.rl "MATCH (r:Rule)-[:CITES]->(g:Guideline) RETURN r.id, r.tier, r.review, collect(g.title) AS sources"
relate query --read-only --database stores/family-demo.rl --param subject=ana "$(cat stores/family-signals.cypher)"
```

Query the sealed public release. The result contains Central Market and the sectors Lookout and Riverside.

```sh
relate query --read-only --database backend/stores/2026-W46_febrile "MATCH (s:Sector)-[:USES]->(p:Place) WHERE s.status='alert' WITH p, collect(DISTINCT s.name) AS sectors WHERE size(sectors) >= 2 RETURN p.name AS place, sectors"
```

## Ask an agent

`.mcp.json` registers two read-only servers, `ramas-family` and `ramas-public-health`, launched as `relate serve --database <store> --mcp stdio --read-only`. Each advertises `get_schema` and `read_cypher`. Try these questions and expected answers:

| Question | Expected answer from the graph |
| --- | --- |
| Which relatives have a cancer that the Amsterdam II rule counts? | Irene, endometrial cancer at 45; Tomás, colorectal cancer at 47; Elena, colorectal cancer at 58 |
| Which rule cites the ACC/AHA 2019 guideline, and what are its thresholds? | `ascvd-premature-fdr`: first-degree relatives, before 55 for men and 65 for women |
| Which syndromes predispose to ovarian cancer, and on what source? | HBOC (GeneReviews NBK1247) and Lynch syndrome (GeneReviews NBK1211) |
| Which place connects the alerting sectors this week? | Central Market, used by Lookout and Riverside |

A sample statement for the first question:

```cypher
MATCH (r:Rule {id:'lynch-amsterdam-ii'})-[:COUNTS]->(c:Condition)<-[:OF]-(o:HealthObservation)<-[:REPORTED_HISTORY]-(p:Person)
RETURN p.name AS person, c.label AS cancer, o.onsetAge AS onset ORDER BY onset
```

The files contain fictional family history and published aggregates only. Real family trees and household diaries stay in each browser.
