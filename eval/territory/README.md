# Territory evaluation

Ramas publishes weekly, privacy-filtered counts for a fictional city. This evaluation asks two questions. How well does a seasonal reference describe a historical citywide series? Given the same fictional sector signals, how often can a graph query identify the shared place associated with an injected event?

## Reproduce the results

From the repository root, activate the CPython 3.12 environment with the pinned backend dependencies installed. The evaluation runs offline and reads only the files in this repository.

```sh
python eval/territory/run.py --check
python -m unittest backend.tests.test_territory_scenarios -v
node --test tests/territory.test.js
```

The first command rebuilds the temporal and spatial results and compares them with the saved report. The two test commands check the actual publication pipeline and the map client. [Machine-readable results](results.json)

## Historical series in Iquitos

U.S. Naval Medical Research Unit 6 and the University of California, Davis published weekly citywide dengue totals for Iquitos, Peru. The unmodified CSV is distributed under CC BY 4.0. The script verifies the publisher file's SHA-256 digest, the date ordering and the 52 source-defined weeks for each of 13 seasons. It retains the source's season-week numbering, including the eight- or nine-day gaps between week-start dates 26 and 27. Ramas analyzes the published `total_cases` column. [Source metadata and attribution](https://github.com/cdcepi/dengue-forecasting-project-2015/blob/master/Dengue_data/iquitos_metadata.md) · [Publisher CSV](https://raw.githubusercontent.com/cdcepi/dengue-forecasting-project-2015/master/Dengue_data/iquitos_testing_data.csv) · [License](https://creativecommons.org/licenses/by/4.0/)

The 2000/2001 through 2008/2009 seasons supply nine observations for each seasonal week's reference distribution. All 208 weeks from the four following seasons were held out. Each median reference used training data only. The previous-week comparator used the preceding observed week's total.

| Weekly estimate | Mean absolute error, cases |
| --- | ---: |
| Median for that week of the season | 5.562 |
| Constant median of all training weeks | 6.149 |
| Previous observed week | 3.490 |

Of the 208 held-out weeks, 134 fell inside the historical interquartile range and 34 exceeded its upper bound. The previous-week estimate had the smallest average error. These observations characterize the temporal reference at city scale. The Iquitos file supplies no sector links, shared places or confirmed outbreak labels. The fictional map uses its own synthetic references. [Temporal implementation](iquitos.py)

## Shared-place explanations in fictional cities

Each city has eight sectors on a grid, a shared hub and four additional places. The production Cypher query enumerates sector pairs connected through a declared place. A second query excludes one edge to the injected place. Each queue receives the same publishable weekly counts, a nine-season reference, and at most one pair to investigate per week. A pair's score uses the smaller of the two standardized excess counts. Suppressed, missing and observed-zero cells are ineligible. In this generator a symptomatic report represents one contributing household.

Twelve calibration cities supply 72 event-free seasons. Each queue fixes its threshold at two false review weeks per calibration season on average. Twenty-four independent cities then supply 360 held-out seasons, distributed equally over five conditions. These include events at two sectors sharing a place, events at neighboring sectors without a shared place, quiet periods, decreasing participation and sequential spikes at a busy hub. For the two event conditions, a four-week increase defines the known sector pair. A detection week requires identifying that exact pair. [Generator, thresholds and scoring](synthetic.py)

| Queue at its locked threshold | Correct pair weeks / 576 | False reviews per season | Correct place weeks / 288 |
| --- | ---: | ---: | ---: |
| All sector pairs | 213 | 1.94 | — |
| Adjacent sectors | 143 | 1.83 | — |
| Sectors sharing a place | 132 | 2.03 | 132 |
| Shared places with one edge removed | 73 | 2.04 | 0 |

The unrestricted queue found the most correct pairs. Relate named the injected place in **132 of 288** shared-place event weeks (45.8%). Removing its edge eliminated that explanation. Other places could still connect some affected sectors. The result measures traceability to a modeled connection and depends on the quality of the graph and counts. It cannot identify where a real person acquired an infection.

The report includes precision, recall, delay among detected events, individual scenario results, city-level bootstrap intervals and a separate retrospective comparison with exactly 720 event-free review weeks per method. The retrospective thresholds use held-out outcomes to match the review budget and are reported separately from the locked-threshold results. The eight-sector experiment evaluates a review strategy with known simulated events. The four-sector application shows all shared places returned for a selected weekly release.

## Reproduce the map counterfactual

Use the full local app and open `/#territory` (the Community network demo, outside the main menu) with the live API enabled. Under **Rebuild a week in Lookout**, run the three variants in turn. Seven people reporting fever produce zero shared-place signals. Another day of symptoms for an existing person leaves both values unchanged. An eighth distinct person moves Lookout above its seasonal median; its declared connection to Riverside through Central Market produces one signal. **Link removed** removes the shared-place result while the published sector counts stay fixed. **Return to weekly report** restores the selected archive entry.

Each live run creates and discards an isolated native Relate store. The recorded offline alternatives were produced by the same code. An API regression checks the three archived outputs against new native runs and confirms that the official week remains intact. [Scenario implementation](../../backend/scenario.py) · [Integration checks](../../backend/tests/test_territory_scenarios.py)
