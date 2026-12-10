# Ramas territorial publications

The API accepts two disjoint synthetic cohorts per sector, epidemiological week and syndrome. Each input replaces its own cohort's totals. A contributing household is a distinct household in that cohort with at least one symptomatic member. The demo generator assigns these cohorts in advance. Cryptographic aggregation across real households is outside this prototype.

## Run from the project root

Use CPython 3.12 and install `backend/requirements.txt` in a virtual environment. In Windows PowerShell, substitute `.venv/Scripts/python` for `python` in the following commands. On Linux or macOS, use `.venv/bin/python`.

```sh
python -m backend.ramas seed
python -m backend.ramas export
python -m backend.ramas serve --port 8787
python -m unittest discover -s backend/tests -v
```

To serve the compiled PWA, connected handoffs and live weekly reports from one address, run the following from the project root with the backend virtual environment active.

```sh
npm run build
python -m backend.ramas serve --web dist --port 8787
```

Open [Ramas on this computer](http://127.0.0.1:8787/). The combined server identifies the weekly API in its web page. **Community network** (at `/#territory`, outside the main menu) uses the live publication when connected and the packaged report after offline installation. The server binds to loopback and accepts a private runtime directory outside the public build. The API-only command above is available for a separate frontend.

`seed` stages eight synthetic cohorts and seals the demo week. `export` queries the sealed graph and atomically writes `public/data/publication.json`. Select a separate runtime directory with `python -m backend.ramas --data PATH seed`. The repository includes a native Relate directory at `backend/stores/2026-W46_febrile`. On a clean startup, the API generates and seals the same week before the first read. If an operator has already started staging that week, the API returns 404 until publication.

## Ingest, correct and publish

`GET /api/publication` and `GET /api/metadata` are public. The default week is `2026-W46` and the default syndrome is `febrile`. Pass `week` and `syndrome` in the query string to read another sealed week. Supported syndrome identifiers are `febrile`, `respiratory`, `gastrointestinal` and `rash`.

For local operation, use `python -m backend.ramas ingest BATCH.json` followed by `python -m backend.ramas publish --week 2026-W46 --syndrome febrile`. The server binds to loopback. HTTP writes require an operator-provided `RAMAS_INGEST_TOKEN` set before startup. With that setting, `PUT /api/batches` and `POST /api/publications/{week}/{syndrome}` require `Authorization: Bearer <token>`.

```json
{"week":"2026-W46","syndrome":"febrile","sector":"riverside","partition":"a","version":1,"count":12,"contributors":8,"synthetic":true}
```

Input fields, values and cohorts are validated. Versions for a given week, syndrome, sector and partition begin at 1. An exact retry returns `unchanged`. Corrections replace the prepublication total and require the next version. Conflicting or out-of-order versions return 409. A weekly release requires all eight partitions, including explicit zero counts.

SQLite serializes intake and publication in a private runtime directory. Under the same writer lock, a publisher builds a new Relate graph containing only publishable values, closes it, verifies it by query and atomically renames it into place. The directory itself seals the release, including if the process stops directly after the rename. Retries of the same publication or identical batches are idempotent. Sealed weeks remain immutable so changes cannot be inferred by comparing successive editions of the same week.

On first use with older local data, the backend translates pending intake keys in a transaction and creates an English copy of each sealed legacy directory. It preserves the original archive, published values and membership of each sector cohort. Old input identifiers are accepted as aliases. All new releases, default reads and HTTP payloads use English names.

## What reaches the map

The public graph suppresses the count and derived zone when there are fewer than five cases **or** fewer than five contributing households. It contains no marginal totals, individual reports, cohort identifiers or intake subtotals. The synthetic generator is included so judges can reproduce the result. For the febrile demo, the service computes inclusive quartiles from five historical observations for the corresponding week in fictional prior seasons. Other weeks or syndromes return publishable counts with the `insufficient` status because their reference history is unavailable. These figures have not been validated against historical dengue surveillance.

The `CLUSTERS` query in `backend/publication.py` traverses `(Sector)-[:USES]->(Place)` and identifies a shared place when at least two sectors have alerts. Both map states are queried from the same read-only store. The comparison excludes the Lookout–Central Market edge. The market cluster then disappears while Riverside, Lookout and Meadow still have counts of 20, 17 and 14. Hill's count is suppressed. The shared place identifies a hypothesis for investigation.

The JSON directory includes the lock sentinels and WAL header needed for a native read-only open from a clean checkout. The files in `backend/empty-store/` were produced by Relate 1.4.0 with `relate query --database DIR --snapshot-format json "RETURN 1"`. The Python binding detects this codec when creating each release.

```sh
relate query --read-only --database backend/stores/2026-W46_febrile "MATCH (s:Sector)-[:USES]->(p:Place) WHERE s.status='alert' WITH p, collect(s.name) AS sectors WHERE size(sectors) >= 2 RETURN p.name, sectors"
```

## Archive and repeatable weekly scenario

`GET /api/publications` lists sealed week and syndrome combinations. Select a pair with `GET /api/publication?week=2026-W46&syndrome=respiratory`. The bundled catalogue also includes the fever publications for weeks 45 and 46.

`POST /api/scenarios/weekly-signal` accepts a JSON body with a single `variant` field. The values are `baseline`, `repeat-check-in` and `new-reporter`. Each request builds an isolated synthetic week from daily check-ins, deduplicates people within a syndrome and week, processes eight disjoint cohorts and queries a fresh Relate publication. The Lookout count is seven, seven or eight respectively. The final variant produces a shared-market signal. Returning to the archive restores the selected report. [Historical and synthetic evaluation](../eval/territory/README.md)

## Encrypted family handoffs

The same process serves `/exchange` using a separate private SQLite database. A browser sends only an encrypted visit brief or one relative’s invitation. Content encryption and decryption take place in the browser. The service stores capability hashes, ciphertext, expiry and response status. Family data never enter a sector publication.

| Request | Purpose |
| --- | --- |
| `POST /exchange` | Create a synthetic encrypted envelope and return independent reader and manager capabilities. The owner chooses a lifetime of 1, 24 or 72 hours. |
| `GET /exchange/{id}` | Read the envelope with the reader capability. An answered invitation closes. |
| `PUT /exchange/{id}/response` | Return one encrypted response when the original invitation or review permission allows it. |
| `GET /exchange/{id}/status` | Read the response with the owner’s manager capability. |
| `DELETE /exchange/{id}` | Revoke the envelope with the manager capability. Future reads fail. |

Responses record what the link holder reported. They carry no verified professional identity. A copy already printed or downloaded remains with its recipient. The local runtime directories, including `.ramas-data`, contain private state and are excluded from version control.

## Archive and scenario endpoints

`GET /api/publications` lists sealed week and syndrome combinations. A fresh demonstration installation includes fever in weeks 45 and 46 and respiratory symptoms in week 46. An operator's unfinished intake remains unpublished. Use the index to choose the parameters for `GET /api/publication`.

`POST /api/scenarios/weekly-signal` accepts a single `variant` field. `baseline`, `repeat-check-in` and `new-reporter` each rebuild a synthetic week from daily check-ins using their own temporary native database. Names, individual reports and household totals are absent from the response. Each response contains the publishable graph plus Lookout's weekly count, number of processed cohorts and number of shared-place signals. Live scenario runs preserve the official archive.

```sh
python -m backend.ramas scenario new-reporter
python -m backend.ramas sample-catalog
```

The client uses packaged copies of the three scenarios when offline. It labels these recorded runs in the UI. Reproduction commands, calibration and temporal and spatial results are in the [territory evaluation](../eval/territory/README.md).

