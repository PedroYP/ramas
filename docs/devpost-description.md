# Ramas

Your family history is a graph. Ramas keeps it on your device, finds which relatives share your biology, reads their history against published screening criteria and lets you decide who hears about a hereditary condition. Four relationship layers crossed by one Cypher statement, and a fifth that turns those paths into cited care advice, running in your browser on Relate.

## The problem

Rosa has familial hypercholesterolemia (FH). Most people with FH are undiagnosed. Cascade testing, which starts when a diagnosed person tells their relatives, is how families find it, and the CDC lists FH, hereditary breast and ovarian cancer and Lynch syndrome as its three Tier 1 genomic applications. Two things block it:

- Nobody knows exactly whom to tell. A search that follows parent links in either direction reaches Rosa’s partner Luis through their daughter, and it cannot tell her niece from a step-relative.
- Families carry more than one story, from both sides. Ana’s father had colorectal cancer at 47; her grandmother at 58; an aunt, whose father is not recorded, endometrial cancer at 45. Luis’s mother had breast cancer at 44 and his father a heart attack at 50. Guidelines turn that history into concrete questions for a clinician, but only if someone connects the right relatives to the right criteria.

## What Ramas does

**Who may I tell?** When an index person records FH, HBOC or Lynch syndrome, Ramas lists the named biological relatives they may notify. It follows parentage up to a common ancestor and down again, never sideways through a partner or an adoptive link. Ana appears through two documented routes. Irene, with one parent unknown, prompts a request for more history instead of a guess. The index person authorizes each notice, which lands in a separate store, and can withdraw it.

**What should I discuss with a clinician?** For any person in the tree, Ramas reads the recorded history against five published criteria and answers signal, incomplete (with the missing detail named) or no signal. It never says "low risk".

- Premature cardiovascular disease in a first-degree relative (ACC/AHA 2019).
- Colorectal screening age (US Multi-Society Task Force 2017).
- The validated FHS-7 questionnaire (USPSTF 2019).
- The Amsterdam II pattern for Lynch syndrome.
- ADA 2026 diabetes screening, which also reads the person’s own risk factors (high blood pressure, heart disease, polycystic ovary syndrome) through a `RISK_FACTOR_FOR` relationship in the ontology.

Every result reads in plain words first. Acronyms such as FHS-7 or USMSTF open a one-line explanation on hover or tap, and a folded **For clinicians** block keeps the exact criterion, the questionnaire answers and the full sources.

In Rosa’s family:

- Ana learns that colonoscopy may start at 37, ten years before her father’s diagnosis, and that her family meets the Amsterdam II pattern.
- Rosa additionally sees premature cardiovascular disease from her father at 52.
- Luis sees nothing from Rosa’s side, but his own father’s heart attack at 50 and his mother’s breast cancer at 44.
- Mía, their daughter, sees cancers on both sides. Sofía, adopted, sees none, and Ramas explains why.

## Why it needs a graph, and why Relate

Every answer is a path through four layers of the same Relate store:

| Layer | What it holds |
| --- | --- |
| Family | Who is whose biological or adoptive parent |
| History | Who had which condition, and at what age |
| Ontology | That a heart attack is atherosclerotic cardiovascular disease, which cancers Lynch syndrome raises, and which conditions guidelines list as risk factors for others (Mondo identifiers, GeneReviews, ACC/AHA and ADA sources) |
| Rules | Each criterion as a node with its thresholds and citations |

One parameterized Cypher statement crosses all four. Change one edge in any layer and the answer changes, with the path that explains why:

- an adoptive link;
- an age at onset;
- an ontology link;
- a rule threshold.

Relate makes this local-first: a family tree is health information about other people, so it lives in one file per family in the browser’s private file system, works offline and never reaches a server. The same statements run on the native `.rl` file, through the CLI and through a read-only MCP server that lets an agent answer cross-layer questions with numbers it cannot invent.

## What you see

The whole app is designed for people without medical training and for their family doctor, applying Nielsen’s heuristics and Mandel’s golden rules: recognition over recall, visible state, undo through Reset, plain language and help where it is needed.

