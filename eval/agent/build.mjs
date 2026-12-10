// Builds eval/agent/questions.json: questions about Rosa's fictional family whose answers
// come from the app's own engine (the same code as the browser), for a fixed year.
//   node eval/agent/build.mjs           writes questions.json
//   node eval/agent/build.mjs --check   fails if questions.json differs from the engine
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import init, { RelateDb } from '@relate/relate-wasm';
import { FamilyRepository } from '../../src/family/repository.js';
import { AS_OF_YEAR } from '../../src/family/answers.js';
import { conditionLabel } from '../../src/family/catalog.js';

const target = fileURLToPath(new URL('./questions.json', import.meta.url));

// Plain names for the five checks, the vocabulary both conditions answer with.
export const CHECKS = {
  'ascvd-premature-fdr':'early heart disease',
  'crc-fdr':'colorectal cancer screening',
  'hboc-fhs7':'hereditary breast and ovarian cancer',
  'lynch-amsterdam-ii':'Lynch syndrome pattern',
  't2d-fdr':'diabetes testing',
};
const REASONS = {unknown_history:'one parent not recorded', outside_scope:'beyond the second degree',
  no_documented_path:'no biological relationship', case_unconfirmed:'diagnosis not confirmed'};

async function engine() {
  await init({module_or_path:readFileSync(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm')))});
  const db = new RelateDb();
  const repo = new FamilyRepository(db, async () => { const inbox = new RelateDb(); return {execute:inbox.execute.bind(inbox), free() {}}; }, 'memory');
  await repo.init();
  return repo;
}

// The family as a person would paste it into a chat: people, parent links, partners, history.
function familyText(state) {
  const byId = new Map(state.people.map(person => [person.id, person]));
  const sex = {f:'female', m:'male'};
  const lines = [`Fictional family. The current year is ${AS_OF_YEAR}.`, ''];
  for (const person of state.people) {
    const parents = state.edges.filter(edge => edge.child === person.id)
      .map(edge => `${byId.get(edge.parent).name} (${edge.kind} ${byId.get(edge.parent).sex === 'f' ? 'mother' : byId.get(edge.parent).sex === 'm' ? 'father' : 'parent'})`);
    const partners = (state.partners || []).flatMap(({left, right}) => left === person.id ? [right] : right === person.id ? [left] : []).map(id => byId.get(id).name);
    const history = state.observations.filter(item => item.personId === person.id && item.visible && !item.privateRequest)
      .map(item => conditionLabel(item.condition).toLowerCase() + (item.onsetAge == null ? ' (age at diagnosis unknown)' : ` at age ${item.onsetAge}`));
    if (person.id === state.profile && state.evidence?.confirmed) history.unshift(state.evidence.condition.toLowerCase() + ' (confirmed diagnosis)');
    const facts = [sex[person.sex] ?? 'sex not recorded', person.birthYear ? `born ${person.birthYear}` : 'birth year not recorded',
      person.deceased ? `died at ${person.ageAtDeath ?? 'an unknown age'}` : null,
      person.ancestry?.length ? 'ancestry: ' + person.ancestry.join(', ') : null,
      person.heightCm && person.weightKg ? `height ${person.heightCm} cm, weight ${person.weightKg} kg` : null].filter(Boolean);
    lines.push(`- ${person.name}: ${facts.join('; ')}.`
      + ` Parents recorded: ${parents.length ? parents.join(', ') : 'none'}.`
      + (partners.length ? ` Partner: ${partners.join(', ')}.` : '')
      + ` Health history: ${history.length ? history.join('; ') : 'nothing recorded'}.`);
  }
  return lines.join('\n');
}

export async function buildQuestions() {
  const repo = await engine();
  const state = repo.getState();
  const name = id => state.people.find(person => person.id === id).name;
  const signals = id => Object.fromEntries(repo.getSignals(id, {year:AS_OF_YEAR}).signals.map(item => [item.id, item]));
  const checksWith = (id, verdict) => Object.values(signals(id)).filter(item => item.verdict === verdict).map(item => CHECKS[item.id]);
  const relatives = item => [...new Set((item.evidence || []).filter(entry => !entry.self).map(entry => name(entry.relative)))];
  const rosaKin = repo.getKinship('rosa');
  const fhs7 = signals('ana')['hboc-fhs7'];
  const checkList = 'Answer with a JSON array using only these check names: ' + JSON.stringify(Object.values(CHECKS)) + '.';
  const questions = [
    {id:'ana-amsterdam-relatives', type:'names', question:'Which of Ana’s relatives count toward the Amsterdam II pattern for Lynch syndrome? Answer with a JSON array of first names.',
      expected:relatives(signals('ana')['lynch-amsterdam-ii'])},
    {id:'ana-colonoscopy-age', type:'number', question:'Under the US Multi-Society Task Force rule for a parent, brother, sister or child with colorectal cancer, from what age should Ana start colonoscopy? Answer with a JSON number.',
      expected:signals('ana')['crc-fdr'].detail.startAge},
    {id:'ana-early-heart', type:'boolean', question:'Does Ana meet the ACC/AHA 2019 criterion of early heart disease or stroke in a first-degree relative (men before 55, women before 65)? Answer with JSON true or false.',
      expected:signals('ana')['ascvd-premature-fdr'].verdict === 'signal'},
    {id:'ana-fhs7-yes', type:'number', question:'How many of the 7 questions of the FHS-7 family history check are answered yes for Ana, using only her recorded relatives? Answer with a JSON number.',
      expected:fhs7.answers.filter(answer => answer.positive).length},
    {id:'rosa-notice-relatives', type:'names', question:'Rosa has a confirmed diagnosis of familial hypercholesterolemia. Which relatives may receive her notice, counting only named biological relatives of the first or second degree whose relationship can be classified? Answer with a JSON array of first names.',
      expected:state.candidates.map(item => item.name)},
    {id:'rosa-notice-luis', type:'boolean', question:'Is Luis among the relatives who may receive Rosa’s notice about her inherited condition? Answer with JSON true or false.',
      expected:state.candidates.some(item => item.id === 'luis')},
    {id:'rosa-irene-reason', type:'enum', question:'Why can Irene not be classified as a relative for Rosa’s notice? Answer with one JSON string from ' + JSON.stringify(Object.values(REASONS)) + '.',
      expected:REASONS[rosaKin.excluded.find(item => item.id === 'irene').code]},
    {id:'rosa-no-biological', type:'names', question:'Which people in the family have no documented biological relationship to Rosa? Answer with a JSON array of first names.',
      expected:rosaKin.excluded.filter(item => item.code === 'no_documented_path').map(item => item.name)},
    {id:'rosa-early-heart', type:'boolean', question:'Does Rosa meet the ACC/AHA 2019 criterion of early heart disease or stroke in a first-degree relative (men before 55, women before 65)? Answer with JSON true or false.',
      expected:signals('rosa')['ascvd-premature-fdr'].verdict === 'signal'},
    {id:'rosa-colorectal-relatives', type:'names', question:'Which of Rosa’s relatives make her colorectal cancer screening check apply? Answer with a JSON array of first names.',
      expected:relatives(signals('rosa')['crc-fdr'])},
    {id:'luis-signals', type:'checks', question:'Which family history checks are met for Luis, so that he should discuss them with a clinician? ' + checkList,
      expected:checksWith('luis', 'signal')},
    {id:'mia-signals', type:'checks', question:'Which family history checks are met for Mía, so that she should discuss them with a clinician? ' + checkList,
      expected:checksWith('mia', 'signal')},
    {id:'mia-incomplete', type:'checks', question:'Which family history checks for Mía cannot be decided because a detail is missing? ' + checkList,
      expected:checksWith('mia', 'incomplete')},
    {id:'mia-hboc-relatives', type:'names', question:'Which of Mía’s relatives count toward her hereditary breast and ovarian cancer check? Answer with a JSON array of first names.',
      expected:relatives(signals('mia')['hboc-fhs7'])},
    {id:'sofia-signals', type:'checks', question:'Which family history checks are met for Sofía? ' + checkList,
      expected:checksWith('sofia', 'signal')},
    {id:'ramon-own-factor', type:'boolean', question:'Does Ramón’s own heart disease count as a risk factor in his diabetes testing check (ADA 2026)? Answer with JSON true or false.',
      expected:(signals('ramon')['t2d-fdr'].ownFactors || []).some(item => item.condition === 'heart-disease')},
  ];
  return {asOfYear:AS_OF_YEAR, engine:'Ramas engine on Relate WASM 1.6.0', checks:Object.values(CHECKS), familyText:familyText(state), questions};
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = JSON.stringify(await buildQuestions(), null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== text) { console.error('questions.json differs from what the engine computes. Run node eval/agent/build.mjs.'); process.exit(1); }
    console.log('Agent questions match the engine.');
  } else {
    writeFileSync(target, text);
    console.log('Wrote', target);
  }
}
