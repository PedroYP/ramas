// Tier 2: family history signals for one person. Relate returns every recorded
// history entry a signal rule counts, with the ontology chain that made it count
// and the directed biological route to the relative. This module applies the
// published thresholds, which it reads from the rule nodes, never from constants.
// Verdicts: signal, incomplete (with what is missing) or no_signal. Never "low risk".

const ORDER = ['ascvd-premature-fdr', 'crc-fdr', 'hboc-fhs7', 'lynch-amsterdam-ii', 't2d-fdr'];
const HIGH_RISK_ANCESTRY = new Set(['african', 'latino', 'native-american', 'asian']);
const BRCA_FOUNDER_ANCESTRY = new Set(['ashkenazi']);

function routeOf({up, down}) {
  return [...up].reverse().concat(down.slice(1));
}

function biologicalParents(edges) {
  const parents = new Map();
  for (const edge of edges) {
    if (edge.kind !== 'biological') continue;
    if (!parents.has(edge.child)) parents.set(edge.child, new Set());
    parents.get(edge.child).add(edge.parent);
  }
  return parents;
}

// First-degree between any two people: a biological parent and child, or full
// siblings with both biological parents recorded and shared.
function firstDegree(a, b, parents) {
  if (a === b) return false;
  if (parents.get(a)?.has(b) || parents.get(b)?.has(a)) return true;
  const left = parents.get(a), right = parents.get(b);
  return left?.size === 2 && right?.size === 2 && [...left].every(id => right.has(id));
}

function age(value) {
  return Number.isInteger(value) ? value : null;
}

// One evidence item per recorded history entry, with every route that reaches it.
function collect(rows, own, {people, relationships, subject, labels}) {
  const byId = new Map(people.map(person => [person.id, person]));
  const kin = new Map(relationships.map(person => [person.id, person]));
  const items = new Map();
  for (const row of [...rows, ...own.map(row => ({...row, up:[subject], down:[subject]}))]) {
    const key = row.rule + '/' + row.observation;
    if (!items.has(key)) {
      const person = byId.get(row.relative);
      const relation = kin.get(row.relative);
      items.set(key, {
        rule:row.rule, observation:row.observation, relative:row.relative, name:person?.name ?? row.relative,
        sex:row.sex ?? person?.sex ?? 'unspecified', self:row.relative === subject,
        relationship:row.relative === subject ? 'self' : relation?.relationship ?? 'blood relative',
        degree:row.relative === subject ? 0 : relation?.degree ?? null,
        condition:row.condition, conditionLabel:labels.get(row.condition) ?? row.condition,
        counted:row.counted, onsetAge:age(row.onsetAge), ontology:[...row.ontology].reverse(), paths:[],
      });
    }
    const route = routeOf(row);
    const item = items.get(key);
    if (!item.paths.some(path => path.join() === route.join())) item.paths.push(route);
  }
  for (const item of items.values()) {
    item.paths.sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));
    item.path = item.paths[0];
  }
  return [...items.values()];
}

const firstDegreeItems = items => items.filter(item => item.degree === 1);
const distinct = items => [...new Set(items.map(item => item.relative))];
const named = item => `${item.name} (${item.relationship})`;

function ascvd(rule, items) {
  const fdr = firstDegreeItems(items);
  const limitFor = sex => sex === 'm' ? rule.maleOnsetBefore : sex === 'f' ? rule.femaleOnsetBefore : null;
  const qualifying = fdr.filter(item => limitFor(item.sex) !== null && item.onsetAge !== null && item.onsetAge < limitFor(item.sex));
  const unknown = fdr.filter(item => limitFor(item.sex) === null || item.onsetAge === null);
  if (qualifying.length) {
    return {verdict:'signal', evidence:qualifying, missing:[], summary:qualifying.map(item =>
      `${named(item)} had ${item.conditionLabel.toLowerCase()} at ${item.onsetAge}. That counts as early, because it was before ${limitFor(item.sex)} for a ${item.sex === 'm' ? 'man' : 'woman'}.`).join(' ')};
  }
  if (unknown.length) {
    return {verdict:'incomplete', evidence:unknown, summary:`Heart disease or stroke is recorded for ${unknown.map(named).join(', ')}, but the age or sex needed to tell whether it came early is missing.`,
      missing:unknown.map(item => item.onsetAge === null ? `Age at onset for ${item.name}` : `Sex of ${item.name}`)};
  }
  const distant = items.filter(item => item.degree !== 1 && !item.self);
  return {verdict:'no_signal', evidence:distant, missing:[], summary:distant.length
    ? `Heart disease or stroke is recorded for ${distant.map(named).join(', ')}. This check only counts parents, brothers, sisters and children.`
    : 'No early heart disease or stroke is recorded for a parent, brother, sister or child.'};
}

