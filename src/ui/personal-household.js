import {createPersonalHouseholds, epiWeek} from '../household.js';
import {createTerritoryClient} from '../territory.js';
import {escape as e, icon} from './icons.js';

const homes = createPersonalHouseholds();
const labels = {febrile:'Fever',respiratory:'Respiratory',gastrointestinal:'Gastrointestinal',rash:'Rash'};
const modes = {paused:'Paused',seasonal:'Seasonal watch',signal:'Follow a published alert'};
const option = (value,label,selected) => `<option value="${e(value)}" ${value===selected?'selected':''}>${e(label)}</option>`;
const dayName = date => new Intl.DateTimeFormat('en',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));

function startOfWeek(week) {
  const [year,number]=week.split('-W');
  return new Date(epiWeek(year+'-01-04').start+(Number(number)-1)*7*86400000).toISOString().slice(0,10);
}

function householdForm() {
  return `<form data-log-form="new" class="household-inline"><label>Household name<input name="name" required maxlength="80" autocomplete="off" placeholder="e.g. River household"></label><button class="primary-button" type="submit">Create household</button></form>`;
}

class PersonalHousehold extends HTMLElement {
  connectedCallback() {
    if(!this.initialized) {
      this.initialized=true;
      this.addEventListener('change',event=>this.change(event));
      this.addEventListener('click',event=>this.click(event));
      this.addEventListener('submit',event=>this.submit(event));
    }
    this.paint();
  }
  run(operation,notice) {
    this.error='';
    try {operation();this.notice=notice;}
    catch(error) {this.error=error.message;this.notice='';}
    this.paint();
  }
  async getSignals() {
    if(this.signals || this.loading) return;
    this.loading=true;
    try {this.signals=await createTerritoryClient().load();}
    catch {this.signalError='The public weekly report is unavailable.';}
    finally {this.loading=false;if(this.isConnected)this.paint();}
  }
  change(event) {
    const {name,value}=event.target;
    if(name==='household') this.run(()=>{homes.choose(value);this.mode=undefined;this.date=undefined;},'Household selected.');
    if(name==='day' && value) this.run(()=>{epiWeek(value);this.date=value;},'');
    if(name==='mode') {
      this.mode=value;this.paint();
      if(value==='signal') void this.getSignals();
    }
  }
  submit(event) {
    const form=event.target.closest('[data-log-form]');
    if(!form) return;
    event.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    switch(form.dataset.logForm) {
      case 'new':
        this.run(()=>{homes.create(values.name);this.mode=undefined;this.date=undefined;},'Household created.');
        break;
      case 'member':
        this.run(()=>homes.addMember(values.name),'Household member added.');
        break;
      case 'mode':
        this.run(()=>{homes.setMode(values.mode,{...values,release:this.signals});this.mode=undefined;},'Participation saved.');
        break;
    }
  }
  click(event) {
    const button=event.target.closest('[data-log-choice], [data-alert-week]');
    if(!button || button.disabled) return;
    const s=homes.state(this.date);
    if(button.hasAttribute('data-alert-week')) {this.date=startOfWeek(s.home.week);this.paint();return;}
    const id=button.dataset.member, value=button.dataset.logChoice;
    const entry=s.log.entries.find(person=>person.memberId===id);
    if(!entry) return;
    const before=entry.syndromes || [];
    const next=value==='clear'?null:value==='well'?[]:before.includes(value)?before.filter(code=>code!==value):[...before,value];
    this.run(()=>homes.update(s.log.date,id,next?.length===0 && value!=='well'?null:next),'Daily check-in updated.');
  }
  participation(s) {
    const mode=this.mode ?? s.home.mode;
    const period=s.home.mode==='seasonal'?dayName(s.home.start)+' – '+dayName(s.home.end):s.home.mode==='signal'?s.home.sectorName+' · '+s.home.week:'Check-ins are paused.';
    let details='';
    if(mode==='seasonal') {
      details=`<div class="season-dates"><label>From<input type="date" name="start" required value="${e(s.home.start || s.defaultSeason.start)}"></label><label>Through<input type="date" name="end" required value="${e(s.home.end || s.defaultSeason.end)}"></label></div>`;
    } else if(mode==='signal') {
      if(!this.signals && !this.loading && !this.signalError) queueMicrotask(()=>this.getSignals());
      const sectors=this.signals?.sectors.filter(sector=>sector.status==='alert') || [];
      details=sectors.length?`<label>Published alert · ${e(this.signals.week)}<select name="sector" required>${sectors.map(sector=>option(sector.id,sector.name,s.home.sector)).join('')}</select></label>`:`<p class="field-note">${e(this.signalError || (this.loading?'Loading the weekly report…':'No published alerts available.'))}</p>`;
    }
    return `<section class="panel personal-log-card"><span class="section-label">${icon('clock',15)} Participation</span><h2>Check-in schedule</h2>
      <p><strong>${e(modes[s.home.mode])}.</strong> ${e(period)}</p>
      ${s.home.mode==='signal'?`<button class="text-button" data-alert-week>Open alert week</button>`:''}
      <form class="tree-fields" data-log-form="mode"><label>Participation mode<select name="mode">${Object.entries(modes).map(([id,label])=>option(id,label,mode)).join('')}</select></label>
      ${details}<button class="secondary-button" type="submit" ${mode==='signal'&&!this.signals?.sectors.some(row=>row.status==='alert')?'disabled':''}>Save participation</button></form></section>`;
  }
  checkIns(s) {
    const {log,open}=s;
    return `<section class="panel personal-log-card log-checkins"><div class="log-date"><div><span class="section-label">${icon('edit',15)} Daily entries</span><h2>Household check-in</h2></div><label>Date<input type="date" name="day" required value="${e(log.date)}" max="${e(s.today)}"></label></div>
      ${open?'':'<p class="log-callout">Check-ins are closed for this date. To add or correct an entry, choose an active date or update participation.</p>'}
      ${log.entries.length?'':'<p>Add the first household member below.</p>'}
      ${log.entries.map(row=>`<div class="household-row"><h3>${e(row.label)}</h3><div class="symptoms" role="group" aria-label="Symptoms for ${e(row.label)}">
        ${[['well','Feeling well'],...Object.entries(labels)].map(([code,label])=>`<button data-log-choice="${code}" data-member="${e(row.memberId)}" aria-pressed="${code==='well'?Array.isArray(row.syndromes)&&!row.syndromes.length:row.syndromes?.includes(code)===true}" ${open?'':'disabled'}>${label}</button>`).join('')}
        ${row.syndromes===null?'<span class="micro">No entry</span>':`<button class="text-button" data-log-choice="clear" data-member="${e(row.memberId)}" ${open?'':'disabled'}>Clear entry</button>`}</div></div>`).join('')}
      <form data-log-form="member" class="household-inline"><label>Member name<input name="name" required maxlength="80" autocomplete="off" placeholder="Fictional name or role"></label><button type="submit" class="secondary-button">Add member</button></form>
    </section>`;
  }
  render(s) {
    if(!s.home) return `<section class="panel personal-log-card log-onboarding"><span class="section-label">${icon('home',16)} Household setup</span><h2>Create a household</h2><p>Use fictional names or roles. You choose the household members and when check-ins are open.</p>${householdForm()}</section>`;
    return `<div class="log-household-bar"><label>Current household<select name="household">${s.households.map(h=>option(h.id,h.name,s.home.id)).join('')}</select></label>
      <details><summary>Add another household</summary>${householdForm()}</details></div>
      <div class="personal-log-grid">${this.checkIns(s)}${this.participation(s)}</div>
      <section class="panel personal-log-card log-week"><span class="section-label">${icon('bars',15)} Weekly summary</span><h2>Week ${e(s.log.week)}</h2>
      <p>Each member counts once per symptom category for the week. “Feeling well” records a check-in with no symptoms.</p>
      <div class="log-counts">${s.log.weekCounts.map(row=>`<div><strong>${row.count}</strong><span>${labels[row.syndrome]}</span></div>`).join('')}</div>
      <p class="context-note">${icon('lock',15)} ${s.persistence==='memory'?'This temporary session clears on reload.':'Household entries stay on this device.'} The community map uses a separate synthetic weekly release.</p></section>`;
  }
  paint() {
    const old=document.activeElement;
    const field=old?.name;
    const choice=old?.dataset?.logChoice,member=old?.dataset?.member;
    let content='';
    try {content=this.render(homes.state(this.date));} catch(error) {this.error=error.message;}
    this.innerHTML=(this.error?`<p class="error-message" role="alert">${e(this.error)}</p>`:'')+content+`<p role="status" class="micro household-feedback">${e(this.notice || '')}</p>`;
    if(choice) [...this.querySelectorAll('[data-log-choice]')].find(button=>button.dataset.logChoice===choice&&button.dataset.member===member)?.focus({preventScroll:true});
    else if(['household','day','mode'].includes(field)) this.querySelector('[name="'+field+'"]')?.focus({preventScroll:true});
  }
}
customElements.define('ramas-household',PersonalHousehold);
