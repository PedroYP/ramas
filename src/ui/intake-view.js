import { escape as e, icon } from './icons.js';
import { mascot } from './brand.js';
import { conditionLabel } from '../family/catalog.js';
import { INTAKE_PROVIDERS } from '../family/intake.js';

// A short family history to try the assistant with, written as a clinician might note it.
export const INTAKE_SAMPLE = `My patient is a 39-year-old man with colon cancer diagnosed at 39. His mother, now 61, had colon cancer at 41 and endometrial cancer at 50. Her brother had colon cancer at 29 and died at 30. Their mother had ovarian cancer at 42 and colon cancer at 57, and died at 58; their father died at 60. My patient has a sister aged 31 who is healthy. His father is 70 and healthy; the father's parents had only skin cancers late in life.`;

export function renderIntake(draft = {}) {
  const provider = draft.provider || 'openrouter';
  const preset = INTAKE_PROVIDERS[provider];
  return `<div class="intake">${mascot('listen', {size:84, className:'mascot intake-mascot'})}
    <span class="section-label">${icon('pulse', 14)} Optional assistant</span>
    <h2 id="dialog-title">Create a family from text</h2>
    <p>Paste a clinic note, a case report or a family story. A language model you choose turns it into a family tree, and Ramas’s rules then read that tree. The model only transcribes: every signal still comes from a published rule.</p>
    <form data-form="intake" class="intake-form">
      <label>Family history<textarea name="text" rows="7" required minlength="20" placeholder="My mother had breast cancer at 44…">${e(draft.text || '')}</textarea></label>
      <button class="text-button" type="button" data-action="intake-sample">Use an example note</button>
      <div class="intake-row">
        <label>Provider<select name="provider">${Object.entries(INTAKE_PROVIDERS).map(([id, item]) =>
          `<option value="${id}" ${id === provider ? 'selected' : ''}>${e(item.label)}</option>`).join('')}</select></label>
        <label>Model<input name="model" value="${e(draft.model || preset.model)}" autocomplete="off" spellcheck="false"></label>
      </div>
      <label>API key <small>${preset.needsKey ? 'Used once from this browser and not saved' : 'Not needed for Ollama'}</small><input name="key" type="password" autocomplete="off" ${preset.needsKey ? 'required' : ''} value=""></label>
      <p class="readout-note">${icon('shield', 12)} Your text goes from this browser to the provider you choose, with your key. With Ollama it stays on this computer (start it with OLLAMA_ORIGINS set to this site).</p>
      <p class="care-feedback" role="alert" data-intake-error>${e(draft.error || '')}</p>
      <div class="dialog-actions"><button class="secondary-button" type="button" data-action="close-dialog">Cancel</button>
        <button class="primary-button" type="submit">${icon('pulse', 15)} Read the family</button></div>
    </form></div>`;
}

export function renderIntakePreview(pedigree) {
  const name = id => pedigree.people.find(person => person.id === id)?.label ?? id;
  const rows = pedigree.people.map(person => {
    const parents = pedigree.parents.filter(link => link.child === person.id).map(link => name(link.parent));
    const history = pedigree.history.filter(item => item.person === person.id)
      .map(item => conditionLabel(item.condition) + (item.onsetAge === null ? '' : ` at ${item.onsetAge}`));
    return `<li><b>${e(person.label)}${person.id === 'index' ? ' · the person it is about' : ''}</b>
      <span>${e([person.role, person.sex === 'f' ? 'woman' : person.sex === 'm' ? 'man' : null, person.deceased ? 'died' + (person.ageAtDeath === null ? '' : ' at ' + person.ageAtDeath) : person.age === null ? null : person.age].filter(Boolean).join(' · '))}</span>
      <small>${parents.length ? 'Parents: ' + e(parents.join(' and ')) + ' · ' : ''}${history.length ? e(history.join('; ')) : 'No history recorded'}</small></li>`;
  }).join('');
  return `<div class="intake">
    <span class="section-label">${icon('check', 14)} Read by the assistant</span>
    <h2 id="dialog-title">${e(pedigree.title)}</h2>
    <p>${pedigree.people.length} people, ${pedigree.parents.length} parent links and ${pedigree.history.length} history entries. Check them before creating the tree: you can edit everything afterwards.</p>
    ${pedigree.unrecorded.length ? `<p class="readout-note">Not in the Ramas catalog, left out: ${e(pedigree.unrecorded.map(item => `${name(item.person)}: ${item.condition}`).join('; '))}.</p>` : ''}
    <ul class="intake-people">${rows}</ul>
    <div class="dialog-actions"><button class="secondary-button" type="button" data-action="intake-back">Back</button>
      <button class="primary-button" type="button" data-action="intake-create">${icon('family', 15)} Create this tree</button></div></div>`;
}
