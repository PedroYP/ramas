import { escape as e, icon } from '../ui/icons.js';
import { CDC_HISTORY, visitQuestions } from './summary.js';
import { genogramSvg } from './genogram.js';
import { termText } from '../ui/terms.js';
import { accessUrl, connectedLinksAvailable, listLinks, readReply, revoke } from './exchange.js';

export const options=(rows,selected) => rows.map(([value,label])=>'<option value="'+e(value)+'" '+(selected===value?'selected':'')+'>'+e(label)+'</option>').join('');
// Briefs saved before signals existed have no signals field and still render.
function signalsSection(signals) {
  if (!Array.isArray(signals)) return '';
  if (!signals.length) return '<h3>What the family history suggests discussing</h3><p>No family history signal from the recorded entries.</p>';
  const seen = new Set();
  return '<h3>What the family history suggests discussing</h3><ul class="paper-signals">'+signals.map(signal=>
    '<li class="'+(signal.verdict==='signal'?'is-signal':'is-incomplete')+'"><span class="paper-verdict">'+(signal.verdict==='signal'?'Worth discussing':'Needs more information')+'</span>'+
    '<strong>'+termText(signal.label,seen)+'</strong>'+
    (signal.summary?'<p>'+termText(signal.summary,seen)+'</p>':'')+
    ((signal.evidence||[]).length?'<small>Based on: '+signal.evidence.map(item=>e([item.relative,item.name,item.condition+(item.onsetAge===null?'':' at '+item.onsetAge)].filter(Boolean).join(' · '))).join('; ')+'</small>':'')+
    (signal.verdict==='signal' && signal.action?'<p class="paper-action">Suggested: '+termText(signal.action,seen)+'</p>':'')+
    ((signal.missing||[]).length?'<small>Missing: '+e(signal.missing.join('; '))+'</small>':'')+
    (signal.technical?'<small class="paper-technical">For clinicians: '+e(signal.technical)+'</small>':'')+
    ((signal.sources||[]).length?'<small>'+signal.sources.map(source=>'<a href="'+e(/^https:\/\//.test(source.url)?source.url:'#')+'" target="_blank" rel="noopener noreferrer">'+e(source.title)+'</a>').join(' · ')+'</small>':'')+
    '</li>').join('')+'</ul><p class="paper-meta">Signals come from fixed, published rules applied to the history recorded in Ramas. They are not a diagnosis and have not been clinically reviewed.</p>';
}
export function summaryPanel(report) {
  return '<article class="visit-paper"><div class="paper-top"><span class="section-label">'+icon('book',16)+' Consultation brief</span><span>Synthetic case</span></div>'+
    '<h2>'+e(report.patient)+'</h2><p class="paper-meta">Family history for this appointment · '+e(report.created.slice(0,10))+'</p>'+
    '<h3>Shared history</h3>'+(report.records.length ? '<ul class="paper-records">'+report.records.map(row=>
      '<li><strong>'+e(row.condition)+'</strong><span>'+e([row.relative,row.name,row.degree?('Degree '+row.degree):''].filter(Boolean).join(' · '))+'</span>'+
      '<small>'+e(row.source)+' · '+(row.onsetAge===null?'Age at onset unknown':'Age at onset '+e(row.onsetAge))+'</small></li>').join('')+'</ul>':
      '<p>No history entries selected.</p>')+
    signalsSection(report.signals)+
    (report.genogram?'<h3>Family tree</h3>'+genogramSvg(report.genogram):'')+
    '<h3>Questions for the visit</h3><ul>'+visitQuestions(report).map(q=>'<li>'+e(q)+'</li>').join('')+'</ul>'+
    '<p class="paper-meta">Prepared by the person sharing this history. The clinician can clarify the details during the appointment.</p>'+
    '<a class="source-link" href="'+CDC_HISTORY+'" target="_blank" rel="noopener noreferrer">Family health history · CDC '+icon('external',13)+'</a></article>';
}
class DeliveryModes extends HTMLElement {
  revision = 0;
  refresh = async () => {
    const revision = ++this.revision;
    const available = navigator.onLine && await connectedLinksAvailable();
    if (!this.isConnected || revision !== this.revision) return;
    const select = this.querySelector('[name=mode]');
    if (!available && select.value === 'connected') select.selectedIndex = -1;
    select.querySelector('[value=connected]').disabled = !available;
    this.querySelector('[role=status]').textContent = available ? '' :
      'Links between browsers require the connected service, which is unavailable here. Choose This browser to open the link locally.';
  };
  connectedCallback() {
    void this.refresh();
    window.addEventListener('online', this.refresh);
    window.addEventListener('offline', this.refresh);
  }
  disconnectedCallback() {
    window.removeEventListener('online', this.refresh);
    window.removeEventListener('offline', this.refresh);
  }
}
customElements.define('ramas-delivery-modes', DeliveryModes);

export function deliveryFields(kind) {
  const statusId = kind + '-delivery-status';
  return '<ramas-delivery-modes><div class="handoff-fields"><label>Where will it open?'+
    '<select name="mode" required aria-describedby="'+statusId+'"><option value="device">This browser · available offline</option>'+
    '<option value="connected" disabled>Connected browsers · requires the service</option></select></label>'+
    '<label>Link expires in<select name="hours"><option value="1">1 hour</option><option value="24" selected>24 hours</option><option value="72">3 days</option></select></label></div>'+
    '<p class="field-note" id="'+statusId+'" role="status">Checking whether links between browsers are available…</p></ramas-delivery-modes>'+
    '<p class="field-note">Anyone holding an active link can open the selected information. A localhost address opens on this computer.</p>';
}
export function linkManager(workspace,kind) {
  const links=listLinks(workspace,kind);
  if (!links.length) return '';
  return '<section class="care-panel link-history"><h3>Active links</h3>'+links.map(item=>
    '<div class="access-row" data-issued="'+e(item.id)+'"><strong>'+e(item.label)+'</strong><small>'+
    e(item.mode==='device'?'This browser':'Connected browsers')+' · Expires '+e(new Date(item.expires*1000).toLocaleString('en-US'))+'</small>'+
    '<div class="access-actions"><a class="text-button" href="'+e(accessUrl(item))+'" target="_blank" rel="noopener noreferrer">Open recipient view</a>'+
    '<button type="button" class="text-button" data-care="copy">Copy link</button>'+
    (item.allowResponse || kind==='invitation' ? '<button type="button" class="text-button" data-care="reply">Check response</button>' : '')+
    '<button type="button" class="text-button" data-care="revoke">Revoke link</button></div><div data-response role="status"></div></div>').join('')+'</section>';
}
export async function handleManagement(button,workspace,kind,onReply) {
  const row=button.closest('[data-issued]');
  if (!row) return false;
  const item=listLinks(workspace,kind).find(link=>link.id===row.dataset.issued);
  const output=row.querySelector('[data-response]');
  if (!item) { output.textContent='This link has expired.'; return true; }
  switch(button.dataset.care) {
    case 'copy':
      try { await navigator.clipboard.writeText(accessUrl(item));output.textContent='Link copied.'; }
      catch { output.innerHTML='<label>Copy this private address<input readonly value="'+e(accessUrl(item))+'"></label>';output.querySelector('input').select(); }
      break;
    case 'revoke':
      await revoke(item);row.replaceChildren(document.createTextNode('Link revoked. Previously saved copies stay with the recipient.'));break;
    case 'reply': {
      const result=await readReply(item);
      output.textContent=result.decision
        ? (kind==='visit'?'Review received.':result.decision==='declined'?'Declined.':'Accepted.')
        : 'Awaiting a response.';
      if (result.reply && onReply) await onReply(output,item,result);break;
    }
    default: return false;
  }
  return true;
}
