# Clinical rules in the family graph

Ramas stores its clinical knowledge as graph data. Conditions, the relationships between them, the guidelines behind them and the rules that read them are nodes and relationships in the same Relate store as the family. A judge can open `stores/family-demo.rl` and query every rule, threshold and citation. The code that applies a rule reads its thresholds from the rule node.

Each rule transcribes a published criterion. **No rule has been clinically reviewed for Ramas**, and every rule node carries `review: 'not-clinically-reviewed'`. Outputs suggest a conversation with a clinician. They do not diagnose and do not estimate anyone's risk. Use fictional information throughout.

## Four layers

| Layer | Graph pattern | Holds |
| --- | --- | --- |
| 1. Family | `(:Person)-[:PARENT_OF {kind}]->(:Person)`, `(:Person)-[:PARTNER_OF]->(:Person)` | Biological or adoptive parentage and partners |
| 2. History | `(:Person)-[:REPORTED_HISTORY]->(:HealthObservation {onsetAge, source})-[:OF]->(:Condition)` | What a person reports about a relative, with age at onset and source |
| 3. Ontology | `(:Condition)-[:IS_A]->(:Condition)`, `(:Condition)-[:PREDISPOSES_TO {source}]->(:Condition)` | Which events a rule counts together and which cancers a hereditary syndrome raises |
| 4. Rules | `(:Rule)-[:COUNTS]->(:Condition)`, `(:Rule)-[:TRIGGERED_BY]->(:Condition)`, `(:Rule)-[:CITES]->(:Guideline)` | Criteria with their thresholds as properties and the sources they transcribe |

One Cypher statement crosses all four layers. It starts at a rule and follows the ontology to a recorded history entry. It then reaches the person who reported it through biological parentage, up to a common ancestor and down again. [The statement](../stores/family-signals.cypher)

## Two tiers

**Tier 1 · cascade.** When an index person records a confirmed hereditary condition, Ramas lists the named biological relatives they may choose to contact with an educational notice. The index person authorizes each recipient. The CDC designates the three supported conditions as Tier 1 genomic applications. Family communication is an early step in cascade testing.

