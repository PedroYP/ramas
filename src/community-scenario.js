import { createTerritoryClient } from './territory.js';
import { escape as e, icon } from './ui/icons.js';

const client = createTerritoryClient();
const variants = {
  baseline:'Start with seven people reporting fever',
  'repeat-check-in':'Record a second day of fever for the same person',
  'new-reporter':'Record fever for one additional person'
};
let selected = 'baseline';
let result = null;
let official = null;
let working = false;
let error = '';
let pendingRun = 0;
function publish(publication) {
  const element = document.querySelector('ramas-community-scenario');
  if (element) element.dispatchEvent(new CustomEvent('ramas:scenario-result',{detail:publication,bubbles:true}));
}

class CommunityScenario extends HTMLElement {
  set publication(value) {
    if (value && value.source !== 'scenario' && value !== official) {
      official = value;
      pendingRun++;
      working = false;
      result = null;
      error = '';
      this.render();
    }
  }
  connectedCallback() {
    this.render();
    this.onChange = event => { if(event.target.name==='variant') selected=event.target.value; };
    this.onClick = async event => {
      const action=event.target.closest('[data-scenario]')?.dataset.scenario;
      if (!action || working) return;
      if(action==='return') {
        result=null;error='';
        if(official) publish(official);
        return;
      }
      const run = ++pendingRun;
      working=true;error='';this.render();
      try {
        official ??= await client.load();
        const response = await client.runScenario(selected);
        if (run !== pendingRun || !document.querySelector('ramas-community-scenario')) return;
        result=response;
        publish({...result.publication, source:'scenario', sourceMethod:result.method});
      } catch(problem) { if (run === pendingRun) error=problem.message; }
      finally {
        if (run === pendingRun) {
          working=false;
          document.querySelector('ramas-community-scenario')?.render();
        }
      }
    };
    this.addEventListener('change',this.onChange);
    this.addEventListener('click',this.onClick);
  }
  disconnectedCallback() {
    this.removeEventListener('change',this.onChange);
    this.removeEventListener('click',this.onClick);
  }
  render() {
    this.innerHTML=`<section class="panel weekly-scenario" aria-labelledby="scenario-title" aria-busy="${working}"><span class="section-label">${icon('pulse',15)} Weekly aggregation</span>
      <h2 id="scenario-title">Rebuild a week in Lookout</h2><p>Change one fictional fever check-in. Follow the weekly count through eight cohorts and see whether a shared-place signal reaches the map.</p>
      <div class="scenario-form"><label>Lookout check-ins<select name="variant" ${working?'disabled':''}>${Object.entries(variants).map(([id,text])=>`<option value="${id}" ${id===selected?'selected':''}>${e(text)}</option>`).join('')}</select></label>
      <button class="primary-button" type="button" data-scenario="run" ${working?'disabled':''}>${working?'Building report…':'Run scenario'} ${icon('arrow',15)}</button>
      ${result?'<button type="button" class="secondary-button" data-scenario="return">Return to weekly report</button>':''}</div>
      <div aria-live="polite">${result ? `<div class="scenario-facts"><span><strong>${e(result.summary.sectorCount)}</strong> people with fever in Lookout</span><span><strong>${e(result.summary.cohortsProcessed)}</strong> cohorts</span><span><strong>${e(result.summary.sharedPlaceCount)}</strong> shared-place signals</span></div><p>${result.method==='api'?'Recomputed by the local API using Relate.':'Recorded Relate run from the offline bundle.'} The map shows this scenario.</p>` : ''}</div>
      ${error?`<p class="error-message" role="alert">${e(error)}</p>`:''}</section>`;
  }
}
customElements.define('ramas-community-scenario',CommunityScenario);
