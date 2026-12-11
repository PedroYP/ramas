import { escape as e, icon } from './icons.js';
import { avatarImg, mascot } from './brand.js';
import { ancestryLabels, conditionsOf, relationText, renderCypher, renderSignals, renderStage, statusOf, uncertainSibling } from './stage/graph-stage.js';
import { conditionGlyph, glyph, STATUS_GLYPH } from './stage/glyphs.js';
import { conditionLabel } from '../family/catalog.js';
import { ageOf, bodyMassIndex } from '../family/editor.js';

function ownerOf(state) {
  return state.people.find(person => person.id === state.profile);
}

function degreeLabel(degree) {
  const labels = {1:'First-degree', 2:'Second-degree', 3:'Third-degree'};
  return labels[degree] || 'Distant';
}

export function pathNames(ids, state) {
  if (!Array.isArray(ids)) return '';
  return ids.map(id => state.people.find(person => person.id === id)?.name || id)
    .map(name => `<span>${e(name)}</span>`).join(icon('arrow',12));
}

function routePicker(paths, activeIndex, state, permitted) {
  if (paths.length < 2) return '';
  const names = new Map(state.people.map(person => [person.id, person.name]));
  const buttons = paths.map((path, index) => {
    const branch = path.slice(1, -1).find(id => paths.every((other, otherIndex) => otherIndex === index || !other.includes(id)));
    const label = branch ? 'Via ' + (names.get(branch) || branch) : 'Path ' + (index + 1);
    const permission = state.allowedBranches == null ? '' :
      (permitted[index] ? ' · Permitted branch' : ' · Outside permitted branches');
    return `<button data-action="route" data-id="${index}" aria-pressed="${index === activeIndex}">${e(label + permission)}</button>`;
  });
  return `<div class="route-picker" role="group" aria-label="Documented paths">${buttons.join('')}</div>`;
}

// The route shown for the selected person: the chosen one, else the first permitted.
export function activeRoute(state, selected, routeIndex = null) {
  const relationship = (state.relationships || state.candidates).find(item => item.id === selected);
  const paths = relationship?.paths || [];
  const permitted = paths.map(path => state.allowedBranches == null || state.allowedBranches.includes(path[1]));
  const activeIndex = paths[routeIndex] ? routeIndex : Math.max(0, permitted.indexOf(true));
  return {relationship, paths, permitted, activeIndex, path:paths[activeIndex] || []};
}

const SOURCE_TEXT = {'self-reported':'I know this directly', 'family-reported':'A relative told me', 'record-reviewed':'From a medical record'};

function facts(person) {
  const age = ageOf(person);
  const bmi = bodyMassIndex(person);
  const items = [
    age !== null ? (person.deceased ? `Died at ${age}` : `${age} years old`) : 'Age not recorded',
    person.ancestry?.length ? ancestryLabels(person.ancestry).join(', ') : '',
    bmi !== null ? `BMI ${bmi}` : '',
  ].filter(Boolean);
  return `<ul class="person-facts">${items.map(item => `<li>${e(item)}</li>`).join('')}</ul>`;
}

