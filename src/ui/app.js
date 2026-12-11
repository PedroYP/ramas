import './styles.css';
import { mascot } from './brand.js';
import './editor.css';
import './stage/stage.css';
import './theme.css';
import { escape as e, icon, mark } from './icons.js';
import { activeRoute, renderConsent, renderFamily, renderNotice, renderCareCarousel } from './family-view.js';
import { conditionLabel } from '../family/catalog.js';
import { downloadText } from '../care/exchange.js';
import { conditionsOf, relationText, statusOf } from './stage/graph-stage.js';
import { attachNodeCards } from './stage/node-card.js';
import { createGraphZoom } from './stage/zoom.js';
import { attachSheetDrag } from './sheet-drag.js';
import { ghostLine, placeMenu, renderNodeMenu } from './stage/context-menu.js';
import { cut, intro, leak, pulseRoute, stop as stopPulse, traceSignal } from './stage/pulse.js';
import { renderPublication, renderTerritory } from './territory-view.js';
import { renderHome, renderTreeEditor } from './tree-editor.js';
import { conditionValues, filterConditions, localMatches, renderConditionEditor } from './condition-editor.js';
import { renderLearn } from './learn-view.js';
import { INTAKE_SAMPLE, renderIntake, renderIntakePreview } from './intake-view.js';
import { INTAKE_PROVIDERS, readFamily } from '../family/intake.js';
import { makeAdapter } from '../family/llm.js';
import { createTour } from './tour.js';
import { attachTerms } from './terms.js';

// Also the list of routes. Community network stays reachable at #territory but is not in the menu.
const screenTitles = {home:'Home', family:'Family network', visit:'Clinical visit', territory:'Community network'};
const treeForms = ['create-tree','add-relative','link-people','edit-history','edit-person','edit-parent'];
const VIEW_ACTIONS = new Set(['panel-tab','expand-panel','care-step','care-3d','signal-open','learn','learn-back','menu','menu-close','tour','stage-backdrop','sheet','toggle-details','connect-cancel']);

