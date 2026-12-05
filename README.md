# Ramas

Rosa has familial hypercholesterolemia (FH). Who might she tell? Following parent links in either direction reaches Luis through their daughter Mía. Ramas shows why Ana is Rosa’s biological niece and lets Rosa choose whether to send her an educational notice.

[Open the family demo after local setup](http://127.0.0.1:4173/#family) · [Watch the 1:57 walkthrough](docs/ramas-demo.mp4) · [English captions](docs/ramas-demo.vtt) · [Setup](#run-ramas)

## Why the direction of a link matters

Rosa and Luis are both biological parents of Mía. Going from Rosa **down to Mía and up to Luis** reaches a co-parent. To reach Ana, the query goes **up to a common ancestor and down through Tomás**. Two documented paths, one through Elena and one through Mateo, support the same relationship. Irene shares one recorded parent with Rosa. Her other parent is unknown, so Ramas asks for more history.

Across **1,000 synthetic trees**, a three-hop undirected walk included **95,354 out-of-scope ordered pairs** for **123,582 pairs that met the rule** (77.2%), plus **36,730 indeterminate pairs**. Ramas and an independent NetworkX implementation agreed on all 456,130 classifications. These counts describe potential recipient choices before anyone authorizes a notice. [Family benchmark and reproducible comparison](eval/family-validation.md)

![Rosa’s family tree with the biological paths to Ana](docs/ramas-family.webp)

## Try Rosa’s case

1. In a fresh profile, open the family demo and select Ana. Compare **Via Elena** and **Via Mateo**. Select Luis and Irene to read the reasons each falls outside the current recipient list.
2. Under **Review recipients**, authorize Ana, then open her inbox. Change the parent link between Tomás and Ana from biological to adoptive and check her inbox again. Ramas recalculates eligibility and withdraws the notice. **Reset case** restores the example.
3. In **Clinical visit**, select Ana and choose Rosa’s FH entry. The brief shows the relationship, source and missing age at onset. Relative names are hidden by default. Print the brief, download the text, or create an expiring link.

You can also create a personal tree with fictional relatives. An invitation lets a relative review one entry or request privacy. The owner can limit notices by branch and authorize each recipient. [Walkthrough and inspection commands](docs/judge-walkthrough.md)

## How Ramas uses Relate

| Store | What runs there |
| --- | --- |
| Browser OPFS | A worker runs Relate WASM 1.4.0 on a separate database for each family workspace and each simulated recipient inbox. Parameterized Cypher returns directed biological paths. JavaScript classifies the family role and applies evidence and permissions before a notice can be authorized. |
| Native family file | `stores/family-demo.rl` contains Rosa’s synthetic graph. `npm run inspect:family` runs the same Cypher on the read-only file and a fresh WASM database and checks the eight matching paths. |
| Native territorial directory | `backend/stores/2026-W46_febrile` uses Relate’s JSON codec. The Python publisher seals a synthetic weekly release. A `Sector → Place ← Sector` query identifies places used by at least two alerting sectors. The CLI and MCP can read this store directly. |
| Temporary stores | Each live weekly scenario builds, queries and discards its own native store. Tests and evaluations also create isolated stores, including in-memory WASM databases for family comparisons. |

[Family query](stores/family-paths.cypher) · [Native family file](stores/family-demo.rl) · [Territorial store](backend/stores/2026-W46_febrile) · [Read-only CLI and MCP examples](docs/judge-walkthrough.md#inspect-the-evidence-independently)

## Run Ramas

### Browser demo

From the repository root, use Node.js 22.12 or newer. No account or API key is required.

```sh
npm ci
npm run demo
```

Open [the family workspace](http://127.0.0.1:4173/#family) in Chrome or Edge. A fresh profile opens Rosa’s example. For a previously used profile, select **Explore Rosa’s example** on the home page. Once **Ready to open offline** appears, disconnect, edit the example and reload. **Temporary session** means changes last for the current session only.

If you have the extracted judge ZIP, its prebuilt `dist` can also be served with Python. Run this from the extracted directory, then use the same local link.

```sh
python -m http.server 4173 --bind 127.0.0.1 --directory dist
```

The static edition runs the family graph in the browser, stores device-only links in the same browser profile and reads packaged weekly reports and scenarios. For connected links across profiles or devices, or for live weekly computations, run the full service.

### Full app with exchange and live map

Use CPython 3.12. On Windows, run these commands from the repository root.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm ci
npm run build
.\.venv\Scripts\python.exe -m backend.ramas serve --web dist
```

Open [the full app on this computer](http://127.0.0.1:8787/#family). On macOS or Linux use `python3.12 -m venv .venv` and `.venv/bin/python` in the Python commands. The extracted judge ZIP already includes `dist`, so skip the npm commands for that route. Reuse the same scheme, host and port to reopen a saved tree. Links shared between computers require a common HTTPS deployment. For development, `npm run dev:full` starts Vite on port 5173 and the API on port 8787.

When the owner chooses a connected link, the browser encrypts the selected brief or invitation with AES-GCM. A separate exchange stores the encrypted envelope and access metadata in SQLite. The decryption key travels in the URL fragment. The owner can choose an expiry, collect a permitted reply and revoke subsequent access. [Exchange and permissions](backend/README.md#encrypted-family-handoffs)

## The public health view

A household can use a published sector alert to open its local symptom diary for that week. The authority’s graph contains weekly publications, sectors and shared places. A separate synthetic aggregator supplies its cohorts. Counts reach the publication only when both the case count and the number of contributing households are at least five.

In the demo fever report, Riverside and Lookout have 20 and 17 cases. Remove the Lookout–Central Market edge and those counts stay fixed while the shared-place explanation disappears. In **Rebuild a week in Lookout**, a second report for the same person leaves the weekly count at seven. An eighth person produces a shared-place signal. The interface labels live computations and recorded replays. [Public map](docs/ramas-community.webp) · [Publication contract](backend/README.md)

## Reproduce the evidence

With the backend virtual environment activated and the JavaScript dependencies installed, run the checks below. `npm run inspect:family` also requires the Relate 1.4.0 CLI in `.venv`, on `PATH` or at the path set in `RAMAS_RELATE_CLI`. The browser suite starts a temporary backend and exercises consent, clinical briefs, offline reload, cross-profile links and keyboard navigation.

```sh
npm test
python -m unittest discover -s backend/tests -v
npm run build
npx playwright install chromium
npm run test:browser
npm run inspect:family
python eval/territory/run.py --check
```

- **Family performance.** On a 200-person tree on the recorded test laptop, the relationship query had a 95th percentile of 18.5 ms across 40 measured runs. The saved benchmark includes worker transport and policy evaluation. [Method, hardware and family corpus](eval/family-validation.md)
- **Territorial evaluation.** The shared-place method identified the correct connector in 132 of 288 weeks with an injected shared-place event and detected 64 of those 72 episodes (88.9%). In the same 288 weeks, the shared-place queue identified the right sector pair in 132 weeks, compared with 102 for the unrestricted queue. Across both shared-place and neighbor-only events, the unrestricted queue selected the correct sector pair in 213 of 576 event weeks, compared with 132 of 576 for the shared-place queue. A separate test of a seasonal reference uses 208 held-out weeks of historical citywide counts in Iquitos. [Methods and denominators](eval/territory/README.md) · [Results by episode and week](eval/territory/results.json)
- **Judge archive.** After `npm run build`, run `python scripts/package-judge.py` to create `var/releases/ramas-judge-kit.zip`.

## Prior work and reuse

Ramas project code includes the family outreach policy, consent and visit workflows, synthetic pedigrees and territorial publication pipeline. The project reuses Relate 1.4.0 (Apache 2.0), DM Sans (SIL Open Font License), FastAPI, SQLite, Vite, Playwright and NetworkX. The historical citywide dengue series comes from the U.S. Naval Medical Research Unit 6 and the University of California, Davis, under CC BY 4.0. Astra and Codex assisted with design, implementation, evaluation and documentation. The runtime uses deterministic queries and rules. [Project license (MIT)](LICENSE) · [Bundled notices](public/licenses) · [Dataset attribution and license](eval/territory/README.md#historical-series-in-iquitos)

## Scope and limitations

Use fictional information throughout this prototype. The FH rule supports optional family communication. Diagnosis, testing and clinical risk assessment require professional judgment. Software agreement has been measured on synthetic pedigrees. Independent clinical review and participant usability results are pending. [Rule and review protocol](docs/clinical-review.md)

Browser storage keeps the tree and household diary on this device. Encryption applies to shared envelopes. Access follows possession of a link, and reader identities are unverified. Revocation closes future access to a link or local notice. A previously printed, copied or downloaded brief remains with its recipient.

The city and its sector links are fictional. The app processes synthetic cohorts, and household diary entries stay on the device. The territorial benchmarks measure a modeled shared-place association and citywide seasonal variation. Real household aggregation and outbreak detection remain unvalidated.
