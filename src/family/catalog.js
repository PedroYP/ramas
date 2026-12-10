import { ADVICE, CARE_SOURCES } from './care-catalog.js';
// The clinical layers of the family graph: a condition catalog, a small disease
// ontology, the guidelines that ground each relationship and the rules that read
// them. Everything here becomes nodes and relationships in Relate, so the rules
// are data a judge can inspect with Cypher rather than constants hidden in code.
//
// Each rule transcribes a published criterion. None has been clinically reviewed
// for Ramas, and every rule node says so. Outputs suggest a conversation with a
// clinician; they never estimate a person's risk. See docs/clinical-rules.md.

export const REVIEW_STATUS = 'not-clinically-reviewed';

// recordable: the condition can be entered as family history. Groups exist only
// so that rules can count several conditions through IS_A.
export const CONDITION_CATALOG = [
  {id:'fh', plainUrl:'https://medlineplus.gov/genetics/condition/familial-hypercholesterolemia/', icon:'droplet', color:'#ffb347', label:'Familial hypercholesterolemia', kind:'syndrome', mondo:'MONDO:0005439',
    aliases:['FH', 'inherited high cholesterol']},
  {id:'hboc', plainUrl:'https://www.cancer.gov/about-cancer/causes-prevention/genetics/brca-fact-sheet', icon:'helix', color:'#ff6fae', label:'Hereditary breast and ovarian cancer syndrome', kind:'syndrome', mondo:'MONDO:0003582',
    aliases:['HBOC', 'BRCA1', 'BRCA2']},
  {id:'lynch', plainUrl:'https://medlineplus.gov/genetics/condition/lynch-syndrome/', icon:'helix', color:'#4f7bff', label:'Lynch syndrome', kind:'syndrome', mondo:'MONDO:0005835',
    aliases:['HNPCC', 'hereditary nonpolyposis colorectal cancer']},
  {id:'high-cholesterol', plainUrl:'https://medlineplus.gov/cholesterol.html', icon:'droplet', color:'#ffc447', label:'High cholesterol', kind:'disease', mondo:null,
    aliases:['hyperlipidemia', 'elevated cholesterol', 'hypercholesterolemia']},
  {id:'type2-diabetes', plainUrl:'https://medlineplus.gov/diabetestype2.html', icon:'circle', color:'#4da3ff', label:'Type 2 diabetes', kind:'disease', mondo:'MONDO:0005148',
    aliases:['T2D', 'diabetes mellitus']},
  {id:'heart-disease', plainUrl:'https://medlineplus.gov/coronaryarterydisease.html', icon:'heart', color:'#ff4d6d', label:'Heart disease', kind:'disease', mondo:'MONDO:0005010',
    aliases:['cardiac disease', 'heart attack', 'coronary artery disease', 'myocardial infarction']},
  {id:'stroke', plainUrl:'https://medlineplus.gov/stroke.html', icon:'brain', color:'#c77dff', label:'Stroke', kind:'disease', mondo:'MONDO:0005098',
    aliases:['cerebrovascular accident', 'CVA']},
  {id:'breast-cancer', plainUrl:'https://medlineplus.gov/breastcancer.html', icon:'ribbon', color:'#ff6fae', label:'Breast cancer', kind:'disease', mondo:'MONDO:0007254',
    aliases:['breast carcinoma']},
  {id:'ovarian-cancer', plainUrl:'https://medlineplus.gov/ovariancancer.html', icon:'ribbon', color:'#2ec4b6', label:'Ovarian cancer', kind:'disease', mondo:'MONDO:0008170',
    aliases:['ovarian carcinoma', 'fallopian tube cancer', 'primary peritoneal cancer']},
  {id:'colorectal-cancer', plainUrl:'https://medlineplus.gov/colorectalcancer.html', icon:'ribbon', color:'#3f6fd8', label:'Colorectal cancer', kind:'disease', mondo:'MONDO:0024331',
    aliases:['colon cancer', 'rectal cancer', 'bowel cancer', 'CRC']},
  {id:'endometrial-cancer', plainUrl:'https://medlineplus.gov/uterinecancer.html', icon:'ribbon', color:'#ffb38a', label:'Endometrial cancer', kind:'disease', mondo:'MONDO:0011962',
    aliases:['uterine cancer', 'cancer of the endometrium']},
  {id:'small-bowel-cancer', plainUrl:'https://www.cancer.gov/types/small-intestine', icon:'ribbon', color:'#8fd3ff', label:'Small intestine cancer', kind:'disease', mondo:'MONDO:0000956',
    aliases:['small bowel cancer']},
  {id:'urothelial-cancer', plainUrl:'https://www.cancer.gov/types/kidney/patient/transitional-cell-treatment-pdq', icon:'ribbon', color:'#ffd166', label:'Ureter or renal pelvis cancer', kind:'disease', mondo:'MONDO:0020654',
    aliases:['upper tract urothelial carcinoma']},
  {id:'stomach-cancer', plainUrl:'https://medlineplus.gov/stomachcancer.html', icon:'ribbon', color:'#9aa8ff', label:'Stomach cancer', kind:'disease', mondo:'MONDO:0001056',
    aliases:['gastric cancer']},
  {id:'pancreatic-cancer', plainUrl:'https://medlineplus.gov/pancreaticcancer.html', icon:'ribbon', color:'#9b5de5', label:'Pancreatic cancer', kind:'disease', mondo:'MONDO:0009831',
    aliases:['malignant pancreatic neoplasm']},
  {id:'prostate-cancer', plainUrl:'https://medlineplus.gov/prostatecancer.html', icon:'ribbon', color:'#7fc8f8', label:'Prostate cancer', kind:'disease', mondo:'MONDO:0008315',
    aliases:['prostate carcinoma']},
  {id:'hypertension', plainUrl:'https://medlineplus.gov/highbloodpressure.html', icon:'gauge', color:'#ff8a5c', label:'High blood pressure', kind:'disease', mondo:'MONDO:0005044',
    aliases:['hypertension', 'HBP', 'raised blood pressure', 'hypertensive disorder']},
  {id:'pcos', plainUrl:'https://medlineplus.gov/polycysticovarysyndrome.html', icon:'flower', color:'#f28ab2', label:'Polycystic ovary syndrome', kind:'disease', mondo:'MONDO:0008487',
    aliases:['PCOS', 'polycystic ovaries']},
  {id:'ascvd', plainUrl:'https://medlineplus.gov/atherosclerosis.html', icon:'heart', color:'#ff4d6d', label:'Atherosclerotic cardiovascular disease', kind:'group', mondo:'MONDO:1060134',
    aliases:['ASCVD'], recordable:false},
].map(item => ({recordable:true, ...item}));

