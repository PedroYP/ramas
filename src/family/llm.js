// Provider-agnostic chat adapters over plain fetch: any OpenAI-compatible Chat Completions
// endpoint (DeepSeek, OpenAI, OpenRouter, Ollama…) and Anthropic's Messages API. Shared by
// the in-app intake assistant and eval/agent. No SDK, no key kept anywhere.
// Rate limits and busy providers answer 429, 402 (budget in flight) or 5xx: wait and retry
// a few times, honouring Retry-After, before giving up.
async function post(url, headers, body, attempt = 0) {
  const response = await fetch(url, {method:'POST', headers:{'content-type':'application/json', ...headers}, body:JSON.stringify(body)});
  const text = await response.text();
  if (!response.ok) {
    if ([402, 429, 500, 502, 503, 529].includes(response.status) && attempt < 5) {
      const wait = Math.min(60000, (Number(response.headers.get('retry-after')) || 0) * 1000 || 5000 * 2 ** attempt);
      await new Promise(resolve => setTimeout(resolve, wait));
      return post(url, headers, body, attempt + 1);
    }
    throw new Error(`HTTP ${response.status}: ${text.slice(0, 400)}`);
  }
  return JSON.parse(text);
}

// Chat Completions, as served by DeepSeek, OpenAI, OpenRouter, Ollama and others.
export function openaiAdapter({baseUrl, apiKey, model, temperature}) {
  return {
    start({system, user, tools}) {
      return {tools, messages:[{role:'system', content:system}, {role:'user', content:user}]};
    },
    async step(state) {
      const body = {model, messages:state.messages};
      if (temperature !== undefined) body.temperature = temperature;
      if (state.tools.length) body.tools = state.tools.map(tool => ({type:'function', function:{name:tool.name, description:tool.description, parameters:tool.inputSchema}}));
      const data = await post(baseUrl.replace(/\/$/, '') + '/chat/completions', {authorization:'Bearer ' + apiKey}, body);
      const message = data.choices?.[0]?.message ?? {};
      // Reasoning text is not sent back: some providers reject it in later turns.
      state.messages.push({role:'assistant', content:message.content ?? '', ...(message.tool_calls?.length ? {tool_calls:message.tool_calls} : {})});
      return {text:message.content ?? '', stop:data.choices?.[0]?.finish_reason ?? null,
        toolCalls:(message.tool_calls || []).map(call => ({id:call.id, name:call.function.name, args:safeJson(call.function.arguments)})),
        usage:{input:data.usage?.prompt_tokens ?? 0, output:data.usage?.completion_tokens ?? 0}};
    },
    addResults(state, results) {
      for (const result of results) state.messages.push({role:'tool', tool_call_id:result.id, content:result.content});
    },
  };
}

// Anthropic Messages API over HTTP. Thinking blocks go back unchanged with the rest of
// the assistant turn; every tool result of a turn returns in one user message.
export function anthropicAdapter({baseUrl, apiKey, model}) {
  return {
    start({system, user, tools}) {
      return {system, tools, messages:[{role:'user', content:user}]};
    },
    async step(state) {
      const body = {model, max_tokens:16000, system:state.system, messages:state.messages};
      if (state.tools.length) body.tools = state.tools.map(tool => ({name:tool.name, description:tool.description, input_schema:tool.inputSchema}));
      const data = await post(baseUrl.replace(/\/$/, '') + '/messages', {'x-api-key':apiKey, 'anthropic-version':'2026-10-21', 'anthropic-dangerous-direct-browser-access':'true'}, body);
      state.messages.push({role:'assistant', content:data.content});
      const blocks = data.content || [];
      return {text:blocks.filter(block => block.type === 'text').map(block => block.text).join('\n'), stop:data.stop_reason,
        toolCalls:blocks.filter(block => block.type === 'tool_use').map(block => ({id:block.id, name:block.name, args:block.input})),
        usage:{input:data.usage?.input_tokens ?? 0, output:data.usage?.output_tokens ?? 0}};
    },
    addResults(state, results) {
      state.messages.push({role:'user', content:results.map(result => ({type:'tool_result', tool_use_id:result.id, content:result.content, ...(result.isError ? {is_error:true} : {})}))});
    },
  };
}

export function makeAdapter(config) {
  return config.kind === 'anthropic' ? anthropicAdapter(config) : openaiAdapter(config);
}

function safeJson(text) {
  try { return JSON.parse(text || '{}'); } catch { return {}; }
}
