# Ramas

Rosa has familial hypercholesterolemia (FH) and wants to tell her family. A search that follows parent links in either direction reaches her partner Luis through their daughter Mía. Ramas follows documented biological relationships, shows Rosa how she is related to her niece Ana, and lets Rosa choose who receives an educational notice.

[Open Rosa’s example after local setup](http://127.0.0.1:4173/#family) · [Watch the 1:57 demo](ramas-demo.mp4) · [English captions](ramas-demo.vtt) · [Run the project](../README.md#run-ramas)

## What Rosa and Ana can do

Select Ana to see two paths from Rosa through their common ancestors Elena and Mateo. Rosa can authorize a notice and inspect Ana’s simulated inbox. Change the parent link between Tomás and Ana to adoptive and the app withdraws the notice. Irene’s other biological parent is unknown, so the app asks for more history before suggesting contact.

Ana can prepare a brief for her appointment with the family relationship, condition, source and missing age at onset. She chooses which entries to include and whether to show relatives’ names. The full app lets her send that snapshot through an encrypted, expiring link and optionally invite one response.

## Why Relate matters

A worker runs parameterized Cypher on a Relate WASM database in the browser’s origin-private file system. The query follows biological parent links up to a common ancestor and down to a relative. The outreach rule checks the documented role and applies consent. After the app is ready offline, an edit can change the result and survive a reload on a browser with persistent storage. The same query returns eight matching paths on the portable native family file and a freshly seeded WASM store. [Family query and inspection commands](judge-walkthrough.md#inspect-the-evidence-independently)

The public health view shows what a separate authority can learn. A sealed Relate directory contains sector counts and shared places, with small cells suppressed. Removing one modeled connection to Central Market leaves the counts at 20 and 17 and the shared-place lead disappears. The public graph contains no people. A read-only MCP client can reproduce the result. [Public health walkthrough](judge-walkthrough.md)

## What we measured

Across 1,000 synthetic pedigrees, a three-hop undirected traversal of biological parent links included 95,354 out-of-scope ordered pairs for 123,582 pairs that met the rule (77.2%), plus 36,730 indeterminate pairs. Ramas agreed with the independent NetworkX implementation on all 456,130 classifications. On one 200-person test tree, the measured 95th-percentile relationship query took 18.5 ms. [Methods and results](../eval/family-validation.md)

In the 288 weeks with a simulated shared-place event, the shared-place queue found the correct sector pair and place in 132 weeks, compared with 102 weeks with the correct pair for the unrestricted queue. It detected 64 of 72 shared-place episodes (88.9%). [Territorial results](../eval/territory/README.md)

## Built with

Relate WASM, the native Relate Python binding and CLI, Cypher, JavaScript, Web Crypto, FastAPI and SQLite. Vite builds the app, Playwright exercises browser workflows and NetworkX checks the family classifications independently. Astra and Codex assisted with design, implementation, evaluation and documentation. The runtime requires no paid API key. Project code uses the MIT license. A separate territorial evaluation uses attributed historical citywide counts from Iquitos. [License](../LICENSE) · [Data attribution](../eval/territory/README.md#historical-series-in-iquitos)

## Scope and limitations

Use fictional information. The family rule supports education and appointment preparation. Clinical effectiveness and user comprehension await independent evaluation. Static hosting provides the local family experience and packaged territorial reports. Connected links require the exchange service. Encryption covers the shared envelope, access follows possession of the link, and revocation cannot recall a copy already saved. The territorial graph and scenarios are synthetic. [Clinical rule and review protocol](clinical-review.md) · [Territorial evaluation](../eval/territory/README.md)