// Self-identified ancestry or ethnicity. Optional, never inferred, and used only where a
// cited guideline uses it: ADA 2026 lists high-risk race, ethnicity and ancestry as a
// diabetes testing risk factor and lowers the BMI threshold to 23 for Asian ancestry;
// USPSTF 2019 refers women with an ancestry associated with BRCA1/2 founder variants.
// These categories are social and imperfect proxies for genetic ancestry.
export const ANCESTRY = [
  {id:'african', label:'African or African American', adaHighRisk:true},
  {id:'latino', label:'Hispanic or Latino', adaHighRisk:true},
  {id:'native-american', label:'Native American or Indigenous peoples of the Americas', adaHighRisk:true},
  {id:'asian', label:'Asian or Asian American', adaHighRisk:true, asianBmi:true},
  {id:'ashkenazi', label:'Ashkenazi Jewish', brcaFounder:true},
  {id:'european', label:'European'},
  {id:'middle-eastern', label:'Middle Eastern or North African'},
  {id:'pacific-islander', label:'Native Hawaiian or Pacific Islander'},
  {id:'other', label:'Another ancestry'},
];

export const RECORDABLE_CONDITIONS = CONDITION_CATALOG.filter(item => item.recordable);

export const GUIDELINES = [
  {id:'fh-contact-v1', short:'CDC: sharing a family health condition', title:'Sharing a family health condition · CDC', publisher:'CDC', year:null,
    url:'https://www.cdc.gov/cascade-testing/about/index.html'},
  {id:'cdc-tier1', short:'CDC Tier 1 list', title:'Tier 1 genomic applications: HBOC, Lynch syndrome and familial hypercholesterolemia · CDC',
    publisher:'CDC Office of Public Health Genomics', year:null,
    url:'https://archive.cdc.gov/www_cdc_gov/genomics/implementation/toolkit/tier1.htm'},
  {id:'nice-cg71', short:'NICE guideline CG71', title:'Familial hypercholesterolaemia: identification and management (CG71) · NICE',
    publisher:'NICE', year:2008, url:'https://www.nice.org.uk/guidance/cg71'},
  {id:'acc-aha-2019', short:'ACC/AHA 2019 heart guideline', title:'2019 ACC/AHA Guideline on the Primary Prevention of Cardiovascular Disease (Arnett et al., Circulation 2019)',
    publisher:'ACC/AHA', year:2019,
    url:'https://pubmed.ncbi.nlm.nih.gov/30879355/'},
  {id:'usmstf-2017', short:'USMSTF 2017 colorectal screening', title:'Colorectal cancer screening: US Multi-Society Task Force recommendations (Rex et al., 2017)',
    publisher:'US Multi-Society Task Force on Colorectal Cancer', year:2017,
    url:'https://pubmed.ncbi.nlm.nih.gov/28600072/'},
  {id:'uspstf-brca-2019', short:'USPSTF 2019 BRCA guidance', title:'BRCA-related cancer: risk assessment, genetic counseling and genetic testing · USPSTF',
    publisher:'USPSTF', year:2019,
    url:'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation/brca-related-cancer-risk-assessment-genetic-counseling-and-genetic-testing'},
  {id:'fhs7-2009', short:'FHS-7 validation study (2009)', title:'FHS-7 family history screening questionnaire (Ashton-Prolla et al., BMC Cancer 2009)',
    publisher:'BMC Cancer', year:2009, url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC2739222/'},
  {id:'amsterdam-ii-1999', short:'Amsterdam II criteria (1999)', title:'Amsterdam II criteria for Lynch syndrome (Vasen et al., Gastroenterology 1999)',
    publisher:'Gastroenterology', year:1999, url:'https://pubmed.ncbi.nlm.nih.gov/10348829/'},
  {id:'ada-2026-s2', short:'ADA 2026 Standards of Care', title:'Diagnosis and Classification of Diabetes: Standards of Care in Diabetes—2026, Section 2 · ADA',
    publisher:'American Diabetes Association', year:2026, url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC12690183/'},
  {id:'genereviews-hboc', short:'GeneReviews: HBOC', title:'BRCA1- and BRCA2-Associated Hereditary Breast and Ovarian Cancer · GeneReviews',
    publisher:'GeneReviews', year:null, url:'https://www.ncbi.nlm.nih.gov/books/NBK1247/'},
  {id:'genereviews-lynch', short:'GeneReviews: Lynch syndrome', title:'Lynch Syndrome · GeneReviews', publisher:'GeneReviews', year:null,
    url:'https://www.ncbi.nlm.nih.gov/books/NBK1211/'},
];

// A syndrome PREDISPOSES_TO the conditions its source lists (an inherited cause).
// IS_A groups the events a rule counts together. RISK_FACTOR_FOR is weaker: a
// condition the guideline lists as raising the chance of another, not causing it.
// Each relationship names the guideline it rests on.
export const ONTOLOGY = [
  {from:'heart-disease', type:'IS_A', to:'ascvd', source:'acc-aha-2019'},
  {from:'stroke', type:'IS_A', to:'ascvd', source:'acc-aha-2019'},
  {from:'fh', type:'PREDISPOSES_TO', to:'heart-disease', source:'nice-cg71'},
  {from:'fh', type:'PREDISPOSES_TO', to:'high-cholesterol', source:'nice-cg71'},
  ...['breast-cancer', 'ovarian-cancer', 'prostate-cancer', 'pancreatic-cancer']
    .map(to => ({from:'hboc', type:'PREDISPOSES_TO', to, source:'genereviews-hboc'})),
  ...['colorectal-cancer', 'endometrial-cancer', 'ovarian-cancer', 'stomach-cancer', 'small-bowel-cancer',
    'urothelial-cancer', 'pancreatic-cancer', 'prostate-cancer']
    .map(to => ({from:'lynch', type:'PREDISPOSES_TO', to, source:'genereviews-lynch'})),
  // ACC/AHA 2019: high LDL cholesterol, diabetes and high blood pressure are major ASCVD risk factors.
  ...['high-cholesterol', 'type2-diabetes', 'hypertension']
    .map(from => ({from, type:'RISK_FACTOR_FOR', to:'ascvd', source:'acc-aha-2019'})),
  // ADA 2026, Section 2 (Table 2.3): risk factors that, with overweight, call for a diabetes test.
  ...['hypertension', 'ascvd', 'pcos']
    .map(from => ({from, type:'RISK_FACTOR_FOR', to:'type2-diabetes', source:'ada-2026-s2'})),
];

// Tier 1 rules start an index person's cascade: optional, consent-based notices to
// named biological relatives. Tier 2 rules read a person's recorded family
// history and only ever address that person.
export const RULES = [
  {id:'cascade-fh', tier:'cascade', label:'Telling relatives about familial hypercholesterolemia', triggeredBy:'fh',
    technical:'Cascade testing of first- and second-degree biological relatives (CDC Tier 1; NICE CG71)',
    cites:['fh-contact-v1', 'nice-cg71', 'cdc-tier1'], params:{maxDegree:2},
    notice:'A family member has shared a history of familial hypercholesterolemia. You can ask a healthcare professional what this family history means for you.'},
  {id:'cascade-hboc', tier:'cascade', label:'Telling relatives about hereditary breast and ovarian cancer', triggeredBy:'hboc',
    technical:'Cascade testing for BRCA-related HBOC (CDC Tier 1; USPSTF 2019)',
    cites:['fh-contact-v1', 'cdc-tier1', 'uspstf-brca-2019'], params:{maxDegree:2},
    notice:'A family member has shared a history of hereditary breast and ovarian cancer syndrome. You can ask a healthcare professional or a genetic counselor what this family history means for you.'},
  {id:'cascade-lynch', tier:'cascade', label:'Telling relatives about Lynch syndrome', triggeredBy:'lynch',
    technical:'Cascade testing for Lynch syndrome (CDC Tier 1; GeneReviews)',
    cites:['fh-contact-v1', 'cdc-tier1', 'genereviews-lynch'], params:{maxDegree:2},
    notice:'A family member has shared a history of Lynch syndrome. You can ask a healthcare professional or a genetic counselor what this family history means for you.'},
  {id:'ascvd-premature-fdr', tier:'signal', label:'Early heart disease or stroke in a parent, brother, sister or child',
    technical:'Premature ASCVD in a first-degree relative (men <55, women <65): a risk-enhancing factor in the 2019 ACC/AHA primary prevention guideline',
    counts:['ascvd'], cites:['acc-aha-2019'],
    params:{degree:1, maleOnsetBefore:55, femaleOnsetBefore:65},
    action:'Ask a clinician whether this family history should be part of your heart check-up.'},
  {id:'crc-fdr', tier:'signal', label:'Colorectal cancer in a parent, brother, sister or child',
    technical:'Colorectal cancer in first-degree relatives: colonoscopy every 5 years from 40, or 10 years before the youngest diagnosis (USMSTF 2017)',
    counts:['colorectal-cancer'], cites:['usmstf-2017'],
    params:{degree:1, youngOnsetBefore:60, minRelativesAnyAge:2, startAge:40, yearsBeforeYoungest:10, intervalYears:5},
    action:'Ask a clinician when you should start bowel (colorectal) cancer screening.'},
  {id:'hboc-fhs7', tier:'signal', label:'Family history check for hereditary breast and ovarian cancer',
    technical:'FHS-7 family history screening questionnaire (Ashton-Prolla 2009; one positive answer → referral), plus USPSTF 2019 referral for ancestry with BRCA1/2 founder variants',
    counts:['breast-cancer', 'ovarian-cancer', 'colorectal-cancer'], cites:['fhs7-2009', 'uspstf-brca-2019'],
    params:{positiveAnswers:1, youngOnsetBefore:50, validatedIn:'women'},
    action:'Ask a clinician whether you should see a genetic counselor, a specialist in inherited conditions.'},
  {id:'lynch-amsterdam-ii', tier:'signal', label:'Family pattern of Lynch syndrome cancers (Amsterdam II)',
    technical:'Amsterdam II criteria (Vasen 1999): ≥3 relatives with HNPCC-associated cancer, one a first-degree relative of the other two, ≥2 successive generations, ≥1 diagnosed <50; pathology confirmation and FAP exclusion required',
    counts:['colorectal-cancer', 'endometrial-cancer', 'small-bowel-cancer', 'urothelial-cancer'],
    cites:['amsterdam-ii-1999', 'genereviews-lynch'], params:{minAffected:3, youngOnsetBefore:50},
    action:'Ask a clinician about seeing a genetic counselor for Lynch syndrome. Doctors confirm this pattern with the pathology report of each tumor and by ruling out a different polyp condition (FAP).'},
  {id:'t2d-fdr', tier:'signal', label:'Diabetes test: family history and other risk factors',
    technical:'ADA Standards of Care 2026, Section 2: test adults with BMI ≥25 (≥23 Asian ancestry) and ≥1 risk factor, and everyone from 35',
    counts:['type2-diabetes'], cites:['ada-2026-s2'],
    params:{degree:1, bmiAtLeast:25, bmiAtLeastAsianAncestry:23, everyoneFromAge:35, usesOwnRiskFactors:true},
    action:'Ask a clinician about a diabetes blood test. The American Diabetes Association suggests one for adults with overweight and a risk factor, and for everyone from age 35.'},
].map(rule => ({version:1, review:REVIEW_STATUS, counts:[], ...rule}));

export function conditionLabel(id) {
  return CONDITION_CATALOG.find(item => item.id === id)?.label ?? 'Unspecified condition';
}

// Cypher literals, so the same catalog statements run unchanged in WASM, in the
// native CLI (which has no list parameters) and inside a migration.
export function cypherLiteral(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Catalog numbers must be finite.');
    return String(value);
  }
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'string') return "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  if (Array.isArray(value)) return '[' + value.map(cypherLiteral).join(', ') + ']';
  if (typeof value === 'object') {
    return '{' + Object.entries(value).map(([key, item]) => {
      if (!/^[A-Za-z][A-Za-z0-9]*$/.test(key)) throw new Error('Unsupported catalog key: ' + key);
      return key + ':' + cypherLiteral(item);
    }).join(', ') + '}';
  }
  throw new Error('Unsupported catalog value.');
}