function personTab(state, selected, route, view = {}) {
  const {relationship, paths, activeIndex, permitted} = route;
  const person = state.people.find(item => item.id === selected) || state.people[0];
  const index = person.id === state.profile;
  const owner = ownerOf(state);
  const candidate = state.candidates.find(item => item.id === person.id);
  const excluded = state.excluded.find(item => item.id === person.id);
  const status = statusOf(person, state);
  let message;
  if (index) message = owner.name + ' is the starting point for this family history.';
  else if (paths.length && !permitted[activeIndex]) {
    message = 'This family path is outside the branches ' + owner.name + ' permits for outreach.';
    if (candidate) message += ' ' + person.name + ' is eligible through another permitted path. ' + owner.name + ' decides whether to send the family letter.';
  } else if (candidate) message = 'This path makes ' + person.name + ' eligible for the family letter. ' + owner.name + ' decides whether to send it.';
  else if (excluded?.code === 'unknown_history' && uncertainSibling(person, state)) {
    const sibling = uncertainSibling(person, state);
    message = `${person.name} is ${sibling.owner}’s ${sibling.kin}. Either way, ${sibling.owner} would be sharing with a close blood relative, but Ramas waits until the ${sibling.missing} is recorded before suggesting the family letter.`;
  }
  else message = excluded?.reason || 'The available history does not establish an eligible relationship for this family outreach.';
  const approved = (state.notices || []).filter(item => item.status === 'approved').length;
  const relationLine = index ? 'Index person' : relationship ? owner.name + '’s ' + relationship.relationship : relationText(person, state, true);
  return `<div class="inspector-main person-panel" aria-labelledby="person-heading">
      <div class="person-identity"><span class="avatar-orb status-${status.code}${person.deceased ? ' deceased' : ''}">${e([...person.name][0] || '?')}${avatarImg(person, 48)}${STATUS_GLYPH[status.code] ? `<i>${glyph(STATUS_GLYPH[status.code], 'currentColor', 12)}</i>` : ''}</span>
      <div><h2 id="person-heading">${e(person.name)}</h2><p>${e(relationLine)}</p></div></div>
      <span class="badge status-${status.code}">${e(status.label)}${relationship ? ' · ' + e(degreeLabel(relationship.degree)) + ' relative' : ''}</span>
      ${facts(person)}
      <div class="person-edits"><button class="secondary-button" data-action="edit-person">${icon('edit',14)} Edit person</button>
        ${state.edges.some(edge => edge.parent === person.id || edge.child === person.id) ? `<button class="secondary-button" data-action="edit-parent">${icon('route',14)} Edit parent link</button>` : ''}
        <button class="secondary-button" data-action="add-relative">${icon('users',14)} Add a relative</button></div>
      <h3>${paths.length ? 'Family path from ' + e(owner.name) : 'Relationship review'}</h3>
      ${paths.length ? routePicker(paths, activeIndex, state, permitted) + `<div class="route-list" aria-live="polite">${pathNames(paths[activeIndex], state)}</div>` : ''}
      <p class="body-copy">${e(message)}</p>
      ${state.guideline?.url?.startsWith('https://') ? `<a class="source-link" href="${e(state.guideline.url)}" target="_blank" rel="noopener noreferrer">${e(state.guideline.title)} ${icon('external',13)}</a>` : ''}
    </div>
    ${state.people.some(item => item.id === state.profile) ? `<section class="panel-card index-card"><span class="section-label">${icon('pulse',14)} ${e(owner.name)}’s hereditary condition</span>
      <h3>${conditionGlyph(state.evidence?.conditionId || 'fh', 16)} ${e(state.evidence?.condition || 'Familial hypercholesterolemia')}</h3>
      <p>${!state.evidence?.confirmed ? 'History unknown. Record the diagnosis before choosing who receives the family letter.'
        : state.workspace === 'published' ? 'Confirmed by genetic testing in the published report.'
        : 'Confirmed in this fictional case. Blood relatives who may share it can receive a family letter.'}</p>
      <button class="secondary-button" data-action="edit-history">${icon('edit',14)} Edit history</button></section>` : ''}
    ${letterCard(state, owner, approved)}
    ${state.workspace !== 'personal' && state.people.some(p => p.id === 'ana') && state.people.some(p => p.id === 'tomas') ? `<section class="panel-card edit-panel"><div><span class="section-label">${icon('swap',15)} Explore a change</span><h2>Ana’s parent link</h2><p>Change Tomás and Ana’s relationship to see how the family path responds.</p></div>
      <div class="segment" role="group" aria-label="Ana’s parent relationship">
        ${['biological','adoptive'].map(k => `<button data-action="filiation" data-id="${k}" aria-pressed="${state.filiation===k}" class="${state.filiation===k?'selected':''}">${state.filiation===k?icon('check',14):''} ${k==='biological'?'Biological':'Adoptive'}</button>`).join('')}
      </div>
      <button class="text-button" data-action="preview-filiation">${icon('layers',14)} Preview the other link without saving</button>
      ${filiationPreview(view.filiationPreview, state)}</section>` : ''}
    ${state.workspace === 'published' ? '' : '<div data-extension-slot></div>'}`;
}

