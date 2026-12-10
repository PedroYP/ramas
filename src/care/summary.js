import { RECORDABLE_CONDITIONS } from '../family/catalog.js';
import { buildGenogram, relationshipToPatient } from './genogram.js';

// The catalog lives in the family graph; this list mirrors it for forms.
export const CONDITIONS = RECORDABLE_CONDITIONS.map(({id, label, aliases}) => ({id, label, aliases}));
export const CDC_HISTORY = 'https://www.cdc.gov/family-health-history/about/index.html';
export const SOURCE_LABELS = {'self-reported':'Reported by the person','family-reported':'Reported by a relative','record-reviewed':'Document reported by the user'};
export function conditionLabel(id) { return CONDITIONS.find(item=>item.id===id)?.label || 'Unspecified condition'; }
export function searchConditions(term) {
  const text=String(term).trim().toLowerCase();
  return CONDITIONS.filter(item=>[item.label,...item.aliases].some(label=>label.toLowerCase().includes(text)));
}
export function observationsFor(state, pending = new Set()) {
  const entries=(state.observations || []).filter(entry=>entry.visible && !entry.privateRequest && !pending.has(entry.id));
  // The id stays 'index-fh' so briefs and selections saved by earlier versions still match.
  if (state.evidence?.confirmed) entries.unshift({
    id:'index-fh',personId:state.profile,condition:state.evidence.conditionId || 'fh',source:'scenario-index',onsetAge:null,visible:true
  });
  return entries;
}
// The signals a brief can carry: only 'signal' and 'incomplete', and only when every
// entry behind them may be shared. Without names, each relative is named by their
// relationship to the patient. withheld counts the signals left out for privacy.
export function visitSignals(signals, {state, pending, includeNames=false, patientId=state.profile}) {
  const shareable = new Set(observationsFor(state, pending).map(entry => entry.id));
  const byId = new Map(state.people.map(person => [person.id, person]));
  // Relatives the kinship rule leaves unnamed (an uncertain sibling, an in-law) get the pedigree's words.
  const relation = item => item.relationship !== 'blood relative' ? item.relationship
    : byId.has(item.relative) ? relationshipToPatient(byId.get(item.relative), {state, patientId}) : 'relative';
  const items = [];
  let withheld = 0;
  for (const signal of signals || []) {
    if (!['signal','incomplete'].includes(signal.verdict)) continue;
    const evidence = signal.evidence || [];
    const own = signal.ownFactors || [];
    if ([...evidence, ...own].some(item => !shareable.has(item.observation))) { withheld++; continue; }
    const relatives = evidence.filter(item => !item.self);
    const anonymous = text => {
      if (includeNames || !text) return text;
      let out = String(text);
      for (const item of relatives) {
        const words = relation(item);
        out = out.split(`${item.name} (${item.relationship})`).join(`the ${words}`)
          .split(`${item.relationship === 'blood relative' ? 'relative' : item.relationship} ${item.name}`).join(words)
          .split(item.name).join(`the ${words}`);
      }
      return out.charAt(0).toUpperCase() + out.slice(1);
    };
    items.push({
      label:signal.label, verdict:signal.verdict, action:signal.action || '', summary:anonymous(signal.summary || ''),
      technical:signal.technical || '',
      evidence:[...evidence.map(item => ({
        relative:item.self ? 'Patient' : relation(item).charAt(0).toUpperCase() + relation(item).slice(1),
        name:includeNames && !item.self ? item.name : '', condition:item.conditionLabel, onsetAge:item.onsetAge ?? null,
      })), ...own.map(item => ({relative:'Patient', name:'', condition:item.conditionLabel, onsetAge:item.onsetAge ?? null}))],
      missing:(signal.missing || []).map(anonymous),
      sources:(signal.guidelines || []).filter(item => item?.url).map(item => ({title:item.short || item.title, url:item.url})),
    });
  }
  return {items, withheld};
}

