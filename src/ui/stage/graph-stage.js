import { escape as e, icon } from '../icons.js';
import { KINSHIP_PATHS, SIGNAL_EVIDENCE, UNDIRECTED_PATHS } from '../../family/queries.js';
import { ANCESTRY, conditionLabel } from '../../family/catalog.js';
import { conditionGlyph, conditionLook, glyph, placeGlyph, SIGNAL_GLYPH, STATUS_GLYPH } from './glyphs.js';
import { termText } from '../terms.js';
import { avatarUrl } from '../brand.js';

// Rosa's example keeps hand-placed positions; anyone added later joins their
// generation's row. Personal trees use generation rows.
const DEMO = {
  elena:[250,78], mateo:[430,78], ramon:[700,78], gloria:[880,78],
  irene:[70,253], tomas:[220,253], rosa:[430,253], luis:[650,253], lucia:[880,253],
  ana:[220,428], mia:[500,428], sofia:[650,428],
};
const R = 21;
// Rows sit far enough apart for the full-width stage to use its height.
const ROW = 175;
const CARDIO = new Set(['fh', 'high-cholesterol', 'heart-disease', 'stroke', 'hypertension']);
const METABOLIC = new Set(['type2-diabetes', 'pcos']);

export function categoryOf(condition) {
  return CARDIO.has(condition) ? 'cardio' : METABOLIC.has(condition) ? 'metabolic' : 'onco';
}

function levels(state) {
  const parents = new Map(state.people.map(person => [person.id, []]));
  for (const edge of state.edges) parents.get(edge.child)?.push(edge.parent);
  const byId = new Map(state.people.map(person => [person.id, person]));
  const depth = new Map();
  const level = (id, seen = new Set()) => {
    if (depth.has(id)) return depth.get(id);
    if (seen.has(id)) return 0;
    seen.add(id);
    const value = Math.max(byId.get(id)?.generation || 0, ...(parents.get(id) || []).map(parent => level(parent, seen) + 1));
    depth.set(id, value);
    return value;
  };
  for (const person of state.people) level(person.id);
  return depth;
}

// Published pedigrees are larger: each row keeps children under their parents and
// partners side by side, so a family branch reads as one block.
function orderUnderParents(rows, ranks, state) {
  const place = new Map();
  const parentsOf = id => (state.edges || []).filter(edge => edge.child === id).map(edge => edge.parent);
  const partnerOf = id => (state.partners || []).flatMap(({left, right}) => left === id ? [right] : right === id ? [left] : []);
  for (const rank of ranks) {
    const row = rows.get(rank);
    const key = new Map(row.map((person, index) => {
      const parents = parentsOf(person.id).filter(id => place.has(id));
      return [person.id, parents.length ? parents.reduce((sum, id) => sum + place.get(id), 0) / parents.length : null];
    }));
    // Someone who married in sits next to their partner.
    for (const person of row) if (key.get(person.id) === null) {
      const partner = partnerOf(person.id).find(id => key.get(id) !== null && key.get(id) !== undefined);
      if (partner) key.set(person.id, key.get(partner) + (person.sex === 'm' ? -0.01 : 0.01));
    }
    const fallback = new Map(row.map((person, index) => [person.id, index]));
    row.sort((a, b) => (key.get(a.id) ?? fallback.get(a.id) * 1000) - (key.get(b.id) ?? fallback.get(b.id) * 1000)
      || fallback.get(a.id) - fallback.get(b.id));
    row.forEach((person, index) => place.set(person.id, index - (row.length - 1) / 2));
  }
}

// A published family is named by its gene and country; other trees by their index person.
function graphTitle(state, owner) {
  const pub = state.publication;
  return pub ? `${pub.gene} · ${pub.country}` : `${owner?.name || 'Your'}’s`;
}

export function stageLayout(state) {
  const depth = levels(state);
  if (state.workspace === 'demo') {
    const centers = {};
    const rightmost = new Map();
    for (const person of state.people) {
      if (!DEMO[person.id]) continue;
      centers[person.id] = DEMO[person.id];
      const row = Math.round((DEMO[person.id][1] - 78) / ROW);
      rightmost.set(row, Math.max(rightmost.get(row) ?? 0, DEMO[person.id][0]));
    }
    for (const person of state.people) {
      if (centers[person.id]) continue;
      const row = depth.get(person.id) ?? 0;
      const x = (rightmost.get(row) ?? 0) + 165;
      rightmost.set(row, x);
      centers[person.id] = [x, 78 + row * ROW];
    }
    const rows = [...new Set(Object.values(centers).map(([, y]) => y))].sort((a, b) => a - b);
    const width = Math.max(960, ...Object.values(centers).map(([x]) => x + 90));
    const height = Math.max(420, rows.at(-1) + 90);
    return {centers, width, height, rows};
  }
  const rows = new Map();
  for (const person of state.people) {
    const row = depth.get(person.id) ?? 0;
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(person);
  }
  const ranks = [...rows.keys()].sort((a, b) => a - b);
  if (state.workspace === 'published') orderUnderParents(rows, ranks, state);
  const width = Math.max(640, ...[...rows.values()].map(row => row.length * 170 + 80));
  const height = Math.max(300, ranks.length * ROW + 60);
  const centers = {};
  const ys = [];
  ranks.forEach((rank, index) => {
    const y = 78 + index * ROW;
    ys.push(y);
    rows.get(rank).forEach((person, i, row) => { centers[person.id] = [width / 2 + (i - (row.length - 1) / 2) * 170, y]; });
  });
  return {centers, width, height, rows:ys};
}

