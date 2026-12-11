# Familial hypercholesterolemia outreach review

The rule `fh-contact-v1` lists people the fictional index person may choose to contact with an educational message. “Confirmed” records the status entered for the fictional case. Clinical confirmation, individual risk assessment and testing decisions require a healthcare professional.

CDC describes family communication as an early step in cascade testing and suggests discussing testing priorities with a healthcare professional or genetic counselor. NICE recommends specialist referral and DNA cascade testing for families with a genetic diagnosis of FH. Its clinical testing recommendation extends to biological relatives in degrees one and two and, where possible, degree three. Ramas uses a narrower set of named relationships for **optional communication**. [CDC cascade testing guidance](https://www.cdc.gov/cascade-testing/about/index.html) · [NICE CG71, recommendations 1.2.1–1.2.3](https://www.nice.org.uk/guidance/cg71/chapter/recommendations#identifying-people-with-fh-using-cascade-testing)

## Decision rules

| Input | Expected behavior |
| --- | --- |
| Unknown FH history for the index person | Show relationships and withhold educational outreach candidates. |
| First-degree biological relationship | Include a parent, child or documented full sibling in the permitted branches. |
| Second-degree biological relationship | Include a grandparent, grandchild, documented half-sibling, full sibling of a parent, or child of a full sibling in the permitted branches. |
| Incomplete sibling parentage | If both biological parent sets are needed to distinguish full from half and either is incomplete, report uncertainty unless another documented path qualifies. |
| Social or more distant connection | Keep adoptive and partner relationships visible on the tree. Only a qualifying biological route can establish eligibility. Shared descendants, cousins and multiple distant routes alone do not qualify. |
| Permission | Limit outreach to the chosen branches. For a candidate with multiple permitted routes, present one recipient. The owner selects the wording and authorizes each recipient. Loss of the final qualifying route, loss of confirmed index status, or explicit revocation withdraws the local notice. |

The consultation brief is a separate patient choice. It includes the selected entries, their sources, relevant relationships and known or missing age at onset. A relative’s name is optional. CDC recommends gathering family history and sharing it with a clinician, including incomplete histories. [CDC family health history guidance](https://www.cdc.gov/family-health-history/about/index.html)

## Six reproducible vignettes

For runs 1–5, use **Explore Rosa’s example** in a fresh browser profile per run or restore the example with **Reset case**. Use fictional details throughout.

| Run | Actions | Expected observation |
| --- | --- | --- |
| 1. First degree | Select Tomás and then Luis. Under **Cascade screening**, open **Choose recipients**. | Tomás is Rosa’s full brother and is eligible. Luis is her partner and Mía’s other parent. Luis has no qualifying biological route to Rosa. |
| 2. Two paths, one recipient | Select Ana. Switch between **Via Elena** and **Via Mateo**. Inspect the recipient list before authorizing anyone. | The niece qualifies in degree two by both paths. There is one entry for Ana. |
| 3. Unknown parentage | Select Irene and inspect her relationship explanation. | Irene shares the recorded parent Elena with Rosa. The other biological parent has not been recorded for Irene. The interface explains why the relationship is uncertain and withholds a contact suggestion. |
| 4. A corrected edge | Authorize Ana’s family letter and open **Preview**. Change Ana’s parent link to **Adoptive**, open **Choose recipients** and preview her withdrawn letter, then restore **Biological**. | Ana remains visible on the tree. The letter is withdrawn when the qualifying route disappears. Restoring biological parentage restores eligibility and requires new authorization. |
| 5. A branch restriction | Authorize Ana and Mía. Open **Limit the letter to some branches**. Deselect the all-branches option, select only the branch through Mateo and save. Preview the two letters. | Ana retains a permitted route through Mateo and keeps her letter. Mía’s branch is outside the selection and her letter is withdrawn. |
| 6. Unknown index history | From Home create a personal tree in a fresh profile. Add a biological parent. Inspect the recipient list. In **Edit history**, record confirmed FH for the fictional index person, then inspect the list again. | The parent appears on the tree both times. Only the second state offers a contact suggestion. The owner must still authorize the notice. |

The automated family suite exercises these decisions, including half-sibling, half-uncle and cousin control cases. Run `node --test tests/family.test.js` from the project root. [Family rule tests](../tests/family.test.js) · [Kinship implementation](../src/family/policy.js)

## Three-person comprehension session

Recruit three people who have not seen the walkthrough. Give each participant the fictional example in a fresh profile. Before revealing expected observations, ask the participant to complete runs 2, 3 and 4. Ask them to prepare a brief for Ana with Rosa’s FH history selected and relatives’ names hidden. Use a participant code. Record only task observations and remarks about the fictional example.

1. What makes Ana eligible, and who decides whether she receives anything?
2. What is unknown about Irene, and what conclusion can you draw from that?
3. After changing the parent link and restoring it, what does Ana’s preview show? What action would restore access?
4. Reading Ana’s brief, whose history is reported? What would you want to clarify at the visit? What does the brief tell you about whether Ana herself has FH?
5. Open the community fever report for week 46 at `/#territory` (a secondary demo, outside the main menu). What draws your attention to Central Market? Try removing its connection to Lookout. What changed, which numbers stayed the same, and what would you investigate next?

Record each answer as **independent**, **after prompting**, or **incorrect or unclear**, alongside the participant’s words. Expected understanding includes two paths to one relative, explicit authorization, uncertainty about incomplete parentage, renewed authorization after withdrawal, and a relative’s history that leaves Ana’s own status undetermined. Report counts out of three with examples of misunderstandings. This small exercise informs wording and interaction design. A separate qualified reviewer can record concerns about clinical interpretation and the source mapping above.

For the map task, look for an explanation that Riverside and Lookout use the same place, their individual counts remain 20 and 17, and the shared location warrants investigation. Record any inference that the market caused the fever reports.

| Participant | Two paths and authorization | Incomplete history | Withdrawal and renewal | Meaning of clinical brief | Meaning of map change | Participant’s words and observed friction |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | | | | | | |
| P2 | | | | | | |
| P3 | | | | | | |

The comprehension sessions and independent clinical review are pending.