export function buildVisit({state,patientId,relationships,selected,includeNames=false,question='',pending,signals=null,includeSignals=true,includeGenogram=true}) {
  const byId=new Map(state.people.map(person=>[person.id,person]));
  if (!byId.has(patientId)) throw new Error('Choose a person from the current family tree.');
  const relationById=new Map(relationships.map(row=>[row.id,row]));
  const chosen=observationsFor(state,pending).filter(entry=>selected.includes(entry.id));
  const shared=includeSignals && signals ? visitSignals(signals,{state,pending,includeNames,patientId}).items : null;
  const records=chosen.map(entry=>{
    const relation = relationById.get(entry.personId);
    const self = patientId === entry.personId;
    let role = relation?.relationship;
    if (!role) {
      const adopted = (state.edges || []).find(edge=>edge.kind==='adoptive' &&
        ((edge.parent===patientId && edge.child===entry.personId) || (edge.child===patientId && edge.parent===entry.personId)));
      if (adopted) role = adopted.child===patientId ? 'Adoptive parent' : 'Adopted child';
      else if ((state.partners || []).some(pair=>(pair.left===patientId && pair.right===entry.personId) ||
        (pair.right===patientId && pair.left===entry.personId))) role='Partner';
    }
    return {
      condition:conditionLabel(entry.condition),
      relative:self?'Patient':role || 'Family connection · relationship needs review',
      name:includeNames && !self ? byId.get(entry.personId)?.name || '' : '',
      degree:self?null:relation?.degree ?? null,
      source:entry.source==='scenario-index'?'Index history recorded in this fictional case':SOURCE_LABELS[entry.source] || 'Source needs review',
      onsetAge:Number.isInteger(entry.onsetAge)?entry.onsetAge:null
    };
  });
  const report={type:'visit',patient:byId.get(patientId).name,records,question:String(question).trim().slice(0,600),
    created:new Date().toISOString(),synthetic:true};
  if (shared) report.signals=shared;
  if (includeGenogram) {
    // Filled symbols: the history entries chosen for this brief and the evidence of the signals it carries.
    const affected=new Map();
    const add=(personId,condition,onsetAge)=>{
      const line=condition+(Number.isInteger(onsetAge)?', '+onsetAge:'');
      if (!affected.has(personId)) affected.set(personId,[]);
      if (!affected.get(personId).includes(line)) affected.get(personId).push(line);
    };
    for (const entry of chosen) add(entry.personId,conditionLabel(entry.condition),entry.onsetAge);
    if (shared) for (const signal of signals.filter(item=>shared.some(row=>row.label===item.label))) {
      for (const item of signal.evidence || []) add(item.relative,item.conditionLabel,item.onsetAge);
      for (const item of signal.ownFactors || []) add(patientId,item.conditionLabel,item.onsetAge);
    }
    const genogram=buildGenogram({state,patientId,relationships,affected,includeNames});
    if (genogram) report.genogram=genogram;
  }
  return report;
}
export function visitQuestions(report) {
  const questions=[];
  if (report.records.some(row=>row.onsetAge===null)) questions.push('How old was the affected person when the condition was first identified?');
  if (report.records.some(row=>row.relative.includes('needs review'))) questions.push('How is the affected relative related to the patient?');
  if (report.records.length) questions.push('Which diagnoses can we confirm from an existing medical record?');
  else questions.push('Which personal or family conditions should we document together?');
  if (report.question) questions.push(report.question);
  return questions;
}
export function summaryText(report) {
  return ['Ramas | Visit summary', 'Patient: '+report.patient, 'Synthetic case · '+report.created.slice(0,10),'',
    'Shared history',...report.records.map(row=>[row.relative,row.name,row.condition,'Onset: '+(row.onsetAge??'unknown'),row.source].filter(Boolean).join(' · ')),
    ...(report.signals?.length ? ['', 'What the family history suggests discussing', ...report.signals.flatMap(signal=>[
      (signal.verdict==='signal'?'• ':'• Needs more information: ')+signal.label,
      ...(signal.summary?['  '+signal.summary]:[]),
      ...(signal.verdict==='signal' && signal.action?['  Suggested: '+signal.action]:[]),
      ...(signal.missing.length?['  Missing: '+signal.missing.join('; ')]:[]),
      ...signal.sources.map(source=>'  Source: '+source.title+' '+source.url)])] : []),
    '', 'Questions for the visit', ...visitQuestions(report).map(q=>'• '+q), '', 'Family history guidance · CDC', CDC_HISTORY].join('\n');
}
