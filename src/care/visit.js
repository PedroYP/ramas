import { escape as e, icon } from '../ui/icons.js';
import { buildVisit, conditionLabel, CONDITIONS, observationsFor, searchConditions, SOURCE_LABELS, summaryText } from './summary.js';
import { deliveryFields, handleManagement, linkManager, options, summaryPanel } from './panels.js';
import { confirmClosedInvitations, downloadText, issue, privacyInvitations } from './exchange.js';
import { collectPrivacyRequests } from './privacy.js';

class VisitWorkspace extends HTMLElement {
  constructor() {
    super();
    this.selected = new Set();
    this.includeNames = false;
    this.question = '';
    this.revision = 0;
    this.verification = 0;
    this.pending = new Map();
    this.addEventListener('click', event => this.run(() => this.clickAction(event)));
    this.addEventListener('submit', event => { event.preventDefault(); this.run(() => this.submit(event.target)); });
    this.addEventListener('change', event => this.run(() => this.change(event.target)));
    this.addEventListener('input', event => {
      if (event.target.name === 'search') this.filter(event.target);
      if (event.target.name === 'question') { this.question=event.target.value; this.preview(); }
    });
  }
  recheck = () => { if (this.state) this.run(() => this.loadPatient()); };
  beforePrint = () => {
    // Native browser printing cannot wait for a network check. Only the app's
    // Print brief button can use a response it has just verified.
    if (!this.ready || this.verifiedPrint) return;
    const withheld = new Set(this.pending.keys());
    for (const link of privacyInvitations(this.state.workspace)) withheld.add(link.meta.observation.id);
    this.querySelector('[data-preview]').innerHTML = summaryPanel(this.report(withheld));
  };
  afterPrint = () => this.preview();
  connectedCallback() {
    window.addEventListener('online', this.recheck);
    window.addEventListener('offline', this.recheck);
    window.addEventListener('beforeprint', this.beforePrint);
    window.addEventListener('afterprint', this.afterPrint);
  }
  disconnectedCallback() {
    clearTimeout(this.expiryTimer);
    window.removeEventListener('online', this.recheck);
    window.removeEventListener('offline', this.recheck);
    window.removeEventListener('beforeprint', this.beforePrint);
    window.removeEventListener('afterprint', this.afterPrint);
  }
  set context({family,state}) {
    if (state.workspace !== this.state?.workspace) {
      this.patientId=state.profile; this.selected.clear(); this.includeNames=false; this.question=''; this.editId=null; this.privacyNotice='';
    }
    this.family=family; this.state=state;
    this.run(() => this.loadPatient());
  }
  async run(fn) {
    try { await fn(); }
    catch (err) { const message=this.querySelector('[data-error]'); if (message) message.textContent=err.message; }
  }
  async loadPatient() {
    const version=++this.revision;
    this.ready=false;
    this.render();
    if (await this.refreshPrivacy()) return;
    if (version!==this.revision) return;
    const relationships=await this.family.getRelationships(this.patientId);
    if (version!==this.revision) return;
    this.relationships=relationships; this.ready=true; this.render();
  }
  async refreshPrivacy() {
    const before=this.state;
    const revision=this.revision;
    const verification=++this.verification;
    const current=()=>this.isConnected && this.state===before && this.revision===revision && this.verification===verification;
    const {state:after,pending}=await collectPrivacyRequests(this.family,before,current);
    if (!current()) return true;
    const changed = this.pending.size !== pending.size || [...pending].some(([id, links]) =>
      !this.pending.has(id) || links.join() !== this.pending.get(id).join());
    this.pending = pending;
    for (const id of pending.keys()) this.selected.delete(id);
    clearTimeout(this.expiryTimer);
    const expires = privacyInvitations(before.workspace).filter(link => !link.closed).map(link => link.expires);
    if (expires.length) this.expiryTimer = setTimeout(this.recheck, Math.max(0, Math.min(...expires)*1000 - Date.now()));
    if (after===before) {
      if (changed && this.ready) this.render();
      return false;
    }
    this.privacyNotice='A relative asked to keep an entry private. The updated preview excludes it.';
    this.dispatchEvent(new CustomEvent('ramas:family-updated',{bubbles:true,detail:after}));
    return true;
  }
  report(pending = this.pending) {
    return buildVisit({state:this.state,patientId:this.patientId,relationships:this.relationships || [],
      selected:[...this.selected],includeNames:this.includeNames,question:this.question,pending});
  }
  preview() {
    if (this.ready) this.querySelector('[data-preview]').innerHTML=summaryPanel(this.report());
  }
  personName(id) { return this.state.people.find(p=>p.id===id)?.name || 'Family member'; }
  render() {
    const state=this.state;
    if (!state) return;
    const edit=(state.observations || []).find(o=>o.id===this.editId);
    const people=state.people.map(p=>[p.id,p.name]);
    const entries=observationsFor(state,this.pending);
    const withheld = state.observations.filter(o=>o.visible && this.pending.has(o.id)).map(o=>{
      const review = this.pending.get(o.id).length ? '<details><summary>Review expired or closed invitation</summary>'+
        '<p>Confirm permission with the relative before making this entry available again.</p>'+
        '<button type="button" class="secondary-button" data-confirm-permission="'+e(o.id)+'">I confirmed permission with the relative</button></details>' : '';
      return '<li>'+e(this.personName(o.personId))+' · '+e(conditionLabel(o.condition))+' · pending verification'+review+'</li>';
    }).join('');
    const rows=(state.observations || []).map(o=>'<li><span><strong>'+e(conditionLabel(o.condition))+'</strong> · '+e(this.personName(o.personId))+
      '<small>'+e(SOURCE_LABELS[o.source])+' · '+(!o.visible?'Hidden from summaries':this.pending.has(o.id)?'pending verification':'Available to select')+'</small></span><button type="button" class="text-button" data-edit="'+e(o.id)+'">Edit history entry</button></li>').join('');
    this.innerHTML='<div class="visit-layout"><div class="care-controls"><section class="care-panel"><span class="section-label">'+icon('user',15)+' Appointment</span><h2>Prepare a visit</h2>'+
      '<label>Patient<select name="patient">'+options(people,this.patientId)+'</select></label><h3>History to share</h3>'+
      (entries.length ? entries.map(o=>'<label class="care-check"><input type="checkbox" name="entry" value="'+e(o.id)+'" '+(this.selected.has(o.id)?'checked':'')+'><span>'+e(this.personName(o.personId))+' · '+e(conditionLabel(o.condition))+'</span></label>').join('') :
       (withheld?'':'<p>Add a history entry below to include it in the brief.</p>'))+
      (withheld?'<p role="status">These entries are excluded from new briefs until permission is verified.</p><ul>'+
        withheld+'</ul><button type="button" class="text-button" data-care="retry-privacy">Check permissions again</button>':'')+
      '<label class="care-check"><input type="checkbox" name="names" '+(this.includeNames?'checked':'')+'>Include names of selected relatives</label>'+
      '<label>My question for the clinician<textarea name="question" maxlength="600" rows="2" placeholder="What would you like to discuss?">'+e(this.question)+'</textarea></label></section>'+
      '<details class="care-panel" '+(this.editId?'open':'')+'><summary>Record or correct family history</summary><p>Use fictional details in this edition.</p>'+
      (rows?'<ul class="care-items">'+rows+'</ul>':'')+
      '<form data-visit="observation"><label>Family member<select name="personId">'+options(people,edit?.personId || this.patientId)+'</select></label>'+
      '<label>Find a condition<input name="search" type="search" placeholder="Search names or terms such as FH"></label>'+
      '<label>Condition<select name="condition" required>'+options(CONDITIONS.map(c=>[c.id,c.label]),edit?.condition)+'</select></label>'+
      '<label>Information source<select name="source">'+options(Object.entries(SOURCE_LABELS),edit?.source || 'family-reported')+'</select></label>'+
      '<label>Age at onset, if known<input type="number" name="onsetAge" min="0" max="130" step="1" value="'+e(edit?.onsetAge??'')+'"></label>'+
      '<label class="care-check"><input type="checkbox" name="visible" '+(!edit || edit.visible?'checked':'')+(edit?.privateRequest?' disabled':'')+'>'+ (edit?.privateRequest?'Private at the relative’s request':'Make available for visit summaries')+'</label>'+
      '<button class="primary-button">Save history entry</button>'+(edit?' <button type="button" data-care="cancel-edit" class="text-button">Cancel edit</button>':'')+'</form>'+
      (edit?'<details class="remove-history"><summary>Remove this history entry</summary><p>Removing it affects this tree and future visit briefs. Previously shared copies keep their original contents.</p><button type="button" class="secondary-button" data-care="remove-entry">Confirm removal</button></details>':'')+'</details></div>'+
      '<div>'+(this.privacyNotice?'<p role="status" class="context-note privacy-notice">'+e(this.privacyNotice)+'</p>':'')+'<div data-preview>'+ (this.ready?summaryPanel(this.report()):'<p role="status">Reading family relationships…</p>')+'</div>'+
      '<section class="care-panel"><h3>Share this brief</h3><p>Only the entries and names shown in the preview are included.</p><form data-visit="share">'+deliveryFields('visit')+
      '<label class="care-check"><input type="checkbox" name="review">Request a clinician review and allow one written response</label>'+
      '<div class="access-actions"><button class="primary-button" '+(!this.ready?'disabled':'')+'>Create visit link</button><button type="button" class="secondary-button" data-care="download" '+(!this.ready?'disabled':'')+'>Download summary</button>'+
      '<button type="button" class="text-button" data-care="print" '+(!this.ready?'disabled':'')+'>Print brief</button></div></form></section>'+
      linkManager(state.workspace,'visit')+'</div></div><p data-error role="alert" class="care-feedback"></p>';
  }
  filter(input) {
    const matches=searchConditions(input.value);
    input.form.elements.condition.innerHTML=options(matches.map(c=>[c.id,c.label]));
    input.form.querySelector('button[type=submit],button.primary-button').disabled=!matches.length;
  }
  async change(input) {
    if (input.name==='patient') { this.patientId=input.value; this.selected.clear(); this.question=''; this.includeNames=false; this.editId=null; this.privacyNotice=''; await this.loadPatient(); }
    if (input.name==='entry') { if(input.checked)this.selected.add(input.value);else this.selected.delete(input.value);this.preview(); }
    if (input.name==='names') { this.includeNames=input.checked;this.preview(); }
  }
  async clickAction(event) {
    const button=event.target.closest('button');
    if (!button) return;
    if (button.dataset.care === 'retry-privacy') {
      await this.loadPatient();
      return;
    }
    if (button.dataset.confirmPermission) {
      const id = button.dataset.confirmPermission;
      confirmClosedInvitations(this.state.workspace,id,this.pending.get(id) || []);
      await this.loadPatient();
      return;
    }
    if (await handleManagement(button,this.state.workspace,'visit',(out,_item,result)=>{
      if (result.reply.review) out.append(document.createTextNode(' '+result.reply.review+'.'));
      if (result.reply.note) out.append(document.createTextNode(' '+result.reply.note));
    })) return;
    if (button.dataset.edit) { this.editId=button.dataset.edit;this.render(); }
    if (button.dataset.care==='cancel-edit') { this.editId=null;this.render(); }
    if (button.dataset.care==='remove-entry' && this.editId) {
      button.disabled=true;
      try {
        const updated=await this.family.removeObservation(this.editId);
        this.selected.delete(this.editId); this.editId=null;
        this.dispatchEvent(new CustomEvent('ramas:family-updated',{bubbles:true,detail:updated}));
      } finally {button.disabled=false;}
    }
    if (['download','print'].includes(button.dataset.care)) {
      if(await this.refreshPrivacy()) return;
      if(button.dataset.care==='print') {
        this.verifiedPrint=true;
        try { window.print(); } finally { this.verifiedPrint=false; }
      }
      else downloadText('Ramas visit summary.txt',summaryText(this.report()));
    }
  }
  async submit(form) {
    const data=new FormData(form), submit=form.querySelector('button.primary-button');
    if (submit.disabled) return;
    submit.disabled=true;
    try {
      if (form.dataset.visit==='observation') {
        const updated=await this.family.saveObservation({id:this.editId || undefined,personId:data.get('personId'),condition:data.get('condition'),
          source:data.get('source'),onsetAge:data.get('onsetAge')===''?null:Number(data.get('onsetAge')),visible:data.has('visible')});
        this.editId=null;
        this.dispatchEvent(new CustomEvent('ramas:family-updated',{bubbles:true,detail:updated}));
      } else {
        if(await this.refreshPrivacy()) return;
        const payload=this.report();
        payload.reviewRequested=data.has('review');
        await issue({kind:'visit',workspace:this.state.workspace,mode:data.get('mode'),hours:Number(data.get('hours')),payload,label:payload.patient+' · visit brief'});
        this.render();this.querySelector('.link-history')?.scrollIntoView({block:'nearest'});
      }
    } finally { submit.disabled=false; }
  }
}
customElements.define('ramas-visit',VisitWorkspace);