function colorectal(rule, items) {
  const fdr = firstDegreeItems(items);
  const people = distinct(fdr);
  const known = fdr.filter(item => item.onsetAge !== null);
  const young = known.filter(item => item.onsetAge < rule.youngOnsetBefore);
  if (young.length || people.length >= rule.minRelativesAnyAge) {
    const youngest = known.length ? Math.min(...known.map(item => item.onsetAge)) : null;
    const start = Math.min(rule.startAge, youngest === null ? rule.startAge : youngest - rule.yearsBeforeYoungest);
    return {verdict:'signal', evidence:fdr, missing:fdr.filter(item => item.onsetAge === null).map(item => `Age at diagnosis for ${item.name}`),
      detail:{startAge:start, intervalYears:rule.intervalYears},
      summary:`${fdr.map(item => `${named(item)} at ${item.onsetAge ?? 'an unknown age'}`).join(', ')}. Bowel specialists (the USMSTF) suggest a colonoscopy every ${rule.intervalYears} years from age ${start}: ${rule.yearsBeforeYoungest} years before the youngest diagnosis in the family, or at ${rule.startAge}, whichever comes first.`};
  }
  if (known.length) {
    return {verdict:'signal', evidence:fdr, missing:[], detail:{startAge:rule.startAge},
      summary:`${named(known[0])} was diagnosed at ${known[0].onsetAge}. Bowel specialists (the USMSTF) suggest starting the usual screening options a little early, at ${rule.startAge}.`};
  }
  if (fdr.length) {
    return {verdict:'incomplete', evidence:fdr, summary:`Colorectal cancer is recorded for ${fdr.map(named).join(', ')}, but the age at diagnosis is missing.`,
      missing:fdr.map(item => `Age at diagnosis for ${item.name}`)};
  }
  const distant = items.filter(item => !item.self);
  return {verdict:'no_signal', evidence:distant, missing:[], summary:distant.length
    ? `Colorectal cancer is recorded for ${distant.map(named).join(', ')}. This check only counts parents, brothers, sisters and children.`
    : 'No colorectal cancer is recorded for a parent, brother, sister or child.'};
}

