import { escape as e, icon } from '../ui/icons.js';
import { buildVisit, conditionLabel, observationsFor, SOURCE_LABELS, summaryText, visitSignals } from './summary.js';
import { deliveryFields, handleManagement, linkManager, summaryPanel } from './panels.js';
import { confirmClosedInvitations, downloadText, issue, privacyInvitations } from './exchange.js';
import { collectPrivacyRequests } from './privacy.js';
import { kinRings, renderKinRings } from './kin-rings.js';

class VisitWorkspace extends HTMLElement {
  constructor() {
    super();
    this.selected = new Set();
    this.includeNames = false;
    this.includeSignals = true;
    this.includeGenogram = true;
    this.question = '';
    this.revision = 0;
    this.verification = 0;
    this.pending = new Map();
    this.addEventListener('click', event => this.run(() => this.clickAction(event)));
    this.addEventListener('submit', event => { event.preventDefault(); this.run(() => this.submit(event.target)); });
    this.addEventListener('change', event => this.run(() => this.change(event.target)));
    this.addEventListener('input', event => {
      if (event.target.name === 'question') { this.question=event.target.value; this.preview(); }
    });
    // 'toggle' does not bubble: listen while capturing to remember the open history list.
    this.addEventListener('toggle', event => { if (event.target.matches?.('[data-history]')) this.historyOpen = event.target.open; }, true);
    this.addEventListener('keydown', event => {
      if (event.key === 'Escape' && this.pickerOpen) { event.stopPropagation(); this.pickerOpen = false; this.renderRings('[data-center-toggle]'); }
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
      this.patientId=state.profile; this.selected.clear(); this.includeNames=false; this.includeSignals=true; this.includeGenogram=true; this.question=''; this.historyOpen=false; this.privacyNotice=''; this.pickerOpen=false;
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
    // Signals are read from the same graph as the family screen; a brief still works without them.
    const [kinship,signals]=await Promise.all([this.family.getKinship(this.patientId),
      this.family.getSignals(this.patientId).catch(()=>null)]);
    if (version!==this.revision) return;
    this.kinship=kinship; this.relationships=kinship.candidates; this.signals=signals?.signals ?? null; this.ready=true; this.render();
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
      selected:[...this.selected],includeNames:this.includeNames,question:this.question,pending,
      signals:this.signals,includeSignals:this.includeSignals,includeGenogram:this.includeGenogram});
  }
  preview() {
    if (this.ready) this.querySelector('[data-preview]').innerHTML=summaryPanel(this.report());
  }
  personName(id) { return this.state.people.find(p=>p.id===id)?.name || 'Family member'; }
  rings() {
    if (!this.ready) return '<p role="status">Reading family relationships…</p>';
    const model=kinRings({state:this.state,patientId:this.patientId,kinship:this.kinship,entries:observationsFor(this.state,this.pending)});
    return renderKinRings(model,{selected:this.selected,pickerOpen:this.pickerOpen,people:this.state.people});
  }
  // Redraws only the rings, keeping focus on the person who was pressed, then the preview.
  renderRings(focus) {
    const host=this.querySelector('[data-rings]');
    if (!host) return;
    host.innerHTML=this.rings();
    if (focus) host.querySelector(focus)?.focus();
    this.preview();
  }
  render() {
    const state=this.state;
    if (!state) return;
    const entries=observationsFor(state,this.pending);
    const withheld = state.observations.filter(o=>o.visible && this.pending.has(o.id)).map(o=>{
      const review = this.pending.get(o.id).length ? '<details><summary>Review expired or closed invitation</summary>'+
        '<p>Confirm permission with the relative before making this entry available again.</p>'+
        '<button type="button" class="secondary-button" data-confirm-permission="'+e(o.id)+'">I confirmed permission with the relative</button></details>' : '';
      return '<li>'+e(this.personName(o.personId))+' · '+e(conditionLabel(o.condition))+' · pending verification'+review+'</li>';
    }).join('');
    const rows=(state.observations || []).map(o=>'<li><span><strong>'+e(conditionLabel(o.condition))+'</strong> · '+e(this.personName(o.personId))+
      '<small>'+e(SOURCE_LABELS[o.source])+' · '+(!o.visible?'Hidden from summaries':this.pending.has(o.id)?'pending verification':'Available to select')+'</small></span>'+
      '<span class="care-row-actions"><button type="button" class="text-button" data-edit="'+e(o.id)+'">Edit history entry</button>'+
      '<button type="button" class="text-button" data-remove="'+e(o.id)+'" aria-label="Remove '+e(conditionLabel(o.condition))+' from '+e(this.personName(o.personId))+'’s history">Remove</button></span></li>').join('');
    const left=this.ready && this.includeSignals ? visitSignals(this.signals,{state,pending:this.pending,patientId:this.patientId}).withheld : 0;
    this.innerHTML='<div class="visit-layout"><div class="care-controls"><section class="care-panel"><span class="section-label">'+icon('user',15)+' Appointment</span><h2>Prepare a visit</h2>'+
      '<h3>Whose history to share</h3><div data-rings>'+this.rings()+'</div>'+
      (entries.length || withheld ? '' : '<p>Add a history entry below to include it in the brief.</p>')+
      (withheld?'<p role="status">These entries are excluded from new briefs until permission is verified.</p><ul>'+
        withheld+'</ul><button type="button" class="text-button" data-care="retry-privacy">Check permissions again</button>':'')+
      '<label class="care-check"><input type="checkbox" name="names" '+(this.includeNames?'checked':'')+'>Include names of selected relatives</label>'+
      '<label class="care-check"><input type="checkbox" name="signals" '+(this.includeSignals?'checked':'')+'>Include what the family history suggests discussing</label>'+
      (left?'<p class="field-note" role="status">'+(left===1?'One signal relies':left+' signals rely')+' on entries that are hidden or waiting for a relative’s permission, so the brief leaves '+(left===1?'it':'them')+' out.</p>':'')+
      '<label class="care-check"><input type="checkbox" name="genogram" '+(this.includeGenogram?'checked':'')+'>Include a family tree drawing (standard pedigree symbols)</label>'+
      '<label>My question for the clinician<textarea name="question" maxlength="600" rows="2" placeholder="What would you like to discuss?">'+e(this.question)+'</textarea></label></section>'+
      '<details class="care-panel" data-history '+(this.historyOpen?'open':'')+'><summary>Record or correct family history</summary><p>Use fictional details in this edition. Entries open in the same form as the family screen.</p>'+
      (rows?'<ul class="care-items">'+rows+'</ul>':'')+
      '<button type="button" class="secondary-button" data-care="add-entry">'+icon('pulse',15)+' Add a history entry</button></details></div>'+
      '<div>'+(this.privacyNotice?'<p role="status" class="context-note privacy-notice">'+e(this.privacyNotice)+'</p>':'')+'<div data-preview>'+ (this.ready?summaryPanel(this.report()):'<p role="status">Reading family relationships…</p>')+'</div>'+
      '<section class="care-panel"><h3>Share this brief</h3><p>Only the entries and names shown in the preview are included.</p><form data-visit="share">'+deliveryFields('visit')+
      '<label class="care-check"><input type="checkbox" name="review">Request a clinician review and allow one written response</label>'+
      '<div class="access-actions"><button class="primary-button" '+(!this.ready?'disabled':'')+'>Create visit link</button><button type="button" class="secondary-button" data-care="download" '+(!this.ready?'disabled':'')+'>Download summary</button>'+
      '<button type="button" class="text-button" data-care="print" '+(!this.ready?'disabled':'')+'>Print brief</button></div></form></section>'+
      linkManager(state.workspace,'visit')+'</div></div><p data-error role="alert" class="care-feedback"></p>';
  }
  async change(input) {
    if (input.name==='names') { this.includeNames=input.checked;this.preview(); }
    if (input.name==='signals') { this.includeSignals=input.checked;this.render(); }
    if (input.name==='genogram') { this.includeGenogram=input.checked;this.preview(); }
  }
  async clickAction(event) {
    const button=event.target.closest('button');
    if (!button) return;
    if (button.dataset.entries) {
      const ids=button.dataset.entries.split(' ');
      const all=ids.every(id=>this.selected.has(id));
      for (const id of ids) all ? this.selected.delete(id) : this.selected.add(id);
      this.renderRings(button.dataset.person ? `[data-person="${CSS.escape(button.dataset.person)}"]` : `[data-entries="${CSS.escape(button.dataset.entries)}"]`);
      return;
    }
    if (button.dataset.unselect) { this.selected.delete(button.dataset.unselect); this.renderRings('.kin-center'); return; }
    if ('centerToggle' in button.dataset) { this.pickerOpen=!this.pickerOpen; this.renderRings(this.pickerOpen ? '[data-center][aria-current]' : '[data-center-toggle]'); return; }
    if (button.dataset.center) {
      this.pickerOpen=false;
      if (button.dataset.center!==this.patientId) {
        this.patientId=button.dataset.center; this.selected.clear(); this.question=''; this.includeNames=false; this.privacyNotice='';
        await this.loadPatient();
      } else this.renderRings('[data-center-toggle]');
      this.querySelector('[data-center-toggle]')?.focus();
      return;
    }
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
    // History entries open the app's shared condition dialog (search, chips, age, source).
    if (button.dataset.edit) this.dispatchEvent(new CustomEvent('ramas:edit-condition',{bubbles:true,detail:{observation:button.dataset.edit}}));
    if (button.dataset.care==='add-entry') this.dispatchEvent(new CustomEvent('ramas:edit-condition',{bubbles:true,detail:{person:this.patientId,choosePerson:true}}));
    if (button.dataset.remove) { this.selected.delete(button.dataset.remove); this.dispatchEvent(new CustomEvent('ramas:remove-condition',{bubbles:true,detail:{observation:button.dataset.remove}})); }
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
      if(await this.refreshPrivacy()) return;
      const payload=this.report();
      payload.reviewRequested=data.has('review');
      await issue({kind:'visit',workspace:this.state.workspace,mode:data.get('mode'),hours:Number(data.get('hours')),payload,label:payload.patient+' · visit brief'});
      this.render();this.querySelector('.link-history')?.scrollIntoView({block:'nearest'});
    } finally { submit.disabled=false; }
  }
}
customElements.define('ramas-visit',VisitWorkspace);
