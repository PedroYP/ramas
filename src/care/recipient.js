import { escape as e, icon, mark } from '../ui/icons.js';
import { parseAccess, readLink, answerLink, downloadText } from './exchange.js';
import { CONDITIONS, summaryText } from './summary.js';
import { options, summaryPanel } from './panels.js';

export async function showRecipient() {
  const app=document.querySelector('#app');
  app.innerHTML='<header class="masthead"><div class="mast-inner"><span class="brand">'+mark+'Ramas</span></div></header>'+
    '<main id="main" tabindex="-1" class="recipient-shell"><div role="status">Opening the private handoff…</div></main>';
  const main=app.querySelector('main');
  let link,report,timer,checking=false;
  function finish(title,message) {
    clearInterval(timer);
    main.innerHTML='<section class="care-panel receipt"><span class="section-label">'+icon('lock',16)+' Private handoff</span><h1>'+e(title)+'</h1><p>'+e(message)+'</p></section>';
  }
  try {
    link=parseAccess(location.hash);
    report=await readLink(link);
    const payload=report.payload;
    document.title=report.kind==='visit'?'Visit brief · Ramas':'Family invitation · Ramas';
    const time=new Date(report.expires*1000).toLocaleString('en-US');
    let content;
    if(report.kind==='visit') {
      const reviewForm='<form data-reader="visit"><label>Review outcome<select name="review" required><option value="">Choose an outcome</option><option>History discussed at visit</option><option>Supporting document reviewed</option><option>More information needed</option></select></label>'+
        '<label>Feedback for the patient<textarea name="note" maxlength="500" rows="3"></textarea></label><button class="primary-button">Send review response</button></form>';
      content=summaryPanel(payload)+'<section class="care-panel"><h3>Clinician review</h3>'+
      (payload.reviewRequested ? '<p>The patient requested a review of these entries. Your response will be attributed to the holder of this link.</p>'+
        (report.decision?'<p>Your response has been recorded.</p>':reviewForm) : '<p>The patient shared this brief for reading only.</p>')+
      '<div class="access-actions"><button type="button" class="text-button" data-reader-print>Print brief</button><button type="button" class="text-button" data-reader-download>Download summary</button></div></section>';
    } else if(report.kind==='invitation') {
      content='<section class="care-panel"><span class="section-label">'+icon('mail',16)+' Single-use invitation</span><h1>Review your entry, '+e(payload.name)+'</h1>'+
        '<p>The person maintaining this fictional tree invited you to review one entry. Your response goes back to them for review.</p>'+
        '<form data-reader="invite"><label>Health history<select name="condition" required>'+options([['','Choose a condition'],...CONDITIONS.map(c=>[c.id,c.label])],payload.condition)+'</select></label>'+
        '<label>Age at onset, if known<input name="age" type="number" min="0" max="130" value="'+e(payload.onsetAge??'')+'"></label>'+
        '<label class="care-check"><input type="checkbox" name="visible">Allow this entry to be selected for visit summaries</label>'+
        '<div class="access-actions"><button class="primary-button">Accept and return entry</button>'+
        (payload.condition ? '<button type="button" class="secondary-button" data-reader-private>Keep my existing entry private</button>' : '')+
        '<button type="button" class="text-button" data-reader-decline>Decline invitation</button></div></form>'+
        (payload.condition ? '<p class="field-note">When the owner receives your privacy request, this entry is hidden from future visit briefs. Previously shared copies keep their original contents.</p>' : '')+'</section>';
    } else throw new Error('This type of handoff is unsupported.');
    main.innerHTML='<p class="paper-meta">'+(link.mode==='device'?'Device-only access':'Encrypted connected access')+' · Expires '+e(time)+'</p>'+content+'<p data-error role="alert"></p>';
    const showError=err=>{ const node=main.querySelector('[data-error]');if(node)node.textContent=err.message; };
    async function submit(decision,data) {
      const buttons=main.querySelectorAll('form button');buttons.forEach(b=>b.disabled=true);
      try { await answerLink(link,decision,data);finish(decision==='declined'?'Invitation declined':'Response recorded','The owner can now check your response.'); }
      catch(error) {showError(error);buttons.forEach(b=>b.disabled=false);}
    }
    main.addEventListener('submit',event=>{
      event.preventDefault();const form=event.target,data=new FormData(form);
      if(form.dataset.reader==='visit') void submit('accepted',{review:data.get('review'),note:String(data.get('note')).trim().slice(0,500)});
      else void submit('accepted',{condition:data.get('condition'),visible:data.has('visible'),onsetAge:data.get('age')===''?null:Number(data.get('age'))});
    });
    main.addEventListener('click',event=>{
      if(event.target.closest('[data-reader-decline]')) void submit('declined',{});
      if(event.target.closest('[data-reader-private]')) void submit('accepted',{visible:false,privateOnly:true});
      if(event.target.closest('[data-reader-print]')) window.print();
      if(event.target.closest('[data-reader-download]')) downloadText('Ramas visit summary.txt',summaryText(payload));
    });
    async function refresh() {
      if(checking)return;
      checking=true;
      try {
        if(Date.now()>=report.expires*1000) throw new Error('The selected access period has ended.');
        await readLink(link);
      } catch(err) {finish('Access unavailable',err.message);}
      finally {checking=false;}
    }
    timer=setInterval(refresh,15000);
    window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
  } catch(error) {finish('Link unavailable',error.message);}
}