// FHS-7 asks seven questions; one positive answer suggests referral.
function fhs7(rule, items, subjectSex, ancestry = []) {
  const relatives = items.filter(item => !item.self);
  const has = (item, ...conditions) => conditions.includes(item.counted);
  const byPerson = new Map();
  for (const item of relatives) {
    if (!byPerson.has(item.relative)) byPerson.set(item.relative, []);
    byPerson.get(item.relative).push(item);
  }
  const breast = relatives.filter(item => has(item, 'breast-cancer'));
  const answers = [
    {question:'A parent, sibling or child had breast or ovarian cancer',
      evidence:relatives.filter(item => item.degree === 1 && has(item, 'breast-cancer', 'ovarian-cancer'))},
    {question:'A relative had bilateral breast cancer', evidence:[], unknown:breast.length > 0,
      missing:breast.length ? 'Whether breast cancer affected both breasts' : null},
    {question:'A man in the family had breast cancer', evidence:breast.filter(item => item.sex === 'm')},
    {question:'A woman in the family had both breast and ovarian cancer',
      evidence:[...byPerson.values()].filter(list => list[0].sex === 'f' && list.some(item => has(item, 'breast-cancer'))
        && list.some(item => has(item, 'ovarian-cancer'))).flat()},
    {question:`A woman in the family had breast cancer before ${rule.youngOnsetBefore}`,
      evidence:breast.filter(item => item.sex === 'f' && item.onsetAge !== null && item.onsetAge < rule.youngOnsetBefore),
      unknown:breast.some(item => item.sex === 'f' && item.onsetAge === null),
      missing:breast.some(item => item.sex === 'f' && item.onsetAge === null) ? 'Age at breast cancer diagnosis' : null},
    {question:'Two or more relatives had breast and/or ovarian cancer',
      evidence:relatives.filter(item => has(item, 'breast-cancer', 'ovarian-cancer')), minPeople:2},
    {question:'Two or more relatives had breast and/or bowel cancer',
      evidence:relatives.filter(item => has(item, 'breast-cancer', 'colorectal-cancer')), minPeople:2},
  ].map(answer => ({...answer, positive:distinct(answer.evidence).length >= (answer.minPeople ?? 1)}));
  const positive = answers.filter(answer => answer.positive);
  const notes = subjectSex === 'f' ? [] : ['This 7-question check was tested in women seeing a family doctor.'];
  // USPSTF 2019 also refers women whose ancestry is associated with BRCA1/2 founder variants.
  const founder = ancestry.some(id => BRCA_FOUNDER_ANCESTRY.has(id));
  if (positive.length >= rule.positiveAnswers || founder) {
    const parts = positive.length ? [`${positive.length} of the 7 questions of a short family history check (FHS-7) are answered yes: ${positive.map(answer => answer.question.toLowerCase()).join('; ')}.`] : [];
    if (founder) parts.push('US prevention guidelines (USPSTF) also suggest a referral for an ancestry where certain BRCA1/2 gene changes are common (founder variants), such as Ashkenazi Jewish ancestry.');
    return {verdict:'signal', answers, notes, missing:[], founder, evidence:[...new Set(positive.flatMap(answer => answer.evidence))],
      summary:parts.join(' ')};
  }
  const unknown = answers.filter(answer => answer.unknown);
  if (unknown.length) {
    return {verdict:'incomplete', answers, notes, evidence:breast, missing:unknown.map(answer => answer.missing),
      summary:'None of the 7 questions (FHS-7) is answered yes with what is recorded, but some cannot be checked yet.'};
  }
  return {verdict:'no_signal', answers, notes, evidence:[], missing:[],
    summary:'None of the 7 questions of the family history check (FHS-7) is answered yes.'};
}

// Amsterdam II: three or more relatives with a Lynch-associated cancer, one of
// them a first-degree relative of the other two, in two successive generations,
// with at least one diagnosis before 50.
function amsterdam(rule, items, edges) {
  const parents = biologicalParents(edges);
  const people = distinct(items);
  const ages = new Map(people.map(id => {
    const known = items.filter(item => item.relative === id && item.onsetAge !== null).map(item => item.onsetAge);
    return [id, known.length ? Math.min(...known) : null];
  }));
  const hub = people.find(a => people.filter(b => firstDegree(a, b, parents)).length >= 2) ?? null;
  const links = [];
  for (const a of people) for (const b of people) {
    if (a < b && firstDegree(a, b, parents)) links.push([a, b]);
  }
  const generations = links.some(([a, b]) => parents.get(a)?.has(b) || parents.get(b)?.has(a));
  const young = people.some(id => ages.get(id) !== null && ages.get(id) < rule.youngOnsetBefore);
  const unknownAge = people.some(id => ages.get(id) === null);
  const criteria = [
    {criterion:`At least ${rule.minAffected} relatives with a Lynch-associated cancer`, met:people.length >= rule.minAffected},
    {criterion:'One is a parent, brother, sister or child (first-degree relative) of the other two', met:hub !== null},
    {criterion:'At least two successive generations', met:generations},
    {criterion:`At least one diagnosis before ${rule.youngOnsetBefore}`, met:young, unknown:!young && unknownAge},
  ];
  const confirm = ['A pathology report confirming each tumor', 'A doctor ruling out a different polyp condition (FAP)'];
  const pattern = {affected:people, hub, links};
  if (criteria.every(item => item.met)) {
    return {verdict:'signal', criteria, pattern, evidence:items, missing:confirm,
      summary:`${people.length} relatives had cancers linked to Lynch syndrome. ${items.find(item => item.relative === hub)?.name ?? hub} is a parent, brother, sister or child of the others, the cancers span two generations, and one was found before ${rule.youngOnsetBefore}. This is the classic pattern doctors call Amsterdam II.`};
  }
  if (criteria.every(item => item.met || item.unknown)) {
    return {verdict:'incomplete', criteria, pattern, evidence:items, missing:['Age at diagnosis', ...confirm],
      summary:'The family matches the classic Lynch syndrome pattern (Amsterdam II), except for ages at diagnosis that are not recorded.'};
  }
  return {verdict:'no_signal', criteria, pattern, evidence:items, missing:[],
    summary:people.length ? `${people.length} of the ${rule.minAffected} relatives the Lynch syndrome pattern needs have a recorded cancer linked to it, or their family links do not form the pattern.`
      : 'No Lynch-associated cancer is recorded in the family.'};
}

