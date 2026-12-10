# Family graph validation

## Kinship classifications

The generator builds 1,000 four-generation pedigrees from fixed seeds. For each person, the Relate WASM query returns biological paths with a common ancestor. Ramas applies its named-role rules and assigns one of four outcomes to each ordered pair of distinct people. A separate Python implementation uses NetworkX predecessor and successor sets to enumerate relatives and independently assign a degree or an exclusion.

| Comparison on the saved corpus | Pairs |
| --- | ---: |
| First- or second-degree relationship | 123,582 |
| Incomplete parent history leaves the relationship indeterminate | 36,730 |
| Outside the outreach rule | 295,818 |
| Agreement across all four outcomes | 456,130 / 456,130 |

A three-hop undirected traversal additionally includes 95,354 out-of-scope pairs and all 36,730 indeterminate pairs. Parents shared by siblings and the direction of successive edges matter when deciding whether two people have one of the named relationships. These figures describe software agreement on generated trees. They do not establish sensitivity for an inherited condition or benefit to patients. [JavaScript comparison](family-benchmark.json) · [NetworkX comparison and corpus digest](family-networkx.json)

From the project root, install the dependencies with `npm ci`. Use Python 3.12 in an active virtual environment for the independent comparison.

```sh
python -m pip install networkx==3.4.2
node scripts/evaluate-family.js 1000
python scripts/evaluate-family-networkx.py --families 1000
```

The NetworkX program invokes the WASM evaluator, reads every classification and checks each one. The optional `--output PATH` argument writes its JSON report. For seeds 1 through 1,000, the saved SHA-256 of the pedigree and classification stream is `33aee60be9006b4f35470eec194de9579206efaeb52a27cf986c0c8f61585684`.

## Browser timings

Run the benchmark with installed Chrome on Windows or Playwright Chromium elsewhere. Use `npx playwright install chromium` if a Chromium binary is needed. The script builds the application in a temporary directory and uses isolated browser storage and a loopback port. Omit `--write` to print results while preserving the saved report.

```sh
node scripts/evaluate-family-performance.js
```

The fresh-profile measurement times navigation to the twelve rendered nodes of Rosa’s family, the available consent control and two animation frames. The personal workspace has 200 people, 198 biological parent edges and 100 partner edges. Worker measurements include request and response transport, Cypher execution and policy evaluation. The state refresh also reads consent and reconciles an unchanged outbox. Ten warm-up iterations precede 40 measured rounds. Queries cycle through ten people. These figures describe one topology, one machine and a loopback connection. [Hardware, browser and timing samples](family-performance.json)

| Operation on an AMD Ryzen 3 5300U, Chrome 158, Relate WASM 1.6.0 | Runs | Median | 95th percentile |
| --- | ---: | ---: | ---: |
| Open Rosa’s twelve-person tree in a fresh browser profile | 20 | 1,458 ms | 1,920 ms |
| Reopen all 200 nodes from OPFS in a new tab with the origin cache available | 20 | 1,842 ms | 2,328 ms |
| Read relationships for one person in the 200-person tree | 40 | 17.2 ms | 24.7 ms |
| Refresh the index person’s eligibility, consent and notice state | 40 | 25.2 ms | 32.1 ms |