// Cascade screening: once a hereditary condition is confirmed, blood relatives who may
// share it are told so they can ask about testing. Ramas calls that message the family
// letter. A published family is a closed case, so its card explains instead of acting.
function letterCard(state, owner, approved) {
  if (state.workspace === 'published') {
    return `<section class="consent-panel"><span class="section-label">${icon('mail',15)} Cascade screening</span><h2>Who the proband could tell</h2>
      <p>Once the syndrome was confirmed, these blood relatives could receive a family letter so they can ask about testing. This is a published case: no letter is sent from here.</p>
      <button class="light-button" data-action="consent">See the letter and its recipients ${icon('arrow',16)}</button></section>`;
  }
  return `<section class="consent-panel"><span class="section-label">${icon('mail',15)} Cascade screening</span><h2>${e(owner.name)}’s family letter</h2>
    <p>${approved ? e(approved)+(approved===1?' relative is':' relatives are')+' authorized to receive it.' : 'Blood relatives may share '+e(owner.name)+'’s condition. A family letter tells them, so they can ask a clinician about testing. '+e(owner.name)+' chooses who receives it.'}</p>
    <button class="light-button" data-action="consent">Choose recipients ${icon('arrow',16)}</button></section>`;
}

function healthTab(state, selected) {
  const person = state.people.find(item => item.id === selected) || state.people[0];
  const history = conditionsOf(person.id, state);
  const entries = new Map((state.observations || []).map(item => [item.id, item]));
  return `<div class="inspector-main health-panel">
    <div class="readout-head"><h3>${e(person.name)}’s health history</h3><small>${history.length ? history.length + ' recorded' : 'Nothing recorded'}</small></div>
    ${history.length ? `<ul class="history-list">${history.map(item => {
      const entry = entries.get(item.id);
      return `<li>${conditionGlyph(item.condition, 22)}<span><b>${e(conditionLabel(item.condition))}</b>
        <small>${item.index ? 'Index diagnosis' : (item.onsetAge != null ? 'Began at ' + e(item.onsetAge) : 'Age at onset unknown') + ' · ' + e(SOURCE_TEXT[entry?.source] || 'Source not recorded')}${entry && !entry.visible ? ' · hidden from visit briefs' : ''}</small></span>
        ${item.index ? `<button class="text-button" data-action="edit-history">Edit</button>` : `<span class="history-actions"><button class="text-button" data-action="edit-condition" data-id="${e(item.id)}" aria-label="Edit ${e(conditionLabel(item.condition))} for ${e(person.name)}">Edit</button>
          <button class="text-button" data-action="remove-condition" data-id="${e(item.id)}" aria-label="Remove ${e(conditionLabel(item.condition))} for ${e(person.name)}">Remove</button></span>`}
        <button class="link-button" data-action="learn" data-id="condition:${e(item.condition)}" aria-label="Learn about ${e(conditionLabel(item.condition))}">${icon('book', 12)}</button></li>`;
    }).join('')}</ul>` : `<div class="empty-mascot">${mascot('doctor', {size:88})}<p class="readout-note">No conditions are recorded for ${e(person.name)}. Add what you know, even without an age.</p></div>`}
    <button class="primary-button" data-action="add-condition" data-id="${e(person.id)}">${icon('pulse',14)} Add a health condition</button>
    <p class="readout-note">Record only what you know. An unknown age is better than a guess: Ramas will ask for it when a rule needs it.</p>
  </div>`;
}

// The family switcher and the people finder open from the stage toolbar, so the
// graph keeps the whole width of the screen.
function familiesMenu(state) {
  const groups = [['self', 'My family'], ['caregiver', 'Families I care for'], ['clinician', 'Patients']];
  const trees = state.trees || [];
  const item = (id, title, subtitle, active, action) => `<li><button class="menu-row ${active ? 'active' : ''}" data-action="${action}" data-id="${e(id)}" aria-current="${active ? 'true' : 'false'}">
    <span><b>${e(title)}</b><small>${e(subtitle)}</small></span>${active ? icon('check', 15) : ''}</button></li>`;
  const examples = state.examples || [];
  // The person's own trees come first; the published families follow as further examples.
  return `<ul class="menu-list">${item('demo', 'Rosa’s family', 'Guided example', state.workspace === 'demo', 'open-demo')}</ul>
    ${groups.map(([role, title]) => {
      const list = trees.filter(tree => tree.role === role);
      return list.length ? `<h3 class="menu-group">${title}</h3><ul class="menu-list">${list.map(tree => item(tree.id, tree.title,
        role === 'clinician' ? 'Patient family' : role === 'caregiver' ? 'In my care' : 'My tree', state.treeId === tree.id, 'open-tree-id')).join('')}</ul>` : '';
    }).join('')}
    <button class="menu-new" data-action="new-tree">${icon('users', 14)} New family tree</button>
    <button class="menu-new" data-action="intake">${icon('pulse', 14)} New tree from a written history</button>
    ${examples.length ? `<h3 class="menu-group">Published families</h3><ul class="menu-list published">${examples.map(example => item(example.id, example.title,
      `${example.gene} · ${example.country} · ${example.year}`, state.treeId === example.id, 'open-tree-id')).join('')}</ul>` : ''}`;
}

