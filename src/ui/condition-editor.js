import { escape as e, icon } from './icons.js';
import { RECORDABLE_CONDITIONS } from '../family/catalog.js';
import { conditionGlyph } from './stage/glyphs.js';

// Plain groups people recognise. Recognition rather than recall: every condition is
// visible with its icon, and the search narrows the list instead of replacing it.
const GROUPS = [
  ['Cancers', ['breast-cancer', 'ovarian-cancer', 'colorectal-cancer', 'endometrial-cancer', 'stomach-cancer',
    'pancreatic-cancer', 'prostate-cancer', 'small-bowel-cancer', 'urothelial-cancer']],
  ['Heart, brain and circulation', ['heart-disease', 'stroke']],
  ['Risk factors (they raise the chance of other conditions)', ['hypertension', 'high-cholesterol', 'type2-diabetes', 'pcos']],
  ['Inherited conditions confirmed by a genetic test', ['fh', 'hboc', 'lynch']],
];

export const SOURCE_CHOICES = [
  ['self-reported', 'I know this directly', 'It is about me, or I saw it myself.'],
  ['family-reported', 'A relative told me', 'Worth confirming at a visit.'],
  ['record-reviewed', 'From a medical record', 'A report, letter or test result.'],
];

const byId = new Map(RECORDABLE_CONDITIONS.map(item => [item.id, item]));

// choosePerson: opened from the clinical visit, where any family member can be chosen.
export function renderConditionEditor(state, personId, observationId, {choosePerson = false} = {}) {
  const person = state.people.find(item => item.id === personId);
  const saved = (state.observations || []).find(item => item.id === observationId);
  const chosen = saved?.condition ?? '';
  const source = saved?.source ?? 'family-reported';
  const unknownAge = saved ? saved.onsetAge == null : false;
  const grouped = GROUPS.map(([title, ids]) => `<fieldset class="condition-group"><legend>${e(title)}</legend><div class="condition-chips">
    ${ids.filter(id => byId.has(id)).map(id => {
      const item = byId.get(id);
      const names = [item.label, ...(item.aliases || [])].join(' ').toLowerCase();
      return `<label class="condition-chip" data-condition-chip="${e(id)}" data-names="${e(names)}">
        <input type="radio" name="condition" value="${e(id)}" ${id === chosen ? 'checked' : ''} required>
        ${conditionGlyph(id, 20)}<span>${e(item.label)}</span></label>`;
    }).join('')}</div></fieldset>`).join('');
  return `<span class="section-label">${icon('pulse', 15)} Health history</span>
    <h2 id="dialog-title">${saved ? 'Edit' : 'Add'} a health condition${choosePerson && !saved ? '' : ' for ' + e(person?.name ?? 'this person')}</h2>
    <p>Choose what was diagnosed. If you are unsure of the age, leave it unknown: rules that need it will ask.</p>
    <form class="tree-editor-form condition-form" data-form="condition" data-person="${e(personId)}" data-observation="${e(observationId ?? '')}">
      ${choosePerson && !saved ? `<label>Family member<select name="personId">${state.people.map(item => `<option value="${e(item.id)}" ${item.id === personId ? 'selected' : ''}>${e(item.name)}</option>`).join('')}</select></label>` : ''}
      <label class="condition-search">Search conditions<input name="condition-search" type="search" autocomplete="off"
        placeholder="e.g. colon cancer, diabetes, heart attack" aria-describedby="condition-search-note"></label>
      <p class="field-note" id="condition-search-note" data-search-note>Searches Relate’s full-text index, so common names and small typos work.</p>
      <div class="condition-groups" data-condition-groups>${grouped}</div>
      <p class="field-note" data-no-match hidden>No condition matches. Try another word, or choose from the list.</p>
      <div class="two-fields">
        <label>Age when it began<input name="onsetAge" type="number" inputmode="numeric" min="0" max="130" value="${e(saved?.onsetAge ?? '')}" ${unknownAge ? 'disabled' : ''}></label>
        <label class="care-check unknown-age"><input type="checkbox" name="ageUnknown" ${unknownAge ? 'checked' : ''}> Age unknown</label>
      </div>
      <fieldset class="source-choices"><legend>How do you know?</legend>
        ${SOURCE_CHOICES.map(([value, label, hint]) => `<label><input type="radio" name="source" value="${value}" ${value === source ? 'checked' : ''}>
          <span><b>${label}</b><small>${hint}</small></span></label>`).join('')}
      </fieldset>
      ${saved?.privateRequest
        ? '<label class="care-check"><input type="checkbox" name="visible" disabled> Private at the relative’s request</label>'
        : `<label class="care-check"><input type="checkbox" name="visible" ${saved?.visible === false ? '' : 'checked'}> Include in visit briefs for a clinician</label>`}
      <div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">Cancel</button>
        <button type="submit" class="primary-button">Save condition ${icon('arrow', 15)}</button></div>
    </form>`;
}

// Narrows the visible chips to the relevant matches, ordered by score with the best
// one marked, and reports when nothing matches. results: [{id, score}] from Relate.
export function filterConditions(form, results, term) {
  const groups = form.querySelector('[data-condition-groups]');
  const chips = [...groups.querySelectorAll('[data-condition-chip]')];
  const active = term.trim() !== '';
  const top = Math.max(0, ...results.map(item => item.score ?? 0));
  const kept = results.filter(item => item.score == null || item.score >= top * 0.4).map(item => item.id);
  const rank = new Map(kept.map((id, index) => [id, index]));
  groups.classList.toggle('searching', active);
  for (const chip of chips) {
    const position = rank.get(chip.dataset.conditionChip);
    chip.hidden = active && position === undefined;
    chip.style.order = active && position !== undefined ? String(position) : '';
    chip.classList.toggle('best', active && position === 0);
  }
  form.querySelector('[data-no-match]').hidden = !active || kept.length > 0;
  form.dataset.best = active ? kept[0] ?? '' : '';
}

// Used when the Relate index is not available: plain substring over names and aliases.
export function localMatches(form, term) {
  const lower = term.trim().toLowerCase();
  return [...form.querySelectorAll('[data-condition-chip]')].filter(chip => chip.dataset.names.includes(lower)).map(chip => ({id:chip.dataset.conditionChip, score:null}));
}

export function conditionValues(form) {
  const data = new FormData(form);
  const unknown = data.get('ageUnknown') === 'on';
  const raw = data.get('onsetAge');
  return {
    id:form.dataset.observation || undefined,
    personId:data.get('personId') || form.dataset.person,
    condition:data.get('condition'),
    source:data.get('source'),
    onsetAge:unknown || raw === null || raw === '' ? null : Number(raw),
    visible:data.get('visible') === 'on',
  };
}