- **The family graph as a living stage.** People are orbs ringed by their recorded conditions, and biological parentage flows visibly from parent to child. Selecting someone sends a pulse up to the common ancestor and down again.
- **A naive mode.** It shows the partner and the incomplete history an undirected search would reach.
- **Live Cypher.** Tracing a signal lights each clause of the live Cypher as the pulse moves from the rule, through the ontology and the history entry, to the relative.
- **A 3D view.** It separates the same graph into its five stacked layers. **See why in 3D** on a care card sends a pulse from the advice through the rule, the ontology and a relative’s history to the person it is for. Fly to one layer, zoom toward the cursor, and click any condition, rule or guideline for a cited explanation in plain words and for clinicians.
- **Editing in place.** Right-click or long-press a person to add a parent, sibling or partner, connect two people, or record a condition through a typo-tolerant full-text search in Relate. Optional age, body-mass index and self-identified ancestry feed the criteria that cite them.
- **Several families.** A caregiver keeps a tree for each family they look after; a family doctor keeps one per patient family. Each lives in its own store and opens from the graph’s title, so the graph keeps the full width of the screen.
- **Readable relatives.** Someone with no simple word for their tie to the index person still reads through a nearer relative: “Luis’s mother · Rosa’s mother-in-law”, “Elena’s daughter”.
- **Guided tours and a phone layout.** Short spotlight tours explain the graph, the layers and editing; on a phone, details slide up from a bottom sheet.
- **A visit brief.** A patient-controlled brief prepares the conversation with a clinician: the chosen history, what the family history suggests discussing with its sources, and a printable pedigree in the standard symbols genetic counselors use. Relatives’ names are hidden by default, a signal that rests on a hidden entry stays out, and links are optional, encrypted and expiring.
- **Care advice, ranked by graph paths.** A fifth layer links 35 cards of general advice from official sources to conditions and rules. For each person, Ramas ranks them like a content recommender, by the paths that reach them (their own diagnosis, a family signal, a risk factor, a close relative’s condition), and shows why each card is there. Tría, the mascot, presents them one at a time, acting out each card in a short loop.
- **Real families as examples.** Seven families from published case reports open next to Rosa’s, each with a card that compares what the clinicians found with genetic testing and what Ramas finds from the history alone.
- **A family from a few sentences.** An optional assistant turns a clinic note or a family story into a tree with the language model you choose; Ramas’s rules then read it. Agents get the same engine as an MCP tool, `ramas-engine`, to check any family they read, for example from PubMed.
- **A small clay brand.** Tría, a mascot made of three clay nodes joined in a cycle (a tiny graph with a face), acts out each care card in one of twelve animated gestures; her front view is the logo. Twelve portraits by sex and age stand in the graph, all in one emoji-yellow skin tone so that none suggests a race or ancestry. All made for Ramas in Blender.

## What we measured

- **Seven real families from published case reports.** Four with Lynch syndrome, two with BRCA1 and one with familial hypercholesterolemia, from China, Slovenia, Japan and Italy, transcribed from open-access (CC BY) papers. Reading only the family history, as the clinicians first saw it, Ramas raises the published pattern for 6 of 7 probands (the seventh lacks a published age, and Ramas names it). Of the 33 relatives later confirmed as carriers, 30 already had a signal of their own, 25 are on the proband’s notice list, and the other 8 are reached when the notice is repeated from each confirmed carrier: none missed. In one family, two sisters tested while healthy were diagnosed with ovarian and fallopian tube cancer within two months; both were already on Ramas’s list.
- **Agents on those families.** Given each family as text, seven models alone get the criterion right in 4 to 7 of 7 families and the relatives to notify in 4 to 7; calling `ramas-engine`, Ramas’s rules as an MCP tool, all seven get 7 of 7 on both.
- 1,000 synthetic pedigrees: Ramas and an independent NetworkX implementation agree on all 456,130 kinship classifications. An undirected three-hop walk adds 95,354 out-of-scope pairs (+77.2%).
- Signal vignettes check every clinical rule, including threshold edges, unknown ages, second-degree exclusions and one change per layer.
- The native file and WASM return identical paths, signal rows and own risk factor rows. Each published family is saved as its own native file, `stores/published/<id>.rl`, with the same check.
- LLM alone versus LLM + Relate’s own MCP server, on 16 cross-layer questions answered by the engine: seven models from six providers (DeepSeek, Anthropic, OpenAI, Google, Qwen, Mistral) answer 75% right alone (all seven get Rosa’s notice list wrong) and 99% through the MCP server, six of them 16/16. The runner works with any OpenAI-compatible or Anthropic endpoint.
- 24.7 ms at the 95th percentile for the relationship query on a 200-person tree (Relate 1.6, this laptop).

## Built with

Relate WASM 1.6.0 (OPFS, transactions, read-only statements), the Relate CLI, Python binding and read-only MCP server, Cypher, JavaScript, three.js, GSAP, Web Crypto, FastAPI, SQLite, Vite, Playwright and NetworkX. Condition identifiers come from the Mondo Disease Ontology. Astra, Codex and Claude Code assisted with design, implementation, evaluation and documentation. Every signal comes from deterministic rules; the only model call is an optional assistant that turns a written family history into a tree with the provider the person chooses, or a local Ollama.

## Scope

Use fictional information. Each rule transcribes a published criterion and has not been clinically reviewed for Ramas. Signals suggest a conversation with a clinician; they do not diagnose. A separate public health view shows the privacy boundary: a sealed weekly graph of sectors and shared places that never contains a person.
