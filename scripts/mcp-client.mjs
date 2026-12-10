// A minimal MCP client over stdio (newline-delimited JSON-RPC), with no SDK: enough to
// list a server's tools and call them. Used by `npm run judge` and the agent evaluation.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export async function openMcp(command, args, {env = process.env, timeoutMs = 30000} = {}) {
  const child = spawn(command, args, {stdio:['pipe', 'pipe', 'pipe'], env:{...env, DO_NOT_TRACK:'1'}});
  const pending = new Map();
  let nextId = 1, stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const exited = new Promise(resolve => child.on('exit', resolve));
  child.on('error', error => { for (const {reject} of pending.values()) reject(error); pending.clear(); });
  createInterface({input:child.stdout}).on('line', line => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    const waiting = pending.get(message.id);
    if (!waiting) return;
    pending.delete(message.id);
    if (message.error) waiting.reject(new Error(message.error.message ?? JSON.stringify(message.error)));
    else waiting.resolve(message.result);
  });
  function request(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`MCP ${method} timed out. ${stderr.trim()}`)); }, timeoutMs);
      pending.set(id, {resolve:value => { clearTimeout(timer); resolve(value); }, reject:error => { clearTimeout(timer); reject(error); }});
      child.stdin.write(JSON.stringify({jsonrpc:'2.0', id, method, params}) + '\n');
    });
  }
  const info = await request('initialize', {protocolVersion:'2025-06-18', capabilities:{}, clientInfo:{name:'ramas-check', version:'1'}});
  child.stdin.write(JSON.stringify({jsonrpc:'2.0', method:'notifications/initialized'}) + '\n');
  return {
    info,
    async listTools() { return (await request('tools/list')).tools; },
    // Returns the text content of a tool result; MCP errors come back as isError results.
    async call(name, args) {
      const result = await request('tools/call', {name, arguments:args});
      const text = (result.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n');
      return {text, isError:!!result.isError, raw:result};
    },
    async close() { child.stdin.end(); child.kill(); await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 2000))]); },
  };
}

// read_cypher answers with an envelope; this pulls out its rows whatever the wrapping.
export function rowsOf(text) {
  const parsed = JSON.parse(text);
  if (Array.isArray(parsed)) return parsed;
  return parsed.rows ?? parsed.data ?? parsed.result?.rows ?? [];
}