// Status relative to the index person's cascade, shown with words, a badge and a color.
export function statusOf(person, state) {
  if (person.id === state.profile) return {code:'index', label:'Shares the diagnosis'};
  if (state.candidates.some(item => item.id === person.id)) return {code:'eligible', label:'May receive the family letter'};
  const excluded = state.excluded.find(item => item.id === person.id);
  if (excluded?.code === 'unknown_history') return {code:'incomplete', label:'Family history incomplete'};
  if (excluded?.code === 'case_unconfirmed') return {code:'outside', label:'Waiting for a confirmed diagnosis'};
  if (excluded?.code === 'restricted_branch') return {code:'outside', label:'Outside the chosen branches'};
  return {code:'outside', label:'Not a blood relative for the family letter'};
}

export function roleOf(person, state) {
  if (person.id === state.profile) return 'Index person';
  const relation = (state.relationships || []).find(item => item.id === person.id);
  if (relation) return relation.relationship;
  if ((state.partners || []).some(({left, right}) => [left, right].includes(person.id) && [left, right].includes(state.profile))) return 'partner';
  const adopted = (state.edges || []).find(edge => edge.kind === 'adoptive' && [edge.parent, edge.child].includes(person.id) && [edge.parent, edge.child].includes(state.profile));
  if (adopted) return adopted.child === person.id ? 'adopted child' : 'adoptive parent';
  return 'family connection';
}

// People whose tie to the index person has no simple word ("family connection")
// still get a readable link to someone in the tree: "Luis’s mother", "Elena’s daughter".
const GENERIC = new Set(['family connection', 'relative', 'blood relative']);
const word = (sex, female, male, neutral) => sex === 'f' ? female : sex === 'm' ? male : neutral;

export function connectionOf(person, state) {
  const byId = new Map(state.people.map(item => [item.id, item]));
  const parents = id => state.edges.filter(edge => edge.child === id);
  const bioParents = id => parents(id).filter(edge => edge.kind === 'biological').map(edge => edge.parent).sort().join('|');
  const rank = id => id === state.profile ? 0 : GENERIC.has(roleOf(byId.get(id), state)) ? 2 : 1;
  const options = [];
  for (const edge of state.edges.filter(item => item.parent === person.id)) {
    options.push({anchor:edge.child, order:0, relation:'parent', term:edge.kind === 'adoptive'
      ? word(person.sex, 'adoptive mother', 'adoptive father', 'adoptive parent') : word(person.sex, 'mother', 'father', 'parent')});
  }
  // Only certain siblings: both people have the same two biological parents recorded.
  const mine = bioParents(person.id);
  if (mine.includes('|')) {
    for (const other of state.people) {
      if (other.id !== person.id && bioParents(other.id) === mine) options.push({anchor:other.id, order:1, relation:'sibling', term:word(person.sex, 'sister', 'brother', 'sibling')});
    }
  }
  for (const edge of parents(person.id)) {
    options.push({anchor:edge.parent, order:2, relation:'child', term:edge.kind === 'adoptive'
      ? word(person.sex, 'adopted daughter', 'adopted son', 'adopted child') : word(person.sex, 'daughter', 'son', 'child')});
  }
  for (const {left, right} of state.partners || []) {
    if (left === person.id || right === person.id) options.push({anchor:left === person.id ? right : left, order:3, relation:'partner', term:'partner'});
  }
  const best = options.filter(item => byId.has(item.anchor)).sort((a, b) => rank(a.anchor) - rank(b.anchor) || a.order - b.order)[0];
  if (!best) return null;
  const owner = byId.get(state.profile);
  const anchorIsPartner = (state.partners || []).some(({left, right}) => [left, right].includes(best.anchor) && [left, right].includes(state.profile));
  const inLaw = anchorIsPartner && best.relation === 'parent' ? word(person.sex, 'mother-in-law', 'father-in-law', 'parent-in-law')
    : anchorIsPartner && best.relation === 'sibling' ? word(person.sex, 'sister-in-law', 'brother-in-law', 'sibling-in-law') : null;
  return {text:`${byId.get(best.anchor).name}’s ${best.term}`, inLaw:inLaw && owner ? `${owner.name}’s ${inLaw}` : null};
}

