import { createTerritoryClient } from '../territory.js';
import { escape as e } from './icons.js';

const client = createTerritoryClient();
const labels = {febrile:'Fever', respiratory:'Respiratory', gastrointestinal:'Gastrointestinal', rash:'Rash'};
let catalogRequest;

class ReleasePicker extends HTMLElement {
  set publication(value) {
    this.current = value;
    if (value.source !== 'scenario') {
      this.week = value.week;
      this.syndrome = value.syndrome;
    }
    this.render();
  }
  async connectedCallback() {
    this.onChange = event => {
      if (event.target.name === 'archive-week') {
        this.week = event.target.value;
        this.updateSyndromes();
      } else if (event.target.name === 'archive-syndrome') {
        this.syndrome = event.target.value;
      }
    };
    this.onSubmit = async event => {
      event.preventDefault();
      if (this.busy) return;
      if (!this.releases?.length) {
        await this.getCatalog();
        return;
      }
      this.busy = true;
      this.error = '';
      this.render();
      try {
        const report = await client.load({week:this.week, syndrome:this.syndrome});
        if (this.isConnected) this.dispatchEvent(new CustomEvent('ramas:scenario-result', {detail:report, bubbles:true}));
      } catch (error) {
        this.error = error.message;
      } finally {
        this.busy = false;
        if (this.isConnected) this.render();
      }
    };
    this.addEventListener('change', this.onChange);
    this.addEventListener('submit', this.onSubmit);
    await this.getCatalog();
  }
  disconnectedCallback() {
    this.removeEventListener('change', this.onChange);
    this.removeEventListener('submit', this.onSubmit);
  }
  async getCatalog() {
    this.error = '';
    this.render();
    try {
      catalogRequest ??= client.catalog().catch(error => {catalogRequest = undefined; throw error;});
      this.releases = await catalogRequest;
    } catch (error) {
      this.error = error.message;
    }
    if (this.isConnected) this.render();
  }
  syndromeOptions() {
    const available = this.releases.filter(release => release.week === this.week);
    if (!available.some(item => item.syndrome === this.syndrome)) this.syndrome = available[0]?.syndrome;
    return available.map(({syndrome}) => `<option value="${e(syndrome)}" ${syndrome===this.syndrome?'selected':''}>${e(labels[syndrome])}</option>`).join('');
  }
  updateSyndromes() {
    this.querySelector('[name="archive-syndrome"]').innerHTML = this.syndromeOptions();
  }
  render() {
    let controls;
    if (this.releases?.length) {
      const weeks = [...new Set(this.releases.map(release => release.week))].sort().reverse();
      if (!weeks.includes(this.week)) this.week = weeks[0];
      controls = `<label>Week <select name="archive-week" ${this.busy?'disabled':''}>${weeks.map(week=>`<option ${week===this.week?'selected':''}>${e(week)}</option>`).join('')}</select></label>
        <label>Syndrome <select name="archive-syndrome" ${this.busy?'disabled':''}>${this.syndromeOptions()}</select></label>
        <button class="secondary-button" type="submit" ${this.busy?'disabled':''}>${this.busy?'Opening report…':'Open weekly report'}</button>`;
    } else {
      controls = this.error ? '<button class="secondary-button" type="submit">Retry report index</button>' :
        this.releases ? 'No weekly reports are available.' : 'Opening the weekly report index…';
    }
    const report = this.current;
    const coverage = report ? report.sectors.filter(s => s.count !== null).length : 0;
    this.innerHTML = `<section class="atlas-reporting panel" aria-label="Weekly report archive"><div><strong>Weekly report archive</strong>
      ${report?`<div class="release-coverage">${report.source==='scenario'?'Scenario':'Showing'} · ${e(report.week)} · ${e(labels[report.syndrome])} · ${coverage} of ${report.sectors.length} sector counts published</div>`:''}</div>
      <form aria-label="Choose a weekly report">${controls}</form>${this.error?`<p role="alert">${e(this.error)}</p>`:''}</section>`;
  }
}
customElements.define('ramas-release-picker', ReleasePicker);
