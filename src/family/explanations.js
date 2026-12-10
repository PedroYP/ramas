// Plain-language and professional explanations for every node a reader can click:
// conditions, rules, guidelines, care advice and the five layers. Each card says what the thing
// is, why family matters, how Ramas uses it and where it comes from. None of this
// is medical advice, and the rules have not been clinically reviewed.
import { CONDITION_CATALOG, GUIDELINES, ONTOLOGY, RULES } from './catalog.js';
import { ADVICE, CARE_SOURCES } from './care-catalog.js';

const MEDLINE_FAMILY = 'https://medlineplus.gov/genetics/understanding/inheritance/familyhistory/';

// What it is, and why a relative's diagnosis matters, in everyday words.
const CONDITION_TEXT = {
  'fh':['An inherited condition that keeps LDL (“bad”) cholesterol very high from birth, which can cause early heart disease.',
    'Each child, brother or sister of someone with FH has a one-in-two chance of having it. Testing relatives early lets treatment start before damage builds up.'],
  'hboc':['An inherited condition, usually from a change in the BRCA1 or BRCA2 gene, that raises the chance of breast, ovarian, prostate and pancreatic cancer.',
    'A parent with the gene change passes it to each child with a one-in-two chance. Relatives can be tested for the specific change found in the family.'],
  'lynch':['An inherited condition that raises the chance of colorectal, endometrial and several other cancers, often at younger ages.',
    'It passes from parent to child with a one-in-two chance. Relatives who carry it are offered earlier and more frequent screening.'],
  'high-cholesterol':['Too much cholesterol in the blood, which can build up in the arteries over time.',
    'It often runs in families through shared genes and habits. Very high levels in several relatives can point to familial hypercholesterolemia.'],
  'type2-diabetes':['A long-term condition in which the body does not use insulin well, so blood sugar stays too high.',
    'Having a parent, brother, sister or child with diabetes raises your own chance, alongside age, weight and some ancestries.'],
  'heart-disease':['Narrowing of the arteries that feed the heart, which can cause chest pain or a heart attack.',
    'When a parent, brother, sister or child had it early (a man before 55, a woman before 65), guidelines treat that as a reason to look more closely at your own risk.'],
  'stroke':['Damage to the brain when its blood supply is blocked or a blood vessel bursts.',
    'Strokes caused by narrowed arteries count with heart disease as cardiovascular disease when doctors weigh family history.'],
  'breast-cancer':['Cancer that starts in the cells of the breast. It can affect women and, less often, men.',
    'Breast cancer in close relatives, especially before 50, in both breasts or in a man, can point to an inherited cause such as a BRCA change.'],
  'ovarian-cancer':['Cancer that starts in the ovaries, fallopian tubes or the lining of the abdomen.',
    'Ovarian cancer in any relative is one of the strongest hints of an inherited condition such as HBOC or Lynch syndrome.'],
  'colorectal-cancer':['Cancer of the colon or rectum, usually starting from a growth (polyp) on the bowel lining.',
    'A parent, brother, sister or child with colorectal cancer often means screening should start earlier, and several cases can point to Lynch syndrome.'],
  'endometrial-cancer':['Cancer of the lining of the uterus (womb).',
    'It is the cancer most often linked to Lynch syndrome in women, so it counts in Lynch family patterns.'],
  'small-bowel-cancer':['A rare cancer of the small intestine, between the stomach and the colon.',
    'It is one of the Lynch-associated cancers counted by the Amsterdam II criteria.'],
  'urothelial-cancer':['Cancer of the tubes that carry urine from the kidney (ureter) or of the kidney’s collecting area (renal pelvis).',
    'It is one of the Lynch-associated cancers counted by the Amsterdam II criteria.'],
  'stomach-cancer':['Cancer that starts in the lining of the stomach.',
    'Several inherited conditions, Lynch syndrome among them, raise the chance of stomach cancer.'],
  'pancreatic-cancer':['Cancer of the pancreas, the gland behind the stomach that makes digestive juices and insulin.',
    'It can be part of inherited conditions such as HBOC (BRCA2 especially) and Lynch syndrome.'],
  'prostate-cancer':['Cancer of the prostate, a gland in men below the bladder.',
    'Prostate cancer in several relatives, or at a young age, can be part of HBOC (BRCA2 especially) or Lynch syndrome.'],
  'hypertension':['Blood pressure that stays high (130/80 or more, or needing treatment). It strains the heart and arteries without causing symptoms for years.',
    'It often runs in families. It is a major risk factor for heart attack and stroke, and the American Diabetes Association lists it as a reason to test for diabetes in adults with overweight.'],
  'pcos':['A common hormonal condition in women that can cause irregular periods, extra hair growth and cysts on the ovaries.',
    'It is linked to insulin resistance, so the American Diabetes Association lists it as a reason to test for diabetes in women with overweight. It also tends to run in families.'],
  'ascvd':['A group name for illnesses caused by plaque in the arteries: heart attack, angina, stroke and narrowed leg arteries.',
    'Ramas does not record this group directly. It counts heart disease and stroke as members of it, which is how the ACC/AHA guideline reads family history.'],
};