function peopleMenu(state, view) {
  const query = (view.peopleFilter || '').toLowerCase();
  const people = state.people.filter(person => !query || person.name.toLowerCase().includes(query));
  return `<label class="menu-search"><span class="sr-only">Find a person</span><input type="search" name="people-filter" value="${e(view.peopleFilter || '')}" placeholder="Find a person" autocomplete="off"></label>
    <ul class="menu-list people">${people.map(person => {
      const status = statusOf(person, state);
      return `<li><button class="menu-row person-row ${person.id === view.selected ? 'active' : ''}" data-action="person" data-id="${e(person.id)}" aria-pressed="${person.id === view.selected}">
        <span class="mini-orb status-${status.code}${person.deceased ? ' deceased' : ''}">${e([...person.name][0] || '?')}${avatarImg(person, 26)}</span><span><b>${e(person.name)}</b><small>${e(relationText(person, state))}</small></span>
        <span class="mini-icons">${conditionsOf(person.id, state).slice(0, 3).map(entry => conditionGlyph(entry.condition, 12)).join('')}</span></button></li>`;
    }).join('') || '<li class="menu-empty">No one matches.</li>'}</ul>`;
}

// Care layer: one card at a time, endlessly; the app advances it and the arrows step it.
export function renderCareCarousel(care, index = 0) {
  const cards = care?.cards || [];
  if (!cards.length) return '';
  const i = ((index % cards.length) + cards.length) % cards.length;
  const card = cards[i];
  return `<div class="panel-scene care-carousel" data-care-carousel aria-roledescription="carousel" aria-label="Care advice for ${e(care.name)}">
    <div class="care-stage">${mascot(card.pose, {size:180, className:'mascot panel-mascot care-mascot'})}</div>
    <article class="care-card basis-${e(card.basis)}" aria-roledescription="slide" aria-label="${i + 1} of ${cards.length}" data-care-card="${e(card.id)}">
      <span class="care-basis">${e(card.basisLabel)}</span>
      <b>${e(card.title)}</b>
      <p>${e(card.text)}</p>
      ${card.cadence ? `<small class="care-cadence">${icon('clock', 12)} ${e(card.cadence.charAt(0).toUpperCase() + card.cadence.slice(1))}</small>` : ''}
      <ul class="care-why">${card.why.slice(0, 2).map(why => `<li>${e(why)}</li>`).join('')}</ul>
      ${card.basis !== 'everyone' ? `<button type="button" class="text-button care-3d" data-action="care-3d" data-id="${e(card.id)}">${icon('layers', 12)} See why in 3D</button>` : ''}
    </article>
    ${card.source?.url ? `<a class="source-link care-source" href="${e(card.source.url)}" target="_blank" rel="noopener noreferrer">${e(card.source.short || card.source.title)} ${icon('external', 12)}</a>` : ''}
    <div class="care-nav"><button type="button" data-action="care-step" data-id="-1" aria-label="Previous advice">‹</button>
      <span>${i + 1} / ${cards.length}</span><button type="button" data-action="care-step" data-id="1" aria-label="Next advice">›</button></div>
    <p class="care-note">General advice from official sources, not a personal medical recommendation. Talk with a clinician.</p>
  </div>`;
}

