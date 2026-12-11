# A tour of Ramas in two and a half minutes

Open the [live demo](https://ramas-relate.pages.dev/#family) or start the browser demo with the [setup instructions](../README.md#setup-and-run), and open the family workspace in a fresh profile. Every step can be repeated with **Reset case**.

| Time | Show | What it demonstrates |
| --- | --- | --- |
| 0–20 s | Rosa’s family graph opens full screen with Ana selected: the route Rosa → Elena → Tomás → Ana glows and everyone else dims. In the **Person** tab choose **Via Mateo**: a pulse climbs from Rosa to Mateo and descends through Tomás to Ana. | Directed kinship through a common ancestor, computed by Relate WASM on this device |
| 20–35 s | Switch to **Naive walk**. | An undirected three-hop search reaches 9 people; the directed rule suggests 5. The red paths leak to Luis, Rosa’s partner, and on to his parents Gloria and Ramón, and to Irene, whose other parent is unknown |
| 35–60 s | Back in **Directed rule**, open the **Signals** tab. Open “3 relatives match the Lynch syndrome pattern” and choose **Trace through the layers**. | One Cypher statement crosses rule, ontology, history and kinship. The card stays in view, marked **Tracing**, while the pulse follows Ana → Tomás → Elena → Irene |
| 60–75 s | In the **Person** tab, under **Ana’s parent link**, choose **Adoptive**, then look at **Signals**. | The filament breaks; Ana’s colorectal and Lynch signals disappear because no biological route reaches that history. Restore **Biological** |
| 75–90 s | Select Luis, then Mía, then Sofía. | Luis sees his father Ramón’s heart attack at 50 and his mother Gloria’s breast cancer at 44. Mía, their daughter, sees cancers on both sides. Sofía is adopted: Ramas explains that adoptive links carry no inherited history |
| 90–105 s | Open the details as a floating window (the button beside the tabs). Tría shows Ana’s care advice; on “When to check the colon for cancer with a colonoscopy” choose **See why in 3D**. | The fifth layer: the pulse runs from the advice card through the colorectal rule, the ontology and Tomás’s history at 47 to Ana, and the card opens with its USMSTF source. Cards are ranked by the paths that reach them |
| 105–120 s | Choose **3 Disease ontology** and click **Lynch syndrome**. | The same graph as four layers. A single layer is seen from straight above with the others hidden; zoom toward the cursor, and every node opens a cited card in plain words and for clinicians |
| 120–135 s | On the home page, under **Real families from published case reports**, choose **BRCA1 · China**. | A real family from a published case report: the card compares what the clinicians found with genetic testing (7 of 9 relatives carry BRCA1, and two sisters tested while healthy had cancer found within two months) with what Ramas finds from the history alone: all 7 carriers on the proband’s notice list. **Signals** shows the hereditary breast and ovarian cancer check before any test |
| 135–150 s | Right-click Mía and choose **Brother or sister**, or, under **Cascade screening**, open **Choose recipients**, authorize Ana’s family letter and preview what she receives. | The example is editable (Reset case restores it), and the index person decides who receives the family letter |

The **?** button starts a guided tour, and the button beside the tabs opens the details as a floating window with Tría, the clay mascot. The **Clinical visit** workspace prepares a brief with the family relationship, source and age at onset, what the family history suggests discussing with its guideline links, and a printable pedigree in standard NSGC symbols (try **Print brief**). Relatives’ names are hidden by default.

![The visit: Rosa in the centre of concentric kinship rings with her mother Elena lit up, and the brief listing what Rosa’s family history suggests discussing, each with its plain summary, evidence by relationship, suggested question, criterion for clinicians and guideline link](ramas-visit.png) A secondary demo at `/#territory`, outside the menu, shows the public health counterpart: a sealed weekly graph of sectors and shared places that never contains a person.

## Inspect the evidence independently

Run the following from the repository root with the backend virtual environment activated. The family command runs the same statements on the packaged native file and a freshly seeded WASM database. It checks the eight kinship paths, every four-layer signal row for Rosa and Ana, and Ramón’s own risk factor row (his heart disease counts toward the diabetes test through `RISK_FACTOR_FOR`).

```sh
npm run inspect:family
```

Query the rules and the signals directly with Relate CLI 1.6.0:

```sh
relate query --read-only --database stores/family-demo.rl "MATCH (r:Rule)-[:CITES]->(g:Guideline) RETURN r.id, r.tier, r.review, collect(g.title) AS sources"
relate query --read-only --database stores/family-demo.rl --param subject=ana "$(cat stores/family-signals.cypher)"
```

Query the sealed public release. The result contains Central Market and the sectors Lookout and Riverside.

```sh
relate query --read-only --database backend/stores/2026-W46_febrile "MATCH (s:Sector)-[:USES]->(p:Place) WHERE s.status='alert' WITH p, collect(DISTINCT s.name) AS sectors WHERE size(sectors) >= 2 RETURN p.name AS place, sectors"
```

## Ask an agent

`.mcp.json` registers two read-only servers, `ramas-family` and `ramas-public-health`, and `ramas-engine`, which evaluates any family an agent gives it (ask, for example: “Use get_published_family for cai-2026 and evaluate it: which carriers does Ramas reach?”). `scripts/relate-mcp.mjs` finds the Relate 1.6 CLI and runs its own server unchanged: `relate serve --database :memory: --load <store> --mcp stdio`. Each advertises `get_schema` and `read_cypher`. The family store also holds the stored answers (each person’s verdicts and kinship), and [AGENTS.md](../AGENTS.md) gives the recipes. Try these questions and expected answers:

| Question | Expected answer from the graph |
| --- | --- |
| What should Mía discuss with a clinician? | Genetic counseling for the hereditary breast and ovarian cancer check (4 relatives with related cancers, Ashkenazi ancestry) and for the Lynch syndrome pattern; the diabetes test needs her height and weight |
| Why is Luis not on Rosa’s notice list? | `no_documented_path`: he is her partner, with no biological route |
| Which relatives have a cancer that the Amsterdam II rule counts? | Irene, endometrial cancer at 45; Tomás, colorectal cancer at 47; Elena, colorectal cancer at 58 |
| Which rule cites the ACC/AHA 2019 guideline, and what are its thresholds? | `ascvd-premature-fdr`: first-degree relatives, before 55 for men and 65 for women |
| Which syndromes predispose to ovarian cancer, and on what source? | HBOC (GeneReviews NBK1247) and Lynch syndrome (GeneReviews NBK1211) |
| Which conditions does the ontology list as risk factors for type 2 diabetes, and on what source? | High blood pressure, atherosclerotic cardiovascular disease and polycystic ovary syndrome (ADA Standards of Care 2026, Section 2) |
| Which place connects the alerting sectors this week? | Central Market, used by Lookout and Riverside |

A sample statement for the first question:

```cypher
MATCH (r:Rule {id:'lynch-amsterdam-ii'})-[:COUNTS]->(c:Condition)<-[:OF]-(o:HealthObservation)<-[:REPORTED_HISTORY]-(p:Person)
RETURN p.name AS person, c.label AS cancer, o.onsetAge AS onset ORDER BY onset
```

The files contain fictional family history and published aggregates only. Real family trees stay in each browser.
