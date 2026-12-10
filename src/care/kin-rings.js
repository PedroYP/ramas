import { escape as e } from '../ui/icons.js';
import { avatarUrl } from '../ui/brand.js';
import { conditionGlyph } from '../ui/stage/glyphs.js';
import { conditionLabel } from './summary.js';
import { relationshipToPatient } from './genogram.js';

// The visit's family picker: the patient in the centre, first-degree relatives on the
// first ring, second-degree on the next, further blood relatives beyond them, and the
// rest of the family (partners, in-laws, adoption) on a dashed outer ring. Lighting a
// relative shares every entry of theirs that may be shared.
const RINGS = [
  {key:'first', label:'First-degree'},
  {key:'second', label:'Second-degree'},
  {key:'further', label:'Further blood relatives'},
  {key:'other', label:'Not blood relatives', dashed:true},
];
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

// kinship: {candidates, excluded} from the kinship rule; entries: what may be shared.
export function kinRings({state, patientId, kinship, entries}) {
  const byPerson = new Map();
  for (const entry of entries) {
    if (!byPerson.has(entry.personId)) byPerson.set(entry.personId, []);
    byPerson.get(entry.personId).push(entry);
  }
  const candidates = new Map((kinship?.candidates || []).map(item => [item.id, item]));
  const excluded = new Map((kinship?.excluded || []).map(item => [item.id, item]));
  const rings = RINGS.map(ring => ({...ring, people:[]}));
  for (const person of state.people) {
    if (person.id === patientId) continue;
    const candidate = candidates.get(person.id);
    const code = excluded.get(person.id)?.code;
    let ring = 3, uncertain = false, words;
    if (candidate) { ring = candidate.degree === 1 ? 0 : 1; words = candidate.relationship; }
    else if (code === 'unknown_history') {
      // One parent is unknown: first or second degree, so it sits on the second ring, marked.
      ring = 1; uncertain = true; words = relationshipToPatient(person, {state, patientId, relation:{relationship:'blood relative'}});
    } else if (code === 'outside_scope') { ring = 2; words = relationshipToPatient(person, {state, patientId, relation:{relationship:'blood relative'}}); }
    else words = relationshipToPatient(person, {state, patientId});
    rings[ring].people.push({person, words, uncertain, entries:byPerson.get(person.id) || []});
  }
  for (const ring of rings) {
    ring.people.sort((a, b) => (a.person.generation ?? 0) - (b.person.generation ?? 0) || a.person.name.localeCompare(b.person.name, 'en'));
  }
  return {patient:state.people.find(person => person.id === patientId), own:byPerson.get(patientId) || [], rings:rings.filter(ring => ring.people.length)};
}

const labelsOf = entries => [...new Set(entries.map(entry => conditionLabel(entry.condition)))];

function node(item, x, y, selected) {
  const ids = item.entries.map(entry => entry.id);
  const chosen = ids.filter(id => selected.has(id)).length;
  const state = !ids.length ? 'false' : chosen === ids.length ? 'true' : chosen ? 'mixed' : 'false';
  const labels = labelsOf(item.entries);
  const glyphs = [...new Set(item.entries.map(entry => entry.condition))].slice(0, 3).map(id => conditionGlyph(id, 13)).join('');
  const words = capital(item.words) + (item.uncertain ? ' (one parent not recorded)' : '');
  const name = e(item.person.name);
  const label = ids.length ? `${item.person.name} · ${labels.join(', ')} · ${words}` : `${item.person.name} · ${words} · no history to share`;
  return `<button type="button" class="kin-node${state !== 'false' ? ' on' : ''}${state === 'mixed' ? ' partial' : ''}${item.uncertain ? ' uncertain' : ''}${item.person.deceased ? ' deceased' : ''}"
    role="checkbox" aria-checked="${state}" aria-label="${e(label)}" title="${e(label)}" style="--x:${x.toFixed(3)};--y:${y.toFixed(3)}"
    ${ids.length ? `data-entries="${e(ids.join(' '))}"` : 'disabled'} data-person="${e(item.person.id)}">
    <img src="${e(avatarUrl(item.person))}" alt="" width="40" height="40" loading="lazy" decoding="async">${item.uncertain ? '<i class="kin-doubt" aria-hidden="true">?</i>' : ''}
    <span class="kin-name">${name}</span>${glyphs ? `<span class="kin-glyphs" aria-hidden="true">${glyphs}</span>` : ''}</button>`;
}

