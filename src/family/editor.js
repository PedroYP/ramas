const CONDITIONS = new Set(['fh', 'type2-diabetes', 'heart-disease', 'stroke', 'breast-cancer', 'colorectal-cancer', 'ovarian-cancer', 'high-cholesterol']);
const SOURCES = new Set(['self-reported', 'family-reported', 'record-reviewed']);

export function identityFields({name, sex = 'unspecified'}) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 || /[\x00-\x1f\x7f]/.test(name)) {
    throw new Error('Enter a name of up to 80 characters.');
  }
  if (!['f', 'm', 'unspecified'].includes(sex)) throw new Error('Choose an available relationship label.');
  return {name:name.trim(), sex};
}

export function observationFields(input) {
  if (!CONDITIONS.has(input.condition)) throw new Error('Choose a condition from the catalog.');
  if (!SOURCES.has(input.source)) throw new Error('Choose a source for this history.');
  if (typeof input.visible !== 'boolean') throw new Error('Choose whether to include this entry in a visit summary.');
  const onsetAge = input.onsetAge ?? null;
  if (onsetAge !== null && !(Number.isInteger(onsetAge) && onsetAge >= 0 && onsetAge <= 130)) {
    throw new Error('Enter an age at onset between 0 and 130, or leave it blank.');
  }
  return {condition:input.condition, source:input.source, visible:input.visible, onsetAge};
}

export function prepareLink(state, personId, {relativeTo, relation, kind = 'biological'}) {
  const relative = state.people.find(p => p.id === relativeTo);
  if (!relative) throw new Error('Choose someone in this tree.');
  if (personId === relativeTo) throw new Error('Choose two different people.');
  if (!['parent','child','partner'].includes(relation)) throw new Error('Choose a supported relationship.');
  if (relation === 'partner') {
    if (state.partners.some(({left, right}) =>
      (left === personId && right === relativeTo) || (left === relativeTo && right === personId))) {
      throw new Error('These people already have a partner link.');
    }
    return {pattern:'(person)-[:PARTNER_OF]->(relative)', generation:relative.generation};
  }
  if (!['biological','adoptive'].includes(kind)) throw new Error('Choose a biological or adoptive parent link.');
  const parent = relation === 'parent' ? personId : relativeTo;
  const child = relation === 'parent' ? relativeTo : personId;
  if (state.edges.some(edge => edge.parent === parent && edge.child === child)) {
    throw new Error('These people already have a parent link.');
  }
  if (kind === 'biological' && state.edges.filter(edge => edge.child === child && edge.kind === kind).length >= 2) {
    throw new Error('Two biological parents are already recorded for this person.');
  }
  const children = new Map();
  for (const edge of state.edges) {
    if (!children.has(edge.parent)) children.set(edge.parent, []);
    children.get(edge.parent).push(edge.child);
  }
  const pending = [child], seen = new Set();
  while (pending.length) {
    const next = pending.pop();
    if (next === parent) throw new Error('This link would make someone their own ancestor.');
    if (seen.has(next)) continue;
    seen.add(next);
    pending.push(...(children.get(next) || []));
  }
  const edge = '[:PARENT_OF {kind:$kind}]';
  return {
    pattern:relation === 'parent' ? '(person)-' + edge + '->(relative)' : '(relative)-' + edge + '->(person)',
    generation:relative.generation + (relation === 'parent' ? -1 : 1),
  };
}

