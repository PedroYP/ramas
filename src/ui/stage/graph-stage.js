import { escape as e, icon } from '../icons.js';
import { KINSHIP_PATHS, SIGNAL_EVIDENCE, UNDIRECTED_PATHS } from '../../family/queries.js';
import { conditionLabel } from '../../family/catalog.js';

// Rosa's example keeps hand-placed positions; personal trees use generation rows.
const DEMO = {
  elena:[300,78], mateo:[520,78], tomas:[130,215], rosa:[410,215],
  luis:[620,215], irene:[790,215], ana:[130,352], mia:[515,352],
};
const R = 21;
const CARDIO = new Set(['fh', 'high-cholesterol', 'heart-disease', 'stroke']);
const METABOLIC = new Set(['type2-diabetes']);

export function categoryOf(condition) {
  return CARDIO.has(condition) ? 'cardio' : METABOLIC.has(condition) ? 'metabolic' : 'onco';
}

export function stageLayout(state) {
  if (state.workspace !== 'personal') return {centers:DEMO, width:900, height:420, rows:[78, 215, 352]};
  const parents = new Map(state.people.map(person => [person.id, []]));
  for (const edge of state.edges) parents.get(edge.child)?.push(edge.parent);
  const byId = new Map(state.people.map(person => [person.id, person]));
  const levels = new Map();
  const level = id => {
    if (levels.has(id)) return levels.get(id);
    const depth = Math.max(byId.get(id)?.generation || 0, ...(parents.get(id) || []).map(parent => level(parent) + 1));
    levels.set(id, depth);
    return depth;
  };
  const rows = new Map();
  for (const person of state.people) {
    const depth = level(person.id);
    if (!rows.has(depth)) rows.set(depth, []);
    rows.get(depth).push(person);
  }
  const ranks = [...rows.keys()].sort((a, b) => a - b);
  const width = Math.max(640, ...[...rows.values()].map(row => row.length * 170 + 80));
  const height = Math.max(300, ranks.length * 137 + 60);
  const centers = {};
  const ys = [];
  ranks.forEach((rank, index) => {
    const y = 78 + index * 137;
    ys.push(y);
    rows.get(rank).forEach((person, i, row) => { centers[person.id] = [width / 2 + (i - (row.length - 1) / 2) * 170, y]; });
  });
  return {centers, width, height, rows:ys};
}

// Status relative to the index person's cascade, shown with words as well as color.
export function statusOf(person, state) {
  if (person.id === state.profile) return {code:'index', label:'Index case'};
  if (state.candidates.some(item => item.id === person.id)) return {code:'eligible', label:'Eligible for a notice'};
  const excluded = state.excluded.find(item => item.id === person.id);
  if (excluded?.code === 'unknown_history') return {code:'incomplete', label:'History incomplete'};
  if (excluded?.code === 'case_unconfirmed') return {code:'outside', label:'Awaiting confirmed index history'};
  if (excluded?.code === 'restricted_branch') return {code:'outside', label:'Outside permitted branches'};
  return {code:'outside', label:'Outside the contact rule'};
}

export function roleOf(person, state) {
  if (person.id === state.profile) return 'Index case';
  const relation = (state.relationships || []).find(item => item.id === person.id);
  if (relation) return relation.relationship;
  if ((state.partners || []).some(({left, right}) => [left, right].includes(person.id) && [left, right].includes(state.profile))) return 'partner';
  return 'family connection';
}