// Someone who shares a recorded biological parent with the index person, where one of
// the two lacks the other parent: a sister or half-sister, and the record cannot tell which.
export function uncertainSibling(person, state) {
  if (!person || person.id === state.profile) return null;
  const byId = new Map(state.people.map(item => [item.id, item]));
  const bio = id => state.edges.filter(edge => edge.child === id && edge.kind === 'biological').map(edge => edge.parent);
  const mine = bio(person.id), theirs = bio(state.profile);
  if (!mine.some(id => theirs.includes(id))) return null;
  if (mine.length === 2 && theirs.length === 2) return null;
  const known = byId.get(mine[0]);
  const missing = mine.length === 2 ? 'other parent' : known?.sex === 'f' ? 'father' : known?.sex === 'm' ? 'mother' : 'other parent';
  const owner = byId.get(state.profile);
  const kin = word(person.sex, 'sister or half-sister', 'brother or half-brother', 'sibling or half-sibling');
  return {missing, kin, owner:owner?.name ?? 'the index person', text:`${owner?.name ?? 'the index person'}’s ${kin} (${missing} not recorded)`};
}

// The words used under a node (short) and in the person panel (long).
export function relationText(person, state, long = false) {
  if (person.id === state.profile) return 'Index person';
  const owner = state.people.find(item => item.id === state.profile);
  const role = roleOf(person, state);
  if (!GENERIC.has(role)) return long && owner ? `${owner.name}’s ${role}` : role;
  const link = connectionOf(person, state);
  if (!link) return role;
  const sibling = uncertainSibling(person, state);
  if (long && sibling) return `${link.text} · ${sibling.text}`;
  return long && link.inLaw ? `${link.text} · ${link.inLaw}` : link.text;
}

export function conditionsOf(personId, state) {
  const list = (state.observations || []).filter(item => item.personId === personId && !item.privateRequest)
    .map(item => ({condition:item.condition, onsetAge:item.onsetAge, id:item.id}));
  if (personId === state.profile && state.evidence?.confirmed) {
    list.unshift({condition:state.evidence.conditionId || 'fh', onsetAge:null, index:true});
  }
  return list;
}

export function ancestryLabels(ids = []) {
  return ids.map(id => ANCESTRY.find(item => item.id === id)?.label ?? id);
}

const key = (a, b) => [a, b].sort().join('|');
function segmentsOf(paths) {
  const set = new Set();
  for (const path of paths) path.slice(1).forEach((id, i) => set.add(key(id, path[i])));
  return set;
}

function edgePath([x1, y1], [x2, y2]) {
  const top = y1 + R + 2, bottom = y2 - R - 2, bend = (bottom - top) * 0.55;
  return `M${x1} ${top} C${x1} ${top + bend} ${x2} ${bottom - bend} ${x2} ${bottom}`;
}

