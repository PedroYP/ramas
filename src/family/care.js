// Ranks the care layer's advice for one person, the way a content recommender ranks
// posts, except that every reason is a path in the graph that can be shown and checked:
// a diagnosis of their own, a signal from their family history, a risk factor, a
// first-degree relative's condition, or general advice for everyone.
export const WEIGHTS = {diagnosis:3, family:2, risk:1.5, relative:1, everyone:0.5};
const ORDER = ['diagnosis', 'family', 'risk', 'relative', 'everyone'];
export const BASIS_LABEL = {diagnosis:'For your diagnosis', family:'From your family history', risk:'Because of a risk factor',
  relative:'For your family', everyone:'For everyone'};
// Which basis an audience needs before a card is shown at all.
const NEEDS = {diagnosed:['diagnosis'], 'at-risk':['diagnosis', 'family', 'risk'], family:['relative'], everyone:ORDER};

// Age and sex limits and conditions already diagnosed come from the source of each card.
// Unknown age keeps only cards meant for any adult; unknown sex drops sex-specific ones.
export function eligible(advice, {age = null, sex = null, diagnosed = new Set()}) {
  if (advice.sex && advice.sex !== sex) return false;
  if (age === null) {
    if ((advice.minAge ?? 0) > 18 || advice.maxAge != null) return false;
  } else {
    if (advice.minAge != null && age < advice.minAge) return false;
    if (advice.maxAge != null && age > advice.maxAge) return false;
  }
  return !(advice.unless || []).some(id => diagnosed.has(id));
}

const lower = text => text.charAt(0).toLowerCase() + text.slice(1);

// Each kind of reason counts once at full weight; more paths of the same kind add a
// little, so a card reached many ways ranks higher without drowning the rest.
export function score(paths) {
  const bases = new Set(paths.map(path => path.basis));
  return [...bases].reduce((sum, basis) => sum + WEIGHTS[basis], 0) + 0.25 * (paths.length - bases.size);
}

export function recommendCare({advice, diagnosedRows = [], riskRows = [], ruleRows = [], familyRows = [], activeRules = new Map(),
  firstDegree = new Map(), person = {}, labels = new Map()}) {
  const label = id => labels.get(id) ?? id;
  const paths = new Map();
  const add = (id, basis, why) => {
    if (!paths.has(id)) paths.set(id, []);
    if (!paths.get(id).some(path => path.basis === basis && path.why === why)) paths.get(id).push({basis, why});
  };
  for (const row of diagnosedRows) add(row.advice, 'diagnosis', `Your ${lower(label(row.condition))} is recorded`);
  for (const row of riskRows) add(row.advice, 'risk', `${label(row.condition)} raises the chance of ${lower(label(row.target))}`);
  // activeRules: rule id -> {why, basis}; a signal reached through relatives is 'family',
  // one reached through the person's own age or risk factors is 'risk'.
  for (const row of ruleRows) if (activeRules.has(row.rule)) add(row.advice, activeRules.get(row.rule).basis, activeRules.get(row.rule).why);
  for (const row of familyRows) {
    const relative = firstDegree.get(row.relative);
    if (relative) add(row.advice, 'relative', `Your ${relative.relationship} ${relative.name} had ${lower(label(row.condition))}`);
  }
  const cards = [];
  for (const {advice:item, source} of advice) {
    if (!eligible(item, person)) continue;
    let found = (paths.get(item.id) || []).filter(path => NEEDS[item.audience]?.includes(path.basis));
    if (!found.length && item.audience === 'everyone') found = [{basis:'everyone', why:'General advice for everyone'}];
    if (!found.length) continue;
    const basis = ORDER.find(key => found.some(path => path.basis === key));
    cards.push({id:item.id, title:item.title, text:item.text, kind:item.kind, pose:item.pose, cadence:item.cadence ?? null,
      audience:item.audience, basis, basisLabel:BASIS_LABEL[basis], why:found.map(path => path.why),
      score:score(found), quote:item.quote ?? '', source});
  }
  return cards.sort((a, b) => b.score - a.score || ORDER.indexOf(a.basis) - ORDER.indexOf(b.basis) || a.title.localeCompare(b.title, 'en'));
}
