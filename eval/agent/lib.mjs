// Provider-agnostic pieces of the agent evaluation: two HTTP adapters (any
// OpenAI-compatible endpoint, and Anthropic's Messages API), the tool loop over Relate's
// MCP server, answer parsing and deterministic scoring. No SDKs, no keys in output.

export const PROVIDERS = {
  deepseek:{kind:'openai', baseUrl:'https://api.deepseek.com', key:'DEEPSEEK_API_KEY', model:'deepseek-chat', temperature:0},
  openai:{kind:'openai', baseUrl:'https://api.openai.com/v1', key:'OPENAI_API_KEY'},
  openrouter:{kind:'openai', baseUrl:'https://openrouter.ai/api/v1', key:'OPENROUTER_API_KEY'},
  anthropic:{kind:'anthropic', baseUrl:'https://api.anthropic.com/v1', key:'ANTHROPIC_API_KEY', model:'claude-opus-5-5'},
  custom:{kind:'openai', key:'LLM_API_KEY'},
};

const FINAL = 'When you are done, end your reply with one last line of the form ANSWER: <json>, where <json> is exactly the JSON value the question asks for.';

export {anthropicAdapter, makeAdapter, openaiAdapter} from '../../src/family/llm.js';

// read_cypher returns a verbose envelope (plan, timings); the model gets columns, rows
// and any error, which is all an answer needs.
export function trimToolText(text, limit = 12000) {
  let out = text;
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && ('rows' in parsed || 'error' in parsed)) {
      out = JSON.stringify({columns:parsed.columns, rows:parsed.rows, ...(parsed.error ? {error:parsed.error} : {})});
    }
  } catch { /* plain text, for example an error message */ }
  return out.length > limit ? out.slice(0, limit) + ' …(truncated)' : out;
}

// One question under one condition. mcp: {listTools, call} or null for "LLM alone".
export async function runQuestion({adapter, question, condition, familyText, agentGuide, mcp, maxTurns = 10}) {
  const tools = condition === 'mcp' ? await mcp.listTools() : [];
  const system = condition === 'mcp'
    ? `You answer questions about a fictional family stored in a Relate graph, using only the tools. ${FINAL}\n\n${agentGuide}`
    : `You answer questions about a fictional family from the description the user gives. ${FINAL}`;
  const user = condition === 'mcp' ? question.question : `${familyText}\n\nQuestion: ${question.question}`;
  const state = adapter.start({system, user, tools});
  const trace = [];
  const usage = {input:0, output:0};
  let text = '', turns = 0, stop = null;
  while (turns < maxTurns) {
    turns++;
    const step = await adapter.step(state);
    usage.input += step.usage.input; usage.output += step.usage.output;
    text = step.text; stop = step.stop;
    if (stop === 'refusal' || !step.toolCalls.length) break;
    const results = [];
    for (const call of step.toolCalls) {
      const out = await mcp.call(call.name, call.args);
      const content = trimToolText(out.text);
      trace.push({tool:call.name, args:call.args, isError:out.isError, result:content.slice(0, 2000)});
      results.push({id:call.id, content, isError:out.isError});
    }
    adapter.addResults(state, results);
  }
  return {text, stop, turns, usage, trace, answer:parseAnswer(text)};
}

export function parseAnswer(text) {
  const lines = String(text ?? '').trim().split('\n').reverse();
  const line = lines.find(item => /ANSWER:/i.test(item));
  if (!line) return {ok:false, value:null};
  const raw = line.replace(/^.*?ANSWER:\s*/i, '').trim().replace(/^`+|`+$/g, '');
  try { return {ok:true, value:JSON.parse(raw)}; } catch { return {ok:true, value:raw}; }
}

const fold = value => String(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

// Exact, deterministic comparison. Names and check names ignore case and accents.
export function score(question, answer) {
  if (!answer?.ok) return {correct:false, reason:'no answer line'};
  const {type, expected} = question;
  const value = answer.value;
  if (type === 'number') return {correct:Number(value) === expected};
  if (type === 'boolean') return {correct:value === expected || fold(value) === String(expected)};
  if (type === 'enum') return {correct:fold(value) === fold(expected)};
  if (!Array.isArray(value)) return {correct:false, reason:'expected a list'};
  const got = new Set(value.map(fold)), want = new Set(expected.map(fold));
  const hits = [...want].filter(item => got.has(item)).length;
  return {correct:got.size === want.size && hits === want.size, precision:got.size ? hits / got.size : (want.size ? 0 : 1),
    recall:want.size ? hits / want.size : 1};
}
