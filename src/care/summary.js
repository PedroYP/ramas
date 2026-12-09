export const CONDITIONS = [
  {id:'fh',label:'Familial hypercholesterolemia',aliases:['FH','inherited high cholesterol']},
  {id:'high-cholesterol',label:'High cholesterol',aliases:['hyperlipidemia','elevated cholesterol']},
  {id:'type2-diabetes',label:'Type 2 diabetes',aliases:['T2D','diabetes mellitus']},
  {id:'heart-disease',label:'Heart disease',aliases:['cardiac disease','heart attack']},
  {id:'stroke',label:'Stroke',aliases:['cerebrovascular accident','CVA']},
  {id:'breast-cancer',label:'Breast cancer',aliases:['breast carcinoma']},
  {id:'colorectal-cancer',label:'Colorectal cancer',aliases:['colon cancer','rectal cancer']},
  {id:'ovarian-cancer',label:'Ovarian cancer',aliases:['ovarian carcinoma']}
];
export const CDC_HISTORY = 'https://www.cdc.gov/family-health-history/about/index.html';
export const SOURCE_LABELS = {'self-reported':'Reported by the person','family-reported':'Reported by a relative','record-reviewed':'Document reported by the user'};
export function conditionLabel(id) { return CONDITIONS.find(item=>item.id===id)?.label || 'Unspecified condition'; }
export function searchConditions(term) {
  const text=String(term).trim().toLowerCase();
  return CONDITIONS.filter(item=>[item.label,...item.aliases].some(label=>label.toLowerCase().includes(text)));
}
export function observationsFor(state, pending = new Set()) {
  const entries=(state.observations || []).filter(entry=>entry.visible && !entry.privateRequest && !pending.has(entry.id));
  if (state.evidence?.confirmed) entries.unshift({
    id:'index-fh',personId:state.profile,condition:'fh',source:'scenario-index',onsetAge:null,visible:true
  });
  return entries;
}
export function buildVisit({state,patientId,relationships,selected,includeNames=false,question='',pending}) {
  const byId=new Map(state.people.map(person=>[person.id,person]));
  if (!byId.has(patientId)) throw new Error('Choose a person from the current family tree.');
  const relationById=new Map(relationships.map(row=>[row.id,row]));
  const records=observationsFor(state,pending).filter(entry=>selected.includes(entry.id)).map(entry=>{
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
  return {type:'visit',patient:byId.get(patientId).name,records,question:String(question).trim().slice(0,600),
    created:new Date().toISOString(),synthetic:true};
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
    '', 'Questions for the visit', ...visitQuestions(report).map(q=>'• '+q), '', 'Family history guidance · CDC', CDC_HISTORY].join('\n');
}
