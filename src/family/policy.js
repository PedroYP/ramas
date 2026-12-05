const RELATIONSHIPS = {
  parent: ['mother', 'father', 'parent'], child: ['daughter', 'son', 'child'],
  grandparent: ['grandmother', 'grandfather', 'grandparent'], grandchild: ['granddaughter', 'grandson', 'grandchild'],
  sibling: ['sister', 'brother', 'sibling'], halfSibling: ['half-sister', 'half-brother', 'half-sibling'],
  aunt: ['aunt', 'uncle', 'parent’s sibling'], niece: ['niece', 'nephew', 'sibling’s child'],
};

function biologicalParents(edges) {
  const parents = new Map();
  for (const edge of edges) {
    if (edge.kind !== 'biological') continue;
    if (!parents.has(edge.child)) parents.set(edge.child, new Set());
    parents.get(edge.child).add(edge.parent);
  }
  return parents;
}

function siblingType(left, right, parents) {
  const first = parents.get(left) ?? new Set();
  const second = parents.get(right) ?? new Set();
  if (first.size !== 2 || second.size !== 2) return 'unknown';
  const shared = [...first].filter(parent => second.has(parent)).length;
  return shared === 2 ? 'full' : 'half';
}

function classifyPath({up, down}, parents) {
  const u = up.length - 1;
  const d = down.length - 1;
  if (u === 0 && d === 1) return {kind:'child', degree:1};
  if (u === 1 && d === 0) return {kind:'parent', degree:1};
  if (u === 0 && d === 2) return {kind:'grandchild', degree:2};
  if (u === 2 && d === 0) return {kind:'grandparent', degree:2};
  if (!u || !d || u + d > 3) return {kind:'outside_scope'};

  const link = siblingType(up[1], down[1], parents);
  if (link === 'unknown') return {kind:'unknown_history'};
  if (u === 1 && d === 1) {
    return link === 'full' ? {kind:'sibling', degree:1} : {kind:'halfSibling', degree:2};
  }
  if (link === 'half') return {kind:'outside_scope'};
  return {kind: u === 1 ? 'niece' : 'aunt', degree:2};
}

export function evaluateKinship({subject, people, edges, paths}) {
  const parents = biologicalParents(edges);
  const matches = new Map();
  for (const row of paths) {
    if (!matches.has(row.id)) matches.set(row.id, []);
    const path = [...row.up].reverse().concat(row.down.slice(1));
    matches.get(row.id).push({...classifyPath(row, parents), path});
  }

  const candidates = [];
  const excluded = [];
  for (const {id, name, sex} of people) {
    if (id === subject) continue;
    const routes = matches.get(id) ?? [];
    const eligible = routes.filter(route => route.degree).sort((a, b) =>
      a.degree - b.degree || a.path.length - b.path.length ||
      a.path.join('/').localeCompare(b.path.join('/'), 'en')
    );
    if (eligible.length) {
      const best = eligible[0];
      candidates.push({
        id, name, relationship: RELATIONSHIPS[best.kind][sex === 'm' ? 1 : sex === 'f' ? 0 : 2],
        degree:best.degree, path:best.path,
        paths:eligible.map(route => route.path), rule:'fh-contact-v1',
      });
      continue;
    }
    let code = 'no_documented_path';
    let reason = 'There is no documented biological relationship along this family path.';
    if (routes.some(route => route.kind === 'unknown_history')) {
      code = 'unknown_history';
      reason = 'The family history is incomplete. Add the other biological parent to clarify this relationship.';
    } else if (routes.length) {
      code = 'outside_scope';
      reason = 'This relationship falls outside the scope of the family contact rule.';
    }
    excluded.push({id, name, code, reason, path:routes[0]?.path ?? [], paths:routes.map(route => route.path)});
  }
  candidates.sort((a, b) => a.degree - b.degree || a.name.localeCompare(b.name, 'en'));
  return {candidates, excluded};
}
