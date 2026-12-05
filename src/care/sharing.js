import { escape as e, icon } from '../ui/icons.js';
import { conditionLabel } from './summary.js';
import { deliveryFields, handleManagement, linkManager, options } from './panels.js';
import { downloadText, issue } from './exchange.js';

class FamilySharing extends HTMLElement {
  set context({family,state}) { this.family=family;this.state=state;this.render(); }
  constructor() {
    super();
    this.addEventListener('submit',event=>{event.preventDefault();this.handle(()=>this.submit(event.target));});
    this.addEventListener('click',event=>this.handle(()=>this.click(event.target.closest('button'))));
    this.addEventListener('change',event=>{
      if(event.target.name==='person') this.fillObservations(event.target.form);
    });
  }
  async handle(fn) { try { await fn(); } catch(error) { this.querySelector('[role=alert]').textContent=error.message; } }
  update(state) { this.dispatchEvent(new CustomEvent('ramas:family-updated',{detail:state,bubbles:true})); }
  render() {
    if (!this.state) return;
    const state=this.state, others=state.people.filter(p=>p.id!==state.profile);
    const neighbors=new Set(state.edges.filter(ed=>ed.kind==='biological' && (ed.parent===state.profile || ed.child===state.profile))
      .map(ed=>ed.parent===state.profile?ed.child:ed.parent));
    const approved=state.notices.filter(n=>n.status==='approved');
    this.innerHTML='<div class="sharing-grid"><details class="care-panel"><summary>'+icon('shield',17)+' Branch permissions</summary>'+
      '<p>Choose which first step from the index person a notice may follow. Narrowing access withdraws affected notices from their local inboxes.</p>'+
      '<form data-sharing="branches"><label class="care-check"><input type="checkbox" name="all" '+(state.allowedBranches==null?'checked':'')+'>Allow all biological branches, including future ones</label>'+
      state.people.filter(p=>neighbors.has(p.id)).map(p=>'<label class="care-check"><input type="checkbox" name="branch" value="'+e(p.id)+'" '+(state.allowedBranches?.includes(p.id)?'checked':'')+'>Through '+e(p.name)+'</label>').join('')+
      '<button class="primary-button">Save permissions</button></form></details>'+
      '<details class="care-panel"><summary>'+icon('mail',17)+' Invitations and letters</summary>'+
      (others.length?'<p>Invite a relative to claim their entry for review. They can correct information or ask to keep it private.</p>'+
      '<form data-sharing="invite"><label>Invite relative<select name="person">'+options(others.map(p=>[p.id,p.name]))+'</select></label>'+
      '<label>Entry to review<select name="observation"></select></label>'+deliveryFields('invitation')+'<button class="primary-button">Create invitation</button></form>':
      '<p>Add a relative to your tree to invite them.</p>')+
      (approved.length?'<h3>Authorized family letters</h3>'+approved.map(n=>'<button type="button" data-letter="'+e(n.recipientId)+'" class="text-button">Download letter for '+e(state.people.find(p=>p.id===n.recipientId)?.name)+'</button>').join(' '):'')+
      linkManager(state.workspace,'invitation')+'</details></div><p role="alert" class="care-feedback"></p>';
    const form=this.querySelector('form[data-sharing=invite]'); if(form)this.fillObservations(form);
  }
  fillObservations(form) {
    const personId=form.elements.person.value;
    form.elements.observation.innerHTML=options([['','Ask for a new entry'],...(this.state.observations || [])
      .filter(o=>o.personId===personId && o.visible).map(o=>[o.id,conditionLabel(o.condition)])]);
  }
  async submit(form) {
    const data=new FormData(form);const button=form.querySelector('.primary-button');
    if(button.disabled)return;button.disabled=true;
    try {
      if(form.dataset.sharing==='branches') this.update(await this.family.setBranches(data.has('all')?null:data.getAll('branch')));
      else {
        const person=this.state.people.find(p=>p.id===data.get('person'));
        const o=this.state.observations.find(row=>row.id===data.get('observation') && row.personId===person.id && row.visible);
        await issue({kind:'invitation',workspace:this.state.workspace,mode:data.get('mode'),hours:Number(data.get('hours')),label:person.name+' · history review',
          meta:{personId:person.id,observation:o || null},payload:{type:'invitation',name:person.name,condition:o?.condition || '',onsetAge:o?.onsetAge ?? null}});
        this.render();this.querySelector('.sharing-grid > details:last-child').open=true;
      }
    } finally {button.disabled=false;}
  }
  async click(button) {
    if(!button)return;
    if (button.dataset.letter) {
      const inbox=await this.family.getInbox(button.dataset.letter);
      if(!inbox.length) throw new Error('The letter is available only while the notice is authorized and visible in the recipient’s inbox.');
      const name=this.state.people.find(p=>p.id===button.dataset.letter)?.name;
      downloadText('Ramas family letter.txt',['Family health letter for '+name,'',inbox[0].message,'',inbox[0].source,'','Synthetic case · Ramas'].join('\n')); return;
    }
    await handleManagement(button,this.state.workspace,'invitation',async(out,item,result)=>{
      if(result.decision!=='accepted') return;
      const correction=result.reply, meta=item.meta;
      let current=this.state.observations.find(o=>o.id===meta.observation?.id);
      if(current && correction.visible===false && !current.privateRequest) {
        this.update(await this.family.hideReviewedObservation({id:current.id,personId:meta.personId}));
        this.querySelector('.sharing-grid > details:last-child').open=true;
        out=this.querySelector('[data-issued="'+CSS.escape(item.id)+'"] [data-response]');
        if(!out)return;
        current=this.state.observations.find(o=>o.id===meta.observation.id);
      }
      if(correction.privateOnly) {out.textContent='This entry is excluded from future visit briefs.';return;}
      if(!correction.condition)return;
      const proposed={personId:meta.personId,condition:correction.condition,onsetAge:correction.onsetAge??null,
        source:'self-reported',visible:correction.visible===true && !current?.privateRequest,privateRequest:correction.visible===false};
      const applied=this.state.observations.some(o=>o.personId===proposed.personId && o.condition===proposed.condition &&
        o.onsetAge===proposed.onsetAge && o.visible===proposed.visible && o.source===proposed.source);
      out.append(document.createTextNode(' '+conditionLabel(proposed.condition)+' · '+(proposed.visible?'May include in a visit summary.':'Keep private.')));
      if(applied) {out.append(document.createTextNode(' Already recorded.'));return;}
      if(meta.observation && (!current || ['condition','source','onsetAge'].some(key=>current[key]!==meta.observation[key]) ||
        (proposed.visible && current.visible!==meta.observation.visible))) {
        out.append(document.createTextNode(' The original entry changed. Review the correction with the relative.'));return;
      }
      const apply=document.createElement('button');apply.className='secondary-button';apply.textContent='Apply reviewed response';out.append(apply);
      apply.onclick=()=>this.handle(async()=>{apply.disabled=true;try{this.update(await this.family.saveObservation({...proposed,id:current?.id}));}finally{apply.disabled=false;}});
    });
  }
}
customElements.define('ramas-sharing',FamilySharing);