// The expanded panel gives Tría, the clay mascot, a scene that matches the open tab.
function panelScene(state, selected, tab, view) {
  if (view.care?.subject === selected && view.care.cards.length) return renderCareCarousel(view.care, view.careIndex);
  const name = state.people.find(item => item.id === selected)?.name ?? 'this person';
  const signals = view.signals?.subject === selected ? view.signals.signals : [];
  const raised = signals.filter(item => item.verdict === 'signal').length;
  const incomplete = signals.filter(item => item.verdict === 'incomplete').length;
  const [pose, title, text] = tab === 'health'
    ? ['doctor', 'At the clinic', `Each condition recorded for ${name} feeds the signals, and reaches a clinician only in a brief you choose to share.`]
    : tab === 'signals'
      ? raised ? ['magnifier', 'Worth discussing', `${raised} published ${raised === 1 ? 'rule finds' : 'rules find'} something in ${name}’s family history to talk over with a clinician.`]
        : incomplete ? ['listen', 'One more detail', `Some checks for ${name} need a missing age, sex or measurement before they can say anything.`]
        : ['magnifier', 'Nothing found', `No published rule finds anything in the history recorded for ${name}.`]
      : tab === 'learn' ? ['graph', 'Stored as data', 'Rules, conditions and sources live in the graph, so every answer can be traced to them.']
      : ['graph', 'Family paths', `Ramas follows recorded biological parent links to find who is related to ${name}, and how.`];
  return `<div class="panel-scene">${mascot(pose, {size:180, className:'mascot panel-mascot'})}<div><b>${e(title)}</b><p>${e(text)}</p></div></div>`;
}

// The what-if ran inside a Relate 1.6 transaction that was rolled back: say what would change.
function filiationPreview(preview, state) {
  if (!preview || preview.before.kind !== state.filiation) return '';
  const word = kind => kind === 'adoptive' ? 'adoptive' : 'biological';
  const lost = preview.lost.map(item => `<li>${e(item.label)}</li>`).join('');
  const gained = preview.gained.map(item => `<li>${e(item.label)}</li>`).join('');
  return `<div class="filiation-preview" tabindex="-1" role="status">
    <b>If Tomás and Ana’s link were ${word(preview.after.kind)}:</b>
    <p>${preview.before.eligible === preview.after.eligible ? 'Ana’s place in Rosa’s notice would not change.'
      : preview.after.eligible ? 'Ana would qualify for Rosa’s notice.' : 'Ana would no longer qualify for Rosa’s notice.'}</p>
    ${lost ? `<p>These signals would disappear for Ana:</p><ul>${lost}</ul>` : ''}${gained ? `<p>These signals would appear for Ana:</p><ul>${gained}</ul>` : ''}
    <small>${icon('shield', 12)} Nothing was saved: Relate ran the change inside a transaction and rolled it back.</small></div>`;
}

const TEST_WORDS = {carrier:'Carrier (tested)', 'non-carrier':'Not a carrier (tested)', obligate:'Obligate carrier (not tested)', untested:'Not tested'};
// A real family from a published case report: its source, what the clinicians found with
// genetic testing, and what Ramas finds now from the recorded family history alone.
export function publicationCard(state, selected) {
  const pub = state.publication;
  if (!pub) return '';
  const label = id => state.pedigree?.find(item => item.id === id)?.label ?? id;
  const carriers = (pub.carriers || []).filter(id => id !== state.profile);
  const listed = carriers.filter(id => state.candidates.some(item => item.id === id));
  const rows = carriers.map(id => {
    const candidate = state.candidates.find(item => item.id === id);
    const out = state.excluded.find(item => item.id === id);
    const status = candidate ? `On the notice list · ${candidate.relationship}`
      : out?.code === 'outside_scope' ? 'Beyond second degree: reached when the notice is repeated from a carrier'
      : out?.reason ?? 'Not on the notice list';
    return `<li class="${candidate ? 'listed' : 'beyond'}"><b>${e(label(id))}</b><span>${e(status)}</span></li>`;
  }).join('');
  const chosen = state.pedigree?.find(item => item.id === selected);
  return `<section class="panel-card published-card" aria-label="Published case">
    <span class="section-label">${icon('book', 13)} Published case · ${e(pub.license ?? '')} · ${e(pub.country ?? '')}</span>
    <h3>${e(pub.title)}</h3>
    <p>${e(pub.summary ?? '')}</p>
    <p class="published-cite"><a href="${e(pub.doi ? 'https://doi.org/' + pub.doi : pub.url)}" target="_blank" rel="noopener">${e(pub.citation ?? pub.articleTitle ?? 'Source')} ${icon('external', 12)}</a></p>
    <div class="published-compare">
      <div><span class="published-kicker">What the clinicians found</span><p>${e(pub.finding ?? '')}</p></div>
      <div><span class="published-kicker">What Ramas finds from the family history</span>
        <p>${listed.length} of ${carriers.length} relatives who tested positive are on the proband’s notice list. Open <b>Signals</b> for the pattern Ramas raises before any test.</p>
        <ul class="published-carriers">${rows}</ul></div>
    </div>
    ${chosen ? `<p class="readout-note">${e(chosen.label)} in the published pedigree · ${e(TEST_WORDS[chosen.test] ?? 'Not tested')}</p>` : ''}
    ${(pub.unrecorded || []).length ? `<p class="readout-note">Not in the Ramas catalog, kept out of the rules: ${e(pub.unrecorded.join('; '))}.</p>` : ''}
  </section>`;
}

