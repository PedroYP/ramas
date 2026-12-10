import { escape as e } from '../ui/icons.js';
import { ageOf } from '../family/editor.js';
import { stageLayout, uncertainSibling } from '../ui/stage/graph-stage.js';

// A printable pedigree in the standard notation of the National Society of Genetic
// Counselors (NSGC): square male, circle female, diamond sex not recorded, filled
// when a condition is shared in this brief, slash when deceased, arrow at the patient,
// brackets and a dashed line for adoption.
// The brief stores only geometry and the words it shows: no internal ids, and names
// only when the person chose to include them.

const SIZE = 26;
const LINE = 12;
const SPACING = 140;
const MAX_STEPS = 4;
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const word = (sex, female, male, neutral) => sex === 'f' ? female : sex === 'm' ? male : neutral;

// Short lines so neighbouring labels do not overlap.
function wrap(text, width = 21) {
  const lines = [];
  for (const part of String(text).split(' ')) {
    const last = lines.at(-1);
    if (last && (last + ' ' + part).length <= width) lines[lines.length - 1] = last + ' ' + part;
    else lines.push(part);
  }
  return lines;
}

// Everyone within four parent or child steps of the patient (parents, grandparents,
// aunts, uncles, first cousins, children, grandchildren), plus the patient's partners.
function circle(state, patientId) {
  const links = new Map(state.people.map(person => [person.id, new Set()]));
  for (const edge of state.edges || []) {
    links.get(edge.parent)?.add(edge.child);
    links.get(edge.child)?.add(edge.parent);
  }
  const steps = new Map([[patientId, 0]]);
  const queue = [patientId];
  while (queue.length) {
    const id = queue.shift();
    if (steps.get(id) === MAX_STEPS) continue;
    for (const next of links.get(id) || []) {
      if (!steps.has(next)) { steps.set(next, steps.get(id) + 1); queue.push(next); }
    }
  }
  for (const {left, right} of state.partners || []) {
    if (left === patientId) steps.set(right, 1);
    if (right === patientId) steps.set(left, 1);
  }
  return new Set(steps.keys());
}

// The words for how someone is related to the patient, also used by the brief's
// signals when names are left out.
export function relationshipToPatient(person, {state, patientId, relation}) {
  const role = relation?.relationship;
  if (role && role !== 'blood relative') return role;
  const pair = [person.id, patientId];
  if ((state.partners || []).some(({left, right}) => pair.includes(left) && pair.includes(right))) return 'partner';
  const edges = state.edges || [];
  const adopted = edges.find(edge => edge.kind === 'adoptive' && pair.includes(edge.parent) && pair.includes(edge.child));
  if (adopted) return adopted.child === patientId ? 'adoptive parent' : 'adopted child';
  const sibling = uncertainSibling(person, {...state, profile:patientId});
  if (sibling) return sibling.kin;
  // In-laws through the patient's partner.
  const partners = (state.partners || []).flatMap(({left, right}) => left === patientId ? [right] : right === patientId ? [left] : []);
  for (const partner of partners) {
    if (edges.some(edge => edge.parent === person.id && edge.child === partner)) return 'partner’s ' + word(person.sex, 'mother', 'father', 'parent');
    const theirs = edges.filter(edge => edge.child === partner).map(edge => edge.parent);
    if (theirs.length && edges.some(edge => edge.child === person.id && theirs.includes(edge.parent))) return 'partner’s ' + word(person.sex, 'sister', 'brother', 'sibling');
  }
  return role ? 'relative' : 'family member';
}

function ageText(person) {
  const age = ageOf(person);
  if (person.deceased) return age === null ? 'Deceased' : `Died at ${age}`;
  return age === null ? '' : `${age} y`;
}