// ADA 2026: test adults with overweight or obesity (BMI 25+, or 23+ with Asian ancestry)
// who have a risk factor such as a first-degree relative with diabetes or a high-risk
// ancestry, and everyone from 35. Children follow different criteria.
function diabetes(rule, items, person, own = []) {
  const fdr = firstDegreeItems(items);
  const {age, bmi, ancestry = []} = person;
  const asian = ancestry.includes('asian');
  const threshold = asian ? rule.bmiAtLeastAsianAncestry : rule.bmiAtLeast;
  const highRisk = ancestry.some(id => HIGH_RISK_ANCESTRY.has(id));
  // The person's own risk factors come from the ontology (RISK_FACTOR_FOR type 2 diabetes).
  const ownLabels = [...new Set(own.map(item => item.conditionLabel.toLowerCase()))];
  const factors = [...(fdr.length ? ['a parent, brother, sister or child with type 2 diabetes'] : []),
    ...(highRisk ? ['an ancestry the American Diabetes Association (ADA) lists as higher risk'] : []),
    ...(ownLabels.length ? [`your own recorded ${join(ownLabels)}`] : [])];
  if (!fdr.length && !highRisk && !ownLabels.length) {
    return {verdict:'no_signal', evidence:[], missing:[], summary:`No risk factor the American Diabetes Association (ADA) lists is recorded: no type 2 diabetes in a parent, brother, sister or child, and no high blood pressure, heart disease or polycystic ovary syndrome of your own. The ADA suggests a test for every adult from age ${rule.everyoneFromAge}.`};
  }
  if (age !== null && age < 18) {
    return {verdict:'incomplete', evidence:fdr, missing:['Age-appropriate criteria (under 18)'],
      summary:`${sentenceCase(factors.join(' and '))} recorded. For people under 18, the American Diabetes Association (ADA) uses different criteria, so ask a pediatrician.`};
  }
  if (age !== null && age >= rule.everyoneFromAge) {
    return {verdict:'signal', evidence:fdr, missing:bmi === null ? ['Height and weight'] : [], detail:{reason:'age', threshold},
      summary:`At ${age}, the American Diabetes Association (ADA) suggests a diabetes test for everyone from ${rule.everyoneFromAge}; ${factors.join(' and ')} adds to the reason.`};
  }
  if (bmi !== null && bmi >= threshold) {
    return {verdict:'signal', evidence:fdr, missing:[], detail:{reason:'bmi', threshold},
      summary:`A body-mass index (BMI) of ${bmi} is at or above the ${threshold} that the American Diabetes Association (ADA) uses${asian ? ' for Asian ancestry' : ''}, and there is ${factors.join(' and ')}.`};
  }
  if (bmi !== null && age !== null) {
    return {verdict:'no_signal', evidence:fdr, missing:[], detail:{reason:'below', threshold},
      summary:`${sentenceCase(factors.join(' and '))} recorded, but the body-mass index (BMI, ${bmi}) is below the ${threshold} that the American Diabetes Association (ADA) uses. A test is suggested from age ${rule.everyoneFromAge}.`};
  }
  return {verdict:'incomplete', evidence:fdr, summary:`${sentenceCase(factors.join(' and '))} recorded. The American Diabetes Association (ADA) advice depends on age and weight.`,
    missing:[...(age === null ? ['Year of birth'] : []), ...(bmi === null ? ['Height and weight'] : [])]};
}

const sentenceCase = text => text.charAt(0).toUpperCase() + text.slice(1);