// What each rule checks, in plain words, and its criterion for professionals.
const RULE_TEXT = {
  'cascade-fh':{plain:'When someone is confirmed to have FH, their blood relatives can be offered testing. Ramas finds who is a first- or second-degree biological relative and lets the person decide who gets a notice.',
    pro:'Index person with confirmed FH → biological relatives up to second degree along PARENT_OF paths; adoptive links and partners never qualify. Notices are opt-in and revocable. CDC Tier 1; NICE CG71 recommends cascade testing of first-, second- and, where possible, third-degree relatives.',
    figure:'cascade'},
  'cascade-hboc':{plain:'When someone has a confirmed BRCA-related diagnosis, their blood relatives can be told so they can ask about testing for the same gene change.',
    pro:'Same traversal as the FH cascade, triggered by a confirmed HBOC diagnosis in the index person. CDC Tier 1; USPSTF 2019 for risk assessment and referral.',
    figure:'cascade'},
  'cascade-lynch':{plain:'When someone is confirmed to have Lynch syndrome, their blood relatives can be told so they can ask about testing and earlier screening.',
    pro:'Same traversal as the FH cascade, triggered by a confirmed Lynch syndrome diagnosis. CDC Tier 1; GeneReviews (Lynch syndrome) for at-risk relatives.',
    figure:'cascade'},
  'ascvd-premature-fdr':{plain:'If a parent, brother, sister or child had heart disease or a stroke early (a man before 55, a woman before 65), it is worth asking a clinician whether this changes your own heart check-up.',
    pro:'ACC/AHA 2019: family history of premature ASCVD (males <55 y, females <65 y) in a first-degree relative is a risk-enhancing factor. Counts heart disease and stroke through IS_A ascvd. Missing sex or onset age → incomplete, never “no signal”.',
    figure:'ascvd'},
  'crc-fdr':{plain:'If a parent, brother, sister or child had colorectal cancer, screening often starts earlier: at 40, or 10 years before the youngest relative’s diagnosis.',
    pro:'USMSTF 2017: one first-degree relative with CRC diagnosed <60, or ≥2 first-degree relatives at any age → colonoscopy every 5 years from age 40 or 10 years before the youngest diagnosis, whichever comes first. One relative diagnosed ≥60 → start at 40 with average-risk intervals.',
    figure:'crc'},
  'hboc-fhs7':{plain:'Seven yes-or-no questions about breast, ovarian and bowel cancer in the family. One “yes” is enough to ask whether genetic counseling makes sense.',
    pro:'FHS-7 (Ashton-Prolla 2009): one positive answer → referral; sensitivity 87.6%, specificity 56.4% for a high-risk history. Validated in women. Ramas adds, as a separate cited point, USPSTF 2019’s ancestry associated with BRCA1/2 founder variants (e.g. Ashkenazi Jewish).',
    figure:'fhs7'},
  'lynch-amsterdam-ii':{plain:'The “3-2-1” pattern: three relatives with Lynch-related cancers, across two generations, one of them before age 50.',
    pro:'Amsterdam II (Vasen 1999): ≥3 relatives with an HNPCC-associated cancer (CRC, endometrium, small bowel, ureter or renal pelvis); one is a first-degree relative of the other two; ≥2 successive generations; ≥1 diagnosed <50; FAP excluded; tumors verified by pathology. Ramas cannot check the last two and says so.',
    figure:'amsterdam'},
  't2d-fdr':{plain:'Diabetes testing is suggested for adults with overweight who have a parent, brother, sister or child with diabetes, and for everyone from age 35.',
    pro:'ADA Standards of Care 2026, Section 2: test adults with BMI ≥25 (≥23 in Asian American individuals) plus ≥1 risk factor, including a first-degree relative with diabetes or high-risk race, ethnicity or ancestry; test everyone from age 35. Missing age or BMI → incomplete.',
    figure:'t2d'},
};