const list = items => cypherLiteral(items);

// Idempotent statements: they create or refresh the catalog without touching a
// family's people, history, consent or notices.
export const CATALOG_STATEMENTS = [
  `UNWIND ${list(CONDITION_CATALOG.map(({id, label, kind, mondo, aliases, recordable, plainUrl, icon, color}) =>
    ({id, label, kind, mondo, aliasText:aliases.join(' '), recordable, plainUrl, icon, color})))} AS c
MERGE (n:Condition {id:c.id})
SET n.label = c.label, n.kind = c.kind, n.mondo = c.mondo, n.aliasText = c.aliasText, n.recordable = c.recordable,
    n.plainUrl = c.plainUrl, n.icon = c.icon, n.color = c.color`,
  `UNWIND ${list(GUIDELINES)} AS g
MERGE (n:Guideline {id:g.id})
SET n.title = g.title, n.short = g.short, n.publisher = g.publisher, n.year = g.year, n.url = g.url`,
  ...['IS_A', 'PREDISPOSES_TO', 'RISK_FACTOR_FOR'].map(type => `UNWIND ${list(ONTOLOGY.filter(edge => edge.type === type)
    .map(({from, to, source}) => ({from, to, source})))} AS e
MATCH (a:Condition {id:e.from}), (b:Condition {id:e.to})
MERGE (a)-[r:${type}]->(b)
SET r.source = e.source`),
  `UNWIND ${list(RULES.map(({id, tier, label, technical = null, version, review, notice = null, action = null, params}) =>
    ({id, tier, label, technical, version, review, notice, action, params})))} AS r
MERGE (n:Rule {id:r.id})
SET n.tier = r.tier, n.label = r.label, n.technical = r.technical, n.version = r.version, n.review = r.review,
    n.notice = r.notice, n.action = r.action
SET n += r.params`,
  `UNWIND ${list(RULES.flatMap(rule => rule.cites.map(guideline => ({rule:rule.id, guideline}))))} AS e
MATCH (r:Rule {id:e.rule}), (g:Guideline {id:e.guideline})
MERGE (r)-[:CITES]->(g)`,
  `UNWIND ${list(RULES.flatMap(rule => rule.counts.map(condition => ({rule:rule.id, condition}))))} AS e
MATCH (r:Rule {id:e.rule}), (c:Condition {id:e.condition})
MERGE (r)-[:COUNTS]->(c)`,
  `UNWIND ${list(RULES.filter(rule => rule.triggeredBy).map(rule => ({rule:rule.id, condition:rule.triggeredBy})))} AS e
MATCH (r:Rule {id:e.rule}), (c:Condition {id:e.condition})
MERGE (r)-[:TRIGGERED_BY]->(c)`,
  // Layer 5, care: general advice from official sources, linked to the conditions it
  // helps with and to the rules whose signals call for it.
  `UNWIND ${list(CARE_SOURCES)} AS g
MERGE (n:Guideline {id:g.id})
SET n.title = g.title, n.short = g.short, n.publisher = g.publisher, n.year = g.year, n.url = g.url, n.care = true`,
  `UNWIND ${list(ADVICE.map(({conditions, followsRules, source, ...rest}) =>
    ({...rest, minAge:rest.minAge ?? null, maxAge:rest.maxAge ?? null, sex:rest.sex ?? null, unless:rest.unless ?? []})))} AS a
MERGE (n:Advice {id:a.id})
SET n += a`,
  `UNWIND ${list(ADVICE.map(item => ({advice:item.id, source:item.source})))} AS e
MATCH (a:Advice {id:e.advice}), (g:Guideline {id:e.source})
MERGE (a)-[:FROM]->(g)`,
  `UNWIND ${list(ADVICE.flatMap(item => item.conditions.map(condition => ({advice:item.id, condition:condition.id, when:condition.when}))))} AS e
MATCH (a:Advice {id:e.advice}), (c:Condition {id:e.condition})
MERGE (a)-[r:HELPS_WITH]->(c)
SET r.when = e.when`,
  `UNWIND ${list(ADVICE.flatMap(item => item.followsRules.map(rule => ({advice:item.id, rule}))))} AS e
MATCH (a:Advice {id:e.advice}), (r:Rule {id:e.rule})
MERGE (a)-[:FOLLOWS]->(r)`,
  // Lets people find a condition by any common name, typo-tolerant, inside Relate.
  'CREATE FULLTEXT INDEX conditionText IF NOT EXISTS FOR (c:Condition) ON EACH [c.label, c.aliasText]',
  // Older stores recorded history as a condition name only. Link it to the catalog.
  `MATCH (o:HealthObservation)
WHERE NOT EXISTS { (o)-[:OF]->(:Condition) }
MATCH (c:Condition {id:o.condition})
MERGE (o)-[:OF]->(c)`,
];