export function renderFamily(state, selected, routeIndex = null, view = {}) {
  const route = activeRoute(state, selected, routeIndex);
  const tab = view.tab || 'person';
  const raised = view.signals?.subject === selected ? view.signals.signals.filter(item => item.verdict !== 'no_signal').length : 0;
  const tabs = [['person', 'Person', ''], ['health', 'Health', ''], ['signals', 'Signals', raised ? String(raised) : '']];
  const queryKind = view.mode === 'naive' ? 'naive' : view.activeSignal ? 'signals' : 'kinship';
  const meta = queryKind === 'signals' ? view.signals : queryKind === 'naive' ? view.naive?.meta : view.kinshipMeta;
  const body = tab === 'learn' ? view.learn ?? ''
    : tab === 'health' ? healthTab(state, selected)
    : tab === 'signals' ? `<div class="stage-readout">${renderSignals(state, {...view, selected})}${publicationCard(state, selected)}${renderCypher(queryKind, meta || {}, view.cypherOpen)}</div>`
    : publicationCard(state, selected) + personTab(state, selected, route, view);
  const expanded = !!view.expanded && !view.detailsHidden;
  return `<div class="family-shell ${view.detailsHidden ? 'details-hidden' : ''} ${view.sheet ? 'sheet-' + view.sheet : ''} ${expanded ? 'panel-expanded' : ''}">
    ${renderStage(state, {...view, selected, path:route.path, familyMenu:familiesMenu(state), peopleMenu:peopleMenu(state, {...view, selected})})}
    <aside class="family-panel" aria-label="Details for ${e(state.people.find(item => item.id === selected)?.name ?? 'the selected person')}">
      <button class="sheet-handle" data-action="sheet" aria-label="Resize details panel"><i></i></button>
      <div class="panel-head"><div class="panel-tabs" role="tablist" aria-label="Details">${tabs.map(([id, label, badge]) => `<button role="tab" id="tab-${id}" data-action="panel-tab" data-id="${id}" aria-selected="${tab === id}" aria-controls="panel-body">${label}${badge ? `<span class="tab-badge">${badge}</span>` : ''}</button>`).join('')}</div>
        <button type="button" class="panel-expand" data-action="expand-panel" aria-pressed="${expanded}" aria-label="${expanded ? 'Close the expanded details' : 'Expand the details'}" title="${expanded ? 'Close (Esc)' : 'Expand'}">${icon(expanded ? 'close' : 'grid', 16)}</button></div>
      ${expanded ? panelScene(state, selected, tab, view) : ''}
      <div class="panel-body" id="panel-body" role="tabpanel" ${tab === 'learn' ? 'aria-labelledby="learn-title"' : `aria-labelledby="tab-${tab}"`} data-panel-body>${body}</div>
    </aside>
    ${expanded ? '<button type="button" class="panel-backdrop" data-action="expand-panel" aria-label="Close the expanded details" tabindex="-1"></button>' : ''}
  </div>`;
}

export function renderNotice(notice, heading) {
  return `<section class="inbox-note" aria-label="${e(heading)}">
    <h3>${e(heading)}</h3><p>${e(notice.message)}</p>
    ${notice.source?.startsWith('https://') ? `<a class="source-link" href="${e(notice.source)}" target="_blank" rel="noopener noreferrer">Read the educational source ${icon('external',13)}</a>` : ''}
  </section>`;
}