const GUIDELINE_TEXT = {
  'fh-contact-v1':'Explains how families share news of an inherited condition so relatives can get tested (cascade testing).',
  'cdc-tier1':'Names three inherited conditions (HBOC, Lynch syndrome and FH) where finding relatives early clearly saves lives.',
  'nice-cg71':'The UK guideline for identifying and treating familial hypercholesterolaemia, including testing relatives.',
  'acc-aha-2019':'The US guideline for preventing heart attacks and strokes. It lists early heart disease in a close relative as a risk-enhancing factor.',
  'usmstf-2017':'Recommendations from US gastroenterology societies on when and how to screen for colorectal cancer, including people with a family history.',
  'uspstf-brca-2019':'The US Preventive Services Task Force advice on who should be assessed for BRCA-related cancer risk and referred to genetic counseling.',
  'fhs7-2009':'The study that validated the seven-question family history screen used in primary care.',
  'amsterdam-ii-1999':'The international criteria that define the classic family pattern of Lynch syndrome.',
  'ada-2026-s2':'The American Diabetes Association’s 2026 standards on diagnosing diabetes and who to test.',
  'genereviews-hboc':'A clinical review of BRCA1- and BRCA2-associated cancers, written for professionals.',
  'genereviews-lynch':'A clinical review of Lynch syndrome, its genes, cancers and care for relatives.',
};

const LAYER_TEXT = [
  {title:'Layer 1 · Family', nodes:'Person', links:'PARENT_OF {kind: biological | adoptive}, PARTNER_OF',
    plain:'Who is related to whom. Only biological parent links carry inherited history; adoptive links and partners keep the family together without it.',
    pro:'Kinship degree comes from directed variable-length PARENT_OF paths (up, then down), so a partner or an adoptive link never inflates degree.',
    cypher:'MATCH path = (index:Person)<-[:PARENT_OF*1..2]-(:Person)-[:PARENT_OF*0..2]->(relative:Person)'},
  {title:'Layer 2 · Recorded history', nodes:'HealthObservation', links:'REPORTED_HISTORY, OF',
    plain:'What each person has been diagnosed with, at what age and how we know it. Each entry links to one condition in the catalog.',
    pro:'Observations keep source (self, family, record), onset age and visibility. Private requests stay out of every rule.',
    cypher:'MATCH (p:Person)-[:REPORTED_HISTORY]->(o:HealthObservation)-[:OF]->(c:Condition)'},
  {title:'Layer 3 · Disease ontology', nodes:'Condition', links:'IS_A, PREDISPOSES_TO, RISK_FACTOR_FOR',
    plain:'How conditions relate. Heart disease is a kind of cardiovascular disease (IS_A); Lynch syndrome, an inherited cause, raises the chance of colorectal cancer (PREDISPOSES_TO); high blood pressure is a risk factor for heart disease and diabetes (RISK_FACTOR_FOR).',
    pro:'Conditions carry MONDO identifiers. Each ontology edge names the guideline it rests on, so rules count groups through IS_A instead of hard-coded lists.',
    cypher:'MATCH (c:Condition)-[:IS_A*0..1]->(counted:Condition)<-[:COUNTS]-(r:Rule)'},
  {title:'Layer 4 · Rules and guidelines', nodes:'Rule, Guideline', links:'COUNTS, TRIGGERED_BY, CITES',
    plain:'The published criteria Ramas checks, each linked to the guideline it comes from. They are data you can read, not hidden code.',
    pro:'Thresholds live as rule properties (degree, onset ages, BMI). Every rule is marked not clinically reviewed and only ever suggests a conversation with a clinician.',
    cypher:'MATCH (r:Rule)-[:CITES]->(g:Guideline) RETURN r.id, r.review, collect(g.title)'},
  {title:'Layer 5 · Care', nodes:'Advice, Guideline', links:'HELPS_WITH {when}, FOLLOWS, FROM',
    plain:'General advice from official health sources: activity, food, checks and screening reminders. Each card links to the conditions it helps with and to the rules whose signals call for it, so a person sees the cards their own graph leads to, and why.',
    pro:'35 cards, each with a quotation from its source. A person’s cards are ranked by the distinct paths that reach them: own diagnosis (IS_A), a family signal, a risk factor (RISK_FACTOR_FOR), a first-degree relative, or general advice. The view shows the top cards of the selected person.',
    cypher:'MATCH (:Person {id:$subject})-[:REPORTED_HISTORY]->(:HealthObservation)-[:OF]->(:Condition)-[:IS_A*0..2]->(t:Condition)<-[:HELPS_WITH]-(a:Advice)-[:FROM]->(g:Guideline) RETURN a.title, g.short'},
];
const AUDIENCE_TEXT = {
  diagnosed:'Shown to people whose own recorded history includes a condition it helps with, counted through the ontology.',
  'at-risk':'Shown when a path in the graph leads to it: a family history signal, a risk factor of the person’s own, or a diagnosis.',
  family:'Shown to people whose parent, full sibling or child had the condition, so the family knows the warning signs.',
  everyone:'Shown to everyone it suits by age and sex, ranked below the advice that a path in the graph leads to.',
};

