// Transcribed from Fig. 1 and the case presentation of Momma T et al., BMC Med Genet
// 2019;20:67 ("family N", followed for more than 45 years), CC BY 4.0. Pedigree labels only.
// Onset ages come from the text; Fig. 1 shows ages at death. Unnumbered relatives in Fig. 1
// are labelled by their place in the pedigree.
const couple = (a, b, children) => children.flatMap(child => [{parent:a, child}, {parent:b, child}]);
const kids = (prefix, role, sexes) => sexes.map((sex, i) => ({id:`${prefix}-${i + 1}`, label:`${prefix.replace('of-', 'Child of ')} #${i + 1}`, role, sex}));
const ofII2 = kids('of-II-2', 'Niece or nephew', ['m', 'm', 'f', null, 'm']);
const ofII3 = kids('of-II-3', 'Niece or nephew', ['f', 'm', 'f', 'f', 'm']);
const ofII4 = kids('of-II-4', 'Niece or nephew', ['unspecified', 'unspecified', 'unspecified', 'unspecified']);
const ofII7 = kids('of-II-7', 'Niece or nephew', ['f', 'f', 'm']);
const ofII8 = kids('of-II-8', 'Niece or nephew', ['m', 'm', 'm', 'f']);
const ofIII16 = kids('of-III-16', 'Grandchild', ['m', 'f']);
ofII2[3] = {id:'III-4', label:'III-4', role:'Niece', sex:'f'};
export default {
  format:'ramas-pedigree/1', id:'momma-2019', country:'Japan', asOfYear:2019,
  title:'Family N: Lynch syndrome followed for 45 years (MLH1)',
  summary:'A woman had four cancers from age 47 to 81; her father, three sisters, a brother, a son and a daughter had colorectal or endometrial cancer. The MLH1 deletion was found after 45 years of follow-up, in her, her daughter and two grandsons with no cancer.',
  source:{
    citation:'Momma T, Gonda K, Akama Y, et al. BMC Med Genet. 2019;20:67.',
    title:'MLH1 germline mutation associated with Lynch syndrome in a family followed for more than 45 years',
    journal:'BMC Medical Genetics', year:2019, doi:'10.1186/s12881-019-0792-0', pmcid:'PMC6498505',
    url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC6498505/', license:'CC BY 4.0',
  },
  proband:'II-6',
  people:[
    {id:'I-1', label:'I-1', role:'Father', sex:'m', deceased:true, ageAtDeath:64},
    {id:'I-2', label:'I-2', role:'Mother', sex:'f', deceased:true},
    {id:'II-1', label:'II-1', role:'Brother-in-law', sex:'m'},
    {id:'II-2', label:'II-2', role:'Sister', sex:'f', deceased:true, ageAtDeath:37},
    {id:'II-3', label:'II-3', role:'Sister', sex:'f', deceased:true, ageAtDeath:49},
    {id:'II-4', label:'II-4', role:'Brother', sex:'m', deceased:true, note:'Cancer of unknown primary site and age.'},
    {id:'II-5', label:'II-5', role:'Sister-in-law', sex:'f'},
    {id:'II-6', label:'II-6', role:'Proband', sex:'f', age:81, test:'carrier'},
    {id:'II-6p', label:'Partner of II-6', role:'Partner', sex:'m', note:'Not drawn. Added so that her children count as full siblings.'},
    {id:'II-7', label:'II-7', role:'Brother', sex:'m', deceased:true, ageAtDeath:47},
    {id:'II-8', label:'II-8', role:'Sister', sex:'f', deceased:true, ageAtDeath:35},
    ...ofII2, ...ofII3, ...ofII4, ...ofII7, ...ofII8,
    {id:'III-14', label:'III-14', role:'Son', sex:'m', test:'obligate', note:'Not tested; his son IV-1 carries the deletion.'},
    {id:'III-15', label:'III-15', role:'Daughter', sex:'f', test:'carrier'},
    {id:'III-16', label:'III-16', role:'Daughter', sex:'f', test:'non-carrier', note:'Tested; only IV-1 and IV-3 were reported as carriers besides II-6 and III-15.'},
    {id:'IV-1', label:'IV-1', role:'Grandson', sex:'m', test:'carrier', note:'Called "VI-1" in the figure legend.'},
    {id:'IV-2', label:'IV-2', role:'Grandson', sex:'m'},
    {id:'IV-3', label:'IV-3', role:'Grandson', sex:'m', test:'carrier'},
    {id:'IV-4', label:'IV-4', role:'Granddaughter', sex:'f', test:'non-carrier', note:'Tested; not reported as a carrier.'},
    ...ofIII16,
  ].map(person => ({...person, sex:person.sex ?? 'unspecified'})),
  parents:[
    ...couple('I-1', 'I-2', ['II-2', 'II-3', 'II-4', 'II-6', 'II-7', 'II-8']),
    ...couple('II-1', 'II-2', ofII2.map(item => item.id)),
    ...ofII3.map(item => ({parent:'II-3', child:item.id})),
    ...couple('II-4', 'II-5', ofII4.map(item => item.id)),
    ...ofII7.map(item => ({parent:'II-7', child:item.id})),
    ...ofII8.map(item => ({parent:'II-8', child:item.id})),
    ...couple('II-6', 'II-6p', ['III-14', 'III-15', 'III-16']),
    {parent:'III-14', child:'IV-1'}, {parent:'III-14', child:'IV-2'},
    {parent:'III-15', child:'IV-3'}, {parent:'III-15', child:'IV-4'},
    ...ofIII16.map(item => ({parent:'III-16', child:item.id})),
  ],
  partners:[['I-1', 'I-2'], ['II-1', 'II-2'], ['II-4', 'II-5'], ['II-6', 'II-6p']],
  history:[
    {person:'I-1', condition:'colorectal cancer', onsetAge:60, note:'Transverse colon.'},
    {person:'II-2', condition:'colorectal cancer', onsetAge:33},
    {person:'II-3', condition:'colorectal cancer', onsetAge:47},
    {person:'II-6', condition:'colorectal cancer', onsetAge:47, note:'Rectal cancer; later sigmoid cancer at 54 and rectal cancer at 81.'},
    {person:'II-6', condition:'endometrial cancer', onsetAge:59},
    {person:'II-7', condition:'colorectal cancer', onsetAge:35, note:'Caecal cancer.'},
    {person:'II-8', condition:'colorectal cancer', onsetAge:34},
    {person:'III-4', condition:'breast cancer', onsetAge:33},
    {person:'III-14', condition:'colorectal cancer', onsetAge:46},
    {person:'III-15', condition:'endometrial cancer', onsetAge:50},
  ],
  paper:{
    syndrome:'lynch', gene:'MLH1', criterion:'Amsterdam criteria, revised Amsterdam II criteria and Bethesda guidelines',
    carriers:['II-6', 'III-15', 'IV-1', 'IV-3'], nonCarriers:['III-16', 'IV-4'], obligateCarriers:['III-14'],
    finding:'The family fulfilled the Amsterdam and Amsterdam II criteria. MLPA found a deletion of MLH1 exons 4–19 in the proband and her daughter; her son’s son and her daughter’s son, both without cancer, were carriers.',
  },
};