// affected: Map personId -> ['Breast cancer, 45', ...], only what this brief shares.
export function buildGenogram({state, patientId, relationships = [], affected = new Map(), includeNames = false}) {
  const included = circle(state, patientId);
  const people = state.people.filter(person => included.has(person.id));
  if (people.length < 2) return null;
  const relationById = new Map(relationships.map(row => [row.id, row]));
  const layout = stageLayout(state);
  const edges = state.edges || [];

  const labels = new Map(people.map(person => {
    const self = person.id === patientId;
    const role = self ? 'patient' : relationshipToPatient(person, {state, patientId, relation:relationById.get(person.id)});
    const text = [];
    if (self || includeNames) text.push(person.name);
    text.push(...wrap(capital(role)));
    const age = ageText(person);
    if (age) text.push(age);
    return [person.id, {lines:text, conditions:(affected.get(person.id) || []).flatMap(line => wrap(line))}];
  }));

  // Couples: two included parents of the same child, or a recorded partnership.
  const couples = new Map();
  const pairKey = (a, b) => [a, b].sort().join('|');
  for (const {left: a, right: b} of state.partners || []) {
    if (included.has(a) && included.has(b)) couples.set(pairKey(a, b), [a, b]);
  }
  const families = new Map();
  for (const child of people) {
    const parentEdges = edges.filter(edge => edge.child === child.id && included.has(edge.parent));
    if (!parentEdges.length) continue;
    const parents = parentEdges.map(edge => edge.parent).sort();
    if (parents.length === 2) couples.set(pairKey(...parents), parents);
    const key = parents.join('|');
    if (!families.has(key)) families.set(key, {parents, children:[]});
    families.get(key).children.push({id:child.id, adoptive:parentEdges.every(edge => edge.kind === 'adoptive')});
  }

  // Rows follow the family graph's generations; the order inside a row follows the
  // family graph too, packed at a fixed spacing with children under their parents.
  const stageRows = [...new Set(people.map(person => layout.centers[person.id][1]))].sort((a, b) => a - b);
  const at = new Map();
  const rows = [];
  let y = 30 + SIZE / 2;
  for (const stageY of stageRows) {
    const row = people.filter(person => layout.centers[person.id][1] === stageY)
      .sort((a, b) => layout.centers[a.id][0] - layout.centers[b.id][0]);
    let previous = -Infinity;
    for (const person of row) {
      const parents = edges.filter(edge => edge.child === person.id && at.has(edge.parent)).map(edge => at.get(edge.parent)[0]);
      const wanted = parents.length ? parents.reduce((sum, x) => sum + x, 0) / parents.length : 0;
      const x = Math.max(wanted, previous + SPACING, SPACING / 2 + 20);
      at.set(person.id, [Math.round(x), Math.round(y)]);
      previous = x;
    }
    rows.push(row.map(person => person.id));
    const tallest = Math.max(...row.map(person => labels.get(person.id).lines.length + labels.get(person.id).conditions.length));
    y += SIZE + tallest * LINE + 50;
  }
  // Then, from the bottom up, centre each couple over its children. People only move
  // right, together with everyone after them in the row, so the spacing holds.
  for (let index = rows.length - 2; index >= 0; index--) {
    const row = rows[index];
    const pairs = [...families.values()].filter(family => family.parents.length === 2 && family.parents.every(id => row.includes(id)))
      .sort((a, b) => Math.min(...a.parents.map(id => row.indexOf(id))) - Math.min(...b.parents.map(id => row.indexOf(id))));
    for (const {parents, children} of pairs) {
      const kids = children.map(child => at.get(child.id)[0]);
      const delta = Math.round((Math.min(...kids) + Math.max(...kids)) / 2 - (at.get(parents[0])[0] + at.get(parents[1])[0]) / 2);
      if (delta <= 0) continue;
      for (const id of row.slice(Math.min(...parents.map(id => row.indexOf(id))))) at.set(id, [at.get(id)[0] + delta, at.get(id)[1]]);
    }
  }

  const segments = [];
  const half = SIZE / 2;
  for (const [a, b] of couples.values()) {
    const [p, q] = [at.get(a), at.get(b)].sort((m, n) => m[0] - n[0]);
    segments.push([p[0] + half, p[1], q[0] - half, q[1], 0]);
  }
  for (const {parents, children} of families.values()) {
    const points = parents.map(id => at.get(id));
    const kids = children.map(child => ({...child, point:at.get(child.id)}));
    const sibship = Math.min(...kids.map(kid => kid.point[1])) - half - 16;
    const allAdopted = kids.every(kid => kid.adoptive) ? 1 : 0;
    let top;
    if (points.length === 2) top = [Math.round((points[0][0] + points[1][0]) / 2), Math.round((points[0][1] + points[1][1]) / 2)];
    else {
      // One recorded parent: the line leaves from the side, away from any partner,
      // so it does not run through the parent's labels.
      const [px, py] = points[0];
      const partnerRight = [...couples.values()].some(([a, b]) => [a, b].includes(parents[0]) && at.get(a === parents[0] ? b : a)[0] > px);
      const side = partnerRight && px - SPACING / 2 >= 0 ? -1 : 1;
      top = [Math.round(px + side * SPACING / 2), py];
      segments.push(side < 0 ? [top[0], py, px - half, py, allAdopted] : [px + half, py, top[0], py, allAdopted]);
    }
    segments.push([top[0], top[1], top[0], sibship, allAdopted]);
    const span = [top[0], ...kids.map(kid => kid.point[0])];
    if (Math.max(...span) > Math.min(...span)) segments.push([Math.min(...span), sibship, Math.max(...span), sibship, allAdopted]);
    for (const kid of kids) segments.push([kid.point[0], sibship, kid.point[0], kid.point[1] - half, kid.adoptive ? 1 : 0]);
  }

  const symbols = people.map(person => {
    const [x, py] = at.get(person.id);
    return {x, y:py, sex:['f', 'm'].includes(person.sex) ? person.sex : 'u',
      deceased:!!person.deceased, patient:person.id === patientId,
      adopted:edges.some(edge => edge.child === person.id && edge.kind === 'adoptive'),
      affected:(affected.get(person.id) || []).length > 0, ...labels.get(person.id)};
  });
  return {width:Math.max(...symbols.map(item => item.x)) + 70, height:Math.round(y - 30), symbols, lines:segments};
}

