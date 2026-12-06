import { escape as e, icon } from './icons.js';

const palette = {
  rosa: ['#d9e9ad','#314332'], ana: ['#e4cbad','#65482e'],
  elena: ['#ead8c2','#6f503a'], mateo: ['#c5d7d5','#3c5857'],
  tomas: ['#cddcc8','#496341'], luis: ['#d4d4dd','#56566b'],
  irene: ['#ead3cd','#74574f'], mia: ['#d9d5e8','#655a75'],
};
const positions = {
  elena:[248,47], mateo:[448,47], tomas:[107,168], rosa:[341,168],
  luis:[556,168], irene:[729,168], ana:[107,285], mia:[465,285],
};

function treeLayout(state) {
  if (state.workspace !== 'personal') return {centers:positions, width:824, height:332, nodeWidth:104};
  const parents = new Map(state.people.map(person => [person.id, []]));
  for (const edge of state.edges) parents.get(edge.child)?.push(edge.parent);
  const levels = new Map();
  const byId = new Map(state.people.map(person => [person.id, person]));
  function level(id) {
    if (levels.has(id)) return levels.get(id);
    const ancestors = parents.get(id) || [];
    const depth = Math.max(byId.get(id)?.generation || 0, ...ancestors.map(parent => level(parent) + 1));
    levels.set(id, depth);
    return depth;
  }
  const rows = new Map();
  for (const person of state.people) {
    const depth = level(person.id);
    if (!rows.has(depth)) rows.set(depth, []);
    rows.get(depth).push(person);
  }
  const width = Math.max(580, ...[...rows.values()].map(row => row.length * 166 + 36));
  const height = Math.max(256, (rows.size - 1) * 106 + 106);
  const centers = {};
  const ranks = [...rows.keys()].sort((a,b) => a-b);
  for (const [index, rank] of ranks.entries()) {
    const row = rows.get(rank);
    row.forEach((person, i) => {
      centers[person.id] = [width / 2 + (i - (row.length - 1)/2) * 166, height / 2 + (index - (ranks.length - 1)/2) * 106];
    });
  }
  return {centers,width,height,nodeWidth:146};
}

function ownerOf(state) {
  return state.people.find(person => person.id === state.profile);
}

function degreeLabel(degree) {
  const labels = {1:'First-degree', 2:'Second-degree', 3:'Third-degree'};
  return labels[degree] || 'Distant';
}

function familyLabel(person, state) {
  if (person.id === state.profile) return 'Index case';
  const candidate = (state.relationships || state.candidates).find(item => item.id === person.id);
  return candidate?.relationship || 'Recorded relative';
}

export function pathNames(ids, state) {
  if (!Array.isArray(ids)) return '';
  return ids.map(id => state.people.find(person => person.id === id)?.name || id)
    .map(name => `<span>${e(name)}</span>`).join(icon('arrow',12));
}

