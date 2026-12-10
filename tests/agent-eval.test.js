import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {anthropicAdapter, openaiAdapter, parseAnswer, runQuestion, score, trimToolText} from '../eval/agent/lib.mjs';
import {buildQuestions} from '../eval/agent/build.mjs';

const tools = [{name:'read_cypher', description:'Run a read query', inputSchema:{type:'object', properties:{statement:{type:'string'}}, required:['statement']}}];
const mcp = {
  calls:[],
  async listTools() { return tools; },
  async call(name, args) {
    this.calls.push({name, args});
    return {isError:false, text:JSON.stringify({columns:['relative'], rows:[{relative:'Elena'}, {relative:'Irene'}, {relative:'Tomás'}], plan:{big:'x'.repeat(50)}})};
  },
};
const question = {id:'ana-amsterdam-relatives', type:'names', question:'Which relatives?', expected:['Elena', 'Irene', 'Tomás']};

test('answers are parsed from the last ANSWER line and scored without regard to case or accents', () => {
  assert.deepEqual(parseAnswer('Thinking…\nANSWER: ["elena","IRENE","Tomas"]'), {ok:true, value:['elena', 'IRENE', 'Tomas']});
  assert.equal(score(question, parseAnswer('ANSWER: ["elena","IRENE","Tomas"]')).correct, true);
  assert.equal(score(question, parseAnswer('ANSWER: ["Elena","Tomás"]')).correct, false);
  assert.equal(score({type:'number', expected:37}, parseAnswer('ANSWER: 37')).correct, true);
  assert.equal(score({type:'boolean', expected:false}, parseAnswer('ANSWER: false')).correct, true);
  assert.equal(score({type:'enum', expected:'one parent not recorded'}, parseAnswer('ANSWER: "One parent not recorded"')).correct, true);
  assert.equal(score(question, parseAnswer('no final line')).correct, false);
  assert.deepEqual(JSON.parse(trimToolText(JSON.stringify({columns:['a'], rows:[{a:1}], plan:{}}))), {columns:['a'], rows:[{a:1}]});
});

test('the MCP condition calls the tools, returns their rows to the model and scores the final answer', async () => {
  let turn = 0;
  const adapter = {
    start: input => ({input, results:[]}),
    async step() {
      turn++;
      if (turn === 1) return {text:'', toolCalls:[{id:'c1', name:'read_cypher', args:{statement:'MATCH (n) RETURN n LIMIT 1'}}], usage:{input:10, output:5}, stop:'tool_use'};
      return {text:'They are Elena, Irene and Tomás.\nANSWER: ["Elena","Irene","Tomás"]', toolCalls:[], usage:{input:20, output:8}, stop:'end_turn'};
    },
    addResults(state, results) { state.results.push(...results); },
  };
  const out = await runQuestion({adapter, question, condition:'mcp', familyText:'', agentGuide:'guide', mcp});
  assert.equal(out.turns, 2);
  assert.equal(mcp.calls[0].name, 'read_cypher');
  assert.ok(!out.trace[0].result.includes('plan'), 'the plan is trimmed from tool results');
  assert.deepEqual(out.usage, {input:30, output:13});
  assert.equal(score(question, out.answer).correct, true);
});

test('both adapters send the documented request shapes and keep the key out of the body', async t => {
  const seen = [];
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (url, init) => {
    seen.push({url, headers:init.headers, body:JSON.parse(init.body)});
    const anthropic = url.endsWith('/messages');
    const payload = anthropic
      ? {content:[{type:'thinking', thinking:'', signature:'s'}, {type:'tool_use', id:'tu1', name:'read_cypher', input:{statement:'RETURN 1'}}], stop_reason:'tool_use', usage:{input_tokens:3, output_tokens:2}}
      : {choices:[{finish_reason:'tool_calls', message:{content:null, reasoning_content:'hidden', tool_calls:[{id:'tc1', type:'function', function:{name:'read_cypher', arguments:'{"statement":"RETURN 1"}'}}]}}], usage:{prompt_tokens:3, completion_tokens:2}};
    return {ok:true, status:200, text:async () => JSON.stringify(payload)};
  };
  const openai = openaiAdapter({baseUrl:'https://api.deepseek.com', apiKey:'secret', model:'deepseek-chat', temperature:0});
  const s1 = openai.start({system:'sys', user:'q', tools});
  const r1 = await openai.step(s1);
  openai.addResults(s1, [{id:'tc1', content:'{"rows":[]}'}]);
  assert.equal(seen[0].url, 'https://api.deepseek.com/chat/completions');
  assert.equal(seen[0].headers.authorization, 'Bearer secret');
  assert.equal(seen[0].body.tools[0].function.name, 'read_cypher');
  assert.deepEqual(r1.toolCalls[0].args, {statement:'RETURN 1'});
  assert.ok(!('reasoning_content' in s1.messages[2]), 'reasoning text is not replayed');
  assert.deepEqual(s1.messages[3], {role:'tool', tool_call_id:'tc1', content:'{"rows":[]}'});

  const claude = anthropicAdapter({baseUrl:'https://api.anthropic.com/v1', apiKey:'secret', model:'claude-opus-5-5'});
  const s2 = claude.start({system:'sys', user:'q', tools});
  const r2 = await claude.step(s2);
  claude.addResults(s2, [{id:'tu1', content:'{"rows":[]}', isError:false}]);
  assert.equal(seen[1].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(seen[1].headers['x-api-key'], 'secret');
  assert.equal(seen[1].headers['anthropic-version'], '2026-10-21');
  assert.equal(seen[1].body.system, 'sys');
  assert.ok(!('temperature' in seen[1].body));
  assert.deepEqual(seen[1].body.tools[0].input_schema, tools[0].inputSchema);
  assert.equal(r2.toolCalls[0].id, 'tu1');
  assert.equal(s2.messages[1].content[0].type, 'thinking', 'the assistant turn, thinking included, goes back unchanged');
  assert.deepEqual(s2.messages[2], {role:'user', content:[{type:'tool_result', tool_use_id:'tu1', content:'{"rows":[]}'}]});
  for (const request of seen) assert.ok(!JSON.stringify(request.body).includes('secret'));
});

test('the agent questions and their expected answers match the engine', async () => {
  const fresh = await buildQuestions();
  const saved = JSON.parse(readFileSync(new URL('../eval/agent/questions.json', import.meta.url), 'utf8'));
  assert.deepEqual(saved, fresh);
  assert.equal(saved.questions.length, 16);
});
