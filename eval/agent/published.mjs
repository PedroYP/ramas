// Agents on real families. Each of the seven published families is given as plain text,
// as the clinicians first saw it: no genetic test results, no diagnosis made after the
// test. Two conditions answer the same two questions per family:
//   alone: the model reads the text and the rule's published criterion, and answers itself.
//   mcp:   the model may call ramas-engine (scripts/ramas-mcp.mjs) over MCP: it turns the
//          text into a ramas-pedigree/1 and asks Ramas.
// Expected answers come from Ramas on the curated pedigree. Scoring is exact.
//   node --env-file=.env eval/agent/published.mjs --provider deepseek
//   node eval/agent/published.mjs --check [--report]
import {mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import init, {RelateDb} from '@relate/relate-wasm';
import {RULES, conditionLabel} from '../../src/family/catalog.js';
import {PUBLISHED_FAMILIES} from '../../src/family/published/index.js';
import {canonical, evaluatePedigree} from '../../src/family/pedigree-eval.js';
import {PROVIDERS, makeAdapter, parseAnswer, score, trimToolText} from './lib.mjs';
import {openMcp} from '../../scripts/mcp-client.mjs';

const root = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const here = join(root, 'eval/agent');
const runsDir = join(here, 'runs-published');
const {values:args} = parseArgs({options:{
  provider:{type:'string', default:'deepseek'}, model:{type:'string'}, 'base-url':{type:'string'},
  conditions:{type:'string', default:'alone,mcp'}, only:{type:'string'}, 'max-turns':{type:'string', default:'8'},
  check:{type:'boolean'}, report:{type:'boolean'}, show:{type:'boolean'},
}});

const MAIN = {lynch:'lynch-amsterdam-ii', hboc:'hboc-fhs7', fh:'ascvd-premature-fdr'};
const SEX = {f:'woman', m:'man', unspecified:'sex not recorded'};
const FINAL = 'End your reply with one last line of the form ANSWER: {"check": "<signal|incomplete|no_signal>", "notice": ["<label>", ...]}.';

// The family as a clinician would note it, by pedigree label.
export function familyText(input) {
  const p = canonical(input);
  const label = id => p.people.find(person => person.id === id)?.label ?? id;
  const lines = p.people.map(person => {
    const parents = p.parents.filter(link => link.child === person.id).map(link => label(link.parent) + (link.kind === 'adoptive' ? ' (adoptive)' : ''));
    const partners = p.partners.filter(pair => pair.includes(person.id)).map(pair => label(pair.find(id => id !== person.id)));
    const history = [...p.history.filter(item => item.person === person.id && !item.afterTesting).map(item => ({name:conditionLabel(item.condition), onsetAge:item.onsetAge})),
      ...p.unrecorded.filter(item => item.person === person.id && !item.afterTesting).map(item => ({name:item.condition, onsetAge:item.onsetAge}))]
      .map(item => item.name.toLowerCase() + (item.onsetAge === null ? ' (age at diagnosis unknown)' : ` at ${item.onsetAge}`));
    const life = person.deceased ? `died${person.ageAtDeath === null ? '' : ' at ' + person.ageAtDeath}` : person.age === null ? 'age not recorded' : `${person.age}`;
    return `- ${person.label}${person.id === 'index' ? ' (proband)' : ''}: ${SEX[person.sex]}, ${life}. Parents: ${parents.join(' and ') || 'not recorded'}.`
      + `${partners.length ? ' Partner: ' + partners.join(', ') + '.' : ''} History: ${history.join('; ') || 'none recorded'}.`;
  });
  return `A family from a published case report (${p.country}, ${p.asOfYear}). People are named by their pedigree label; the proband is ${p.probandLabel}. Parents not listed were not recorded.\n${lines.join('\n')}`;
}

function rule(id) {
  const item = RULES.find(entry => entry.id === id);
  return `${item.label}. Criterion: ${item.technical ?? item.label}`;
}

export function questionFor(family, expected) {
  const p = canonical(family);
  return {
    id:p.id, syndrome:p.paper.syndrome, main:MAIN[p.paper.syndrome],
    prompt:`${familyText(family)}

Question 1. Before any genetic testing, apply this published family-history check to the proband: ${rule(MAIN[p.paper.syndrome])}
Answer "signal" if it is met, "incomplete" if a missing detail (such as an unknown age) could change the answer, or "no_signal" otherwise.

Question 2. The proband's ${conditionLabel(p.paper.syndrome)} has now been confirmed by a genetic test. List, by pedigree label, every relative who may receive an educational notice: blood relatives of the first degree (parents, children, full siblings) and second degree (grandparents, grandchildren, aunts and uncles, nieces and nephews, half siblings), living or not. A brother or sister counts only when both of their parents are recorded. Leave out the proband, partners and in-laws, and anyone further away, such as cousins.`,
    expected:{check:expected.proband.checks.find(item => item.rule === MAIN[p.paper.syndrome]).verdict,
      notice:expected.noticeList.map(item => item.label)},
  };
}

function grade(question, answer) {
  const value = answer?.ok && answer.value && typeof answer.value === 'object' ? answer.value : {};
  const check = score({type:'enum', expected:question.expected.check}, {ok:answer?.ok && 'check' in value, value:value.check});
  const notice = score({type:'names', expected:question.expected.notice}, {ok:answer?.ok && 'notice' in value, value:value.notice});
  return {check:check.correct, notice:notice.correct, precision:notice.precision ?? 0, recall:notice.recall ?? 0};
}

async function questions() {
  await init({module_or_path:readFileSync(new URL(import.meta.resolve('@relate/relate-wasm/relate_bg.wasm')))});
  const createDb = () => new RelateDb();
  const list = [];
  for (const family of PUBLISHED_FAMILIES) list.push(questionFor(family, await evaluatePedigree(family, {createDb})));
  return list;
}

function table(runs) {
  const rows = [];
  for (const run of runs) {
    for (const condition of run.conditions) {
      const results = run.results.filter(item => item.condition === condition);
      const n = results.length;
      const avg = key => n ? (results.reduce((sum, item) => sum + item.grade[key], 0) / n).toFixed(2) : '–';
      rows.push(`| ${run.provider} · ${run.model} | ${condition === 'mcp' ? 'LLM + ramas-engine (MCP)' : 'LLM alone'} | ${results.filter(item => item.grade.check).length}/${n} | ${results.filter(item => item.grade.notice).length}/${n} | ${avg('precision')} | ${avg('recall')} |`);
    }
  }
  return `| Model | Condition | Pattern check correct | Notice list exactly right | Notice precision | Notice recall |\n| --- | --- | ---: | ---: | ---: | ---: |\n${rows.join('\n')}`;
}

function savedRuns() {
  try { return readdirSync(runsDir).filter(name => name.endsWith('.json')).sort().map(name => ({name, ...JSON.parse(readFileSync(join(runsDir, name), 'utf8'))})); }
  catch { return []; }
}

if (args.show) {
  for (const question of (await questions()).filter(item => !args.only || args.only.split(',').includes(item.id))) {
    console.log(question.prompt + '\n\nExpected: ' + JSON.stringify(question.expected) + '\n');
  }
  process.exit(0);
}

if (args.check || args.report) {
  const byId = new Map((await questions()).map(item => [item.id, item]));
  const runs = savedRuns();
  let mismatches = 0;
  for (const run of runs) for (const result of run.results) {
    const question = byId.get(result.id);
    const again = question ? grade(question, result.answer) : null;
    if (!again || again.check !== result.grade.check || again.notice !== result.grade.notice) {
      mismatches++; console.error(`${run.name}: ${result.id} (${result.condition}) no longer scores the same`);
    }
  }
  if (runs.length) console.log(table(runs));
  else console.log('No saved runs on published families yet.');
  if (args.report) writeFileSync(join(here, 'RESULTS-published.md'), `# Agents on published families\n\nGenerated by \`node eval/agent/published.mjs --report\` from \`eval/agent/runs-published/\`. Seven real families from open-access case reports, as text without genetic test results. Question 1 applies the syndrome's published family-history check to the proband; question 2 asks for the notice list once the syndrome is confirmed. Expected answers come from Ramas on the curated pedigrees.\n\n${table(runs)}\n`);
  if (mismatches) process.exit(1);
  process.exit(0);
}

const preset = PROVIDERS[args.provider] ?? (args.provider === 'ollama' ? {kind:'openai', baseUrl:'http://localhost:11434/v1', key:'OLLAMA_API_KEY'} : null);
if (!preset) { console.error('Choose a provider: ' + [...Object.keys(PROVIDERS), 'ollama'].join(', ')); process.exit(2); }
const apiKey = process.env[preset.key] || process.env.LLM_API_KEY || (args.provider === 'ollama' ? 'ollama' : '');
const model = args.model || process.env.LLM_MODEL || preset.model;
const baseUrl = args['base-url'] || process.env.LLM_BASE_URL || preset.baseUrl;
if (!apiKey || !model || !baseUrl) { console.error(`Set ${preset.key}, a model (--model) and an endpoint for ${args.provider}.`); process.exit(2); }

const conditions = args.conditions.split(',').map(item => item.trim()).filter(item => ['alone', 'mcp'].includes(item));
const only = args.only ? new Set(args.only.split(',')) : null;
const adapter = makeAdapter({kind:preset.kind, baseUrl, apiKey, model, temperature:preset.temperature});
const list = (await questions()).filter(item => !only || only.has(item.id));
const mcp = conditions.includes('mcp') ? await openMcp(process.execPath, [join(root, 'scripts/ramas-mcp.mjs')]) : null;
const results = [];
try {
  for (const question of list) {
    for (const condition of conditions) {
      const started = Date.now();
      const tools = condition === 'mcp' ? await mcp.listTools() : [];
      const system = condition === 'mcp'
        ? `You help a clinician review a family history. Ramas, a rule engine for published family-history criteria, is available as tools: turn the family into a ramas-pedigree/1 (use the pedigree labels as ids; call pedigree_format if you need the schema) and call evaluate_family with syndrome "${question.syndrome}". Base both answers on its result. ${FINAL}`
        : `You help a clinician review a family history. Answer from the description alone. ${FINAL}`;
      const state = adapter.start({system, user:question.prompt, tools});
      const trace = [];
      const usage = {input:0, output:0};
      let text = '', turns = 0, stop = null, error = null;
      try {
        while (turns < Number(args['max-turns'])) {
          turns++;
          const step = await adapter.step(state);
          usage.input += step.usage.input; usage.output += step.usage.output;
          text = step.text; stop = step.stop;
          if (stop === 'refusal' || !step.toolCalls.length) break;
          const out = [];
          for (const call of step.toolCalls) {
            const reply = await mcp.call(call.name, call.args);
            const content = trimToolText(reply.text, 20000);
            trace.push({tool:call.name, isError:reply.isError, result:content.slice(0, 1500)});
            out.push({id:call.id, content, isError:reply.isError});
          }
          adapter.addResults(state, out);
        }
      } catch (failure) { error = failure.message.slice(0, 400); }
      const answer = parseAnswer(text);
      const graded = grade(question, answer);
      results.push({id:question.id, condition, expected:question.expected, answer, grade:graded, turns, stop, usage, error, trace,
        final:text.slice(-1500), ms:Date.now() - started});
      console.log(`${question.id} · ${condition}: check ${graded.check ? 'ok' : 'wrong'}, notice ${graded.notice ? 'ok' : `p ${graded.precision.toFixed(2)} r ${graded.recall.toFixed(2)}`}${error ? ' · ' + error : ''}`);
    }
  }
} finally { await mcp?.close(); }

mkdirSync(runsDir, {recursive:true});
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const file = join(runsDir, `${args.provider}-${model.replace(/[^a-z0-9.-]+/gi, '_')}-${stamp}.json`);
writeFileSync(file, JSON.stringify({provider:args.provider, model, baseUrl, date:new Date().toISOString(), conditions, results}, null, 2) + '\n');
console.log(table([{provider:args.provider, model, conditions, results}]));
console.log('Saved ' + file.replace(root, ''));
