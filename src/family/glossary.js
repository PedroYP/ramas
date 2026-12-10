// Plain-language meanings for the acronyms and technical terms Ramas shows. The UI
// marks the first use of each term in a block and explains it on hover, focus or tap.
// `terms` lists every spelling that should match; the first one is the display name.
export const GLOSSARY = [
  {terms:['FHS-7'], short:'Family History Screen-7',
    plain:'A short check of 7 yes-or-no questions about breast, ovarian and bowel cancer in the family. One “yes” is a reason to ask about genetic counseling.'},
  {terms:['USPSTF'], short:'US Preventive Services Task Force',
    plain:'An independent US panel of doctors that reviews the evidence on screening and prevention.'},
  {terms:['ACC/AHA'], short:'American College of Cardiology and American Heart Association',
    plain:'The two main US heart-medicine societies. Their 2019 guideline is about preventing heart attacks and strokes.'},
  {terms:['ASCVD'], short:'Atherosclerotic cardiovascular disease',
    plain:'Illness caused by fatty build-up (plaque) in the arteries: heart attack, angina, stroke and narrowed leg arteries.'},
  {terms:['BRCA1/2', 'BRCA1', 'BRCA2', 'BRCA'], short:'Breast cancer genes 1 and 2',
    plain:'Two genes that normally protect against cancer. An inherited change in one of them raises the chance of breast, ovarian, prostate and pancreatic cancer.'},
  {terms:['HBOC'], short:'Hereditary breast and ovarian cancer syndrome',
    plain:'An inherited condition, usually from a BRCA1 or BRCA2 gene change, that raises the chance of breast and ovarian cancer.'},
  {terms:['FH'], short:'Familial hypercholesterolemia',
    plain:'An inherited condition that keeps “bad” (LDL) cholesterol very high from birth and can cause early heart disease.'},
  {terms:['LDL'], short:'Low-density lipoprotein',
    plain:'The “bad” cholesterol that builds up in arteries.'},
  {terms:['ADA'], short:'American Diabetes Association',
    plain:'The US society that publishes the yearly Standards of Care for diagnosing and testing diabetes.'},
  {terms:['USMSTF'], short:'US Multi-Society Task Force on Colorectal Cancer',
    plain:'A joint panel of US digestive-health societies that sets advice on colorectal (bowel) cancer screening.'},
  {terms:['NICE'], short:'National Institute for Health and Care Excellence',
    plain:'The UK body that publishes clinical guidelines for the National Health Service.'},
  {terms:['CDC'], short:'Centers for Disease Control and Prevention',
    plain:'The US national public health agency.'},
  {terms:['MONDO', 'Mondo'], short:'Mondo Disease Ontology',
    plain:'An open, international list of diseases with a stable identifier for each one, so different systems mean the same thing.'},
  {terms:['BMI', 'body-mass index'], short:'Body-mass index',
    plain:'Weight in kilograms divided by height in metres squared. 25 or more counts as overweight; for people of Asian ancestry, 23 or more.'},
  {terms:['IDF'], short:'International Diabetes Federation',
    plain:'A worldwide federation of diabetes associations. Its blue circle is the symbol for diabetes.'},
  {terms:['FAP'], short:'Familial adenomatous polyposis',
    plain:'A different inherited condition that causes hundreds of bowel polyps. Doctors rule it out before calling a family pattern Lynch syndrome.'},
  {terms:['Lynch syndrome'], short:'Lynch syndrome',
    plain:'An inherited condition that raises the chance of colorectal, womb (endometrial) and several other cancers, often at younger ages.'},
  {terms:['Amsterdam II'], short:'Amsterdam II criteria',
    plain:'The international checklist for the classic family pattern of Lynch syndrome: 3 relatives, 2 generations, 1 diagnosis before 50.'},
  {terms:['first-degree'], short:'First-degree relative',
    plain:'A parent, a brother or sister, or a child. They share about half of their genes with you.'},
  {terms:['second-degree'], short:'Second-degree relative',
    plain:'A grandparent, grandchild, aunt, uncle, niece, nephew or half-sibling. They share about a quarter of their genes with you.'},
  {terms:['index person'], short:'Index person',
    plain:'The family member who has the confirmed diagnosis and decides whether to tell relatives.'},
  {terms:['cascade testing', 'cascade'], short:'Cascade testing',
    plain:'Offering testing to the blood relatives of someone with an inherited condition, one branch of the family at a time.'},
  {terms:['Tier 1'], short:'CDC Tier 1 genomic applications',
    plain:'The three inherited conditions (HBOC, Lynch syndrome and FH) where the CDC says finding relatives clearly saves lives.'},
  {terms:['founder variant', 'founder variants'], short:'Founder variant',
    plain:'A gene change that is common in one community because it goes back to a small group of shared ancestors.'},
  {terms:['genetic counseling', 'genetic counselor'], short:'Genetic counseling',
    plain:'A conversation with a specialist in inherited conditions about what a family history means, and whether a gene test makes sense.'},
  {terms:['GeneReviews'], short:'GeneReviews',
    plain:'Expert-written reviews of inherited conditions, published by the US National Library of Medicine.'},
  {terms:['MedlinePlus'], short:'MedlinePlus',
    plain:'The US National Library of Medicine’s health information for the public.'},
];

const BY_TERM = new Map(GLOSSARY.flatMap(entry => entry.terms.map(term => [term, entry])));

export function glossaryEntry(term) {
  return BY_TERM.get(term) ?? null;
}

// Every spelling, longest first, so "BRCA1/2" wins over "BRCA".
export const GLOSSARY_TERMS = [...BY_TERM.keys()].sort((a, b) => b.length - a.length);