function graph(state, selected, path) {
  const segments = new Set(path.slice(1).map((id,i) => [id,path[i]].sort().join('|')));
  const {centers,width,height,nodeWidth} = treeLayout(state);
  const personal = state.workspace === 'personal';
  const loc = id => centers[id];
  const edges = [...state.edges].sort((a,b) => Number(segments.has([a.parent,a.child].sort().join('|'))) - Number(segments.has([b.parent,b.child].sort().join('|'))));
  const links = edges.map(edge => {
    const [x1,y1]=loc(edge.parent), [x2,y2]=loc(edge.child);
    const active=segments.has([edge.parent,edge.child].sort().join('|'));
    const pivot = y1 + 47 + (edge.parent === 'mateo' || edge.parent === 'luis' ? 12 : 0);
    return `<path class="edge ${edge.kind === 'adoptive' ? 'adoptive' : ''} ${active ? 'in-path' : ''}" data-parent="${e(edge.parent)}" data-child="${e(edge.child)}" d="M${x1} ${y1+21} V${pivot} H${x2} V${y2-21}"/>`;
  }).join('');
  const partners = (state.partners || []).map(({left,right}) => {
    const [x1,y1]=loc(left), [x2,y2]=loc(right);
    const side = x2 >= x1 ? 1 : -1;
    const offset = x1 === x2 ? 0 : side * nodeWidth/2;
    return `<line class="partner-line" x1="${x1+offset}" x2="${x2-offset}" y1="${y1}" y2="${y2}"/>`;
  }).join('');
  const nodes=state.people.map(person => {
    const {id,name} = person, [x,y]=loc(id), index=id===state.profile, focused=id===selected;
    const [bg,ink]=palette[id] || ['#dadcd8','#404942'];
    const displayName = personal && [...name].length > 12 ? [...name].slice(0,11).join('')+'…' : name;
    return `<g class="person-node ${index ? 'index-node' : ''} ${focused ? 'picked' : ''}" transform="translate(${x-nodeWidth/2} ${y-21})" role="button" tabindex="0" aria-label="View ${e(name)}, ${e(familyLabel(person,state))}" aria-pressed="${focused}" data-action="person" data-id="${e(id)}">
      <title>${e(name)} · ${e(familyLabel(person,state))}</title>
      <rect class="node-ring" x="-4" y="-4" width="${nodeWidth+8}" height="50" rx="12"/>
      <rect class="node-box" width="${nodeWidth}" height="42" rx="8"/>
      <circle cx="19" cy="21" r="11.5" fill="${bg}"/>
      <text class="node-initial" x="19" y="25" fill="${ink}" text-anchor="middle">${e(name.slice(0,1))}</text>
      <text class="node-name" x="37" y="${index ? 19 : 25}">${e(displayName)}</text>
      ${index ? '<text class="node-small" x="37" y="32">Index case</text>' : ''}
    </g>`;
  }).join('');
  return `<div class="genealogy-scroll ${personal?'editable-canvas':''}" tabindex="0" role="region" aria-label="Interactive family tree. Use the keyboard to explore each person."><svg class="genealogy" ${personal?`style="--diagram-width:${width}px;--diagram-height:${height}px"`:''} viewBox="0 0 ${width} ${height}" role="group" aria-label="Family relationship graph">
    ${partners}${links}${nodes}</svg></div>`;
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

function inspector(state, selected, relationship, paths, activeIndex, permitted) {
  const person = state.people.find(item => item.id === selected) || state.people[0];
  const index = person.id === state.profile;
  const owner = ownerOf(state);
  const candidate = state.candidates.find(item => item.id === selected);
  const excluded = state.excluded.find(item => item.id === person.id);
  const reason = excluded?.reason;
  let message;
  if (index) message = owner.name + ' is the starting point for this family history.';
  else if (paths.length && !permitted[activeIndex]) {
    message = 'This family path is outside the branches ' + owner.name + ' permits for outreach.';
    if (candidate) message += ' ' + person.name + ' is eligible through another permitted path. ' +
      owner.name + ' decides whether to share a notice.';
  } else if (candidate) message = 'This path makes ' + person.name + ' eligible for an educational notice. '+owner.name+' decides whether to share it.';
  else message = reason || 'The available history does not establish an eligible relationship for this family outreach.';
  const [bg,ink]=palette[person.id] || ['#d7dcd3','#344135'];
  return `<aside class="panel person-panel" aria-labelledby="person-heading">
    <div class="panel-title compact"><span class="section-label">${icon('user',15)} Selected person</span></div>
    <div class="inspector-main">
      <div class="person-identity"><span class="avatar-lg" style="--avatar-bg:${bg};--avatar-ink:${ink}">${e(person.name.slice(0,1))}</span>
      <div><h2 id="person-heading">${e(person.name)}</h2><p>${index?'Index person':relationship ? e(owner.name)+'’s '+ e(relationship.relationship):'Family connection'}</p></div></div>
      <span class="badge ${relationship || index ? 'green' : 'neutral'}">${icon(relationship || index ? 'route':'info',13)} ${relationship ? e(degreeLabel(relationship.degree))+' relative' : index ? 'Family history starts here' : 'No notice suggested'}</span>
      <hr/>
      <h3>${paths.length ? 'Family path':'Relationship review'}</h3>
      ${paths.length ? routePicker(paths,activeIndex,state,permitted) + `<div class="route-list" aria-live="polite">${pathNames(paths[activeIndex],state)}</div>` : ''}
      <p class="body-copy">${e(message)}</p>
      ${state.workspace==='personal' ? `<div class="person-edits"><button class="secondary-button" data-action="edit-person">${icon('edit',14)} Edit person</button>
        ${state.edges.some(edge => edge.parent === selected || edge.child === selected) ? `<button class="secondary-button" data-action="edit-parent">${icon('route',14)} Edit parent link</button>` : ''}</div>` : ''}
      ${state.guideline?.url?.startsWith('https://') ? `<a class="source-link" href="${e(state.guideline.url)}" target="_blank" rel="noopener noreferrer">${e(state.guideline.title)} ${icon('external',13)}</a>`:''}
    </div>
  </aside>`;
}

export function renderFamily(state, selected, routeIndex = null) {
  const approved = (state.notices || []).filter(item => item.status === 'approved').length;
  const personal = state.workspace === 'personal';
  const owner = ownerOf(state);
  const relationship = (state.relationships || state.candidates).find(item => item.id === selected);
  const paths = relationship?.paths || [];
  const permitted = paths.map(path => state.allowedBranches == null || state.allowedBranches.includes(path[1]));
  const activeIndex = paths[routeIndex] ? routeIndex : Math.max(0, permitted.indexOf(true));
  const availableActions = personal ? `<div class="tree-toolbar" role="group" aria-label="Family tree tools">
    <button class="primary-button" data-action="add-relative">${icon('users',16)} Add a relative</button>
    <button class="secondary-button" data-action="link-people" ${state.people.length<2?'disabled':''}>${icon('route',15)} Link people</button>
    <a href="#visit" data-nav="visit" class="secondary-button">${icon('book',15)} Prepare for a visit</a>
    </div>` : `<div class="tree-toolbar"><a href="#visit" data-nav="visit" class="secondary-button">${icon('book',15)} Prepare for a visit</a>
    <button class="text-button" data-action="open-tree">${state.hasPersonal?'Open my tree':'Create a family tree'} ${icon('arrow',14)}</button></div>`;
  return availableActions + `<div class="content-grid">
    <section class="panel graph-panel family-chart" aria-labelledby="family-graph-title">
      <div class="panel-title"><div class="title-with-icon"><span class="line-icon">${icon('family',20)}</span><h2 id="family-graph-title">Family tree</h2></div><span class="count-label">${state.people.length} ${state.people.length===1?'person':'people'}</span></div>
      <div class="graph-canvas">
        ${graph(state,selected,paths[activeIndex] || [])}
      </div>
      <p class="swipe-hint">${icon('swap',13)} Swipe to explore the tree</p>
      <div class="graph-legend"><span><i class="swatch solid"></i>Selected path</span><span><i class="swatch muted"></i>Parentage</span><span><i class="swatch dashed"></i>${state.edges.some(edge=>edge.kind==='adoptive')?'Partner or adoptive link':'Partner'}</span></div>
    </section>
    ${inspector(state,selected,relationship,paths,activeIndex,permitted)}
    ${personal?`<section class="panel edit-panel"><div><span class="section-label">${icon('pulse',15)} Index history</span><h2>Familial hypercholesterolemia</h2>
    <p>${state.evidence?.confirmed?'Confirmation recorded for this fictional case. Educational outreach is available for qualifying relatives.':'History unknown. Record the starting person’s history before reviewing educational outreach.'}</p></div>
    <button class="secondary-button" data-action="edit-history">${icon('edit',15)} Edit history</button></section>`:`<section class="panel edit-panel"><div><span class="section-label">${icon('swap',15)} Explore a change</span><h2>Ana’s parent link</h2><p>Change Tomás and Ana’s relationship to see how the family path responds.</p></div>
      <div class="segment" role="group" aria-label="Ana’s parent relationship">
        ${['biological','adoptive'].map(k => `<button data-action="filiation" data-id="${k}" aria-pressed="${state.filiation===k}" class="${state.filiation===k?'selected':''}">${state.filiation===k?icon('check',14):''} ${k==='biological'?'Biological':'Adoptive'}</button>`).join('')}
      </div></section>`}
    <section class="consent-panel"><span class="section-label">${icon('shield',15)} Consent</span><h2>${e(owner.name)}’s notices</h2><p>${approved ? e(approved)+(approved===1?' notice authorized.':' notices authorized.')+' Review access below.' : e(owner.name)+' chooses who receives the family notice.'}</p><button class="light-button" data-action="consent">Review recipients ${icon('arrow',16)}</button></section>
  </div>
  ${personal?'':`<div class="context-note">${icon('book',17)}<span><strong>Family history</strong> · Familial hypercholesterolemia. Use these paths to prepare for a conversation with a clinician.</span></div>`}`;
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
  const eligible = state.candidates.filter(person => !active.some(item => item.recipientId === person.id));
  const rows = eligible.map(person => `<label class="consent-row"><input type="checkbox" name="recipient" value="${e(person.id)}"/>
    <span><strong>${e(person.name)}</strong><small>${e(person.relationship)} · ${e(degreeLabel(person.degree))} relative</small></span></label>`).join('');
  const peek = state.people.filter(p => p.id !== state.profile && !active.some(n => n.recipientId === p.id));
  const selected = state.noticeOptions.find(option => option.value === wording) ?? state.noticeOptions[0];
  return `<span class="section-label">${icon('shield',15)} ${e(owner.name)}’s consent</span><h2 id="dialog-title">Notice recipients</h2>
    <p>Choose the message for the relatives you select below. Previously authorized notices keep their original wording.</p>
    <div class="tree-fields"><label>Notice wording<select name="notice-wording">${state.noticeOptions.map(option=>
      `<option value="${e(option.value)}" ${option===selected?'selected':''}>${e(option.label)}</option>`).join('')}</select></label></div>
    <div data-notice-preview aria-live="polite">${renderNotice(selected.notice,'Notice preview')}</div>
    ${active.length ? `<h3>Authorized recipients</h3><div class="dialog-list">${active.map(item => {
      const name = state.people.find(person => person.id === item.recipientId)?.name || item.recipientId;
      return `<div class="consent-row"><strong>${e(name)}</strong><button class="text-button" data-action="inbox" data-id="${e(item.recipientId)}" aria-label="Open ${e(name)}’s inbox">View inbox</button><button class="text-button" data-action="revoke" data-id="${e(item.recipientId)}" aria-label="Revoke access for ${e(name)}">Revoke access</button></div>`;
    }).join('')}</div><p class="micro">Revoking access removes the notice from this demo inbox.</p>`:''}
    ${eligible.length ? `<h3>Eligible relatives</h3><div class="dialog-list">${rows}</div>` : `<p>${active.length?'All eligible relatives are authorized.':state.evidence?.confirmed?'No relatives currently meet the outreach rule.':'Confirmed index history is required before authorizing a notice.'}</p>`}
    ${peek.length?`<details class="recipient-inboxes" ${state.workspace==='personal'?'':'open'}><summary>Local recipient inboxes</summary>${peek.map(p=>`<button class="text-button inbox-link" data-action="inbox" data-id="${e(p.id)}">${icon('mail',14)} Open ${e(p.name)}’s inbox</button>`).join('')}</details>`:''}
    <div class="dialog-actions"><button class="secondary-button" data-action="close-dialog">Close</button><button class="primary-button" data-action="approve" disabled>Authorize selection ${icon('arrow',16)}</button></div>`;
}
