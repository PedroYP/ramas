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
| `ascvd-premature-fdr` | A parent, full sibling or child had atherosclerotic cardiovascular disease (heart disease or stroke through `IS_A`) before age 55 for a man or 65 for a woman. The guideline lists it as a risk-enhancing factor for a clinician–patient discussion | `degree 1`, `maleOnsetBefore 55`, `femaleOnsetBefore 65` | Event type beyond the recorded condition | [2019 ACC/AHA primary prevention guideline](https://pubmed.ncbi.nlm.nih.gov/30879355/) |
| `crc-fdr` | Colorectal cancer in one first-degree relative before 60, or in two at any age: colonoscopy every 5 years from 40 or 10 years before the youngest diagnosis, whichever is earlier. One first-degree relative at 60 or older: average-risk options from 40 | `youngOnsetBefore 60`, `minRelativesAnyAge 2`, `startAge 40`, `yearsBeforeYoungest 10`, `intervalYears 5` | Advanced adenomas | [US Multi-Society Task Force 2017 (Rex et al.)](https://pubmed.ncbi.nlm.nih.gov/28600072/) |
| `hboc-fhs7` | The seven FHS-7 questions. One positive answer suggests referral (87.6% sensitivity and 56.4% specificity in the validation study). USPSTF 2019 lists FHS-7 among validated familial risk tools | `positiveAnswers 1`, `youngOnsetBefore 50` | Bilateral breast cancer; validated in women | [Ashton-Prolla et al., BMC Cancer 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC2739222/) · USPSTF 2019 |

USPSTF 2019 also refers women with "an ancestry associated with BRCA1/2 gene mutations", such as Ashkenazi Jewish founder variants. Ramas reports this as a separate cited point alongside the FHS-7 answers, never as an extra FHS-7 question.
| `lynch-amsterdam-ii` | At least three relatives with colorectal, endometrial, small intestine or upper tract urothelial cancer. One is a first-degree relative of the other two. At least two successive generations, and at least one diagnosis before 50 | `minAffected 3`, `youngOnsetBefore 50`; the counted cancers are `COUNTS` relationships | Pathology confirmation; exclusion of familial adenomatous polyposis | [Vasen et al., Gastroenterology 1999](https://pubmed.ncbi.nlm.nih.gov/10348829/) |
| `t2d-fdr` | ADA suggests testing adults with overweight or obesity (BMI ≥25, or ≥23 with Asian ancestry) and at least one risk factor, and everyone from 35. Ramas reads three kinds of risk factor: a first-degree relative with type 2 diabetes, a higher-risk race, ethnicity or ancestry, and **the person's own recorded high blood pressure, cardiovascular disease (through `IS_A`) or polycystic ovary syndrome**, which the ontology links to type 2 diabetes with `RISK_FACTOR_FOR`. With any risk factor: **signal** from 35 or at the BMI threshold; **incomplete** when age and BMI are unknown or the person is under 18 (ADA uses separate pediatric criteria); otherwise no signal | `bmiAtLeast 25`, `bmiAtLeastAsianAncestry 23`, `everyoneFromAge 35`, `usesOwnRiskFactors true` | HDL and triglyceride values, physical inactivity, prediabetes and gestational diabetes (separate ADA testing criteria) | [ADA Standards of Care 2026, Section 2, Table 2.3](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690183/) |

## Layer 5: care advice

Thirty-five cards of general lifestyle and health advice, each taken from an official source and checked against it on December 10, 2026, with a quotation of up to 25 words kept in the data (`src/family/care-catalog.js`). They are general advice for the living, never a personal prescription, and every card ends with a conversation with a clinician. No card names a medicine or a dose.

In the graph, `(:Advice)-[:FROM]->(:Guideline)` cites the source, `(:Advice)-[:HELPS_WITH {when}]->(:Condition)` says whether it helps after a diagnosis, for a risk, or both, and `(:Advice)-[:FOLLOWS]->(:Rule)` ties a reminder to the signal that calls for it (a colonoscopy reminder follows the colorectal rule). Five Cypher statements in `src/family/queries.js` collect, for one person, every path that reaches a card, and `src/family/care.js` ranks them like a content recommender whose reasons can be shown:

| Path from the person | Weight | Label on the card |
| --- | ---: | --- |
| Their own recorded diagnosis, widened through `IS_A` | 3 | For your diagnosis |
| A signal from their family history (or the index person’s confirmed condition, for relatives in its cascade) | 2 | From your family history |
| A condition of their own that guidelines list as a risk factor (`RISK_FACTOR_FOR`), or a signal reached through their own age or risk factors | 1.5 | Because of a risk factor |
| A parent, full sibling or child with the condition (stroke and heart attack warning signs) | 1 | For your family |
| General advice for everyone | 0.5 | For everyone |

Each kind of path counts once at full weight; more paths of the same kind add 0.25. Each card keeps the age, sex and diagnosis limits its source states: routine mammograms from 40 to 74 for people assigned female at birth, balance practice from 65, adult limits from 18, and no screening card for a condition already diagnosed. An unknown age keeps only cards meant for any adult. People recorded as deceased receive none. The demo store holds every person’s ranked cards (`RECOMMENDED {score, basis, why}`) for agents.

| Source | Publisher | Cards |
| --- | --- | ---: |
| [Physical Activity Guidelines for Americans, 2nd edition](https://odphp.health.gov/sites/default/files/2019-10/PAG_ExecutiveSummary.pdf) | U.S. Department of Health and Human Services | 3 |
| [Top 10 Things to Know About the Second Edition of the Physical Activit](https://odphp.health.gov/our-work/nutrition-physical-activity/physical-activity-guidelines/current-guidelines/top-10-things-know) | U.S. Department of Health and Human Services | 1 |
| [Dietary Guidelines for Americans, 2020–2025, 9th edition](https://www.dietaryguidelines.gov/sites/default/files/2021-03/Dietary_Guidelines_for_Americans-2020-2025.pdf) | U.S. Department of Agriculture and U.S. Department of Health and Human Services | 2 |
| [Dietary Guidelines for Americans, 2020–2025](https://www.dietaryguidelines.gov/sites/default/files/2021-03/DGA_2020-2025_ExecutiveSummary_English.pdf) | U.S. Department of Agriculture and U.S. Department of Health and Human Services | 3 |
| [DASH Eating Plan](https://www.nhlbi.nih.gov/health/dash-eating-plan) | National Heart, Lung, and Blood Institute | 1 |
| [Following DASH](https://www.nhlbi.nih.gov/health/dash/following-dash) | National Heart, Lung, and Blood Institute | 1 |
| [American Cancer Society guideline for diet and physical activity for c](https://acsjournals.onlinelibrary.wiley.com/doi/10.3322/caac.21591) | American Cancer Society | 3 |
| [How to Quit Smoking](https://www.cdc.gov/tobacco/about/how-to-quit.html) | Centers for Disease Control and Prevention | 1 |
| [Preventing Exposure to Secondhand Smoke in the Home](https://www.cdc.gov/tobacco/secondhand-smoke/home.html) | Centers for Disease Control and Prevention | 1 |
| [Hypertension in Adults: Screening](https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/hypertension-in-adults-screening/) | U.S. Preventive Services Task Force | 2 |
| [Home Blood Pressure Monitoring](https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings/monitoring-your-blood-pressure-at-home) | American Heart Association | 3 |
| [ADA 2026 Standards of Care](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690183/) | American Diabetes Association | 2 |
| [6. Glycemic Goals, Hypoglycemia, and Hyperglycemic Crises: Standards o](https://pmc.ncbi.nlm.nih.gov/articles/PMC12690178/) | American Diabetes Association | 1 |
| [Blood Cholesterol](https://www.nhlbi.nih.gov/health/blood-cholesterol/diagnosis) | National Heart, Lung, and Blood Institute | 2 |
| [About Familial Hypercholesterolemia](https://www.cdc.gov/heart-disease-family-history/about/about-familial-hypercholesterolemia.html) | Centers for Disease Control and Prevention | 1 |
| [USMSTF 2017 colorectal screening](https://pubmed.ncbi.nlm.nih.gov/28600072/) | US Multi-Society Task Force on Colorectal Cancer | 1 |
| [Breast Cancer: Screening](https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/breast-cancer-screening) | U.S. Preventive Services Task Force | 1 |
| [Genetic Counseling for Hereditary Breast and Ovarian Cancer](https://www.cdc.gov/breast-ovarian-cancer-hereditary/genetic-counseling/index.html) | Centers for Disease Control and Prevention | 1 |
| [Genetic Counseling for Lynch Syndrome](https://www.cdc.gov/colorectal-cancer-hereditary/genetic-counseling/index.html) | Centers for Disease Control and Prevention | 1 |
| [Genetic Testing for Inherited Cancer Risk](https://www.cancer.gov/about-cancer/causes-prevention/genetics/genetic-testing-fact-sheet) | National Cancer Institute | 1 |
| [CDC: sharing a family health condition](https://www.cdc.gov/cascade-testing/about/index.html) | CDC | 1 |
| [Let’s Talk About B.E. F.A.S.T.](https://www.stroke.org/en/help-and-support/resource-library/lets-talk-about-stroke/be-fast) | American Stroke Association, a division of the American Heart Association | 1 |
| [About Heart Attack Symptoms, Risk, and Recovery](https://www.cdc.gov/heart-disease/about/heart-attack.html) | Centers for Disease Control and Prevention | 1 |

Rejected during the review: a safe weekly amount of processed meat or alcohol (the American Cancer Society sets none), turning one high office reading into a diagnosis (USPSTF asks for confirmation outside the office), twice-yearly A1C for relatives (that interval is for confirmed diabetes), a five-yearly colonoscopy for any relative with colorectal cancer (the interval depends on degree, number and age), routine mammograms for high-risk syndromes, and a universal LDL target.

## Optional person details

Every person can carry details that some guidelines use. All are optional and stay on the device; an unknown value yields **incomplete**, never a guess.

| Detail | Used by | Why |
| --- | --- | --- |
| Year of birth, or age at death | `t2d-fdr` (testing from 35; separate pediatric criteria under 18) | ADA 2026 |
| Height and weight, giving the body-mass index | `t2d-fdr` (BMI ≥25, or ≥23 with Asian ancestry) | ADA 2026 |
| Ancestry or ethnicity, self-identified | `t2d-fdr` (African American, Latino, Native American, Asian American); `hboc-fhs7` (Ashkenazi Jewish founder variants) | ADA 2026; USPSTF 2019 |
| Sex | `ascvd-premature-fdr` (55 for men, 65 for women) and relationship labels | ACC/AHA 2019 |

Ancestry is a closed, optional list with "Another ancestry". It is never inferred, and the form explains that these social categories are imperfect proxies for genetic ancestry. The rules that do not cite ancestry (ASCVD, colorectal, Amsterdam II) ignore it, and so does the interface: every portrait in the graph shares one emoji-yellow skin tone.

First-degree means a biological parent, a child or a full sibling with both biological parents recorded and shared. For FHS-7 questions about "relatives", Ramas counts every person reached through biological parentage to a common ancestor within three generations. Adoptive and partner relationships never carry a family history signal.

## Ontology sources

| Relationship | Source |
| --- | --- |
| Heart disease, stroke `IS_A` atherosclerotic cardiovascular disease | 2019 ACC/AHA guideline |
| FH `PREDISPOSES_TO` heart disease, high cholesterol | NICE CG71 |
| HBOC `PREDISPOSES_TO` breast, ovarian, prostate and pancreatic cancer | [GeneReviews, BRCA1/2-associated HBOC](https://www.ncbi.nlm.nih.gov/books/NBK1247/) |
| Lynch syndrome `PREDISPOSES_TO` colorectal, endometrial, ovarian, stomach, small intestine, upper tract urothelial, pancreatic and prostate cancer | [GeneReviews, Lynch syndrome](https://www.ncbi.nlm.nih.gov/books/NBK1211/) |
| High cholesterol, type 2 diabetes, high blood pressure `RISK_FACTOR_FOR` atherosclerotic cardiovascular disease | 2019 ACC/AHA guideline (major ASCVD risk factors) |
| High blood pressure, atherosclerotic cardiovascular disease, polycystic ovary syndrome `RISK_FACTOR_FOR` type 2 diabetes | ADA Standards of Care 2026, Section 2, Table 2.3 |

`PREDISPOSES_TO` is an inherited cause (a syndrome); `RISK_FACTOR_FOR` is weaker: a condition the guideline lists as raising the chance of another. Only rules whose node sets `usesOwnRiskFactors` read a person's own risk factors (`stores/family-risk-factors.cypher`). Obesity is not a recordable condition: the body-mass index from height and weight already measures it, so recording both could contradict each other.

Condition identifiers come from the [Mondo Disease Ontology](https://mondo.monarchinitiative.org/) (CC BY 4.0), retrieved through the EBI Ontology Lookup Service. High cholesterol has no Mondo class and keeps an internal identifier.

## Rosa's example

The example has twelve fictional people. Rosa's side keeps the eight kinship paths of the original case; Luis's side and an adopted daughter were added without changing them:

- **Rosa's side:** Mateo, heart disease at 52; Elena, colorectal cancer at 58; Tomás, colorectal cancer at 47; Irene, endometrial cancer at 45.
- **Luis's side:** his mother Gloria, breast cancer at 44 (self-identified Ashkenazi Jewish ancestry); his father Ramón, heart disease at 50 and type 2 diabetes at 58; his sister Lucía, ovarian cancer at 51.
- **Children:** Ana (Tomás's daughter), Mía (Rosa and Luis's daughter) and Sofía, adopted by Rosa and Luis.

| Person | Premature ASCVD | Colorectal | FHS-7 | Amsterdam II | Type 2 diabetes |
| --- | --- | --- | --- | --- | --- |
| Rosa | Signal: her father Mateo at 52 | Signal: colonoscopy from 37 | Signal | Signal: Elena is the first-degree link to Tomás and Irene | Signal: testing from 35 |
| Ana | No signal: Mateo is her grandfather | Signal: her father Tomás at 47, from 37 | Signal | Signal | No signal: BMI below 25 |
| Mía | No signal: Ramón and Mateo are grandparents | No signal | Signal: both sides, Gloria, Lucía, Elena and Tomás | Signal | Incomplete: height and weight |
| Luis | Signal: his father Ramón at 50 | No signal | Signal: Gloria and Lucía | No signal | Signal: his father Ramón |
| Sofía | No signal | No signal | No signal | No signal | Incomplete: under 18 |

Sofía's only recorded parents are adoptive, so no inherited history reaches her. Ramas says so and suggests adding her biological relatives as separate people if they are known.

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