export function renderConsent(state, wording = 'condition') {
  const owner = ownerOf(state);
  const notices = state.notices || [];
  const active = notices.filter(item => item.status === 'approved');
  const withdrawn = notices.filter(item => item.status !== 'approved' && !active.some(other => other.recipientId === item.recipientId));
  const eligible = state.candidates.filter(person => !active.some(item => item.recipientId === person.id));
  const nameOf = id => state.people.find(person => person.id === id)?.name || id;
  const selected = state.noticeOptions.find(option => option.value === wording) ?? state.noticeOptions[0];
  const wordingField = `<div class="tree-fields"><label>Letter wording<select name="notice-wording">${state.noticeOptions.map(option=>
      `<option value="${e(option.value)}" ${option===selected?'selected':''}>${e(option.label)}</option>`).join('')}</select></label></div>
    <div data-notice-preview aria-live="polite">${renderNotice(selected.notice,'Letter preview')}</div>`;
  if (state.workspace === 'published') {
    const tests = new Map((state.pedigree || []).map(row => [row.id, row.test]));
    const rows = state.candidates.map(person => `<div class="consent-row"><span><strong>${e(person.name)}</strong><small>${e(person.relationship)} · ${e(degreeLabel(person.degree))} relative${tests.get(person.id) && tests.get(person.id) !== 'untested' ? ' · ' + e(TEST_WORDS[tests.get(person.id)]) : ''}</small></span></div>`).join('');
    return `<span class="section-label">${icon('mail',15)} Cascade screening</span><h2 id="dialog-title">The family letter in this published family</h2>
      <p>Once the proband’s syndrome was confirmed, each blood relative below could receive this letter and ask a clinician about testing. This is a published case, so no letter is sent from here.</p>
      ${wordingField}
      ${rows ? `<h3>Relatives Ramas lists for the letter (${state.candidates.length})</h3><div class="dialog-list">${rows}</div>` : '<p>No relatives meet the outreach rule in the recorded pedigree.</p>'}
      <div class="dialog-actions"><button class="primary-button" data-action="close-dialog">Close</button></div>`;
  }
  const rows = eligible.map(person => `<label class="consent-row"><input type="checkbox" name="recipient" value="${e(person.id)}"/>
    <span><strong>${e(person.name)}</strong><small>${e(person.relationship)} · ${e(degreeLabel(person.degree))} relative</small></span></label>`).join('');
  return `<span class="section-label">${icon('shield',15)} ${e(owner.name)} decides</span><h2 id="dialog-title">Who receives the family letter</h2>
    <p>A family letter tells blood relatives that a hereditary condition was found in the family, so they can ask a clinician about testing (cascade screening). Choose the wording, then the relatives. Letters already authorized keep their wording.</p>
    ${wordingField}
    ${active.length ? `<h3>Authorized</h3><div class="dialog-list">${active.map(item => {
      const name = nameOf(item.recipientId);
      return `<div class="consent-row"><strong>${e(name)}</strong><span class="consent-actions"><button class="text-button" data-action="letter" data-id="${e(item.recipientId)}" aria-label="Download letter for ${e(name)}">${icon('mail',13)} Download letter</button><button class="text-button" data-action="inbox" data-id="${e(item.recipientId)}" aria-label="Preview what ${e(name)} receives">Preview</button><button class="text-button" data-action="revoke" data-id="${e(item.recipientId)}" aria-label="Withdraw ${e(name)}’s letter">Withdraw</button></span></div>`;
    }).join('')}</div><p class="micro">Send each downloaded letter yourself, by message, email or on paper. Withdrawing removes the copy Ramas keeps for that relative.</p>`:''}
    ${eligible.length ? `<h3>Eligible relatives</h3><div class="dialog-list">${rows}</div>` : `<p>${active.length?'All eligible relatives are authorized.':state.evidence?.confirmed?'No relatives currently meet the outreach rule.':'Confirmed index history is required before choosing who receives the letter.'}</p>`}
    ${withdrawn.length ? `<details class="recipient-inboxes" open><summary>Withdrawn letters (${withdrawn.length})</summary>${withdrawn.map(item => `<button class="text-button inbox-link" data-action="inbox" data-id="${e(item.recipientId)}">${icon('mail',14)} Preview what ${e(nameOf(item.recipientId))} receives</button>`).join('')}</details>` : ''}
    <div class="dialog-actions"><button class="secondary-button" data-action="close-dialog">Close</button><button class="primary-button" data-action="approve" disabled>Authorize selection ${icon('arrow',16)}</button></div>`;
}
