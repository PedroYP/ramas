# A 90-second tour of Ramas

The recorded walkthrough runs 1 minute 57 seconds. The shorter live tour below can be repeated from a fresh profile. [Watch the video](ramas-demo.mp4) · [English captions](ramas-demo.vtt)

Start the full app using the [setup instructions](../README.md). Open the home page. **Create a family tree** starts with a single fictional person. **Explore Rosa’s example** opens a separate, populated tree for this walkthrough.

| Time | Show | Say |
| --- | --- | --- |
| 0–20 s | Open Rosa’s example and select Ana. Follow the two highlighted routes through Elena and Mateo. | “Rosa has a hereditary condition and wants to tell her family. Here is how we know Ana is her niece. Relate follows both biological paths on this device.” |
| 20–40 s | In **Review recipients**, select Ana, authorize the notice and open her inbox. Return and revoke access. | “The graph can find a relative. Rosa decides who gets a notice. Ana has a separate inbox, and Rosa can withdraw access.” |
| 40–60 s | Open **Clinical visit**. Choose Ana as the patient. Select the entry for Rosa’s familial hypercholesterolemia. Leave relatives’ names unchecked. Show the brief. | “Ana can take the relationship and its source to her appointment. The brief says her aunt has a history of this condition. The age at onset is unknown, so the brief gives the clinician a question to ask.” |
| 60–90 s | Open **Community network** on the weekly fever report for 2026-W46. Select Central Market. Under **Change the connection**, select **Link removed**, then **Original**. | “On a separate public graph, Riverside and Lookout both use Central Market. Removing that link leaves their weekly counts at 20 and 17. The shared-place lead disappears. An epidemiologist can see exactly which relationship justified investigating this place.” |

To demonstrate offline use, wait for **Ready to open offline** in the production build, disconnect the browser and reload the family workspace. To demonstrate a change in the underlying weekly data, use **Rebuild a week in Lookout** with the full service running. A repeated fever report from the same fictional person leaves seven people and zero shared-place signals. One additional person brings the count to eight and produces one signal. The offline edition identifies the recorded scenario when replaying it.

## Inspect the evidence independently

Run the following from the repository root with the backend virtual environment activated. The family command executes the same Cypher on the packaged native file and a freshly seeded WASM database. It finds eight matching paths, including two to Ana.

```sh
npm run inspect:family
```

Query the sealed, public territorial release directly with Relate CLI 1.4.0. The result contains Central Market and the sectors Lookout and Riverside.

```sh
relate query --read-only --database backend/stores/2026-W46_febrile "MATCH (s:Sector)-[:USES]->(p:Place) WHERE s.status='alert' WITH p, collect(DISTINCT s.name) AS sectors WHERE size(sectors) >= 2 RETURN p.name AS place, sectors"
```

An MCP host can launch the same public release through its standard-input/output transport. Use the following executable and arguments in the host, replacing the database path with its absolute path if the host starts in another directory.

```sh
relate serve --database backend/stores/2026-W46_febrile --mcp stdio --read-only
```

The tested server advertised `get_schema` and `read_cypher`. Call `read_cypher` with the Cypher above in the `statement` argument to inspect the same two sectors. This file contains published aggregates and shared places. Family trees and household diaries stay on the device.
