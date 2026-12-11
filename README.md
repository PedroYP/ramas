# Ramas

Your family history is a graph. Ramas keeps it on your device, finds which relatives share your biology, reads their history against published screening criteria and lets you decide who hears about a hereditary condition. Four relationship layers crossed by one Cypher statement, and a fifth that turns those paths into cited care advice, running in your browser on Relate. On seven real families from published case reports, it finds the hereditary pattern the clinicians found and reaches every relative later confirmed as a carrier.

[Live demo](https://ramas-relate.pages.dev/#family) · [Real families](#real-families-does-ramas-find-what-clinicians-found) · [For judges](#for-judges) · [Run the family demo locally](#setup-and-run) · [Clinical rules and sources](docs/clinical-rules.md) · [Judge walkthrough](docs/judge-walkthrough.md) · [For agents](AGENTS.md)

![A family entered by hand in Ramas: Maya, her parents, grandparents and an uncle, with colorectal and endometrial cancers and their ages. Signals then shows the Lynch syndrome pattern, and in Layers 3D the pattern is traced from the rule through the ontology and the recorded history to each relative](docs/demo/ramas-build-family.gif)

*A family entered by hand. From the history alone, Ramas raises the Lynch syndrome pattern, then traces it through rule, ontology, history and kinship in the 3D layers (3× speed).*

## Use case

Rosa has familial hypercholesterolemia (FH). Her niece Ana should hear about it; her partner Luis should not, even though a search that follows parent links in either direction reaches him through their daughter Mía. Most families also carry other history: Ana’s father Tomás had colorectal cancer at 47, her grandmother Elena at 58, her aunt Irene, Elena’s daughter whose father is not recorded, endometrial cancer at 45. On Luis’s side, his mother Gloria had breast cancer at 44, his sister Lucía ovarian cancer at 51 and his father Ramón a heart attack at 50, so Mía inherits history from both sides. Sofía, Rosa and Luis’s adopted daughter, inherits none of it. Guidelines turn that history into concrete questions for a clinician, but only if someone connects the right relatives to the right criteria.

Ramas answers two questions for each person in a family:

- **Who may I tell?** When an index person records familial hypercholesterolemia, hereditary breast and ovarian cancer syndrome or Lynch syndrome (the three CDC Tier 1 genomic applications), Ramas lists the named biological relatives they may notify. The index person authorizes each notice and can withdraw it.
- **What does my family history suggest I discuss with a clinician?** Ramas checks the recorded history against five published criteria: premature cardiovascular disease (ACC/AHA 2019), colorectal cancer screening (US Multi-Society Task Force 2017), the FHS-7 questionnaire (USPSTF 2019), the Amsterdam II pattern for Lynch syndrome and ADA 2026 diabetes screening. The diabetes check also reads the person’s own high blood pressure, heart disease or polycystic ovary syndrome, which the ontology links to type 2 diabetes with `RISK_FACTOR_FOR` (ADA 2026). Each answer is a signal, an incomplete result that names the missing detail, or no signal in the recorded history. It never says "low risk".

Ramas is built for people without medical training and for their clinicians. A caregiver can keep several family trees and a family doctor can keep a tree for each patient family, each in its own store. Every person can carry optional details that some guidelines use (year of birth, body-mass index and self-identified ancestry), and every condition, rule and guideline opens a short explanation in plain words and for clinicians, with its sources. When the details open as a floating window, Tría, the clay mascot, shows care advice for the selected person one card at a time: general advice from official sources (activity, food, blood pressure and sugar checks, screening reminders, warning signs to know), each with the path that brought it, such as “Your type 2 diabetes is recorded” or “Father Tomás (47) had colorectal cancer”. Acronyms such as FHS-7 open a one-line explanation on hover or tap. Guided tours explain the graph, the 3D layers and editing. The clinical visit workspace prepares a brief that carries the chosen history, what the family history suggests discussing with its sources, and a printable pedigree in standard symbols, with relatives’ names hidden by default.

The relationships decide everything. Direction matters: inheritance only flows from a biological parent to a child, so the query climbs to a common ancestor and descends again. Edge type matters: an adoptive link carries no biological history. Completeness matters: Irene shares only one recorded parent with Rosa, so Ramas asks for more history instead of guessing. And the clinical layers matter: a heart attack counts as atherosclerotic cardiovascular disease only because the ontology says so, and a threshold applies only because a rule node holds it. Ramas takes Michael Hunger’s idea [*Family Tree, But With the Awkward Parts*](https://github.com/jexp/relate-ideas/blob/main/Project/family-tree-but-with-the-awkward-parts.md) from `relate-ideas` into health: adoptive and uncertain sibling ties are modelled rather than flattened, and every kinship answer names its route.

| Directed rule and a traced signal | Naive walk |
| --- | --- |
| ![Ana’s family history traced through Tomás, Elena and Irene](docs/ramas-stage.png) | ![An undirected walk also reaches Luis, his parents Gloria and Ramón, and Irene](docs/ramas-naive.png) |

| Visit brief: a pedigree in standard symbols | Care advice beside the details, with Tría |
| --- | --- |
| ![Rosa’s pedigree in the visit brief: squares and circles, filled for shared conditions, a slash for her father who died, an arrow at Rosa and brackets for her adopted daughter, with relatives named only by relationship](docs/ramas-pedigree.png) | ![The details opened as a floating window: beside Ana’s signals, Tría presents one card of care advice, “Choose alcohol-free drinks for cancer prevention”, labelled From your family history, with the two reasons from her family and its American Cancer Society source](docs/ramas-expanded.png) |

## Real families: does Ramas find what clinicians found?

Rosa’s family is fictional. To check Ramas against reality, seven families from open-access case reports (CC BY) were transcribed fact by fact, with their sources: four with Lynch syndrome, two with BRCA1 and one with familial hypercholesterolemia, from China, Slovenia, Japan and Italy. In each, clinicians suspected a hereditary pattern and genetic testing then confirmed carriers among the relatives. Ramas reads only the family history, as the clinicians first saw it, without diagnoses made after the test; the test results are used only to score. [Results](eval/published/RESULTS.md) · [Transcriptions and sources](src/family/published/)

| From the family history alone | Result |
| --- | --- |
| The syndrome’s published pattern, raised for the proband before any genetic test | 6 of 7 families (in the seventh the father’s age at heart disease is not published, and Ramas says so) |
| Relatives later confirmed as carriers | 33 |
| … who already had a signal of their own | 30 |
| … on the proband’s notice list (first and second degree) | 25 |
| … reached when the notice is repeated from each confirmed carrier, as cascade testing does | the other 8: **none missed** |

![The seven published families opened one after another in Ramas: each graph shown whole, then the signals Ramas raises from the history alone, then the relatives framed](docs/demo/ramas-published-families.gif)

*The seven published families, one after another: the whole pedigree, the pattern Ramas raises before any test, and the proband’s closest relatives (5.5× speed).*

Two cases tell the story. In [Li et al. 2019](https://doi.org/10.1186/s13053-019-0126-4), two sisters were tested while healthy; within two months one was diagnosed with stage IV ovarian cancer and the other with an occult fallopian tube cancer. Both were on Ramas’s notice list and already had a hereditary breast and ovarian cancer signal of their own. In [Jia et al. 2018](https://doi.org/10.1186/s12881-018-0605-x), the authors cite Amsterdam II, but no diagnosis came before 50: Ramas names the unmet criterion and still raises earlier colorectal screening for every sibling.

The seven families open in the app next to Rosa’s, from the home page and the families menu, each with a card that compares what the clinicians found with what Ramas finds. Agents can check any family the same way through `ramas-engine`, Ramas’s rules as an MCP tool: given each family as text, **seven models alone get the criterion right in 4 to 7 of 7 families and the relatives to notify in 4 to 7; calling `ramas-engine`, all seven get 7 of 7 on both.** [Agents with Ramas and Relate](#agents-every-model-does-better-through-relate)

![A published family open in Ramas: the BRCA1 family from Li et al. 2019 with four generations in the graph, and the Published case card listing what the clinicians found and the seven relatives who tested positive, each marked “On the notice list” with their relationship](docs/ramas-published.png)

## Agents: every model does better through Relate

Seven models from six providers took two tests. Every answer is scored exactly against Ramas’s engine, and `npm run judge` re-scores every saved run without a key. [How the tests work](eval/agent/README.md)

![Dot plot: on 16 questions about Rosa’s family, each model alone (amber) scores 10 to 14, and through Relate’s own MCP server (teal) 15 or 16](docs/agents/questions.svg)

![Grid: on seven real families, two questions each, models alone miss some criteria or notice lists; with ramas-engine every cell is right for every model](docs/agents/families.svg)

| | Model | 16 questions, alone | through Relate MCP | 7 families, alone (pattern · notice) | with ramas-engine |
| --- | --- | ---: | ---: | ---: | ---: |
| <img src="docs/agents/logos/deepseek-color.svg" width="20" height="20" alt=""> | DeepSeek · deepseek-chat (DeepSeek API) | 10/16 | **15/16** | 7/7 · 4/7 | **7/7 · 7/7** |
| <img src="docs/agents/logos/deepseek-color.svg" width="20" height="20" alt=""> | DeepSeek · deepseek-reasoner (DeepSeek API) | 14/16 | **16/16** | 6/7 · 7/7 | **7/7 · 7/7** |
| <img src="docs/agents/logos/claude-color.svg" width="20" height="20" alt=""> | Claude Sonnet 5.5 (through OpenRouter) | 13/16 | **16/16** | 7/7 · 7/7 | **7/7 · 7/7** |
| <img src="docs/agents/logos/openai.svg" width="20" height="20" alt=""> | GPT-6.1 Terra (through OpenRouter) | 12/16 | **16/16** | 4/7 · 7/7 | **7/7 · 7/7** |
| <img src="docs/agents/logos/gemini-color.svg" width="20" height="20" alt=""> | Gemini 4 Hydrogen (through OpenRouter) | 12/16 | **16/16** | 7/7 · 7/7 | **7/7 · 7/7** |
| <img src="docs/agents/logos/qwen-color.svg" width="20" height="20" alt=""> | Qwen4 Max (through OpenRouter) | 12/16 | **16/16** | 7/7 · 7/7 | **7/7 · 7/7** |
| <img src="docs/agents/logos/mistral-color.svg" width="20" height="20" alt=""> | Mistral Large 4 (through OpenRouter) | 11/16 | **16/16** | 4/7 · 7/7 | **7/7 · 7/7** |

- **Rosa’s family, 16 cross-layer questions.** Alone, all seven models get Rosa’s notice list wrong and miss relatives behind Mía’s breast and ovarian cancer check, and six of seven misjudge Mía’s own signals. Through Relate’s MCP server they read the verdicts and kinship stored in the graph: **75% of answers right alone, 99% through Relate**, and six of seven models answer all sixteen.
- **Seven real families, two questions each.** Alone, each model slips somewhere different: one adds cousins and in-laws to a notice list, two call the Lynch families “incomplete” while waiting for details the criterion leaves to the clinician. Calling `ramas-engine`, every model gets all 14 answers right.
- **Writing more does not close the gap.** Alone, `deepseek-reasoner`, Gemini 4 Hydrogen and Mistral Large 4 write 38,756, 73,054 and 112,239 output tokens and still miss 2, 4 and 5 of the 16; through Relate they write 14,251, 15,658 and 17,264 and miss none.

## For judges

One command checks every claim below from a fresh clone (Node 22+, the Python 3.12 environment from [Setup](#setup-and-run) and the Relate 1.6 CLI). It ends with `judge: PASS` in about two minutes; `--browser` adds the Playwright suites and `--links` every cited source.

```sh
npm run judge
```

| Criterion | What to look at | How it is checked |
| --- | --- | --- |
| **Relate and connected context** (30) | One Cypher statement crosses four layers (family, history, ontology, cited rules). Relate’s own MCP server answers from the packaged store, which also holds each person’s verdicts and kinship; `ramas-engine` offers Ramas’s rules on Relate WASM as an MCP tool for any family. Relate 1.6 transactions preview a what-if and roll it back | Native/WASM parity of paths, signals and stored answers; the thirteen [AGENTS.md](AGENTS.md) recipes through the MCP server; [LLM alone versus LLM + Relate MCP](eval/agent/README.md): on 16 cross-layer questions, [seven models from six providers](#agents-every-model-does-better-through-relate) answer 75% right alone and 99% through Relate’s MCP server, six of them 16 of 16. On the [published families](eval/agent/RESULTS-published.md), all seven with `ramas-engine` get every criterion and notice list right |
| **Functionality** (25) | An editable family graph, five published screening criteria, consent-controlled notices, a clinical visit brief with a printable pedigree, offline reload, seven published families as examples, and an optional assistant that turns a written history into a tree | 61 unit and scenario tests, 38 browser tests, backend tests |
| **Usefulness** (20) | A CDC Tier 1 problem: who to tell about an inherited condition, and what a family history suggests discussing with a clinician, in plain words | [Seven real families](#real-families-does-ramas-find-what-clinicians-found): the published pattern in 6 of 7 before testing and all 33 confirmed carriers reached; 1,000 synthetic pedigrees agree with an independent NetworkX implementation on all 456,130 classifications |
| **Documentation** (15) | This README, the [judge walkthrough](docs/judge-walkthrough.md), [clinical rules and sources](docs/clinical-rules.md), [AGENTS.md](AGENTS.md) | `npm run judge` reproduces every number |
| **Creativity** (10) | A layered 3D view of the same graph, concentric kinship rings to choose what to share, a clay mascot that explains each panel | [Screenshots](#use-case) and the walkthrough |

Relate primitives used, and where:

| Primitive | Where |
| --- | --- |
| WASM in a worker, OPFS persistence | `src/family/worker.js`, `src/family/workspaces.js` |
| `execute(..., {readOnly:true})`, `begin`/`commit`/`rollback`, `setStatementTimeout`, `classify` (1.6) | `src/family/queries.js`, `src/family/repository.js` (`previewFiliation`, `setEvidence`, `removePerson`) |
| Parameterized variable-length paths and path functions | `src/family/queries.js` (`KINSHIP_PATHS`, `SIGNAL_EVIDENCE`) |
| An `EXISTS {}` subquery in an idempotent migration | `CATALOG_STATEMENTS` in `src/family/catalog.js` |
| Full-text index with fuzzy search | `CONDITION_SEARCH` in `src/family/queries.js` |
| Native CLI, `.rl` single-file store, `--load` | `scripts/export-family.js`, `stores/family-demo.rl`; `scripts/export-published.js`, `stores/published/` |
| MCP server (`serve --mcp stdio`) | `.mcp.json`, `scripts/relate-mcp.mjs`, `AGENTS.md` |
| WASM in Node, behind an MCP tool and an evaluation harness | `scripts/ramas-mcp.mjs`, `src/family/pedigree-eval.js`, `eval/published/run.mjs` |
| Python binding, directory store with the JSON codec | `backend/publication.py`, `backend/stores/2026-W46_febrile` |

## How it uses Relate

- **Mode:** single file. Each family workspace and each simulated recipient inbox is its own Relate WASM database in the browser’s origin-private file system (OPFS). The inspectable example is the single file `stores/family-demo.rl`, and each of the seven published families is saved the same way in `stores/published/`. Relate’s own MCP server reads these files, loading one read-only into memory (`relate serve --database :memory: --load stores/family-demo.rl --mcp stdio`). A sealed public health release is a directory with Relate’s JSON codec. Tests, evaluations, `ramas-engine` and live weekly scenarios use in-memory or temporary stores.
- **Why this mode:** a family tree is health information about other people. It stays in one file on its owner’s device and never reaches a server. Separate files for each recipient’s inbox make consent tangible: a notice exists only where it was authorized. The weekly public release is a directory so that each sealed week is a readable, diffable artifact an auditor can open read-only. In-memory stores keep 1,000-pedigree evaluations isolated and disposable.
- **What the graph models:** five layers in the same store.

| Layer | Graph pattern | What it holds |
| --- | --- | --- |
| 1 · Family | `(:Person)-[:PARENT_OF {kind}]->(:Person)`, `(:Person)-[:PARTNER_OF]->(:Person)` | Biological or adoptive parentage and partners |
| 2 · History | `(:Person)-[:REPORTED_HISTORY]->(:HealthObservation {onsetAge, source})-[:OF]->(:Condition)` | Recorded conditions with age at onset and source |
| 3 · Ontology | `(:Condition)-[:IS_A]->(:Condition)`, `(:Condition)-[:PREDISPOSES_TO {source}]->(:Condition)`, `(:Condition)-[:RISK_FACTOR_FOR {source}]->(:Condition)` | 19 conditions, 18 with Mondo identifiers, grouped and linked to the syndromes that raise them and to the conditions guidelines list as risk factors |
| 4 · Rules | `(:Rule)-[:COUNTS\|TRIGGERED_BY]->(:Condition)`, `(:Rule)-[:CITES]->(:Guideline)` | Eight rules whose thresholds are node properties, citing ten published guidelines |
| 5 · Care | `(:Advice)-[:HELPS_WITH {when}]->(:Condition)`, `(:Advice)-[:FOLLOWS]->(:Rule)`, `(:Advice)-[:FROM]->(:Guideline)` | 35 cards of general advice from official sources (HHS, USDA, NHLBI, CDC, USPSTF, ACS, AHA, ADA, NCI), ranked per person by the paths that reach them ([how](docs/clinical-rules.md#layer-5-care-advice)) |

![The same family graph separated into five layers: family, recorded history, disease ontology, rules with guidelines, and care advice. A green trace runs from the care card “When to check the colon for cancer with a colonoscopy” up through the colorectal rule, the ontology and Tomás’s history at 47 to Ana, and the card’s explanation is open with its US Multi-Society Task Force source.](docs/ramas-layers.png)

One Cypher statement crosses all four layers. It starts at a rule, widens through the ontology, finds each recorded history entry and reaches the person who has it only through biological parentage, up to a common ancestor and down again ([full statement](stores/family-signals.cypher)):

```cypher
MATCH (rule:Rule {tier:'signal'})-[:COUNTS]->(counted:Condition)
MATCH ontology = (counted)<-[:IS_A*0..2]-(condition:Condition)
MATCH (condition)<-[:OF]-(history:HealthObservation)<-[:REPORTED_HISTORY]-(relative:Person)
MATCH up = (ancestor:Person)-[:PARENT_OF*0..3]->(subject:Person {id:$subject})
MATCH down = (ancestor)-[:PARENT_OF*0..3]->(relative)
WHERE all(edge IN relationships(up) + relationships(down) WHERE edge.kind = 'biological') ...
```

Relate capabilities in use:

- Relate WASM 1.6.0 in a dedicated worker with OPFS persistence and offline reload. Reads run with `{readOnly:true}`, multi-step edits run in explicit transactions, every statement has a time limit, and "Explore a change" previews a what-if inside a transaction that is rolled back.
- Parameterized Cypher with variable-length paths and path functions, and an `EXISTS {}` subquery in the catalog migration.
- A full-text index with fuzzy search over condition names (`SEARCH ... FULLTEXT INDEX`), used by the condition picker so that “colon cansr” still finds colorectal cancer.
- The native CLI and the Python binding.
- Relate’s own MCP server, read-only over the packaged file, and `ramas-engine`, Relate WASM in Node behind an MCP tool.
- A directory store with the JSON codec.
- A parity check that runs the same statements natively and in WASM.

## Setup and run

### Browser demo

The same build runs online at [ramas-relate.pages.dev/#family](https://ramas-relate.pages.dev/#family): open it in Chrome or Edge, no account needed. Encrypted links between profiles and the live weekly map need the [full app](#full-app-with-exchange-and-live-map).

To run it locally, use Node.js 22.12 or newer. No account or API key is required.

```sh
npm ci
npm run demo
```

Open http://127.0.0.1:4173/#family in Chrome or Edge. A fresh profile opens Rosa’s example; otherwise select **Explore Rosa’s example** on the home page.

- **Explore people:** select a person to send a pulse along the directed route and read their family history signals. Hover or focus a person for details; on a phone, tap them.
- **Naive walk:** switch to **Naive walk** to see the partner and the incomplete history an undirected search would reach.
- **Trace a signal:** choose **Trace through the layers** on a signal to follow it from the rule through the ontology and the history entry to the relative, with the Cypher clause lit as it runs.
- **Layers 3D:** open **Layers 3D** to separate the same graph into its five stacked layers; a care card’s **See why in 3D** traces the path that brought it.
- **Offline:** once **Ready to open offline** appears, the app keeps working without a network.
- **Public health view (secondary demo):** http://127.0.0.1:4173/#territory opens a separate, person-free weekly graph of sectors and shared places. It is kept outside the main menu because it is not part of the family use case; it shows Relate's directory store mode.

### Full app with exchange and live map

Use CPython 3.12. On Windows:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm ci
npm run build
.\.venv\Scripts\python.exe -m backend.ramas serve --web dist
```

Open http://127.0.0.1:8787/#family. On macOS or Linux use `python3.12 -m venv .venv` and `.venv/bin/python`. The full app adds encrypted, expiring links between browser profiles (AES-GCM, key in the URL fragment, SQLite envelope store) and live recomputation of the weekly public health graph.

### Ask an agent

`.mcp.json` registers two read-only servers that run **Relate’s own MCP server**, unchanged, on the packaged stores: Rosa’s family and the public weekly release. The launcher `scripts/relate-mcp.mjs` only finds the Relate 1.6 CLI (`RAMAS_RELATE_CLI`, the project `.venv`, then `PATH`). Without cloning, an MCP host can run:

```sh
relate serve --database :memory: --load https://github.com/PedroYP/ramas/raw/main/stores/family-demo.rl --mcp stdio
```

The family store carries the **stored answers**: each person’s five verdicts and their kinship to everyone else, computed by the app’s own engine and checked against WASM. An assistant reads the verdict instead of re-applying a rule. [AGENTS.md](AGENTS.md) gives the schema, thirteen recipes that `npm run judge` runs through the MCP server, and how to word an answer. Ask, for example:

- “What should Mía discuss with a clinician, and on what source?”
- “Why is Luis not on Rosa’s notice list?”
- “Which relatives make Ana meet the Amsterdam II pattern?”
- “Which place connects the alerting sectors this week?”

The servers expose only `get_schema` and `read_cypher` and refuse writes. [MCP walkthrough](docs/judge-walkthrough.md#ask-an-agent)

A third server, `ramas-engine` (`node scripts/ramas-mcp.mjs`, no CLI needed), offers Ramas’s rules as tools for **any** family: `pedigree_format`, `evaluate_family`, and the seven published families as worked examples. Paired with a literature connector such as PubMed, an agent can find an open-access case report, build its pedigree and let Ramas check it. [How](AGENTS.md#evaluate-any-family-ramas-engine)

**Keys.** Nothing above needs an API key. To repeat the [agent evaluation](eval/agent/README.md) with your own key, copy [`.env.example`](.env.example) to `.env` (ignored by Git), fill in the provider you use and run, for example, `node --env-file=.env eval/agent/run.mjs --provider anthropic`. `node eval/agent/run.mjs --check` re-scores the saved runs without a key. The optional "Create a family from text" assistant asks for its provider and key on screen and does not save the key.

## Where the data lives

| Path | Contents |
| --- | --- |
| `stores/family-demo.rl` | Rosa’s fictional family with all five layers. Inspect with `relate query --read-only --database stores/family-demo.rl "MATCH (r:Rule) RETURN r.id, r.review"` |
| `stores/published/<id>.rl` | The seven published families, one file each, as the app opens them: the pedigree with each person’s published test result, the four clinical layers, the `Publication` with its citation and DOI, and each person’s verdicts and kinship as of the report’s year. Inspect with `relate query --read-only --database stores/published/li-2019.rl "MATCH (:Person {id:'index'})-[k:KIN {status:'in_scope'}]->(p:Person {testResult:'carrier'}) RETURN p.pedigreeLabel, k.relationship"` |
| `stores/family-paths.cypher`, `stores/family-signals.cypher`, `stores/family-risk-factors.cypher` | The kinship query, the four-layer signal query and the own risk factor query, ready for the CLI or MCP |
| `backend/stores/2026-W46_febrile` | A sealed public weekly release: sectors, shared places and suppressed counts, never people |
| Browser OPFS | One database per family workspace and per simulated recipient inbox, never uploaded |

`npm run inspect:family` runs the same statements on the native file and a freshly seeded WASM database and checks that the eight kinship paths and every signal row match; `npm run inspect:published` does the same for the seven published family files.

## Evidence

- **Kinship correctness.** Across 1,000 synthetic pedigrees, Ramas and an independent NetworkX implementation agreed on all 456,130 relationship classifications. A three-hop undirected walk would add 95,354 out-of-scope ordered pairs for 123,582 pairs that meet the rule (77.2%) and all 36,730 indeterminate pairs. [Family validation](eval/family-validation.md)
- **Clinical rules.** Twelve automated vignettes cover every rule:
  - positive and negative cases;
  - age thresholds at 54/55, 64/65 and 59/60;
  - unknown ages;
  - second-degree relatives;
  - Amsterdam II with siblings only versus two generations;
  - privacy requests and an upgrade from the previous store version.

  Each vignette changes one layer at a time (an adoptive link, an age at onset, an ontology link, a rule threshold) and checks that the answer changes. [Signal tests](tests/signals.test.js) · [Rules, thresholds and sources](docs/clinical-rules.md)
- **Speed.** On a 200-person tree, the relationship query took 24.7 ms at the 95th percentile on Relate 1.6, including worker transport. [Method](eval/family-validation.md#browser-timings)
- **Public health view (secondary demo, at [`/#territory`](#setup-and-run)).** The public graph receives only sector counts with at least five cases and five households. The shared-place query named the injected place in 132 of 288 simulated event weeks. Removing the place link removes the explanation while the counts stay fixed. [Territorial evaluation](eval/territory/README.md)

```sh
npm test
python -m unittest discover -s backend/tests -v
npm run build
npx playwright install chromium
npm run test:browser
npm run inspect:family
python eval/territory/run.py --check
```

## Prior work, AI use and licenses

The team started Ramas for this contest on November 30, 2026. The repository history was organized by area on December 5. No earlier project code is reused.

- **Reused libraries and data:**
  - Relate 1.6.0 (Apache 2.0), three.js (MIT) and GSAP (the GreenSock "no charge" standard license; see `public/licenses`).
  - DM Sans (SIL OFL), FastAPI, SQLite, Vite, Playwright and NetworkX.
  - Condition identifiers from the Mondo Disease Ontology (CC BY 4.0).
  - The historical citywide dengue series from the U.S. Naval Medical Research Unit 6 and the University of California, Davis (CC BY 4.0).
- **Original artwork:** Tría, the mascot, is three clay nodes joined in a cycle: a tiny graph with a face. She was modelled and animated for Ramas in Blender, with a two-second loop for each of her twelve gestures (walking, a dumbbell, balance, a plate, “a little less”, a heart, a blood pressure monitor, a calendar, a stethoscope, a speech bubble, a magnifier and a raised hand); her front view is the logo. Her Blender files and the scripts that render and encode her are in `assets-src/blender/tria/`; the twelve portraits in the family graph come from the scripts in `assets-src/blender/`. They share one emoji-yellow skin tone, so a portrait never suggests anyone’s race or ancestry; ancestry stays self-identified data that only the rules citing it read. Output goes to `public/brand/`. They borrow no character or mark from another product.
- **AI assistance:** Astra, Codex and Claude Code assisted with design, implementation, evaluation and documentation. Every signal and notice comes from deterministic Cypher and rules. The only model call is the optional intake assistant, which turns a written history into a tree with the provider and key the person chooses (or a local Ollama) and never stores the key.
- **Published families:** facts transcribed from seven open-access case reports under CC BY 4.0, cited in each file of `src/family/published/` with authors, DOI and PMCID; figures and texts were read from the PMC Open Access data on AWS. Relatives appear only by their published pedigree labels.

[Project license (MIT)](LICENSE)

## Scope and limitations

- **Data:** Rosa’s family is fictional, and so should be any family you enter in this prototype. The seven published families are cases already published, de-identified and with consent, and appear only by pedigree label.
- **Clinical rules:** each rule transcribes a published criterion and has not been clinically reviewed for Ramas. Signals suggest a conversation with a clinician; they do not diagnose or estimate risk. Some criteria need details Ramas does not record (laterality, pathology confirmation, body-mass index), and those answers stay incomplete.
- **Measurement:** software agreement has been measured on synthetic pedigrees and on seven published families, where the published test results are the reference. Seven families is a small sample, and published cases lean towards clear patterns. Participant comprehension and clinical review are pending. [Review protocol](docs/clinical-review.md)
- **Shared links:** browser storage keeps the tree on this device. Encryption applies to shared envelopes, access follows possession of a link and reader identities are unverified. Revocation closes future access but cannot recall a copy already saved.
- **Public health view:** the city, its sectors and their links are fictional. Real household aggregation and outbreak detection remain unvalidated.