| Rule | Triggered by | Sources |
| --- | --- | --- |
| `cascade-fh` | Familial hypercholesterolemia (MONDO:0005439) | [CDC cascade testing](https://www.cdc.gov/cascade-testing/about/index.html) · [NICE CG71](https://www.nice.org.uk/guidance/cg71) · [CDC Tier 1](https://archive.cdc.gov/www_cdc_gov/genomics/implementation/toolkit/tier1.htm) |
| `cascade-hboc` | Hereditary breast and ovarian cancer syndrome (MONDO:0003582) | CDC cascade testing · CDC Tier 1 · [USPSTF 2019](https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/brca-related-cancer-risk-assessment-genetic-counseling-and-genetic-testing) |
| `cascade-lynch` | Lynch syndrome (MONDO:0005835) | CDC cascade testing · CDC Tier 1 · [GeneReviews](https://www.ncbi.nlm.nih.gov/books/NBK1211/) |

All three use the same named relationships: parents, children, full siblings, grandparents, grandchildren, half-siblings, aunts, uncles, nieces and nephews. [Kinship rules](clinical-review.md#decision-rules)

**Tier 2 · family history signals.** These rules address only the person reading their own family history. They never notify anyone. Each returns one of three answers:

- **Signal.** The recorded history meets the criterion.
- **Incomplete.** A missing detail could change the answer, and Ramas names it.
- **No signal in recorded history.** Ramas never reports a low risk.

| Rule | Criterion as implemented | Thresholds on the rule node | Cannot check | Source |
| --- | --- | --- | --- | --- |
| `ascvd-premature-fdr` | A parent, full sibling or child had atherosclerotic cardiovascular disease (heart disease or stroke through `IS_A`) before age 55 for a man or 65 for a woman. The guideline lists it as a risk-enhancing factor for a clinician–patient discussion | `degree 1`, `maleOnsetBefore 55`, `femaleOnsetBefore 65` | Event type beyond the recorded condition | [2019 ACC/AHA primary prevention guideline](https://acc.org/Latest-in-Cardiology/Articles/2019/04/29/07/42/Key-Points-From-the-2019-ACC-AHA-Guidelines-on-the-Primary-Prevention-of-CVD) |
| `crc-fdr` | Colorectal cancer in one first-degree relative before 60, or in two at any age: colonoscopy every 5 years from 40 or 10 years before the youngest diagnosis, whichever is earlier. One first-degree relative at 60 or older: average-risk options from 40 | `youngOnsetBefore 60`, `minRelativesAnyAge 2`, `startAge 40`, `yearsBeforeYoungest 10`, `intervalYears 5` | Advanced adenomas | [US Multi-Society Task Force 2017 (Rex et al.)](https://blogs.cdc.gov/genomics/2018/08/30/when-should-you-be-screened) |
| `hboc-fhs7` | The seven FHS-7 questions. One positive answer suggests referral (87.6% sensitivity and 56.4% specificity in the validation study). USPSTF 2019 lists FHS-7 among validated familial risk tools | `positiveAnswers 1`, `youngOnsetBefore 50` | Bilateral breast cancer; validated in women | [Ashton-Prolla et al., BMC Cancer 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC2739222/) · USPSTF 2019 |
| `lynch-amsterdam-ii` | At least three relatives with colorectal, endometrial, small intestine or upper tract urothelial cancer. One is a first-degree relative of the other two. At least two successive generations, and at least one diagnosis before 50 | `minAffected 3`, `youngOnsetBefore 50`; the counted cancers are `COUNTS` relationships | Pathology confirmation; exclusion of familial adenomatous polyposis | [Vasen et al., Gastroenterology 1999](https://pubmed.ncbi.nlm.nih.gov/10348829/) |
| `t2d-fdr` | ADA suggests testing adults with overweight or obesity (BMI ≥25, or ≥23 with Asian ancestry) who have a first-degree relative with diabetes, and everyone from 35. Ramas records no weight, so a first-degree relative with type 2 diabetes yields **incomplete** | `bmiAtLeast 25`, `bmiAtLeastAsianAncestry 23`, `everyoneFromAge 35` | Body-mass index and other risk factors | [ADA Standards of Care 2026, Section 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690183/) |

First-degree means a biological parent, a child or a full sibling with both biological parents recorded and shared. For FHS-7 questions about "relatives", Ramas counts every person reached through biological parentage to a common ancestor within three generations. Adoptive and partner relationships never carry a family history signal.

## Ontology sources

| Relationship | Source |
| --- | --- |
| Heart disease, stroke `IS_A` atherosclerotic cardiovascular disease | 2019 ACC/AHA guideline |
| FH `PREDISPOSES_TO` heart disease, high cholesterol | NICE CG71 |
| HBOC `PREDISPOSES_TO` breast, ovarian, prostate and pancreatic cancer | [GeneReviews, BRCA1/2-associated HBOC](https://www.ncbi.nlm.nih.gov/books/NBK1247/) |
| Lynch syndrome `PREDISPOSES_TO` colorectal, endometrial, ovarian, stomach, small intestine, upper tract urothelial, pancreatic and prostate cancer | [GeneReviews, Lynch syndrome](https://www.ncbi.nlm.nih.gov/books/NBK1211/) |

Condition identifiers come from the [Mondo Disease Ontology](https://mondo.monarchinitiative.org/) (CC BY 4.0), retrieved through the EBI Ontology Lookup Service. High cholesterol has no Mondo class and keeps an internal identifier.

## Rosa's example

The example adds four fictional history entries and no new people, so the eight kinship paths of the original case are unchanged:

- Mateo, heart disease at 52.
- Elena, colorectal cancer at 58.
- Tomás, colorectal cancer at 47.
- Irene, endometrial cancer at 45.

| Person | Premature ASCVD | Colorectal | FHS-7 | Amsterdam II |
| --- | --- | --- | --- | --- |
| Rosa | Signal: her father Mateo at 52 | Signal: colonoscopy from 37 | Signal: two relatives with bowel cancer | Signal: Elena is the first-degree link to Tomás and Irene |
| Ana | No signal: Mateo is her grandfather and the criterion counts first-degree relatives | Signal: her father Tomás at 47, from 37 | Signal | Signal |
| Luis | No signal: no biological route reaches any recorded history | No signal | No signal | No signal |

The automated suite changes one layer at a time and checks that the answer changes:

- **Layer 1:** an adoptive parent link removes Ana's signals.
- **Layer 2:** an age at onset of 54 or 55 moves across the threshold.
- **Layer 3:** a missing ontology link stops heart disease counting as ASCVD.
- **Layer 4:** a different threshold on the rule node.

[Signal tests](../tests/signals.test.js)

## Inspect the rules

```sh
relate query --read-only --database stores/family-demo.rl "MATCH (r:Rule)-[:CITES]->(g:Guideline) RETURN r.id, r.tier, r.review, collect(g.title) AS sources"
relate query --read-only --database stores/family-demo.rl --param subject=ana "$(cat stores/family-signals.cypher)"
```