export function mountApp({ family, territory }) {
  const app = document.querySelector('#app');
  const legacyScreens = new Map([['#familia','#family'],['#territorio','#territory'],['#household','#home']]);
  function readScreen() {
    const canonicalHash = legacyScreens.get(location.hash);
    if (canonicalHash) history.replaceState(history.state,'',canonicalHash);
    const route = location.hash.slice(1);
    return Object.hasOwn(screenTitles,route) ? route : 'home';
  }
  let screen = readScreen();
  let familyData, publication, familyError, territoryError;
  let familyLoading = false, territoryLoading = false, busy = false;
  let selectedPerson = 'ana', selectedSector = 'riverside', comparison = false;
  let routeIndex = null;
  let modal = '', modalTrigger = '', alertText = '';
  let offlineReady = false, offlineFailed = false;
  let inbox = {muted:false,notices:[]}, inboxOwner = '', wording = 'condition';
  // The intake assistant keeps the text and choices while the dialog is open; never the key.
  let intakeDraft = {}, intakeResult = null;
  // The graph stage: view mode, the selected person's signals, the naive comparison and the 3D layers.
  let stageMode = 'ramas', signalView = null, activeSignal = null, naiveView = null, kinshipMeta = null;
  // The care card whose path is traced in the 3D view; a traced signal and a traced card exclude each other.
  let activeCare = null;
  let introPlayed = false, strata = null, strataHost = null;
  // Panel and disclosure state that survives repaints.
  let panelTab = 'person', openSignals = new Set(), quietOpen = false, cypherOpen = false, clinicianOpen = new Set();
  // popover: the one open drop-down (families, people or legend); it closes on any click outside it.
  let peopleFilter = '', focusMode = true, popover = null, detailsHidden = false, sheet = 'half', menuOpen = false, panelExpanded = false, filiationPreview = null;
  // The care carousel in the expanded panel: cards for the selected person, the one shown, and a pause flag.
  let careView = null, careIndex = 0, carePaused = false, careShownAt = 0;
  let extensionEl = null;
  // The condition form and the generic confirmation share the dialog.
  let conditionTarget = {person:null, observation:null, choosePerson:false}, pending = null, searchTimer = 0;
  let learnKey = null, learnReturn = 'person';
  app.innerHTML = `<header class="masthead"><div class="mast-inner">
    <button class="menu-button" type="button" data-action="menu" aria-expanded="false" aria-controls="app-drawer" aria-label="Open menu">${icon('bars',20)}</button>
    <a class="brand" href="#home" data-nav="home" aria-label="Ramas home">${mark}<span>Ramas</span></a>
    <span class="section-title" id="section-title" aria-live="polite"></span>
    <div class="nav-end"><span id="network-status" class="network-state"></span>
      <button class="tour-button" type="button" data-action="tour" aria-label="Start the guided tour">?</button>
      <span class="header-avatar" id="role-avatar" aria-hidden="true"></span></div>
  </div></header>
  <div class="app-drawer" id="app-drawer" hidden>
    <div class="drawer-scrim" data-action="menu-close"></div>
    <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="Menu">
      <div class="drawer-head">${mark}<b>Ramas</b><button class="dialog-x" type="button" data-action="menu-close" aria-label="Close menu">${icon('close',18)}</button></div>
      <nav class="main-nav" aria-label="Workspaces">
        <a href="#family" data-nav="family">${icon('family',18)}<span><b>Family network</b><small>The graph, signals and notices</small></span></a>
        <a href="#visit" data-nav="visit">${icon('book',18)}<span><b>Clinical visit</b><small>Prepare a brief for a clinician</small></span></a>
      </nav>
      <div class="drawer-extra"><span class="drawer-label">Build a family</span>
        <button class="secondary-button" type="button" data-action="intake">${icon('pulse',15)} Create a family from text</button>
        <span class="drawer-label">Guided tours</span>
        <button class="secondary-button" type="button" data-action="tour" data-id="family">${icon('family',15)} The family graph</button>
        <button class="secondary-button" type="button" data-action="tour" data-id="layers">${icon('layers',15)} The 3D layers</button>
        <button class="secondary-button" type="button" data-action="tour" data-id="editing">${icon('edit',15)} Editing your family</button>
        <a class="secondary-button" href="https://github.com/PedroYP/ramas#readme" target="_blank" rel="noopener noreferrer">${icon('external',15)} About the data and rules</a></div>
    </div>
  </div>
  <main id="main" tabindex="-1"><div id="workspace"></div></main>
  <footer class="site-footer"><a class="footer-brand" href="#home" data-nav="home">${mark} Ramas</a><span>Built with Relate <i></i> Synthetic health workspace</span></footer>
  <dialog id="ramas-dialog" aria-labelledby="dialog-title"><button class="dialog-x" type="button" aria-label="Close dialog" data-action="close-dialog">${icon('close',19)}</button><div id="dialog-body"></div></dialog>
  <div class="toast" role="status" aria-live="polite" hidden></div>`;
  const work = app.querySelector('#workspace');
  const graphZoom = createGraphZoom(work);
  attachSheetDrag(work, name => { sheet = name; paint(); });
  work.innerHTML = '<div data-region="hero"></div><div data-region="error"></div><div data-region="archive"></div><div data-region="content"></div><div data-region="extension"></div><div data-region="actions"></div>';
  const region = Object.fromEntries([...work.querySelectorAll('[data-region]')].map(el=>[el.dataset.region,el]));
  let extensionState;
  const dialog = app.querySelector('dialog');
  const body = app.querySelector('#dialog-body');
  const toast = app.querySelector('.toast');
  let timer;

  function announce(message) {
    if (timer) clearTimeout(timer);
    toast.textContent = message;
    toast.hidden = false;
    timer = setTimeout(() => { toast.hidden = true; }, 4300);
  }
  function announceError(message) {
    alertText = message;
    paint();
    if (dialog.open) {
      const problem = document.createElement('p');
      problem.className = 'error-message';
      problem.setAttribute('role','alert');
      problem.textContent = message;
      body.append(problem);
    }
  }
  function status() {
    const online = navigator.onLine;
    app.querySelector('#network-status').innerHTML = (online ? '<i></i>' : icon('offline',15))+(online?'Online':'Offline');
    const owner = familyData?.people.find(person=>person.id===familyData.profile);
    app.querySelector('#role-avatar').textContent = (screen==='family'||screen==='visit')&&owner ? [...owner.name][0] : 'R';
    for (const a of app.querySelectorAll('.main-nav a')) {
      if (a.dataset.nav===screen) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    app.querySelector('#section-title').textContent = screen === 'home' ? '' : screenTitles[screen];
    document.body.classList.toggle('immersive', screen === 'family' && Boolean(familyData));
  }
  function setMenu(open) {
    menuOpen = open;
    const drawer = app.querySelector('#app-drawer');
    drawer.hidden = !open;
    app.querySelector('.menu-button').setAttribute('aria-expanded', String(open));
    if (open) drawer.querySelector('.main-nav a[aria-current="page"], .main-nav a')?.focus();
    else if (drawer.contains(document.activeElement)) app.querySelector('.menu-button').focus();
  }
  function hero() {
    if (screen === 'home') return '';
    // The family screen is the graph itself; its page heading stays for screen readers.
    if (screen === 'family' && familyData) {
      const owner = familyData.people.find(person=>person.id===familyData.profile);
      return `<h1 class="sr-only">${owner?e(owner.name)+'’s ':'Your '}family network</h1>`;
    }
    const owner = familyData?.people.find(person=>person.id===familyData.profile);
    if (screen === 'visit') return `<div class="hero"><div class="hero-copy"><span class="eyebrow"><i></i> Visit preparation</span><h1>Clinical <em>visit</em></h1><p>Choose the family context to share with a clinician.</p></div>
      ${owner?`<div class="hero-context"><span class="synthetic-tag">${icon('family',14)} ${e(owner.name)}’s ${familyData.workspace==='personal'?'tree':'example'}</span></div>`:''}</div>`;
    const familyScreen=screen==='family';
    const storage = familyData?.persistence;
    const statusTxt = familyScreen
      ? (storage==='opfs'?'Saved on this device':storage==='memory'?'Temporary session':familyError?'Family graph unavailable':'Opening local graph')
      : (publication?.source==='api'?'Live API report':publication?.source==='scenario'?'Scenario report':publication?'Bundled report':territoryError?'Report unavailable':'Opening weekly report');
    const pub = familyScreen && familyData?.workspace==='published' ? familyData.publication : null;
    if (pub) return `<div class="hero"><div class="hero-copy"><span class="eyebrow"><i></i> Published family · ${e(pub.gene ?? '')}</span>
      <h1>${e(pub.title)}</h1><p>${e(pub.summary ?? '')}</p></div>
      <div class="hero-context"><span class="synthetic-tag">${icon('book',14)} Real case report · ${e(pub.license ?? '')}</span><span class="storage-status">${icon('lock',14)} ${e(statusTxt)}</span></div>
      </div>`;
    return `<div class="hero"><div class="hero-copy"><span class="eyebrow"><i></i> ${familyScreen?'Family health':'Community surveillance'}</span>
      <h1>${familyScreen?(owner?e(owner.name)+'’s ':'Your ')+'<em>family network</em>':'Community <em>health signals</em>'}</h1>
      <p>${familyScreen?(familyData?.workspace==='personal'?'Add relatives, record their relationships and choose who can receive a family health notice.':'Explore the example and choose who receives a family health notice.'):'See which shared places connect sectors reporting a health signal in the same week.'}</p></div>
      <div class="hero-context"><span class="synthetic-tag">${icon('flask',14)} ${familyScreen&&familyData?.workspace==='personal'?'Your fictional tree':familyScreen?'Guided example':'Synthetic case'}</span><span class="storage-status">${icon(familyScreen?'lock':'layers',14)} ${e(statusTxt)}</span></div>
      </div>`;
  }
  function focusKey(element) {
    if (!element?.dataset?.action) return null;
    return [element.dataset.action,element.dataset.id,element.dataset.value];
  }
  function restoreFocus(key, container) {
    if (!key) return;
    const target=[...container.querySelectorAll('[data-action]')].find(el=>el.dataset.action===key[0] && el.dataset.id===key[1] && el.dataset.value===key[2]);
    target?.focus({preventScroll:true});
  }
  function loadingOrError(error, action) {
    return `<section class="panel empty-state" ${error?'role="alert"':'aria-busy="true"'}>${error?mascot('wave',{size:96,className:'mascot empty-mascot-img'}):`<span class="line-icon">${icon('layers',21)}</span>`}<h2>${error?'This network could not be opened':'Opening network…'}</h2>
      ${error?`<p>${e(error)}</p><button class="secondary-button" data-action="${action}">${icon('refresh',15)} Try again</button>`:'<span class="loading-bar"></span>'}</section>`;
  }
  function paint() {
    const key = work.contains(document.activeElement) ? focusKey(document.activeElement) : null;
    const filterFocused = document.activeElement?.name === 'people-filter';
    const panelBody = work.querySelector('[data-panel-body]');
    const panelScroll = panelBody ? {tab:panelTab, person:selectedPerson, top:panelBody.scrollTop} : null;
    const diagram = work.querySelector('.genealogy-scroll, .territory-canvas');
    const diagramClass = diagram?.className;
    const previousScroll = diagram?.scrollLeft || 0;
    const familyScreen = screen === 'family';
    document.title='Ramas · '+screenTitles[screen];
    status();
    let content = '';
    let component = '';
    if (screen === 'home') content = renderHome(familyData, familyError);
    if (familyScreen || screen === 'visit') {
      if (!familyData) content = loadingOrError(familyError,'retry-family');
      else if (familyScreen) {
        const signal = signalView?.subject === selectedPerson ? signalView.signals.find(item => item.id === activeSignal) : null;
        content = renderFamily(familyData,selectedPerson,routeIndex,{
          mode:stageMode, signals:signalView, activeSignal:signal?.id ?? null,
          evidence:signal && signal.verdict !== 'no_signal' ? signal.evidence : [], naive:naiveView, kinshipMeta,
          tab:panelTab, learn:panelTab==='learn' && learnKey ? renderLearn(learnKey) : null, openSignals, quietOpen, cypherOpen, clinicianOpen, peopleFilter, focus:focusMode, popover, detailsHidden, sheet, expanded:panelExpanded, filiationPreview, care:careView, careIndex,
          storage:familyData.persistence === 'opfs' ? 'Saved on this device' : familyData.persistence === 'memory' ? 'Temporary session. Reloading clears changes' : '',
          offline:offlineReady ? 'Ready to open offline.' : offlineFailed ? 'Offline reload unavailable' : '',
        });
        component = 'ramas-sharing';
      } else component = 'ramas-visit';
    }
    if (screen === 'territory') {
      content = publication ? renderTerritory(publication,selectedSector,comparison) + '<ramas-community-scenario></ramas-community-scenario>' : loadingOrError(territoryError,'retry-territory');
    }
    const reset = '';
    let offline = '';
    // On the family screen the stage shows the offline status itself.
    region.hero.innerHTML = hero();
    region.error.innerHTML = alertText?`<p class="error-message" role="alert">${e(alertText)}</p>`:'';
    if (screen === 'territory' && publication) {
      let picker = region.archive.firstElementChild;
      if (!picker) {
        picker=document.createElement('ramas-release-picker');
        region.archive.append(picker);
      }
      if (picker.current !== publication) picker.publication=publication;
    } else region.archive.replaceChildren();
    region.content.innerHTML = content;
    for (const control of region.content.querySelectorAll('ramas-community-scenario')) {
      control.publication = publication;
    }
    if (component !== (extensionEl?.localName || '')) {
      extensionEl?.remove();
      extensionEl = component ? document.createElement(component) : null;
      extensionState = undefined;
    }
    // On the family screen the sharing tools live inside the Person tab.
    const slot = region.content.querySelector('[data-extension-slot]');
    // Moving a custom element reconnects it and resets its form, so move it only when its home changes.
    const home = slot ?? (familyScreen && familyData ? null : region.extension);
    if (extensionEl && !home) extensionEl.remove();
    else if (extensionEl && extensionEl.parentElement !== home) home.append(extensionEl);
    const extension = extensionEl;
    if (extension && extensionState !== familyData) {
      extensionState = familyData;
      extension.context = {family, state:familyData};
    }
    region.actions.innerHTML = (offline || reset) ? `<div class="workspace-actions"><span>${e(offline)}</span>${reset}</div>` : '';
    const nextDiagram = work.querySelector('.genealogy-scroll, .territory-canvas');
    if (previousScroll && nextDiagram?.className === diagramClass) nextDiagram.scrollLeft = previousScroll;
    restoreFocus(key,work);
    if (filterFocused) {
      const input = work.querySelector('[name="people-filter"]');
      input?.focus({preventScroll:true});
      input?.setSelectionRange(input.value.length, input.value.length);
    }
    const nextPanel = work.querySelector('[data-panel-body]');
    if (nextPanel && panelScroll && panelScroll.tab === panelTab && panelScroll.person === selectedPerson) nextPanel.scrollTop = panelScroll.top;
    afterStagePaint();
  }
  // Keep the WebGL view alive across repaints: move its host into the new placeholder.
  function afterStagePaint() {
    if (!autoTour && screen === 'family' && familyData) { autoTour = true; maybeAutoTour('family', 1600); }
    const stage = work.querySelector('.stage');
    const placeholder = stage?.querySelector('[data-strata]');
    if (!placeholder && strata) disposeStrata();
    if (placeholder && strataHost) placeholder.replaceWith(strataHost);
    else if (placeholder) {
      strataHost = placeholder;
      void import('./strata/strata.js').then(({mountStrata}) => {
        if (strataHost !== placeholder || !placeholder.isConnected) return;
        strata = mountStrata(placeholder, strataData());
      }).catch(() => { placeholder.innerHTML = '<p class="strata-fallback">The 3D layers need WebGL, which this browser has not enabled. The 2D graph shows the same data.</p>'; });
    }
    if (strata && stage?.querySelector('[data-strata]')) strata.update(strataData());
    if (!stage) stopPulse();
    graphZoom.apply();
    if (stage && !introPlayed && stageMode !== 'strata') { introPlayed = true; intro(stage); }
  }
  function disposeStrata() {
    strata?.dispose();
    strata = null; strataHost = null;
  }
  function strataData() {
    const signal = signalView?.signals.find(item => item.id === activeSignal) ?? null;
    const care = careView?.subject === selectedPerson ? careView : null;
    return {state:familyData, selected:selectedPerson, signals:signalView, signal, layers:layersCache, care, activeCare:care ? activeCare : null};
  }
  let layersCache = null;
  async function loadStage({traversals = false} = {}) {
    if (!familyData) return;
    try {
      signalView = await family.getSignals(selectedPerson);
      if (activeSignal && !signalView.signals.some(item => item.id === activeSignal && item.verdict !== 'no_signal')) activeSignal = null;
      if (traversals || !kinshipMeta) {
        const ramas = await family.inspectTraversal('ramas');
        kinshipMeta = {params:ramas.params, rowCount:ramas.rowCount, elapsedMs:ramas.elapsedMs, plan:ramas.plan};
        if (stageMode === 'naive') {
          const naive = await family.inspectTraversal('naive');
          const eligible = new Set(ramas.results.map(item => item.id));
          const names = new Map(familyData.people.map(person => [person.id, person.name]));
          naiveView = {results:naive.results, ramas:ramas.results,
            leaks:naive.results.filter(item => !eligible.has(item.id)).map(item => ({id:item.id, name:names.get(item.id) || item.id})),
            meta:{params:naive.params, rowCount:naive.rowCount, elapsedMs:naive.elapsedMs, plan:naive.plan}};
        }
      }
      if (stageMode === 'strata' && !layersCache) layersCache = await family.getLayers();
      if (panelExpanded || stageMode === 'strata') await loadCare();
    } catch (error) { alertText = error.message || 'The family signals could not be read.'; }
  }
  // Care advice is read when the panel opens and again when the person or the family changes.
  async function loadCare() {
    if (!familyData) return;
    if (careView?.subject === selectedPerson && careView.state === familyData) return;
    try {
      const cards = await family.getCare(selectedPerson);
      careView = {subject:selectedPerson, name:familyData.people.find(person => person.id === selectedPerson)?.name ?? '', cards, state:familyData};
      careIndex = 0; careShownAt = Date.now();
    } catch { careView = null; }
  }
  function stepCare(delta) {
    if (!careView?.cards.length) return;
    careIndex = (careIndex + delta + careView.cards.length) % careView.cards.length;
    careShownAt = Date.now();
    const host = work.querySelector('[data-care-carousel]');
    if (host) host.outerHTML = renderCareCarousel(careView, careIndex);
  }
  // Advances on its own, unless the reader is pointing at it, focused in it, or prefers less motion.
  setInterval(() => {
    if (!panelExpanded || screen !== 'family' || carePaused || document.hidden || (careView?.cards.length ?? 0) < 2) return;
    if (Date.now() - careShownAt < 6500) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    stepCare(1);
  }, 1000);
  for (const [type, paused] of [['pointerover', true], ['focusin', true], ['pointerout', false], ['focusout', false]]) {
    app.addEventListener(type, event => {
      const inside = node => !!node?.closest?.('[data-care-carousel]');
      if (paused ? inside(event.target) : inside(event.target) && !inside(event.relatedTarget)) carePaused = paused;
    });
  }
  function stageElement() { return work.querySelector('.stage'); }
  function selectionPulse() {
    if (stageMode !== 'ramas') return;
    const {path} = activeRoute(familyData, selectedPerson, routeIndex);
    if (path.length > 1) pulseRoute(stageElement(), path);
  }
  function describePerson(id) {
    if (!familyData) return '';
    const person = familyData.people.find(item => item.id === id);
    if (!person) return '';
    const status = statusOf(person, familyData);
    const owner = familyData.people.find(item => item.id === familyData.profile);
    const history = conditionsOf(id, familyData);
    const excluded = familyData.excluded.find(item => item.id === id);
    const counted = (signalView?.signals || []).filter(signal => signal.verdict !== 'no_signal' && signal.evidence?.some(item => item.relative === id));
    return `<h4>${e(person.name)}</h4><p class="card-role">${e(relationText(person, familyData, true))}</p>
      <span class="card-status ${status.code}">${e(status.label)}</span>
      ${history.length ? `<ul>${history.map(item=>`<li><i class="${['fh','high-cholesterol','heart-disease','stroke','type2-diabetes'].includes(item.condition)?'':'onco'}"></i>${e(conditionLabel(item.condition))}${item.onsetAge!=null?' · onset '+e(item.onsetAge):item.index?' · index condition':' · onset unknown'}</li>`).join('')}</ul>` : '<p class="card-why">No history recorded.</p>'}
      ${counted.length ? `<p class="card-why">Part of ${e(signalView.subject===id?'their own':((familyData.people.find(p=>p.id===signalView.subject)?.name||'')+'’s'))} family history: ${counted.map(signal=>e(signal.headline || signal.label)).join('; ')}.</p>` : ''}
      ${excluded?.reason && id!==familyData.profile ? `<p class="card-why">${e(excluded.reason)}</p>` : ''}`;
  }
  const nodeCards = attachNodeCards(work, describePerson);
  attachTerms(app);
  // Node menu and connect mode.
  const nodeMenu = document.createElement('div');
  nodeMenu.className = 'node-menu'; nodeMenu.setAttribute('role','menu'); nodeMenu.hidden = true;
  const connectBar = document.createElement('div');
  connectBar.className = 'connect-bar'; connectBar.setAttribute('role','status'); connectBar.hidden = true;
  app.append(nodeMenu, connectBar);
  let connectMode = null, menuFor = null;
  function openNodeMenu(id, x, y) {
    if (screen !== 'family' || !familyData || stageMode === 'strata') return;
    nodeCards?.hide();
    menuFor = id;
    nodeMenu.innerHTML = renderNodeMenu(familyData, id);
    nodeMenu.setAttribute('aria-label', 'Actions for ' + (familyData.people.find(item=>item.id===id)?.name ?? 'this person'));
    nodeMenu.hidden = false;
    placeMenu(nodeMenu, x, y);
    nodeMenu.querySelector('[role=menuitem]')?.focus();
  }
  function closeNodeMenu(returnFocus) {
    if (nodeMenu.hidden) return;
    nodeMenu.hidden = true;
    if (returnFocus && menuFor) work.querySelector(`.person-node[data-id="${CSS.escape(menuFor)}"]`)?.focus();
  }
  function setConnect(mode) {
    connectMode = mode;
    work.querySelector('.ghost-link')?.remove();
    document.body.classList.toggle('connecting', Boolean(mode));
    connectBar.hidden = !mode;
    if (!mode) return;
    const name = familyData.people.find(item=>item.id===mode.from)?.name ?? '';
    const text = {parent:`Click the person ${name} is a parent of.`, child:`Click the person who is ${name}’s parent.`, partner:`Click ${name}’s partner.`}[mode.relation];
    connectBar.innerHTML = `${icon('route',15)}<span>${e(text)}</span><button class="secondary-button" data-action="connect-cancel">Cancel <kbd>Esc</kbd></button>`;
    announce(text);
  }
  work.addEventListener('contextmenu', event => {
    const node = event.target.closest?.('.person-node');
    if (!node) return;
    event.preventDefault();
    openNodeMenu(node.dataset.id, event.clientX, event.clientY);
  });
  work.addEventListener('node-menu', event => openNodeMenu(event.detail.id, event.detail.x, event.detail.y));
  // A click on a node in the 3D layers opens its explanation in the panel.
  work.addEventListener('strata-pick', event => {
    const {kind, id} = event.detail;
    if (kind === 'advice') { activeCare = id; activeSignal = null; }
    showLearn(kind + ':' + id);
  });
  work.addEventListener('pointermove', event => {
    if (connectMode) ghostLine(work.querySelector('svg.genealogy'), connectMode.from, event);
  });
  nodeMenu.addEventListener('keydown', event => {
    const items = [...nodeMenu.querySelectorAll('[role=menuitem]')];
    const index = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }
    if (event.key === 'Home') { event.preventDefault(); items[0]?.focus(); }
    if (event.key === 'End') { event.preventDefault(); items.at(-1)?.focus(); }
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); closeNodeMenu(true); }
  });
  // Guided tours. They start on their own once per browser, never under automation.
  const settle = ms => new Promise(resolve => setTimeout(resolve, ms));
  const tours = createTour({
    async prepare(chosen) {
      if (screen !== 'family') { location.hash = 'family'; await settle(500); }
      if (chosen.mode === 'strata' && stageMode !== 'strata') {
        work.querySelector('[data-action="stage-mode"][data-id="strata"]')?.click();
        await settle(matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 2400);
      }
      if (sheet === 'min') { sheet = 'half'; paint(); }
    },
  });
  const seen = name => { try { return localStorage.getItem('ramas_tour_' + name) === 'seen'; } catch { return true; } };
  const markSeen = name => { try { localStorage.setItem('ramas_tour_' + name, 'seen'); } catch {} };
  function startTour(name) {
    const chosen = name || (screen === 'family' && stageMode === 'strata' ? 'layers' : 'family');
    markSeen(chosen);
    void tours.start(chosen);
  }
  let autoTour = false;
  function maybeAutoTour(name, delay) {
    if (navigator.webdriver || seen(name)) return;
    setTimeout(() => {
      if (screen !== 'family' || dialog.open || tours.open || menuOpen || seen(name)) return;
      startTour(name);
    }, delay);
  }
  function showLearn(key) {
    if (!key) return;
    if (panelTab !== 'learn') learnReturn = panelTab;
    learnKey = key; panelTab = 'learn';
    if (sheet === 'min') sheet = 'half';
    paint();
    const panel = work.querySelector('[data-panel-body]');
    if (panel) { panel.scrollTop = 0; panel.querySelector('.learn-back')?.focus({preventScroll:true}); }
  }
  async function loadFamily() {
    if (familyLoading) return;
    familyError='';familyLoading=true;
    paint();
    try {
      familyData=await family.init();
      if (!familyData.people.some(person=>person.id===selectedPerson)) selectedPerson=familyData.profile;
      await loadStage({traversals:true});
    }
    catch (error) { familyError=error.message || 'The local graph engine is unavailable.'; }
    finally { familyLoading=false;paint(); }
  }
  async function loadTerritory() {
    if (territoryLoading) return;
    territoryError='';territoryLoading=true;
    paint();
    try {
      const loaded = await territory.load();
      if (publication?.source === 'scenario') return;
      publication = loaded;
      if (!publication.sectors.some(s=>s.id===selectedSector)) selectedSector=publication.sectors[0]?.id;
    } catch (error) { territoryError=error.message || 'The weekly report could not be loaded.'; }
    finally { territoryLoading=false;paint(); }
  }
  function navigate(next, focusMain = true) {
    if(!Object.hasOwn(screenTitles,next)) next='home';
    if (screen !== next) {
      routeIndex = null;
      if(dialog.open) dialog.close();
    }
    screen=next;alertText='';paint();
    if(['family','visit','home'].includes(next) && !familyData && !familyError) void loadFamily();
    if(next==='territory' && !publication && !territoryError) void loadTerritory();
    if(focusMain) app.querySelector('#main').focus({preventScroll:true});
  }
  function showModal(type, trigger) {
    modal=type;if(trigger) modalTrigger=trigger;
    if(type==='consent') body.innerHTML=renderConsent(familyData,wording);
    if(type==='publication') body.innerHTML=renderPublication(publication);
    if(treeForms.includes(type)) body.innerHTML=renderTreeEditor(type,familyData,selectedPerson);
    if(type==='condition') body.innerHTML=renderConditionEditor(familyData,conditionTarget.person,conditionTarget.observation,{choosePerson:conditionTarget.choosePerson});
    if(type==='intake') body.innerHTML=renderIntake(intakeDraft);
    if(type==='intake-preview') body.innerHTML=renderIntakePreview(intakeResult);
    if(type==='confirm') body.innerHTML=`<span class="section-label">${icon('info',15)} Please confirm</span><h2 id="dialog-title">${e(pending.title)}</h2><p>${e(pending.text)}</p>
      <div class="dialog-actions"><button class="secondary-button" data-action="close-dialog">Cancel</button><button class="primary-button danger" data-action="confirm-ok">${e(pending.label)}</button></div>`;
    if(type==='reset') body.innerHTML=`<span class="section-label">${icon('refresh',15)} Family case</span><h2 id="dialog-title">Reset this case?</h2><p>This restores Ana’s biological link and withdraws notices from this synthetic family case.</p><div class="dialog-actions"><button class="secondary-button" data-action="close-dialog">Cancel</button><button class="primary-button" data-action="confirm-reset">Reset case</button></div>`;
    if(type==='inbox') {
      const name=familyData.people.find(p=>p.id===inboxOwner)?.name || '';
      body.innerHTML=`<span class="section-label">${icon('mail',15)} Simulated relative</span><h2 id="dialog-title">What ${e(name)} receives</h2><p>Ramas keeps each relative’s copy in a separate store on this device, so a letter exists only where it was authorized. A relative can also opt out of family letters.</p>
        ${inbox.muted ? `<p class="inbox-note">${e(name)} opted out of family letters. Opt back in to see any letter still authorized.</p>` : inbox.notices.length ? inbox.notices.map(notice=>renderNotice(notice,'Family letter')).join('') : `<p class="inbox-note">No letter is authorized for ${e(name)}.</p>`}
        <button class="secondary-button" data-action="inbox-mute">${inbox.muted?'Opt back in':'Opt out of family letters'}</button>
        <div class="dialog-actions"><button class="primary-button" data-action="consent-back">Back to recipients</button></div>`;
    }
    if (!dialog.open) dialog.showModal();
    else dialog.querySelector('.dialog-x')?.focus();
    if(treeForms.includes(type) || type==='condition') body.querySelector('input, select')?.focus();
  }
  dialog.addEventListener('change',event=>{
    if(event.target.name!=='provider' || modal!=='intake') return;
    const preset=INTAKE_PROVIDERS[event.target.value];
    const form=event.target.form;
    form.elements.model.value=preset.model;
    form.elements.key.required=preset.needsKey;
  });
  dialog.addEventListener('close',()=>{ modal=''; restoreFocus([modalTrigger,undefined,undefined],work); });
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const box=dialog.getBoundingClientRect();
    if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();
  });
  app.addEventListener('change',event=>{
    if (event.target.name === 'notice-wording') {
      const selected=familyData.noticeOptions.find(option=>option.value===event.target.value);
      if (selected) {
        wording=selected.value;
        body.querySelector('[data-notice-preview]').innerHTML=renderNotice(selected.notice,'Letter preview');
      }
    }
    if (event.target.name === 'deceased') {
      const field=event.target.form?.querySelector('[data-death-field]');
      if(field){field.hidden=!event.target.checked; if(!event.target.checked) field.querySelector('input').value='';}
    }
    if (event.target.name === 'ageUnknown') {
      const age=event.target.form.elements.onsetAge;
      age.disabled=event.target.checked;
      if(event.target.checked) age.value='';
    }
    if (event.target.name === 'edge' && event.target.form?.dataset.form === 'edit-parent') {
      event.target.form.elements.kind.value = event.target.selectedOptions[0].dataset.kind;
    }
    if (event.target.name === 'relation') {
      const field=event.target.form?.querySelector('[data-kind-field]');
      if (field) {
        field.hidden=event.target.value==='partner';
        field.querySelector('select').disabled=field.hidden;
      }
      const sibling=event.target.form?.querySelector('[data-sibling-field]');
      if (sibling) {
        sibling.hidden=event.target.value!=='sibling';
        sibling.querySelector('select').disabled=sibling.hidden;
      }
    }
    if(event.target.name==='recipient') {
      const submit=body.querySelector('[data-action="approve"]');
      const count=body.querySelectorAll('input[name="recipient"]:checked').length;
      submit.disabled=!count;
      submit.innerHTML= (count ? 'Authorize '+count+' '+(count===1?'letter':'letters'):'Authorize selection')+' '+icon('arrow',16);
    }
  });
  app.addEventListener('toggle',event=>{
    const target=event.target;
    if(target.matches?.('[data-popover]')) {
      const name=target.dataset.popover;
      if(target.open) {
        popover=name;
        for(const other of app.querySelectorAll('[data-popover][open]')) if(other!==target) other.open=false;
        if(name==='people') requestAnimationFrame(()=>target.querySelector('[name="people-filter"]')?.focus());
      } else if(popover===name) popover=null;
    }
    if(target.matches?.('[data-quiet]')) quietOpen=target.open;
    if(target.matches?.('[data-clinician]')) { if(target.open) clinicianOpen.add(target.dataset.clinician); else clinicianOpen.delete(target.dataset.clinician); }
    if(target.matches?.('[data-cypher-panel]')) cypherOpen=target.open;
  },true);
  document.addEventListener('pointerdown',event=>{
    if(!popover) return;
    const open=app.querySelector(`[data-popover="${popover}"][open]`);
    if(open && !open.contains(event.target)) open.open=false;
  },true);
  app.addEventListener('input',event=>{
    if(event.target.name==='people-filter'){peopleFilter=event.target.value;paint();}
    if(event.target.name==='condition-search'){
      const form=event.target.form, term=event.target.value;
      clearTimeout(searchTimer);
      searchTimer=setTimeout(async()=>{
        let results;
        try { results=await family.searchConditions(term); }
        catch { results=localMatches(form,term); }
        if(!results.length && term.trim()) results=localMatches(form,term);
        if(form.isConnected && form.elements['condition-search'].value===term) filterConditions(form,results,term);
      },140);
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape' || dialog.open) return;
    if(panelExpanded && screen==='family'){panelExpanded=false;paint();work.querySelector('.panel-expand')?.focus();return;}
    if(connectMode){setConnect(null);return;}
    if(menuOpen){setMenu(false);return;}
    if(popover){
      const open=app.querySelector(`[data-popover="${popover}"][open]`);
      if(open){open.open=false;open.querySelector('summary')?.focus();}
      popover=null;return;
    }
    if(screen==='family' && focusMode && !event.target.closest?.('input,select,textarea')){focusMode=false;paint();}
  });
  app.addEventListener('keydown',event=>{
    const focusedNode=event.target.closest?.('.person-node');
    if(focusedNode && (event.key==='ContextMenu' || (event.key==='F10' && event.shiftKey))) {
      event.preventDefault();
      const box=focusedNode.getBoundingClientRect();
      openNodeMenu(focusedNode.dataset.id, box.right, box.top);
      return;
    }
    if(event.key==='Enter' && event.target.name==='condition-search') {
      event.preventDefault();
      const form=event.target.form;
      const first=form.querySelector(`[data-condition-chip="${CSS.escape(form.dataset.best||'')}"]`) ?? [...form.querySelectorAll('[data-condition-chip]')].find(chip=>!chip.hidden);
      first?.querySelector('input').click();
      first?.querySelector('input').focus();
      return;
    }
    const g=event.target.closest?.('g[data-action]');
    if(g && (event.key==='Enter'||event.key===' ')) {
      event.preventDefault();
      g.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    }
  });
  async function perform(operation, done) {
    if(busy)return;
    busy=true;alertText='';
    const region=dialog.open ? dialog : work;
    const heldControls=dialog.open ? [...body.querySelectorAll('input:enabled, select:enabled, button:enabled:not([data-action="close-dialog"])')] : [];
    for (const control of heldControls) control.disabled=true;
    region.setAttribute('aria-busy','true');
    try { await operation();if(done)announce(done); }
    catch (error) { announceError(error.message || 'The operation could not be completed.'); }
    finally {
      for (const control of heldControls) if (control.isConnected) control.disabled=false;
      busy=false;region.removeAttribute('aria-busy');
    }
  }
  // A history edit from the family screen lands on the Health tab; from the clinical
  // visit it stays on the visit, which re-reads the family state.
  function updateHistory(state, personId) {
    if (screen !== 'family') {
      familyData=state; signalView=null; layersCache=null;
      if (dialog.open) dialog.close();
      paint();
      return;
    }
    showTree(state, personId);
    panelTab='health';
  }
  // The clinical visit asks the app to open the shared condition dialog.
  app.addEventListener('ramas:edit-condition', event => {
    const {person = selectedPerson, observation = null, choosePerson = false} = event.detail || {};
    const entry = observation ? familyData?.observations.find(item => item.id === observation) : null;
    conditionTarget = {person:entry?.personId ?? person, observation, choosePerson};
    showModal('condition', observation ? 'edit-condition' : 'add-condition');
  });
  app.addEventListener('ramas:remove-condition', event => askRemoveCondition(event.detail.observation));
  function askRemoveCondition(id) {
    const entry=familyData?.observations.find(item=>item.id===id);
    if(!entry) return;
    const name=familyData.people.find(item=>item.id===entry.personId)?.name;
    pending={title:`Remove ${conditionLabel(entry.condition).toLowerCase()} from ${name}’s history?`,
      text:'Signals that relied on it are recalculated. You can add it again at any time.', label:'Remove condition',
      run:async()=>{updateHistory(await family.removeObservation(id),entry.personId);announce('Condition removed.');}};
    showModal('confirm','remove-condition');
  }
  function showTree(state, personId) {
    if (state.workspace !== familyData?.workspace) wording='condition';
    familyData=state;
    selectedPerson=personId || (state.workspace==='demo'?'ana':state.profile);
    routeIndex=null;
    signalView=null; naiveView=null; kinshipMeta=null; activeSignal=null; layersCache=null;
    if (dialog.open) dialog.close();
    if (location.hash === '#family') paint();
    else location.hash='family';
    void loadStage({traversals:true}).then(()=>{ if(screen==='family') paint(); });
  }
  app.addEventListener('submit',event=>{
    const form=event.target.closest('form[data-form]');
    if(form?.dataset.form==='intake') {
      event.preventDefault();
      if(busy) return;
      const data=new FormData(form);
      intakeDraft={text:String(data.get('text')||''), provider:String(data.get('provider')||'openrouter'), model:String(data.get('model')||'').trim()};
      const preset=INTAKE_PROVIDERS[intakeDraft.provider];
      const adapter=makeAdapter({...preset, model:intakeDraft.model||preset.model, apiKey:String(data.get('key')||'') || 'ollama'});
      const submit=form.querySelector('[type="submit"]');
      submit.disabled=true; submit.textContent='Reading the family…';
      void readFamily({adapter, text:intakeDraft.text}).then(result=>{
        intakeResult=result.pedigree; intakeDraft.error='';
        showModal('intake-preview');
      }).catch(error=>{
        intakeDraft.error=/Failed to fetch|NetworkError/i.test(error.message)
          ? 'The provider could not be reached from this browser. Check the provider, the key and, for Ollama, that it is running.'
          : error.message.slice(0, 300);
        showModal('intake');
      });
      return;
    }
    if(form?.dataset.form==='condition') {
      event.preventDefault();
      const values=conditionValues(form);
      if(!values.condition){announceError('Choose a condition from the list.');return;}
      void perform(async()=>{
        updateHistory(await family.saveObservation(values), values.personId);
        announce('Health history updated.');
      });
      return;
    }
    if(!form || !treeForms.includes(form.dataset.form)) return;
    event.preventDefault();
    if(busy) return;
    const data=new FormData(form);
    const values=Object.fromEntries(data);
    // Checkbox groups and flags do not survive Object.fromEntries.
    values.ancestry=data.getAll('ancestry');
    values.deceased=data.get('deceased')==='on';
    void perform(async()=>{
      let result, nextPerson=selectedPerson;
      switch(form.dataset.form) {
        case 'create-tree':
          result=await family.createTree(values);nextPerson=result.profile;break;
        case 'add-relative':
          result=await family.addPerson(values);nextPerson=result.createdPersonId;break;
        case 'link-people':
          result=await family.linkPeople(values);nextPerson=values.personId;break;
        case 'edit-history':
          result=await family.setEvidence(values.evidence, values.condition);break;
        case 'edit-person':
          result=await family.updatePerson({...values,id:selectedPerson});break;
        case 'edit-parent': {
          const [parent,child] = JSON.parse(values.edge);
          result=await family.updateParentLink({parent,child,kind:values.kind});break;
        }
      }
      showTree(result,nextPerson);
      announce('Family tree updated.');
    });
  });
  app.addEventListener('click',async event=>{
    const nav=event.target.closest?.('[data-nav]');
    if(nav && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      if(menuOpen) setMenu(false);
      if(location.hash==='#'+nav.dataset.nav) navigate(nav.dataset.nav);
      else location.hash=nav.dataset.nav;
      return;
    }
    if(!nodeMenu.hidden && !nodeMenu.contains(event.target)) closeNodeMenu(false);
    const control=event.target.closest?.('[data-action]');
    if(!control || control.disabled)return;
    const {action,id,value}=control.dataset;
    if(action==='close-dialog'){dialog.close();return;}
    // While the graph is being written, view-only controls (tabs, disclosures, menus) still answer.
    if(busy && !VIEW_ACTIONS.has(action))return;
    if(action==='open-tree') {
      if (!familyData?.hasPersonal) showModal('create-tree','open-tree');
      else await perform(async()=>showTree(await family.openTree('personal')));
      return;
    }
    if(action==='open-demo') {
      popover=null;
      await perform(async()=>showTree(await family.openTree('demo')));
      return;
    }
    if(nodeMenu.contains(control)) closeNodeMenu(false);
    if(action==='node-add'){
      selectedPerson=id;
      showModal('add-relative','add-relative');
      const form=body.querySelector('form');
      form.elements.relativeTo.value=id;
      form.elements.relation.value=control.dataset.relation;
      form.elements.relation.dispatchEvent(new Event('change',{bubbles:true}));
      if(control.dataset.sex) form.elements.sex.value=control.dataset.sex;
      form.elements.name.focus();
      return;
    }
    if(action==='connect-start'){selectedPerson=id;setConnect({from:id,relation:control.dataset.relation});return;}
    if(action==='connect-cancel'){setConnect(null);return;}
    if(action==='menu'){setMenu(!menuOpen);return;}
    if(action==='menu-close'){setMenu(false);return;}
    if(action==='tour'){if(menuOpen) setMenu(false);startTour(id);return;}
    if(action==='intake'){if(menuOpen) setMenu(false);popover=null;intakeDraft={...intakeDraft,error:''};showModal('intake','intake');return;}
    if(action==='intake-sample'){const area=dialog.querySelector('textarea[name="text"]');if(area){area.value=INTAKE_SAMPLE;area.focus();}return;}
    if(action==='intake-back'){showModal('intake');return;}
    if(action==='intake-create'){
      if(!intakeResult) return;
      await perform(async()=>showTree(await family.createTreeFromPedigree(intakeResult,{title:intakeResult.title,role:'clinician'})), 'Family tree created from the text.');
      intakeResult=null; intakeDraft={};
      return;
    }
    if(action==='panel-tab'){panelTab=id;if(sheet==='min') sheet='half';paint();return;}
    if(action==='signal-open'){
      if(openSignals.has(id)) openSignals.delete(id); else openSignals.add(id);
      paint();return;
    }
    if(action==='stage-backdrop'){focusMode=!focusMode;paint();return;}
    if(action==='toggle-details'){detailsHidden=!detailsHidden;paint();return;}
    if(action==='expand-panel'){panelExpanded=!panelExpanded;if(panelExpanded) await loadCare();paint();work.querySelector('[data-action=expand-panel].panel-expand')?.focus();return;}
    if(action==='care-3d'){
      // From the carousel to the 3D layers, with the card's path traced and its explanation open.
      panelExpanded=false; activeCare=id; activeSignal=null;
      if(stageMode!=='strata'){stageMode='strata';}
      await loadStage({traversals:true}); showLearn('advice:'+id);
      return;
    }
    if(action==='care-step'){stepCare(Number(id));work.querySelector(`[data-action="care-step"][data-id="${id}"]`)?.focus();return;}
    if(action==='sheet'){sheet={half:'full',full:'min',min:'half'}[sheet];paint();return;}
    if(action==='new-tree'){popover=null;showModal('create-tree','new-tree');return;}
    if(action==='open-tree-id'){popover=null;await perform(async()=>showTree(await family.openTree(id)));return;}
    if(action==='learn'){showLearn(id);return;}
    if(action==='learn-back'){panelTab=learnReturn;learnKey=null;paint();work.querySelector(`#tab-${panelTab}`)?.focus();return;}
    if(action==='add-condition'){conditionTarget={person:id||selectedPerson,observation:null};showModal('condition','add-condition');return;}
    if(action==='edit-condition'){
      const entry=familyData.observations.find(item=>item.id===id);
      if(entry){conditionTarget={person:entry.personId,observation:id};showModal('condition','edit-condition');}
      return;
    }
    if(action==='remove-condition'){askRemoveCondition(id);return;}
    if(action==='remove-person'){
      const person=familyData.people.find(item=>item.id===(id||selectedPerson));
      if(!person) return;
      pending={title:`Remove ${person.name} from this tree?`,
        text:'Their health history and family links are deleted from this device, and any notice sent to them is withdrawn. Their relatives stay in the tree.',
        label:'Remove person', run:async()=>{showTree(await family.removePerson(person.id),familyData.profile);announce(person.name+' was removed.');}};
      showModal('confirm','remove-person');return;
    }
    if(action==='confirm-ok' && pending){const job=pending;pending=null;await perform(job.run);return;}
    if(treeForms.includes(action)) {
      if(id && familyData?.people.some(person=>person.id===id)) selectedPerson=id;
      showModal(action,action);
      return;
    }
    if(action==='retry-family'){void loadFamily();return;}
    if(action==='retry-territory'){void loadTerritory();return;}
    if(action==='person' && connectMode){
      if(id===connectMode.from) return;
      const mode=connectMode;
      setConnect(null);
      await perform(async()=>{
        showTree(await family.linkPeople({personId:mode.from, relation:mode.relation, relativeTo:id, kind:'biological'}), mode.from);
        announce('Relationship added.');
      });
      return;
    }
    if(action==='person'){
      if(selectedPerson !== id) { routeIndex=null; activeSignal=null; activeCare=null; }
      focusMode=true; if(popover==='people') popover=null;
      selectedPerson=id;paint();
      await loadStage();paint();selectionPulse();return;
    }
    if(action==='route'){routeIndex=Number(id);paint();selectionPulse();return;}
    if(action==='signal'){
      activeSignal = activeSignal===id ? null : id; activeCare = null;
      if(activeSignal){openSignals.add(id);panelTab='signals';}
      paint();
      work.querySelector('.signal-item.tracing')?.scrollIntoView({block:'nearest'});
      const signal = signalView?.signals.find(item=>item.id===activeSignal);
      if(signal) {
        traceSignal(stageElement(), signal, selectedPerson);
        announce('Tracing '+signal.label+' through rule, ontology, history and kinship.');
      }
      return;
    }
    if(action==='stage-mode'){
      if(stageMode===id) return;
      stageMode=id;activeSignal=null;
      if(id!=='strata') disposeStrata();
      await loadStage({traversals:true});paint();
      if(id==='naive') {
        leak(stageElement(), naiveView);
        if(naiveView) announce('The naive walk reaches '+naiveView.results.length+' people. '+naiveView.leaks.length+' fall outside the directed rule.');
      }
      if(id==='ramas') selectionPulse();
      if(id==='strata') maybeAutoTour('layers', 2800);
      return;
    }
    if(action==='sector'){selectedSector=id;paint();return;}
    if(action==='consent'){showModal('consent','consent');return;}
    if(action==='consent-back'){showModal('consent');return;}
    if(action==='publication'){showModal('publication','publication');return;}
    if(action==='reset-case'){showModal('reset','reset-case');return;}
    if(action==='comparison'){
      comparison=id==='removed';paint();
      announce(comparison?'Link removed from this copy of the map. Counts are unchanged.':'Original connection restored.');return;
    }
    await perform(async()=>{
      switch(action) {
        case 'preview-filiation':
          filiationPreview=await family.previewFiliation();paint();
          announce('Preview ready. Nothing was saved.');
          work.querySelector('.filiation-preview')?.focus();break;
        case 'filiation':
          if(id===familyData.filiation)return;
          filiationPreview=null;
          familyData=await family.toggleFiliation();selectedPerson='ana';routeIndex=null;activeSignal=null;
          await loadStage({traversals:true});paint();
          cut(stageElement(),'tomas','ana');
          if(familyData.filiation==='biological') selectionPulse();
          announce((familyData.filiation==='biological'?'Biological':'Adoptive')+' link saved. Family path updated.');break;
        case 'approve': {
          const ids=[...body.querySelectorAll('input[name="recipient"]:checked')].map(input=>input.value);
          if(!ids.length)return;
          familyData=await family.approve(ids,wording);paint();
          if(dialog.open && modal==='consent') showModal('consent');
          announce(ids.length===1?'Letter authorized.':ids.length+' letters authorized.');break;
        }
        case 'revoke':
          familyData=await family.revoke([id]);paint();
          if(dialog.open && modal==='consent') showModal('consent');
          announce('Letter withdrawn.');break;
        case 'letter': {
          // The letter a person sends themselves: the authorized wording and its source.
          const notices=await family.getInbox(id);
          if(!notices.length) throw new Error('The letter is available only while it is authorized and the relative has not opted out.');
          const owner=familyData.people.find(p=>p.id===familyData.profile)?.name ?? 'A relative';
          const name=familyData.people.find(p=>p.id===id)?.name ?? '';
          downloadText('Family letter for '+name+'.txt',['Family health letter for '+name,'',notices[0].message,'',
            notices[0].source?'Learn more: '+notices[0].source:'','',owner+' chose to share this letter with you. It is general information, not a diagnosis: a clinician or a genetic counselor can explain what it means for you.','Prepared with Ramas.'].join('\n'));
          announce('Letter for '+name+' downloaded.');break;
        }
        case 'inbox':
          inbox=await family.getInboxView(id);inboxOwner=id;
          if(dialog.open && modal==='consent') showModal('inbox');
          break;
        case 'inbox-mute':
          if (dialog.open && modal==='inbox') {
            inbox=await family.setInboxMuted(inboxOwner,!inbox.muted);
            if (dialog.open && modal==='inbox') {
              showModal('inbox');
              body.querySelector('[data-action="inbox-mute"]').focus();
              announce(inbox.muted?'Opted out of family letters.':'Opted back in.');
            }
          }
          break;
        case 'confirm-reset':
          familyData=await family.reset();selectedPerson='ana';routeIndex=null;activeSignal=null;
          await loadStage({traversals:true});dialog.close();paint();announce('Family case reset.');break;
      }
    });
  });
  app.addEventListener('ramas:scenario-result',event=>{
    if (!Array.isArray(event.detail?.sectors)) return;
    publication=event.detail;comparison=false;
    selectedSector=publication.sectors.find(sector=>sector.id==='riverside')?.id ?? publication.sectors[0]?.id;
    paint();
  });
  app.addEventListener('ramas:family-updated',event=>{
    const state=event.detail;
    if (state?.workspace!==familyData?.workspace || !Array.isArray(state?.people)) return;
    if (JSON.stringify(state.allowedBranches) !== JSON.stringify(familyData.allowedBranches)) routeIndex = null;
    familyData=state;
    if (!state.people.some(person=>person.id===selectedPerson)) selectedPerson=state.profile;
    paint();
    // History edits change the clinical layers, so re-read the signals.
    void loadStage().then(()=>{ if(screen==='family') paint(); });
  });
  window.addEventListener('hashchange',()=>{ if(location.hash!=='#main')navigate(readScreen()); });
  window.addEventListener('online',status);window.addEventListener('offline',status);
  window.addEventListener('ramas:offline-ready',()=>{offlineReady=true;if(screen==='family')paint();});
  window.addEventListener('ramas:offline-unavailable',()=>{offlineFailed=true;if(screen==='family')paint();});
  navigate(screen,false);
}