const conditionById = new Map(CONDITION_CATALOG.map(item => [item.id, item]));
const guidelineById = new Map(GUIDELINES.map(item => [item.id, item]));
const ruleById = new Map(RULES.map(item => [item.id, item]));
const adviceById = new Map(ADVICE.map(item => [item.id, item]));
// Lowercase inside a sentence, except names (Lynch syndrome).
const softLabel = text => /^Lynch/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
const sourceById = new Map([...GUIDELINES, ...CARE_SOURCES].map(item => [item.id, item]));

function source(title, url) { return {title, url}; }
// One line per relationship type: "Predisposes to colorectal, endometrial and ovarian cancer."
function sentence(prefix, edges, lower = false) {
  if (!edges.length) return '';
  const names = edges.map(edge => lower ? edge.other.toLowerCase() : edge.other);
  const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0];
  const sources = [...new Set(edges.map(edge => guidelineById.get(edge.source)?.short ?? edge.source))];
  return `${prefix} ${list} (source: ${sources.join(', ')}).`;
}

export function explain(key) {
  const [kind, ...rest] = String(key).split(':');
  const id = rest.join(':');
  if (kind === 'condition' && conditionById.has(id)) {
    const item = conditionById.get(id);
    const [what, family] = CONDITION_TEXT[id] ?? ['', ''];
    const parents = ONTOLOGY.filter(edge => edge.to === id).map(edge => ({type:edge.type, other:conditionById.get(edge.from)?.label, source:edge.source}));
    const children = ONTOLOGY.filter(edge => edge.from === id).map(edge => ({type:edge.type, other:conditionById.get(edge.to)?.label, source:edge.source}));
    // A rule uses a condition it counts, one that IS_A something it counts, or one the
    // ontology lists as a risk factor for something it counts.
    const usedBy = RULES.filter(rule => rule.counts.includes(id) || rule.triggeredBy === id
      || ONTOLOGY.some(edge => edge.type === 'IS_A' && edge.from === id && rule.counts.includes(edge.to))
      || (rule.params?.usesOwnRiskFactors && ONTOLOGY.some(edge => edge.type === 'RISK_FACTOR_FOR' && rule.counts.includes(edge.to)
        && (edge.from === id || ONTOLOGY.some(link => link.type === 'IS_A' && link.from === id && link.to === edge.from)))));
    const cited = [...new Set([...parents, ...children].map(edge => edge.source))].map(ref => guidelineById.get(ref)).filter(Boolean);
    return {kind:'condition', id, title:item.label, glyph:id, what, family,
      pro:[item.mondo ? `Disease ontology ID (MONDO): ${item.mondo}.` : 'A group of conditions: it is not recorded directly.',
        item.aliases?.length ? `Also called: ${item.aliases.join(', ')}.` : '',
        sentence('Raised by', parents.filter(edge => edge.type === 'PREDISPOSES_TO')),
        sentence('Includes', parents.filter(edge => edge.type === 'IS_A')),
        sentence('Predisposes to', children.filter(edge => edge.type === 'PREDISPOSES_TO'), true),
        sentence('Counted as', children.filter(edge => edge.type === 'IS_A')),
        sentence('Risk factors for it:', parents.filter(edge => edge.type === 'RISK_FACTOR_FOR'), true),
        sentence('A risk factor for', children.filter(edge => edge.type === 'RISK_FACTOR_FOR'), true)].filter(Boolean),
      ramas:usedBy.length ? `Ramas reads it in: ${usedBy.map(rule => rule.label).join('; ')}.` : 'No rule in Ramas counts it yet. It still shows in visit briefs.',
      sources:[...(item.plainUrl ? [source('Plain-language overview', item.plainUrl)] : []), ...cited.map(g => source(g.title, g.url)),
        source('Family history and inheritance · MedlinePlus', MEDLINE_FAMILY)]};
  }
  if (kind === 'rule' && ruleById.has(id)) {
    const rule = ruleById.get(id);
    const text = RULE_TEXT[id];
    return {kind:'rule', id, title:rule.label, figure:text.figure, what:text.plain, pro:[text.pro, 'Status: not clinically reviewed for Ramas.'],
      ramas:rule.tier === 'cascade' ? 'Telling relatives (CDC Tier 1): starts the consent-based notices that the person with the diagnosis may send to blood relatives.' : 'A family history check: it reads one person’s recorded family history and only ever speaks to that person.',
      sources:rule.cites.map(ref => guidelineById.get(ref)).filter(Boolean).map(g => source(g.title, g.url))};
  }
  if (kind === 'guideline' && guidelineById.has(id)) {
    const item = guidelineById.get(id);
    const rules = RULES.filter(rule => rule.cites.includes(id));
    return {kind:'guideline', id, title:item.title, what:GUIDELINE_TEXT[id] ?? '',
      pro:[`Publisher: ${item.publisher}${item.year ? ', ' + item.year : ''}.`],
      ramas:rules.length ? `Cited by: ${rules.map(rule => rule.label).join('; ')}.` : 'Grounds relationships in the disease ontology.',
      sources:[source(item.title, item.url)]};
  }
  if (kind === 'advice' && adviceById.has(id)) {
    const item = adviceById.get(id);
    const from = sourceById.get(item.source);
    const helps = item.conditions.map(link => `${conditionById.get(link.id)?.label ?? link.id} (${link.when === 'both' ? 'diagnosed or at risk' : link.when})`);
    const follows = item.followsRules.map(rule => ruleById.get(rule)?.label ?? rule);
    const limits = [item.sex === 'f' ? 'to people assigned female at birth' : '', item.minAge != null ? `from age ${item.minAge}` : '',
      item.maxAge != null ? `to age ${item.maxAge}` : '',
      item.unless?.length ? `not after a diagnosis of ${item.unless.map(condition => softLabel(conditionById.get(condition)?.label ?? condition)).join(' or ')}` : ''].filter(Boolean);
    return {kind:'advice', id, title:item.title, what:item.text,
      pro:[`From the source: “${item.quote}”`, helps.length ? `Helps with: ${helps.join('; ')}.` : 'General advice, linked to no single condition.',
        follows.length ? `Follows the signal of: ${follows.join('; ')}.` : '', limits.length ? `Applies ${limits.join(', ')}.` : '',
        `Checked against the source on ${item.accessed}. General advice, not a personal recommendation.`].filter(Boolean),
      ramas:AUDIENCE_TEXT[item.audience] ?? '', sources:from ? [source(from.title, from.url)] : []};
  }
  if (kind === 'layer') {
    const layer = LAYER_TEXT[Number(id) - 1];
    if (!layer) return null;
    return {kind:'layer', id, title:layer.title, figure:'layer-' + id, what:layer.plain,
      pro:[layer.pro, `Nodes: ${layer.nodes}. Relationships: ${layer.links}.`], cypher:layer.cypher,
      ramas:'All five layers live in one Relate graph on this device, so a single Cypher query can cross them.', sources:[]};
  }
  return null;
}

export const EXPLAINED = {
  conditions:Object.keys(CONDITION_TEXT), rules:Object.keys(RULE_TEXT), guidelines:Object.keys(GUIDELINE_TEXT), layers:LAYER_TEXT.length,
};