export function conditionsOf(personId, state) {
  const list = (state.observations || []).filter(item => item.personId === personId && !item.privateRequest)
    .map(item => ({condition:item.condition, onsetAge:item.onsetAge}));
  if (personId === state.profile && state.evidence?.confirmed) {
    list.unshift({condition:state.evidence.conditionId || 'fh', onsetAge:null, index:true});
  }
  return list;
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

function conditionRing(list) {
  if (!list.length) return '';
  const gap = list.length > 1 ? 0.32 : 0;
  const span = (Math.PI * 2) / list.length;
  return list.map((item, i) => {
    const start = -Math.PI / 2 + i * span + gap / 2;
    const end = list.length === 1 ? start + Math.PI * 1.999 : start + span - gap;
    return `<path class="cond-arc ${categoryOf(item.condition)}" d="${arc(0, 0, 27, start, end)}"><title>${e(conditionLabel(item.condition))}${item.onsetAge != null ? ' at ' + e(item.onsetAge) : ''}</title></path>`;
  }).join('');
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export function renderGraph(state, view) {
  const {centers, width, height, rows} = stageLayout(state);
  const personal = state.workspace === 'personal';
  const loc = id => centers[id];
  const routeSegments = segmentsOf(view.path?.length ? [view.path] : []);
  const evidence = view.evidence || [];
  const evidenceSegments = segmentsOf(evidence.flatMap(item => item.paths || [item.path]).filter(Boolean));
  const evidenceIds = new Set(evidence.map(item => item.relative));
  const leaks = view.mode === 'naive' ? (view.naive?.leaks || []) : [];
  const leakSegments = segmentsOf(view.mode === 'naive' ? (view.naive?.results || []).map(row => row.path) : []);
  const leakIds = new Set(leaks.map(item => item.id));

  const guides = rows.map((y, i) => `<line class="gen-guide" x1="0" x2="${width}" y1="${y}" y2="${y}"/>
    <text class="gen-label" x="12" y="${y - 30}">Generation ${ROMAN[i] || i + 1}</text>`).join('');
  const ordered = [...state.edges].sort((a, b) => {
    const rank = edge => (routeSegments.has(key(edge.parent, edge.child)) ? 2 : 0) + (evidenceSegments.has(key(edge.parent, edge.child)) ? 1 : 0);
    return rank(a) - rank(b);
  });
  const links = ordered.map(edge => {
    const d = edgePath(loc(edge.parent), loc(edge.child));
    const k = key(edge.parent, edge.child);
    const classes = ['edge', edge.kind === 'adoptive' ? 'adoptive' : '', routeSegments.has(k) ? 'in-path' : '',
      evidenceSegments.has(k) ? 'evidence-path' : '', leakSegments.has(k) ? 'leak-path' : ''].filter(Boolean).join(' ');
    const flow = edge.kind === 'biological' ? `<path class="edge-flow" d="${d}" aria-hidden="true"/>` : '';
    return `<path class="${classes}" data-parent="${e(edge.parent)}" data-child="${e(edge.child)}" d="${d}"/>${flow}`;
  }).join('');
  const partners = (state.partners || []).map(({left, right}) => {
    const [x1, y1] = loc(left), [x2, y2] = loc(right);
    const dir = x2 >= x1 ? 1 : -1;
    const lift = Math.min(36, Math.abs(x2 - x1) / 4);
    return `<path class="partner-line" d="M${x1 + dir * R} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - lift} ${x2 - dir * R} ${y2}"/>`;
  }).join('');
  const nodes = state.people.map(person => {
    const [x, y] = loc(person.id);
    const status = statusOf(person, state);
    const role = roleOf(person, state);
    const leaked = leakIds.has(person.id);
    const name = personal && [...person.name].length > 14 ? [...person.name].slice(0, 13).join('') + '…' : person.name;
    const classes = ['person-node', 'status-' + status.code, status.code === 'index' ? 'index-node' : '',
      person.id === view.selected ? 'picked' : '', evidenceIds.has(person.id) ? 'evidence' : '', leaked ? 'leaked' : ''].filter(Boolean).join(' ');
    const roleText = leaked ? 'naive walk reaches' : role;
    return `<g class="${classes}" transform="translate(${x} ${y})" role="button" tabindex="0" data-action="person" data-id="${e(person.id)}"
      aria-pressed="${person.id === view.selected}" aria-label="View ${e(person.name)}, ${e(role)} · ${e(status.label)}">
      <title>${e(person.name)} · ${e(role)} · ${e(status.label)}</title>
      <circle class="orb-halo" r="33"/>
      ${conditionRing(conditionsOf(person.id, state))}
      <circle class="orb" r="${R}"/><circle class="orb-core" r="${R - 3}"/>
      <text class="orb-initial" y="5.5">${e([...person.name][0] || '?')}</text>
      <text class="orb-name" y="${R + 22}">${e(name)}</text>
      <text class="orb-role" y="${R + 35}">${e(roleText)}</text>
    </g>`;
  }).join('');
  return `<div class="genealogy-scroll ${personal ? 'editable-canvas' : ''}" tabindex="0" role="region" aria-label="Interactive family graph. Use the keyboard to explore each person.">
    <svg class="genealogy" viewBox="0 0 ${width} ${height}" role="group" aria-label="Family relationship graph" data-width="${width}" data-height="${height}">
      <defs>
        <filter id="glow" filterUnits="userSpaceOnUse" x="-60" y="-60" width="${width + 120}" height="${height + 120}"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <radialGradient id="orbCore" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#1c4a3d"/><stop offset="1" stop-color="#081310"/></radialGradient>
      </defs>
      ${guides}${partners}${links}<g class="pulse-layer"></g>${nodes}
    </svg></div>`;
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

export function renderCypher(kind, meta = {}) {
  const {title, query} = QUERIES[kind];
  const lines = query.trim().split('\n').filter(line => !/^\s*\/\//.test(line));
  const body = lines.map(line => `<span data-phase="${phaseOf(line)}">${e(line).replace(KEYWORDS, '<b class="kw">$1</b>') || ' '}</span>`).join('');
  const stats = [meta.params ? Object.entries(meta.params).map(([k, v]) => '$' + k + ' = ' + JSON.stringify(v)).join(', ') : '',
    meta.rowCount != null ? meta.rowCount + ' rows' : '', meta.elapsedMs != null ? meta.elapsedMs.toFixed(1) + ' ms in the worker' : '']
    .filter(Boolean).join(' · ');
  return `<details class="query-panel" open data-query="${kind}"><summary><span>${icon('layers', 13)} See the Cypher · ${e(title)}</span><span class="query-meta">Relate WASM</span></summary>
    <pre class="cypher" aria-label="Cypher statement">${body}</pre>
    ${stats ? `<p class="query-meta" style="padding:0 12px 10px;margin:0">${e(stats)}</p>` : ''}</details>`;
}

const VERDICT_TEXT = {signal:'Signal', incomplete:'Incomplete', no_signal:'No signal'};

export function renderSignals(state, view) {
  const person = state.people.find(item => item.id === view.selected);
  const data = view.signals;
  if (!person) return '';
  if (!data || data.subject !== person.id) return `<div class="readout-head"><h3>${e(person.name)}’s family history</h3></div><p class="readout-note">Reading the graph…</p>`;
  const cards = data.signals.map(signal => {
    const evidence = signal.evidence?.length && signal.verdict !== 'no_signal';
    const source = signal.guidelines?.find(item => item.url?.startsWith('https://'));
    return `<article class="signal-card verdict-${signal.verdict} ${view.activeSignal === signal.id ? 'active' : ''}" data-signal="${e(signal.id)}">
      <div class="signal-top"><h4>${e(signal.label)}</h4><span class="verdict ${signal.verdict}">${VERDICT_TEXT[signal.verdict]}</span></div>
      <p>${e(signal.summary)}</p>
      ${signal.verdict !== 'no_signal' && signal.action ? `<p>${e(signal.action)}</p>` : ''}
      ${signal.missing?.length ? `<p class="missing">Missing: ${e(signal.missing.join(' · '))}</p>` : ''}
      <div class="signal-actions">
        ${evidence ? `<button data-action="signal" data-id="${e(signal.id)}" aria-pressed="${view.activeSignal === signal.id}">${icon('route', 12)} Trace through the layers</button>` : ''}
        ${source ? `<a href="${e(source.url)}" target="_blank" rel="noopener noreferrer">${e(source.title.split(' · ')[0].split(' (')[0])} ${icon('external', 11)}</a>` : ''}
      </div></article>`;
  }).join('');
  const raised = data.signals.filter(item => item.verdict === 'signal').length;
  return `<div class="readout-head"><h3>${e(person.name)}’s family history</h3><small>${raised} of ${data.signals.length} signals</small></div>
    ${cards}
    <p class="readout-note">Each rule transcribes a published criterion and has not been clinically reviewed. A signal suggests a conversation with a clinician, never a diagnosis. No signal never means low risk.</p>`;
}

export function renderStage(state, view) {
  const owner = state.people.find(person => person.id === state.profile);
  const mode = view.mode || 'ramas';
  const naive = view.naive;
  const chips = mode === 'naive' && naive ? `<div class="stage-overlay" aria-live="polite">
      <span class="stage-chip">Naive walk reaches <b>${naive.results.length}</b></span>
      <span class="stage-chip ok">Directed rule: <b>${naive.ramas.length}</b> eligible</span>
      <span class="stage-chip leak"><b>+${naive.leaks.length}</b> the rule would not suggest: ${e(naive.leaks.map(item => item.name).join(', ') || 'none')}</span></div>`
    : view.activeSignal && view.evidence?.length ? `<div class="stage-overlay" aria-live="polite"><span class="stage-chip">${icon('layers', 13)} Rule → ontology → history → kinship</span></div>` : '';
  const queryKind = mode === 'naive' ? 'naive' : view.activeSignal ? 'signals' : 'kinship';
  const meta = queryKind === 'signals' ? view.signals : queryKind === 'naive' ? naive?.meta : view.kinshipMeta;
  const canvas = mode === 'strata'
    ? `<div class="strata-host" data-strata aria-label="Four stacked graph layers rendered in 3D"></div>
       <div class="stage-legend" role="group" aria-label="People">${state.people.map(person => `<button class="text-button" data-action="person" data-id="${e(person.id)}" aria-pressed="${person.id === view.selected}" style="color:#c9f9ec">${e(person.name)}</button>`).join('')}</div>`
    : `${chips}${renderGraph(state, view)}
      <div class="stage-legend" aria-label="Legend">
        <span><i></i>Biological parentage · flows parent to child</span><span><i class="adoptive"></i>Adoptive</span><span><i class="partner"></i>Partner</span>
        <span><i class="dot eligible"></i>Eligible</span><span><i class="dot incomplete"></i>History incomplete</span><span><i class="dot outside"></i>Outside the rule</span>
        <span><i class="dot cardio"></i>Cardiometabolic history</span><span><i class="dot onco"></i>Cancer history</span></div>`;
  return `<section class="stage" aria-labelledby="family-graph-title" data-mode="${mode}">
    <header class="stage-bar">
      <div><span class="stage-eyebrow"><i></i> Relate graph · 4 layers · on this device</span>
        <h2 id="family-graph-title">${e(owner?.name || 'Your')}’s family <em>graph</em></h2></div>
      <div class="stage-modes" role="group" aria-label="Graph view">
        <button data-action="stage-mode" data-id="ramas" aria-pressed="${mode === 'ramas'}">${icon('route', 13)} Directed rule</button>
        <button data-action="stage-mode" data-id="naive" aria-pressed="${mode === 'naive'}">${icon('swap', 13)} Naive walk</button>
        <button data-action="stage-mode" data-id="strata" aria-pressed="${mode === 'strata'}">${icon('layers', 13)} Layers 3D</button>
      </div>
    </header>
    <div class="stage-body">
      <div class="stage-canvas">${canvas}</div>
      <aside class="stage-readout" aria-label="Family history signals and Cypher">
        ${renderSignals(state, view)}
        ${renderCypher(queryKind, meta || {})}
      </aside>
    </div>
  </section>`;
}