export function renderKinRings(model, {selected, pickerOpen = false, people = []}) {
  const count = model.rings.length;
  const radius = index => count === 1 ? 0.62 : 0.43 + index * (0.45 / (count - 1));
  // A gap at the top of each ring keeps its label clear. Each ring then turns by the
  // offset that keeps its people furthest, in angle, from the people on the ring inside.
  const gap = 64;
  const apart = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  let inner = [];
  const rings = model.rings.map((ring, index) => {
    const r = radius(index);
    const step = (360 - gap) / ring.people.length;
    const anglesFor = shift => ring.people.map((_, i) => -90 + gap / 2 + (i + 0.5) * step + shift);
    let best = 0, bestScore = -1;
    for (let k = -3; k <= 3 && inner.length; k++) {
      const shift = k * step / 8;
      const score = Math.min(...anglesFor(shift).flatMap(a => inner.map(b => apart(a, b))));
      if (score > bestScore) { bestScore = score; best = shift; }
    }
    const angles = anglesFor(best);
    inner = angles;
    const nodes = ring.people.map((item, i) => {
      const angle = angles[i] * Math.PI / 180;
      return node(item, r * Math.cos(angle), r * Math.sin(angle), selected);
    }).join('');
    return {r, ring, nodes};
  });
  const patient = model.patient;
  const circles = rings.map(({r, ring}) => `<circle r="${r.toFixed(3)}" class="${ring.dashed ? 'kin-ring dashed' : 'kin-ring'}"/>`).join('');
  const tags = rings.map(({r, ring}) => `<span class="kin-tag${ring.dashed ? ' dashed' : ''}" style="--y:${(-r).toFixed(3)}">${e(ring.label)}</span>`).join('');
  const own = model.own.map(entry => {
    const on = selected.has(entry.id);
    return `<button type="button" class="kin-chip${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" data-entries="${e(entry.id)}"
      aria-label="${e(`${patient?.name ?? 'Patient'} · ${conditionLabel(entry.condition)} · your own history`)}">${conditionGlyph(entry.condition, 14)}${e(conditionLabel(entry.condition))}</button>`;
  }).join('');
  const picked = model.rings.flatMap(ring => ring.people.flatMap(item => item.entries.filter(entry => selected.has(entry.id))
    .map(entry => `<li><span>${e(capital(item.words))} · ${e(conditionLabel(entry.condition))}</span>
      <button type="button" class="kin-remove" data-unselect="${e(entry.id)}" aria-label="Leave ${e(conditionLabel(entry.condition))} of ${e(item.person.name)} out of the brief">×</button></li>`))).join('');
  const picker = pickerOpen ? `<div class="kin-picker" role="dialog" aria-label="Choose who the visit is for">${people.map(person =>
    `<button type="button" data-center="${e(person.id)}" ${person.id === patient?.id ? 'aria-current="true"' : ''}><img src="${e(avatarUrl(person))}" alt="" width="28" height="28" loading="lazy">${e(person.name)}</button>`).join('')}</div>` : '';
  return `<div class="kin-wrap">
    <div class="kin-rings" role="group" aria-label="Relatives whose history to share">
      <svg class="kin-lines" viewBox="-1 -1 2 2" aria-hidden="true">${circles}</svg>${tags}
      ${rings.map(item => item.nodes).join('')}
      <button type="button" class="kin-center" data-center-toggle aria-expanded="${pickerOpen}" aria-label="The visit is for ${e(patient?.name ?? '')}. Choose another person">
        <img src="${e(patient ? avatarUrl(patient) : '')}" alt="" width="64" height="64"><b>${e(patient?.name ?? '')}</b><small>Change</small></button>
      ${picker}
    </div>
    <p class="field-note">Tap a relative to light them up: their history goes into the brief. Tap the centre to prepare the visit for someone else.</p>
    ${own ? `<div class="kin-own"><span>Your own history</span>${own}</div>` : ''}
    ${picked ? `<ul class="kin-picked" aria-label="Relatives’ entries in the brief">${picked}</ul>` : ''}
  </div>`;
}
