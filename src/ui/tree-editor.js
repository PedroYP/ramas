import { escape as e, icon } from './icons.js';
import { mascot } from './brand.js';
import { ANCESTRY } from '../family/catalog.js';

function examplePedigree() {
  const people = [[76,28,'Elena'], [214,28,'Mateo'], [76,91,'Rosa'], [214,91,'Tomás'], [214,154,'Ana']];
  return `<svg class="home-pedigree" viewBox="0 0 290 180" role="img" aria-label="Rosa and Tomás share parents Elena and Mateo. Ana is Tomás’s child.">
    <g fill="none" stroke="#bbcd94" stroke-width="2">
      <path d="M76 41v17h138v19M214 41v17H76v19M214 105v34"/>
    </g>${people.map(([x,y,name]) => `<g transform="translate(${x} ${y})"><rect x="-44" y="-13" width="88" height="26" rx="13" fill="${name==='Rosa'?'#deebaf':'#375546'}" stroke="#819779"/><circle cx="-29" r="4" fill="${name==='Rosa'?'#53703e':'#bad19b'}"/><text x="4" y="4.5" text-anchor="middle" fill="${name==='Rosa'?'#253c2e':'#f0f4e5'}">${name}</text></g>`).join('')}
  </svg>`;
}

export function renderHome(state, familyError) {
  const personal = state?.hasPersonal;
  return `<section class="home-intro" aria-labelledby="home-title">
    <div><span class="eyebrow"><i></i> Family health history</span>
      <h1 id="home-title">Who should hear <em>from Rosa?</em></h1>
      <p>Rosa has an inherited condition. A naive search reaches her partner Luis through their daughter.
        Ramas follows biological ancestry to her niece Ana. Rosa chooses whom to tell.</p>
      <div class="home-actions">
        <button class="primary-button" data-action="open-demo" ${state?'':'disabled'}>Explore Rosa’s example ${icon('arrow',17)}</button>
        <button class="secondary-button" data-action="open-tree" ${state?'':'disabled'}>${personal?'Open my tree':'Create a family tree'}</button>
      </div>
      ${(state?.examples || []).length ? `<div class="home-published"><span class="section-label">${icon('book',14)} Real families from published case reports</span>
        <p class="micro">Clinicians found these hereditary patterns with genetic testing. Open one: Ramas finds the pattern from the family history alone.</p>
        <div class="published-chips">${state.examples.map(example => `<button class="chip-button" data-action="open-tree-id" data-id="${e(example.id)}">${e(example.gene)} · ${e(example.country)}</button>`).join('')}</div></div>` : ''}
      ${!state && !familyError?'<p class="micro" role="status">Opening local storage…</p>':''}
      ${familyError?`<p class="error-message" role="alert">${e(familyError)} <button class="text-button" data-action="retry-family">Try again</button></p>`:''}
    </div>
    <aside class="home-example">${mascot('care', {size:120, className:'mascot home-mascot', alt:'Tría, the Ramas mascot, holding a heart'})}<div class="home-example-top"><span class="section-label">${icon('book',14)} Guided example</span><strong>Rosa’s family</strong></div>
      ${examplePedigree()}<a class="example-link" href="#visit" data-nav="visit">Prepare for a clinical visit ${icon('arrow',16)}</a>
    </aside>
  </section>`;
}

function personOptions(people, selected) {
  return people.map(person => `<option value="${e(person.id)}" ${person.id === selected ? 'selected' : ''}>${e(person.name)}</option>`).join('');
}

function identityFields(person = {}) {
  const sexes = [['unspecified','Not recorded'],['f','Female'],['m','Male']];
  return `<label>Fictional name<input name="name" required maxlength="80" autocomplete="off" placeholder="e.g. Alex" value="${e(person.name || '')}"></label>
    <label>Sex for relationship labels and age thresholds<select name="sex">
      ${sexes.map(([value,label]) => `<option value="${value}" ${value===person.sex?'selected':''}>${label}</option>`).join('')}
    </select><small class="field-note">Used to say “mother” or “uncle”, and by criteria with different ages for men and women.</small></label>`;
}

// Optional details some guidelines use. Each can stay blank.
function profileFields(person = {}) {
  const year = new Date().getFullYear();
  const ancestry = new Set(person.ancestry || []);
  return `<label>Year of birth<input name="birthYear" type="number" inputmode="numeric" min="1900" max="${year}" placeholder="e.g. 1975" value="${e(person.birthYear ?? '')}"><small class="field-note">Gives the age that screening criteria use.</small></label>
    <details class="profile-more" ${person.deceased || person.heightCm || person.weightKg || ancestry.size ? 'open' : ''}><summary>More health details (optional)</summary>
      <label class="care-check"><input type="checkbox" name="deceased" ${person.deceased ? 'checked' : ''}> This person has died</label>
      <label data-death-field ${person.deceased ? '' : 'hidden'}>Age at death<input name="ageAtDeath" type="number" inputmode="numeric" min="0" max="130" value="${e(person.ageAtDeath ?? '')}"></label>
      <fieldset class="ancestry-field"><legend>Ancestry or ethnicity (optional, self-identified)</legend>
        <p class="field-note">Used only where a cited guideline uses it: the American Diabetes Association (2026) for diabetes tests, and the US Preventive Services Task Force (2019) for ancestries where certain breast-cancer gene changes are common. These categories are only a rough stand-in for genetic ancestry.</p>
        <div class="chip-checks">${ANCESTRY.map(item => `<label><input type="checkbox" name="ancestry" value="${e(item.id)}" ${ancestry.has(item.id) ? 'checked' : ''}><span>${e(item.label)}</span></label>`).join('')}</div>
      </fieldset>
      <div class="two-fields"><label>Height (cm)<input name="heightCm" type="number" inputmode="numeric" min="40" max="250" value="${e(person.heightCm ?? '')}"></label>
        <label>Weight (kg)<input name="weightKg" type="number" inputmode="numeric" min="2" max="400" value="${e(person.weightKg ?? '')}"></label></div>
      <small class="field-note">Height and weight give the body-mass index (BMI) that the American Diabetes Association uses for its test advice. They stay on this device.</small>
    </details>`;
}

