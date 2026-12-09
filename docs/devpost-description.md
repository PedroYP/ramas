# Ramas

Your family history is a graph. Ramas keeps it on your device, finds which relatives share your biology, reads their history against published screening criteria and lets you decide who hears about a hereditary condition. Four relationship layers, one Cypher statement, running in your browser on Relate.

## The problem

Rosa has familial hypercholesterolemia (FH). Most people with FH are undiagnosed. Cascade testing, which starts when a diagnosed person tells their relatives, is how families find it, and the CDC lists FH, hereditary breast and ovarian cancer and Lynch syndrome as its three Tier 1 genomic applications. Two things block it:

- Nobody knows exactly whom to tell. A search that follows parent links in either direction reaches Rosa’s partner Luis through their daughter, and it cannot tell her niece from a step-relative.
- Families carry more than one story. Ana’s father had colorectal cancer at 47; her grandmother at 58; a great-aunt endometrial cancer at 45. Guidelines turn that history into concrete questions for a clinician, but only if someone connects the right relatives to the right criteria.

## What Ramas does

**Who may I tell?** When an index person records FH, HBOC or Lynch syndrome, Ramas lists the named biological relatives they may notify. It follows parentage up to a common ancestor and down again, never sideways through a partner or an adoptive link. Ana appears through two documented routes. Irene, with one parent unknown, prompts a request for more history instead of a guess. The index person authorizes each notice, which lands in a separate store, and can withdraw it.

**What should I discuss with a clinician?** For any person in the tree, Ramas reads the recorded history against five published criteria and answers signal, incomplete (with the missing detail named) or no signal. It never says "low risk".

- Premature cardiovascular disease in a first-degree relative (ACC/AHA 2019).
- Colorectal screening age (US Multi-Society Task Force 2017).
- The validated FHS-7 questionnaire (USPSTF 2019).
- The Amsterdam II pattern for Lynch syndrome.
- ADA 2026 diabetes screening.

In Rosa’s family:

- Ana learns that colonoscopy may start at 37, ten years before her father’s diagnosis, and that her family meets the Amsterdam II pattern.
- Rosa additionally sees premature cardiovascular disease from her father at 52.
- Luis, connected only by marriage, sees nothing.

## Why it needs a graph, and why Relate

Every answer is a path through four layers of the same Relate store:

| Layer | What it holds |
| --- | --- |
| Family | Who is whose biological or adoptive parent |
| History | Who had which condition, and at what age |
| Ontology | That a heart attack is atherosclerotic cardiovascular disease, and which cancers Lynch syndrome raises (Mondo identifiers, GeneReviews sources) |
| Rules | Each criterion as a node with its thresholds and citations |

One parameterized Cypher statement crosses all four. Change one edge in any layer and the answer changes, with the path that explains why:

- an adoptive link;
- an age at onset;
- an ontology link;
- a rule threshold.

Relate makes this local-first: a family tree is health information about other people, so it lives in one file per family in the browser’s private file system, works offline and never reaches a server. The same statements run on the native `.rl` file, through the CLI and through a read-only MCP server that lets an agent answer cross-layer questions with numbers it cannot invent.

## What you see

- **The family graph as a living stage.** People are orbs ringed by their recorded conditions, and biological parentage flows visibly from parent to child. Selecting someone sends a pulse up to the common ancestor and down again.
- **A naive mode.** It shows the partner and the incomplete history an undirected search would reach.
- **Live Cypher.** Tracing a signal lights each clause of the live Cypher as the pulse moves from the rule, through the ontology and the history entry, to the relative.
- **A 3D view.** It separates the same graph into its four stacked layers.
- **A visit brief.** A patient-controlled brief prepares the conversation with a clinician, with relatives’ names hidden by default and optional encrypted, expiring links.

## What we measured

- 1,000 synthetic pedigrees: Ramas and an independent NetworkX implementation agree on all 456,130 kinship classifications. An undirected three-hop walk adds 95,354 out-of-scope pairs (+77.2%).
- Twelve vignettes check every clinical rule, including threshold edges, unknown ages, second-degree exclusions and one change per layer.
- The native file and WASM return identical paths and signal rows.
- 18.5 ms at the 95th percentile for the relationship query on a 200-person tree.

## Built with

Relate WASM 1.4.0 (OPFS), the Relate CLI, Python binding and read-only MCP server, Cypher, JavaScript, three.js, GSAP, Web Crypto, FastAPI, SQLite, Vite, Playwright and NetworkX. Condition identifiers come from the Mondo Disease Ontology. Astra, Codex and Claude Code assisted with design, implementation, evaluation and documentation. The running app calls no language model and needs no API key.

## Scope

Use fictional information. Each rule transcribes a published criterion and has not been clinically reviewed for Ramas. Signals suggest a conversation with a clinician; they do not diagnose. A separate public health view shows the privacy boundary: a sealed weekly graph of sectors and shared places that never contains a person.
