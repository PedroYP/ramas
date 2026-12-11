// Transcribed from Fig. 1C (pedigree), Tables 2–3 (relationships, LDL-C, mutation) and the
// text of Jin W et al., BMC Med Genet 2019;20:173, CC BY 4.0. Pedigree labels only. Ages
// are published only as decades. Fig. 1C joins I-3 to the couple I-1 and I-2 as a sibling
// without saying which of them; I-1 is linked here, through parents that are not drawn.
const couple = (a, b, children) => children.flatMap(child => [{parent:a, child}, {parent:b, child}]);
export default {
  format:'ramas-pedigree/1', id:'jin-2019', country:'China', asOfYear:2019,
  title:'Cascade screening for familial hypercholesterolemia (LDLR)',
  summary:'A 37-year-old man had severe early coronary artery disease; his father had heart disease. Lipid tests and LDLR sequencing of 14 relatives found the same variant in 8 of them, most with no sign of heart disease.',
  source:{
    citation:'Jin W, et al. BMC Med Genet. 2019;20:173.',
    title:'Cascade screening for familial hypercholesterolemia: identification of the C308Y mutation in LDL-R',
    journal:'BMC Medical Genetics', year:2019, doi:'10.1186/s12881-019-0901-0', pmcid:'PMC6842482',
    url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC6842482/', license:'CC BY 4.0',
  },
  proband:'II-9',
  people:[
    {id:'P0-1', label:'Parent of I-1 and I-3', role:'Great-grandparent', sex:'unspecified', deceased:true, note:'Not drawn.'},
    {id:'P0-2', label:'Parent of I-1 and I-3', role:'Great-grandparent', sex:'unspecified', deceased:true, note:'Not drawn.'},
    {id:'I-1', label:'I-1', role:'Uncle', sex:'m', deceased:true, test:'obligate',
      note:'Linked as I-3’s sibling; the figure does not say whether I-1 or I-2 is.'},
    {id:'I-2', label:'I-2', role:'Aunt', sex:'f', deceased:true},
    {id:'I-3', label:'I-3', role:'Father', sex:'m', test:'carrier'},
    {id:'I-4', label:'I-4', role:'Mother', sex:'f', test:'non-carrier'},
    {id:'II-1', label:'II-1', role:'Cousin', sex:'f', test:'carrier'},
    {id:'II-2', label:'II-2', role:'Cousin', sex:'f', test:'non-carrier'},
    {id:'II-3', label:'II-3', role:'Cousin', sex:'f', test:'carrier'},
    {id:'II-4', label:'II-4', role:'Cousin', sex:'m', test:'non-carrier'},
    {id:'II-5', label:'II-5', role:'Cousin', sex:'m', test:'carrier'},
    {id:'II-6', label:'II-6', role:'Sister', sex:'f', test:'non-carrier'},
    {id:'II-7', label:'II-7', role:'Sister', sex:'f', test:'carrier'},
    {id:'II-8', label:'II-8', role:'Sister', sex:'f', test:'carrier'},
    {id:'II-9', label:'II-9', role:'Proband', sex:'m', age:37, test:'carrier'},
    {id:'II-10', label:'II-10', role:'Brother', sex:'m', test:'carrier'},
    {id:'II-11', label:'II-11', role:'Sister', sex:'f', test:'non-carrier'},
    {id:'III-1', label:'III-1', role:'Cousin’s son', sex:'m', test:'non-carrier'},
    {id:'III-2', label:'III-2', role:'Son', sex:'m', test:'carrier'},
  ],
  parents:[
    ...couple('P0-1', 'P0-2', ['I-1', 'I-3']),
    ...couple('I-1', 'I-2', ['II-1', 'II-2', 'II-3', 'II-4', 'II-5']),
    ...couple('I-3', 'I-4', ['II-6', 'II-7', 'II-8', 'II-9', 'II-10', 'II-11']),
    {parent:'II-4', child:'III-1'},
    {parent:'II-9', child:'III-2'},
  ],
  partners:[['P0-1', 'P0-2'], ['I-1', 'I-2'], ['I-3', 'I-4']],
  history:[
    {person:'I-3', condition:'heart disease', onsetAge:null, note:'History of coronary heart disease; age at onset not published.'},
    {person:'II-9', condition:'heart disease', onsetAge:37, note:'Severe three-vessel coronary artery disease.'},
    ...['I-3', 'II-1', 'II-3', 'II-5', 'II-7', 'II-8', 'II-9', 'II-10', 'III-2'].map(person =>
      ({person, condition:'high cholesterol', onsetAge:null, afterTesting:true, note:'LDL-C above 4.14 mmol/L at the family screening (Table 3).'})),
  ],
  paper:{
    syndrome:'fh', gene:'LDLR', criterion:'Dutch Lipid Clinic Network criteria',
    carriers:['II-9', 'I-3', 'II-1', 'II-3', 'II-5', 'II-7', 'II-8', 'II-10', 'III-2'],
    nonCarriers:['I-4', 'II-2', 'II-4', 'II-6', 'II-11', 'III-1'], obligateCarriers:['I-1'],
    finding:'All 9 relatives with high LDL-C carried the LDLR C308Y variant and met the definite FH criteria; 7 of the 9 had no clinical signs of coronary heart disease.',
  },
};