const ROLE_TEXT = [['self','It is my own family'],['caregiver','I look after this family’s health records'],['clinician','I am their clinician (family doctor)']];

export function renderTreeEditor(type, state, selected) {
  let heading, description, fields, submit;
  if (type === 'create-tree') {
    heading = 'Create a family tree';
    description = 'Start with one fictional person. Each tree, with its history and family letters, stays in its own store on this device.';
    fields = `<label>Family name<input name="title" maxlength="80" autocomplete="off" placeholder="e.g. The Quispe family"></label>
      <label>Whose tree is this?<select name="role">${ROLE_TEXT.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
      <h3 class="form-step">The first person</h3>` + identityFields() + profileFields();
    submit = 'Create tree';
  } else if (type === 'edit-person') {
    heading = 'Edit person';
    description = 'Correct their name and add the details screening criteria use. Blank fields stay unknown.';
    const person = state.people.find(item => item.id === selected);
    fields = identityFields(person) + profileFields(person);
    submit = 'Save person';
  } else if (type === 'edit-parent') {
    const names = new Map(state.people.map(person => [person.id, person.name]));
    const edges = state.edges.filter(edge => edge.parent === selected || edge.child === selected);
    heading = 'Edit parent link';
    description = 'Choose a parent and child, then correct their recorded link. This updates family paths and withdraws family letters that no longer qualify.';
    fields = `<label>Parent and child<select name="edge">${edges.map(({parent,child,kind}) =>
      `<option value="${e(JSON.stringify([parent,child]))}" data-kind="${e(kind)}">${e(names.get(parent))} → ${e(names.get(child))}</option>`).join('')}</select></label>
      <label>Parent link<select name="kind"><option value="biological">Biological</option><option value="adoptive" ${edges[0]?.kind==='adoptive'?'selected':''}>Adoptive</option></select></label>`;
    submit = 'Save parent link';
  } else if (type === 'edit-history') {
    const owner = state.people.find(person => person.id === state.profile);
    heading = 'Edit family history';
    description = `Record what this fictional scenario establishes about ${e(owner.name)}. This sets the starting point for the family letter.`;
    const current = state.evidence?.conditionId || 'fh';
    fields = `<label>Hereditary condition<select name="condition">${(state.cascadeConditions || [{id:'fh', label:'Familial hypercholesterolemia'}])
      .map(item => `<option value="${e(item.id)}" ${item.id === current ? 'selected' : ''}>${e(item.label)}</option>`).join('')}</select></label>
      <label>Status<select name="evidence">
      <option value="unknown" ${!state.evidence?.confirmed ? 'selected' : ''}>History unknown</option>
      <option value="confirmed" ${state.evidence?.confirmed ? 'selected' : ''}>Confirmed in this fictional scenario</option>
    </select></label><p class="field-note">The US Centers for Disease Control (CDC) lists these three inherited conditions as the ones where telling blood relatives, so they can be tested too, clearly saves lives. When history is unknown, no relatives are suggested. Changing the condition or its status withdraws the family letters already authorized.</p>`;
    submit = 'Save history';
  } else {
    const adding = type === 'add-relative';
    const relativeTo = selected || state.profile;
    const anchor = state.people.find(person => person.id === relativeTo);
    heading = adding ? 'Add a relative' : 'Link two people';
    description = adding ? `Add someone and say how they are related. Start from ${e(anchor?.name || 'someone in the tree')}, or choose another person.`
      : 'Record a relationship between two people already in this tree.';
    const firstPerson = state.people.find(person => person.id !== relativeTo);
    const relations = [['parent','a parent (mother or father) of'],['child','a child (son or daughter) of'],['sibling','a brother or sister of'],['partner','a partner of']];
    fields = (adding ? identityFields() :
      `<label>Person<select name="personId">${personOptions(state.people, firstPerson?.id)}</select></label>`)
      + `<div class="relation-sentence"><span>${adding ? 'This person is' : 'The person is'}</span>
        <label><span class="sr-only">Relationship</span><select name="relation" aria-label="Relationship">${relations.filter(([value]) => adding || value !== 'sibling')
          .map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
        <label><span class="sr-only">Relative in the tree</span><select name="relativeTo" aria-label="Relative in the tree">${personOptions(state.people, relativeTo)}</select></label></div>
      <label data-kind-field>Parent link<select name="kind"><option value="biological">Biological</option><option value="adoptive">Adoptive</option></select>
        <small class="field-note">Biological links carry inherited history. Adoptive links keep the family together without it.</small></label>
      <label data-sibling-field hidden>Shared parents<select name="siblingType" disabled><option value="full">Both parents (full sibling)</option><option value="half">One parent (half sibling)</option></select></label>`
      + (adding ? profileFields() : '');
    submit = adding ? 'Add relative' : 'Save relationship';
  }
  return `<span class="section-label">${icon('family',15)} Fictional family tree</span>
    <h2 id="dialog-title">${heading}</h2><p>${description}</p>
    <form class="tree-editor-form" data-form="${e(type)}">
      <div class="tree-fields">${fields}</div>
      <div class="dialog-actions"><button type="button" class="secondary-button" data-action="close-dialog">Cancel</button>
      <button type="submit" class="primary-button">${submit} ${icon('arrow',15)}</button></div>
    </form>`;
}