const n = value => Number.isFinite(Number(value)) ? Math.round(Number(value) * 10) / 10 : 0;

function symbolSvg(item) {
  const x = n(item.x), y = n(item.y), h = SIZE / 2;
  const fill = item.affected ? 'currentColor' : 'none';
  const shape = item.sex === 'm' ? `<rect x="${x - h}" y="${y - h}" width="${SIZE}" height="${SIZE}" fill="${fill}"/>`
    : item.sex === 'f' ? `<circle cx="${x}" cy="${y}" r="${h}" fill="${fill}"/>`
    : `<path d="M${x} ${y - h - 2}L${x + h + 2} ${y}L${x} ${y + h + 2}L${x - h - 2} ${y}Z" fill="${fill}"/>`;
  const slash = item.deceased ? `<path d="M${x - h - 6} ${y + h + 6}L${x + h + 6} ${y - h - 6}"/>` : '';
  const brackets = item.adopted ? `<path d="M${x - h - 5} ${y - h - 4}h-4v${SIZE + 8}h4M${x + h + 5} ${y - h - 4}h4v${SIZE + 8}h-4" fill="none"/>` : '';
  const arrow = item.patient ? `<path d="M${x - h - 22} ${y + h + 16}L${x - h - 4} ${y + h + 1}" marker-end="url(#genogram-arrow)"/>` : '';
  const words = [...(item.lines || []).map((line, index) => [line, index === 0 ? 'genogram-name' : '']),
    ...(item.conditions || []).map(line => [line, 'genogram-condition'])];
  const text = words.map(([line, kind], index) => `<text x="${x}" y="${y + h + 15 + index * LINE}"${kind ? ` class="${kind}"` : ''}>${e(line)}</text>`).join('');
  return `<g>${shape}${slash}${brackets}${arrow}${text}</g>`;
}

export function genogramSvg(data) {
  if (!data?.symbols?.length) return '';
  const lines = (data.lines || []).map(([x1, y1, x2, y2, dashed]) =>
    `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${dashed ? ' stroke-dasharray="4 3"' : ''}/>`).join('');
  const width = n(data.width), height = n(data.height);
  return `<figure class="genogram"><div class="genogram-scroll"><svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Family tree drawing in standard pedigree notation">
    <defs><marker id="genogram-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8Z" fill="currentColor" stroke="none"/></marker></defs>
    <g class="genogram-lines">${lines}</g><g class="genogram-people">${data.symbols.map(symbolSvg).join('')}</g></svg></div>
    <p class="genogram-hint">Swipe sideways to see the whole tree.</p>
    <figcaption><span><i class="key-male"></i>Male</span><span><i class="key-female"></i>Female</span><span><i class="key-unknown"></i>Sex not recorded</span>
    <span><i class="key-affected"></i>Condition shared in this brief</span><span><i class="key-deceased"></i>Deceased</span><span>↗ Patient</span><span>[ ] Adopted</span></figcaption></figure>`;
}