export function evaluateSignals({subject, people, edges, relationships, rows, own = [], ownFactors = [], rules, conditions = [], person = {}}) {
  const labels = new Map(conditions.map(condition => [condition.id, condition.label]));
  const subjectSex = people.find(person => person.id === subject)?.sex ?? 'unspecified';
  const items = collect(rows, own, {people, relationships, subject, labels});
  const ruleById = new Map(rules.map(entry => [entry.rule.id, entry]));
  return ORDER.filter(id => ruleById.has(id)).map(id => {
    const {rule, guidelines} = ruleById.get(id);
    const mineFactors = ownFactors.filter(item => item.rule === id)
      .map(item => ({...item, conditionLabel:labels.get(item.condition) ?? item.condition}));
    const mine = items.filter(item => item.rule === id);
    const familyOnly = mine.filter(item => !item.self);
    const result = id === 'ascvd-premature-fdr' ? ascvd(rule, familyOnly)
      : id === 'crc-fdr' ? colorectal(rule, familyOnly)
      : id === 'hboc-fhs7' ? fhs7(rule, familyOnly, subjectSex, person.ancestry)
      : id === 'lynch-amsterdam-ii' ? amsterdam(rule, mine, edges)
      : diabetes(rule, familyOnly, {age:person.age ?? null, bmi:person.bmi ?? null, ancestry:person.ancestry ?? []}, mineFactors);
    return {id, tier:'signal', label:rule.label, technical:rule.technical ?? null, action:rule.action, review:rule.review, version:rule.version,
      guidelines, notes:[], ownFactors:mineFactors, ...result, ...plain(id, result, id === 't2d-fdr' ? mineFactors : [])};
  });
}

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
function people(list) {
  const unique = [...new Map(list.map(item => [item.relative, item])).values()];
  return unique.map(item => `${item.relationship === 'blood relative' ? 'relative' : item.relationship} ${item.name}${item.onsetAge !== null ? ' (' + item.onsetAge + ')' : ''}`);
}
function join(list) {
  return list.length < 3 ? list.join(' and ') : list.slice(0, -1).join(', ') + ' and ' + list.at(-1);
}

// A one-line headline and a short action for the collapsed card, in plain language.
function plain(id, result, own = []) {
  const evidence = (result.evidence || []).filter(item => !item.self);
  const named = join(people(evidence));
  const missing = result.missing?.[0];
  if (result.verdict === 'no_signal') return {headline:'Nothing found in the recorded history', actionShort:''};
  if (result.verdict === 'incomplete') {
    const lower = missing && /^[A-Z][a-z]/.test(missing) ? missing.charAt(0).toLowerCase() + missing.slice(1) : missing;
    return {headline:lower ? 'Needs: ' + lower : 'Needs more information',
      actionShort:'Add the missing detail to check'};
  }
  switch (id) {
    case 'ascvd-premature-fdr':
      return {headline:capital(named) + ' had early heart disease or stroke', actionShort:'Discuss heart risk with a clinician'};
    case 'crc-fdr':
      return {headline:capital(named) + ' had colorectal cancer',
        actionShort:result.detail?.startAge ? `Colonoscopy from age ${result.detail.startAge} · ask a clinician` : 'Ask about screening'};
    case 'hboc-fhs7':
      return {headline:named ? capital(named) + ' had related cancers' : 'Ancestry linked to BRCA founder variants',
        actionShort:'Ask about genetic counseling'};
    case 'lynch-amsterdam-ii': {
      // Amsterdam II counts affected family members, the reader included.
      const self = (result.evidence || []).some(item => item.self);
      const count = people(evidence).length + (self ? 1 : 0);
      return {headline:self ? `${count} family members, you included, match the Lynch syndrome pattern` : `${count} relatives match the Lynch syndrome pattern`,
        actionShort:'Ask about genetic counseling'};
    }
    default:
      return {headline:evidence.length ? capital(named) + ' had type 2 diabetes'
        : own.length ? `Your ${join([...new Set(own.map(item => item.conditionLabel.toLowerCase()))])}: a diabetes test is due` : 'Diabetes testing is due',
        actionShort:'Ask about a diabetes test'};
  }
}