function arc(cx, cy, r, start, end) {
  const point = angle => [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  const [x1, y1] = point(start), [x2, y2] = point(end);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${end - start > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

// The ring around a person: one segment per recorded condition, in its awareness color.
function conditionRing(list) {
  if (!list.length) return '';
  const gap = list.length > 1 ? 0.32 : 0;
  const span = (Math.PI * 2) / list.length;
  return list.map((item, i) => {
    const start = -Math.PI / 2 + i * span + gap / 2;
    const end = list.length === 1 ? start + Math.PI * 1.999 : start + span - gap;
    const {color} = conditionLook(item.condition);
    return `<path class="cond-arc" style="stroke:${color}" d="${arc(0, 0, 27, start, end)}"><title>${e(conditionLabel(item.condition))}${item.onsetAge != null ? ' at ' + e(item.onsetAge) : ''}</title></path>`;
  }).join('');
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export function renderGraph(state, view) {
  const {centers, width, height, rows} = stageLayout(state);
  const personal = state.workspace === 'personal';
  const loc = id => centers[id];
  const route = view.path?.length ? view.path : [];
  const routeSegments = segmentsOf(route.length ? [route] : []);
  const evidence = view.evidence || [];
  const evidencePaths = evidence.flatMap(item => item.paths || [item.path]).filter(Boolean);
  const evidenceSegments = segmentsOf(evidencePaths);
  const evidenceIds = new Set(evidence.map(item => item.relative));
  const leaks = view.mode === 'naive' ? (view.naive?.leaks || []) : [];
  const naivePaths = view.mode === 'naive' ? (view.naive?.results || []).map(row => row.path) : [];
  const leakSegments = segmentsOf(naivePaths);
  const leakIds = new Set(leaks.map(item => item.id));
  // Focus: the selected person, their route, the traced evidence and, in naive mode, everyone reached.
  const related = new Set([view.selected, state.profile, ...route, ...evidencePaths.flat(), ...naivePaths.flat()]);
  const focused = view.focus !== false && Boolean(view.selected);

  const guides = rows.map((y, i) => `<line class="gen-guide" x1="0" x2="${width}" y1="${y}" y2="${y}"/>
    <text class="gen-label" x="12" y="${y - 58}">Generation ${ROMAN[i] || i + 1}</text>`).join('');
  const ordered = [...state.edges].sort((a, b) => {
    const rank = edge => (routeSegments.has(key(edge.parent, edge.child)) ? 2 : 0) + (evidenceSegments.has(key(edge.parent, edge.child)) ? 1 : 0);
    return rank(a) - rank(b);
  });
  const links = ordered.map(edge => {
    const from = loc(edge.parent), to = loc(edge.child);
    if (!from || !to) return '';
    const d = edgePath(from, to);
    const k = key(edge.parent, edge.child);
    const lit = routeSegments.has(k) || evidenceSegments.has(k) || leakSegments.has(k);
    const classes = ['edge', edge.kind === 'adoptive' ? 'adoptive' : '', routeSegments.has(k) ? 'in-path' : '',
      evidenceSegments.has(k) ? 'evidence-path' : '', leakSegments.has(k) ? 'leak-path' : '', lit ? 'related' : ''].filter(Boolean).join(' ');
    const flow = edge.kind === 'biological' ? `<path class="edge-flow ${lit ? 'related' : ''}" d="${d}" aria-hidden="true"/>` : '';
    // An adoptive link carries a heart marker: family by choice, no inherited history.
    const marker = edge.kind === 'adoptive' ? placeGlyph('adoptive', '#9fc3e0', (from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 4, 15, 'aria-hidden="true"') : '';
    return `<path class="${classes}" data-parent="${e(edge.parent)}" data-child="${e(edge.child)}" d="${d}"><title>${edge.kind === 'adoptive' ? 'Adoptive parent link' : 'Biological parent link'}</title></path>${flow}${marker}`;
  }).join('');
  const partners = (state.partners || []).map(({left, right}) => {
    const a = loc(left), b = loc(right);
    if (!a || !b) return '';
    const [x1, y1] = a, [x2, y2] = b;
    const dir = x2 >= x1 ? 1 : -1;
    const lift = Math.min(36, Math.abs(x2 - x1) / 4);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - lift / 2;
    return `<path class="partner-line" data-left="${e(left)}" data-right="${e(right)}" d="M${x1 + dir * R} ${y1} Q${mx} ${(y1 + y2) / 2 - lift} ${x2 - dir * R} ${y2}"><title>Partners</title></path>
      ${placeGlyph('rings', '#c4b5ff', mx, my, 14, 'aria-hidden="true"')}`;
  }).join('');
  const nodes = state.people.map(person => {
    const at = loc(person.id);
    if (!at) return '';
    const [x, y] = at;
    const status = statusOf(person, state);
    const role = roleOf(person, state);
    const leaked = leakIds.has(person.id);
    const history = conditionsOf(person.id, state);
    const name = personal && [...person.name].length > 14 ? [...person.name].slice(0, 13).join('') + '…' : person.name;
    const classes = ['person-node', 'status-' + status.code, status.code === 'index' ? 'index-node' : '',
      person.id === view.selected ? 'picked' : '', evidenceIds.has(person.id) ? 'evidence' : '', leaked ? 'leaked' : '',
      related.has(person.id) ? 'related' : '', person.deceased ? 'deceased' : ''].filter(Boolean).join(' ');
    const roleText = leaked ? 'naive walk reaches' : relationText(person, state);
    const icons = history.slice(0, 4).map((item, i, list) => {
      const {icon:shape, color} = conditionLook(item.condition);
      return placeGlyph(shape, color, (i - (list.length - 1) / 2) * 15, R + 50, 12);
    }).join('');
    const badge = STATUS_GLYPH[status.code];
    return `<g class="${classes}" transform="translate(${x} ${y})" role="button" tabindex="0" data-action="person" data-id="${e(person.id)}" data-x="${x}" data-y="${y}"
      aria-pressed="${person.id === view.selected}" aria-label="View ${e(person.name)}, ${e(role)} · ${e(status.label)}${history.length ? ' · ' + e(history.map(item => conditionLabel(item.condition)).join(', ')) : ''}">
      <title>${e(person.name)} · ${e(role)} · ${e(status.label)}</title>
      <circle class="orb-halo" r="33"/>
      ${conditionRing(history)}
      <circle class="orb" r="${R}"/><circle class="orb-core" r="${R - 3}"/>
      <text class="orb-initial" y="5.5">${e([...person.name][0] || '?')}</text>
      <image class="orb-avatar" href="${e(avatarUrl(person))}" x="-${R + 1}" y="-${R - 1}" width="${2 * R + 2}" height="${2 * R + 2}" clip-path="url(#orbClip)" preserveAspectRatio="xMidYMid slice"/>
      ${badge ? `<g class="status-badge"><circle cx="16" cy="-16" r="8.5"/>${placeGlyph(badge, 'currentColor', 16, -16, 11)}</g>` : ''}
      ${person.deceased ? placeGlyph('memorial', '#9fb8ad', -16, -16, 11) : ''}
      <text class="orb-name" y="${R + 22}">${e(name)}</text>
      <text class="orb-role" y="${R + 35}">${e(roleText)}</text>
      ${icons}
    </g>`;
  }).join('');
  return `<div class="genealogy-scroll zoomable ${personal ? 'editable-canvas' : ''}" tabindex="0" role="region" aria-label="Interactive family graph. Drag to move, scroll or pinch to zoom, plus and minus keys zoom, 0 shows the whole family. Use the keyboard to explore each person. Right-click or long-press a person for more actions.">
    <svg class="genealogy ${focused ? 'focused' : ''}" viewBox="0 0 ${width} ${height}" role="group" aria-label="Family relationship graph" data-width="${width}" data-height="${height}" data-key="${e(state.treeId ?? state.workspace)}">
      <defs>
        <filter id="glow" filterUnits="userSpaceOnUse" x="-60" y="-60" width="${width + 120}" height="${height + 120}"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <clipPath id="orbClip"><circle r="${R - 3}"/></clipPath>
        <radialGradient id="orbCore" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#1c4a3d"/><stop offset="1" stop-color="#081310"/></radialGradient>
      </defs>
      <rect class="stage-backdrop" x="0" y="0" width="${width}" height="${height}" data-action="stage-backdrop"/>
      ${guides}${partners}${links}<g class="pulse-layer"></g>${nodes}
    </svg></div>`;
}

export function renderLegend(open) {
  const seen = new Set();
  const row = (art, title, text) => `<li><span class="legend-art">${art}</span><span><b>${title}</b>${termText(text, seen)}</span></li>`;
  return `<details class="stage-legend-box popover" ${open ? 'open' : ''} data-legend data-popover="legend"><summary>${icon('info', 14)} What you see</summary>
    <ul>
      ${row('<i class="thread bio"></i>', 'Glowing thread', 'A biological parent and child. Inherited history travels only along these.')}
      ${row('<i class="thread adoptive"></i>' + glyph('adoptive', '#9fc3e0', 14), 'Dashed thread with a heart', 'An adoptive parent. Family, but no inherited history.')}
      ${row('<i class="thread partner"></i>' + glyph('rings', '#c4b5ff', 14), 'Dotted arc with rings', 'Partners. Not blood relatives.')}
      ${row(glyph('flag', '#2ef2d0', 16), 'Flag', 'The person with the confirmed inherited diagnosis, who decides whether to tell relatives (the index person).')}
      ${row(glyph('envelope', '#b6ff3b', 16), 'Envelope', 'A blood relative who may receive that person’s family letter.')}
      ${row(glyph('question', '#ffc447', 16), 'Question mark', 'A parent is missing, so the relationship cannot be confirmed yet.')}
      ${row(glyph('outside', '#7d8f97', 16), 'Dash', 'Not a blood relative for the family letter.')}
      ${row(['colorectal-cancer', 'breast-cancer', 'ovarian-cancer', 'endometrial-cancer'].map(id => conditionGlyph(id, 15)).join(''), 'Ribbons and ring colors', 'Recorded cancers, in the awareness-ribbon colors patient groups use: blue colorectal, pink breast, teal ovarian, peach uterine.')}
      ${row(conditionGlyph('heart-disease', 15) + conditionGlyph('stroke', 15) + conditionGlyph('type2-diabetes', 15) + conditionGlyph('fh', 15), 'Heart, brain, circle, drop', 'Heart disease, stroke, diabetes (the blue circle of the International Diabetes Federation) and cholesterol.')}
    </ul></details>`;
}

const KEYWORDS = /\b(MATCH|OPTIONAL|WHERE|AND|RETURN|ORDER BY|WITH|AS|IN|ALL|NONE|NOT|CREATE|SEARCH)\b/g;
function phaseOf(line) {
  if (/COUNTS/.test(line)) return 'rule';
  if (/IS_A|ontology/.test(line) && !/RETURN/.test(line)) return 'ontology';
  if (/:OF\]|REPORTED_HISTORY|privateRequest/.test(line)) return 'history';
  if (/^\s*RETURN|ORDER BY|^\s*\[n IN|^\s*history\.|^\s*condition\.|^\s*WITH/.test(line)) return 'result';
  if (/\bup\b/.test(line) && !/\bdown\b/.test(line)) return 'up';
  if (/\bdown\b/.test(line)) return 'down';
  return 'filter';
}

export const QUERIES = {
  kinship:{title:'Directed kinship', query:KINSHIP_PATHS},
  naive:{title:'Naive three-hop walk', query:UNDIRECTED_PATHS},
  signals:{title:'Four-layer signal query', query:SIGNAL_EVIDENCE},
};

export function renderCypher(kind, meta = {}, open = false) {
  const {title, query} = QUERIES[kind];
  const lines = query.trim().split('\n').filter(line => !/^\s*\/\//.test(line));
  const body = lines.map(line => `<span data-phase="${phaseOf(line)}">${e(line).replace(KEYWORDS, '<b class="kw">$1</b>') || ' '}</span>`).join('');
  const stats = [meta.params ? Object.entries(meta.params).map(([k, v]) => '$' + k + ' = ' + JSON.stringify(v)).join(', ') : '',
    meta.rowCount != null ? meta.rowCount + ' rows' : '', meta.elapsedMs != null ? meta.elapsedMs.toFixed(1) + ' ms in the worker' : '',
    // Relate 1.6 classify: the planner's verdict on the statement, obtained without running it.
    meta.plan?.queryType ? 'Relate classify: ' + (meta.plan.queryType === 'r' ? 'read-only plan' : 'writes (' + meta.plan.queryType + ')') : '']
    .filter(Boolean).join(' · ');
  return `<details class="query-panel" ${open ? 'open' : ''} data-query="${kind}" data-cypher-panel><summary><span>${icon('layers', 13)} See the Cypher · ${e(title)}</span><span class="query-meta">Relate WASM</span></summary>
    <pre class="cypher" aria-label="Cypher statement">${body}</pre>
    ${stats ? `<p class="query-meta" style="padding:0 12px 10px;margin:0">${e(stats)}</p>` : ''}</details>`;
}

const TAGS = {signal:['talk', 'Talk to a clinician'], incomplete:['needs', 'Needs information']};

// The technical side of a signal, folded by default: the criterion as clinicians name
// it, how each part was answered, and the full citations.
function clinicianNotes(signal, open) {
  const mark = state => state === true ? '✓' : state === 'unknown' ? '?' : '✗';
  const rows = [];
  if (signal.answers?.length) {
    rows.push(`<p class="clinician-label">FHS-7 answers</p><ul class="check-list">${signal.answers.map(answer =>
      `<li class="${answer.positive ? 'met' : answer.unknown ? 'unknown' : ''}"><b>${mark(answer.positive || (answer.unknown ? 'unknown' : false))}</b>${e(answer.question)}</li>`).join('')}</ul>`);
  }
  if (signal.criteria?.length) {
    rows.push(`<p class="clinician-label">Amsterdam II checklist</p><ul class="check-list">${signal.criteria.map(item =>
      `<li class="${item.met ? 'met' : item.unknown ? 'unknown' : ''}"><b>${mark(item.met || (item.unknown ? 'unknown' : false))}</b>${e(item.criterion)}</li>`).join('')}</ul>`);
  }
  const sources = (signal.guidelines || []).filter(item => item.url?.startsWith('https://'));
  return `<details class="clinician-notes" data-clinician="${e(signal.id)}" ${open ? 'open' : ''}><summary>${icon('book', 12)} For clinicians</summary>
    ${signal.technical ? `<p><b>Criterion:</b> ${e(signal.technical)}</p>` : ''}
    ${signal.ownFactors?.length ? `<p><b>Own risk factors (RISK_FACTOR_FOR in the ontology):</b> ${e([...new Set(signal.ownFactors.map(item => item.conditionLabel + (item.onsetAge != null ? ' since ' + item.onsetAge : '')))].join(', '))}</p>` : ''}
    ${rows.join('')}
    ${sources.length ? `<p class="clinician-label">Sources</p><ul class="clinician-sources">${sources.map(item => `<li><a href="${e(item.url)}" target="_blank" rel="noopener noreferrer">${e(item.title)}</a></li>`).join('')}</ul>` : ''}
    <p class="readout-note">Rule version ${e(signal.version ?? 1)} · transcribed from the published criterion, not clinically reviewed for Ramas.</p></details>`;
}

function evidenceChips(signal, state) {
  const names = new Map(state.people.map(person => [person.id, person.name]));
  const items = (signal.evidence || []).filter(item => !item.self);
  if (!items.length) return '';
  return `<ul class="evidence-list">${items.map(item => `<li>${conditionGlyph(item.condition, 14)}
    <span><b>${e(item.name)}</b> · ${e(item.relationship === 'blood relative' ? 'relative' : item.relationship)} · ${e(item.conditionLabel)}${item.onsetAge != null ? ' at ' + e(item.onsetAge) : ''}</span>
    <small>${e((item.path || []).map(id => names.get(id) ?? id).join(' → '))}</small></li>`).join('')}</ul>`;
}

export function renderSignals(state, view) {
  const person = state.people.find(item => item.id === view.selected);
  const data = view.signals;
  if (!person) return '';
  if (!data || data.subject !== person.id) return `<div class="readout-head"><h3>${e(person.name)}’s family history</h3></div><p class="readout-note">Reading the graph…</p>`;
  const open = view.openSignals || new Set();
  const raised = data.signals.filter(item => item.verdict !== 'no_signal');
  const quiet = data.signals.filter(item => item.verdict === 'no_signal');
  const context = data.context || {};
  const notes = [
    context.adoptiveOnly ? `${person.name}’s recorded parents are adoptive. Adoptive links carry no inherited history; if biological relatives are known, add them as separate people.` : '',
  ].filter(Boolean);
  const seen = new Set();
  const items = raised.map(signal => {
    const [tagClass, tagText] = TAGS[signal.verdict];
    const [shape, color] = SIGNAL_GLYPH[signal.id] ?? ['ribbon', '#ffc447'];
    const expanded = open.has(signal.id) || view.activeSignal === signal.id;
    const tracing = view.activeSignal === signal.id;
    const sources = (signal.guidelines || []).filter(item => item.url?.startsWith('https://'));
    return `<li class="signal-item ${expanded ? 'expanded' : ''} ${tracing ? 'tracing' : ''}" data-signal="${e(signal.id)}">
      <button class="signal-row" data-action="signal-open" data-id="${e(signal.id)}" aria-expanded="${expanded}">
        <span class="signal-icon">${glyph(shape, color, 20)}</span>
        <span class="signal-text"><span class="signal-headline">${e(signal.headline || signal.label)}</span>
          <span class="signal-meta"><span class="tag ${tagClass}">${tagText}</span>${signal.actionShort ? `<span class="signal-action">${e(signal.actionShort)}</span>` : ''}</span></span>
        ${tracing ? '<span class="tracing-label">Tracing</span>' : ''}
        <span class="chevron" aria-hidden="true">${icon('chevron', 16)}</span>
      </button>
      ${expanded ? `<div class="signal-body">
        <p class="signal-rule">${termText(signal.label, seen)}</p>
        <p>${termText(signal.summary, seen)}</p>
        ${evidenceChips(signal, state)}
        ${signal.missing?.length ? `<p class="missing">${icon('info', 13)} Missing: ${termText(signal.missing.join(' · '), seen)}</p>` : ''}
        ${signal.notes?.length ? `<p class="readout-note">${termText(signal.notes.join(' '), seen)}</p>` : ''}
        ${signal.verdict === 'signal' && signal.action ? `<p class="signal-next">${termText(signal.action, seen)}</p>` : ''}
        ${clinicianNotes(signal, view.clinicianOpen?.has(signal.id))}
        <div class="signal-actions">
          ${signal.evidence?.some(item => !item.self) ? `<button data-action="signal" data-id="${e(signal.id)}" aria-pressed="${tracing}">${icon('route', 12)} ${tracing ? 'Stop tracing' : 'Trace through the layers'}</button>` : ''}
          <button class="link-button" data-action="learn" data-id="rule:${e(signal.id)}">${icon('book', 12)} How this rule works</button>
          ${sources.map(item => `<a href="${e(item.url)}" target="_blank" rel="noopener noreferrer">${e(item.short ?? item.title)} ${icon('external', 11)}</a>`).join('')}
        </div></div>` : ''}
    </li>`;
  }).join('');
  return `<div class="readout-head"><h3>${e(person.name)}’s family history</h3><small>${raised.length ? raised.length + ' to discuss' : 'Nothing to discuss yet'}</small></div>
    ${notes.map(note => `<p class="readout-callout">${icon('info', 14)} ${termText(note, seen)}</p>`).join('')}
    ${raised.length ? `<p class="readout-legend"><span class="tag talk">Talk to a clinician</span> a published criterion is met · <span class="tag needs">Needs information</span> a missing detail could change it</p>
      <ul class="signal-list">${items}</ul>` : `<p class="readout-note">No published criterion is met by the recorded history. That is not the same as low risk: history may be missing.</p>`}
    ${quiet.length ? `<details class="quiet-checks" data-quiet ${view.quietOpen ? 'open' : ''}><summary>Checked, nothing found (${quiet.length})</summary>
      <ul>${quiet.map(signal => `<li><span class="signal-icon">${glyph(...(SIGNAL_GLYPH[signal.id] ?? ['ribbon', '#9fb8ad']), 16)}</span><span><b>${termText(signal.label, seen)}</b>${termText(signal.summary, seen)}</span></li>`).join('')}</ul></details>` : ''}
    <p class="readout-note">Each rule transcribes a published criterion and has not been clinically reviewed. A signal suggests a conversation with a clinician, never a diagnosis.</p>`;
}

// Zoom controls for the 2D graph; stage/zoom.js keeps their state.
const ZOOM_TOOLS = `<div class="zoom-tools" role="group" aria-label="Zoom the family graph">
  <button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out (−)">−</button>
  <span class="zoom-level" aria-hidden="true"></span>
  <button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in (+)">+</button>
  <button type="button" data-zoom="whole" aria-pressed="false" aria-label="Whole family" title="Show everyone (0)">${icon('expand', 13)}<span class="zoom-text">Whole family</span></button>
  <button type="button" data-zoom="fit" aria-pressed="false" aria-label="Fit selection" title="Frame the selected person and their closest relatives">${icon('focus', 13)}<span class="zoom-text">Fit selection</span></button>
</div>`;

export function renderStage(state, view) {
  const owner = state.people.find(person => person.id === state.profile);
  const mode = view.mode || 'ramas';
  const naive = view.naive;
  const chips = mode === 'naive' && naive ? `<div class="stage-overlay" aria-live="polite">
      <span class="stage-chip">Naive walk reaches <b>${naive.results.length}</b></span>
      <span class="stage-chip ok">Directed rule: <b>${naive.ramas.length}</b> eligible</span>
      <span class="stage-chip leak"><b>+${naive.leaks.length}</b> the rule would not suggest: ${e(naive.leaks.map(item => item.name).join(', ') || 'none')}</span></div>`
    : view.activeSignal && view.evidence?.length ? `<div class="stage-overlay" aria-live="polite"><span class="stage-chip">${icon('layers', 13)} Rule → ontology → history → kinship</span></div>` : '';
  const editing = `<span class="stage-note">${state.workspace !== 'personal'
    ? `${icon('edit', 12)} Guided example · <button class="link-button" data-action="reset-case">Reset case</button>`
    : `${icon('lock', 12)} Your tree`}${view.storage ? ` · <span class="storage-status">${e(view.storage)}</span>` : ''}${view.offline ? ` · <span class="offline-note">${e(view.offline)}</span>` : ''}</span>`;
  const canvas = mode === 'strata'
    ? `<div class="strata-host" data-strata aria-label="Five stacked graph layers rendered in 3D"></div>`
    : `${chips}${renderGraph(state, view)}`;
  const open = name => view.popover === name ? 'open' : '';
  return `<section class="stage" aria-labelledby="family-graph-title" data-mode="${mode}">
    <header class="stage-bar">
      <div class="stage-id">
        <details class="popover family-switch" data-popover="families" ${open('families')}>
          <summary aria-label="${e(graphTitle(state, owner))} family graph. Switch family">
            <h2 id="family-graph-title">${e(graphTitle(state, owner))} family <em>graph</em></h2>
            <span class="switch-chevron" aria-hidden="true">${icon('chevron', 16)}</span>
          </summary>
          <div class="popover-panel" role="group" aria-label="Families">${view.familyMenu ?? ''}</div>
        </details>
        ${editing}
      </div>
      <div class="stage-tools">
        <details class="popover people-pop" data-popover="people" ${open('people')}>
          <summary>${icon('users', 15)} People <b class="count">${state.people.length}</b></summary>
          <div class="popover-panel" role="group" aria-label="People">${view.peopleMenu ?? ''}</div>
        </details>
        <div class="stage-modes" role="group" aria-label="Graph view">
          <button data-action="stage-mode" data-id="ramas" aria-pressed="${mode === 'ramas'}">${icon('route', 13)} Directed rule</button>
          <button data-action="stage-mode" data-id="naive" aria-pressed="${mode === 'naive'}">${icon('swap', 13)} Naive walk</button>
          <button data-action="stage-mode" data-id="strata" aria-pressed="${mode === 'strata'}">${icon('layers', 13)} Layers 3D</button>
        </div>
        <button class="stage-add" data-action="add-relative" data-id="${e(view.selected || '')}">${icon('users', 14)} Add relative</button>
        <button class="details-toggle" data-action="toggle-details" aria-pressed="${!view.detailsHidden}" aria-label="${view.detailsHidden ? 'Show' : 'Hide'} the details panel" title="${view.detailsHidden ? 'Show' : 'Hide'} details">${icon('grid', 15)}</button>
      </div>
    </header>
    <div class="stage-canvas">${canvas}${mode === 'strata' ? '' : renderLegend(view.popover === 'legend') + ZOOM_TOOLS}</div>
  </section>`;
}

export { ancestryLabels as ancestryText };
