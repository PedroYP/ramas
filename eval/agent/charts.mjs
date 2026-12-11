// Draws the agent evaluation charts from the saved runs, with each provider's logo:
//   node eval/agent/charts.mjs
// Writes docs/agents/questions.svg (16 questions about Rosa's family, alone versus
// through Relate's MCP server) and docs/agents/families.svg (seven published families,
// alone versus with ramas-engine), and prints the summary table used in the README.
// Logos: @lobehub/icons-static-svg 1.107.0 (MIT), kept in docs/agents/logos/.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = join(root, 'docs', 'agents');
mkdirSync(out, {recursive:true});

// Checked with the dataviz palette validator on the card surface: lightness band,
// chroma, colour-blind separation and contrast all pass.
const C = {surface:'#07110d', rim:'#1d3a30', grid:'#173027', text:'#eafff8', dim:'#9fb8ad', faint:'#5f7a70', alone:'#c97d32', tool:'#1ab094', miss:'#4a5a54'};
const FONT = `font-family="'DM Sans', 'Segoe UI', Helvetica, Arial, sans-serif"`;
const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const MODELS = {
  'deepseek-chat':{name:'DeepSeek · deepseek-chat', logo:'deepseek-color', order:1},
  'deepseek-reasoner':{name:'DeepSeek · deepseek-reasoner', logo:'deepseek-color', order:2},
  'anthropic/claude-sonnet-5.5':{name:'Claude Sonnet 5.5', logo:'claude-color', order:3},
  'openai/gpt-6.1-terra':{name:'GPT-6.1 Terra', logo:'openai', order:4},
  'google/gemini-4-hydrogen':{name:'Gemini 4 Hydrogen', logo:'gemini-color', order:5},
  'qwen/qwen4-max':{name:'Qwen4 Max', logo:'qwen-color', order:6},
  'mistralai/mistral-large-4-0':{name:'Mistral Large 4', logo:'mistral-color', order:7},
};
const FAMILIES = [
  ['cai-2026', 'MLH1', 'China'], ['klancar-2020', 'MLH1', 'Slovenia'], ['momma-2019', 'MLH1', 'Japan'], ['jia-2018', 'MLH1', 'China'],
  ['li-2019', 'BRCA1', 'China'], ['palmirotta-2018', 'BRCA1', 'Italy'], ['jin-2019', 'LDLR', 'China'],
];

// Logos are inlined into each chart so the SVG stands alone on GitHub; ids are
// prefixed so two logos never share a gradient.
const logoSource = name => readFileSync(join(out, 'logos', name + '.svg'), 'utf8');
let logoCount = 0;
function logo(name, x, y, size, fill = C.text) {
  const source = logoSource(name);
  const viewBox = source.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 24 24';
  const prefix = 'l' + (logoCount++) + '-';
  const inner = source.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/id="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`).replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${viewBox}" fill="${fill}" fill-rule="evenodd">${inner}</svg>`;
}

function latestRuns(dir) {
  const runs = new Map();
  for (const file of readdirSync(join(root, dir)).filter(name => name.endsWith('.json')).sort()) {
    const run = JSON.parse(readFileSync(join(root, dir, file), 'utf8'));
    if (MODELS[run.model]) runs.set(run.model, {...run, file});
  }
  return [...runs.values()].sort((a, b) => MODELS[a.model].order - MODELS[b.model].order);
}
const via = run => run.provider === 'openrouter' ? 'through OpenRouter' : 'DeepSeek API';

function card(width, height, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" ${FONT}>
<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="16" fill="${C.surface}" stroke="${C.rim}"/>
${body}
</svg>
`;
}
function modelCell(run, y) {
  const meta = MODELS[run.model];
  return `${logo(meta.logo, 28, y - 13, 26)}
  <text x="66" y="${y - 1}" font-size="14" font-weight="600" fill="${C.text}">${esc(meta.name)}</text>
  <g>${run.provider === 'openrouter' ? logo('openrouter', 66, y + 5, 11, C.faint) : ''}<text x="${run.provider === 'openrouter' ? 81 : 66}" y="${y + 14}" font-size="11" fill="${C.faint}">${esc(via(run))}</text></g>`;
}
function legend(x, y, items) {
  let at = x;
  return items.map(([color, label]) => {
    const part = `<circle cx="${at + 6}" cy="${y - 4}" r="6" fill="${color}"/><text x="${at + 18}" y="${y}" font-size="12.5" fill="${C.dim}">${esc(label)}</text>`;
    at += 30 + label.length * 6.6;
    return part;
  }).join('');
}

// Chart 1: a dumbbell per model on a 0–16 scale.
function questions() {
  const runs = latestRuns('eval/agent/runs');
  const rows = runs.map(run => {
    const tally = condition => {
      const list = run.results.filter(item => item.condition === condition);
      return {correct:list.filter(item => item.correct).length, total:list.length,
        output:list.reduce((sum, item) => sum + (item.usage?.output ?? 0), 0), input:list.reduce((sum, item) => sum + (item.usage?.input ?? 0), 0)};
    };
    return {run, alone:tally('alone'), tool:tally('mcp')};
  });
  const sum = key => rows.reduce((total, row) => total + row[key].correct, 0) / rows.reduce((total, row) => total + row[key].total, 0);
  const width = 920, top = 136, rowH = 52, left = 330, right = width - 110, height = top + rows.length * rowH + 84;
  // A dot plot needs no zero baseline: the scale starts at 8 of 16, and says so.
  const low = 8, x = value => left + ((value - low) / (16 - low)) * (right - left);
  const bottom = top + rows.length * rowH - 22;
  const grid = [8, 10, 12, 14, 16].map(value => `<line x1="${x(value)}" x2="${x(value)}" y1="${top - 22}" y2="${bottom}" stroke="${C.grid}"/>
    <text x="${x(value)}" y="${bottom + 16}" font-size="11" fill="${C.faint}" text-anchor="middle">${value}</text>`).join('')
    + `<text x="${(left + right) / 2}" y="${bottom + 34}" font-size="11" fill="${C.faint}" text-anchor="middle">correct answers out of 16 (scale from 8)</text>`;
  const body = rows.map(({run, alone, tool}, index) => {
    const y = top + index * rowH + 8;
    return `${modelCell(run, y)}
  <line x1="${x(alone.correct)}" x2="${x(tool.correct)}" y1="${y}" y2="${y}" stroke="${C.faint}" stroke-width="2"/>
  <circle cx="${x(alone.correct)}" cy="${y}" r="8" fill="${C.alone}" stroke="${C.surface}" stroke-width="2"><title>${esc(MODELS[run.model].name)} alone: ${alone.correct} of ${alone.total}</title></circle>
  <circle cx="${x(tool.correct)}" cy="${y}" r="8" fill="${C.tool}" stroke="${C.surface}" stroke-width="2"><title>${esc(MODELS[run.model].name)} with Relate MCP: ${tool.correct} of ${tool.total}</title></circle>
  <text x="${x(alone.correct) - 14}" y="${y + 4.5}" font-size="13" font-weight="600" fill="${C.text}" text-anchor="end">${alone.correct}</text>
  <text x="${x(tool.correct) + 14}" y="${y + 4.5}" font-size="13" font-weight="700" fill="${C.text}">${tool.correct}/${tool.total}</text>`;
  }).join('\n');
  const svg = card(width, height, `
  <text x="28" y="42" font-size="20" font-weight="700" fill="${C.text}">16 questions about one family: every model does better through Relate</text>
  <text x="28" y="66" font-size="13" fill="${C.dim}">Each question crosses at least two graph layers (kinship, history, ontology, rules). Scored exactly against Ramas’s engine.</text>
  ${legend(28, 96, [[C.alone, 'LLM alone, the family pasted as text'], [C.tool, 'LLM + Relate’s own MCP server']])}
  <text x="${width - 28}" y="92" font-size="13" fill="${C.dim}" text-anchor="end">correct answers, all models: <tspan fill="${C.text}" font-weight="700">${Math.round(sum('alone') * 100)}%</tspan> alone → <tspan fill="${C.text}" font-weight="700">${Math.round(sum('tool') * 100)}%</tspan> with Relate</text>
  ${grid}
  ${body}
  <text x="28" y="${height - 18}" font-size="11" fill="${C.faint}">Runs of December 10–11, 2026 in eval/agent/runs · node eval/agent/run.mjs --check re-scores every saved answer without a key</text>`);
  writeFileSync(join(out, 'questions.svg'), svg);
  return rows;
}

// Chart 2: one cell per family and question, alone and with ramas-engine.
function families() {
  const runs = latestRuns('eval/agent/runs-published').filter(run => FAMILIES.every(([id]) => ['alone', 'mcp'].every(condition =>
    run.results.some(item => item.id === id && item.condition === condition && !item.error))));
  const cell = 17, gap = 4, block = 7 * cell + 6 * gap, blockGap = 26, groupGap = 44;
  const width = 1000, left = 300, top = 182, rowH = 48, height = top + runs.length * rowH + 70;
  const blockX = [left, left + block + blockGap, left + 2 * block + blockGap + groupGap, left + 3 * block + 2 * blockGap + groupGap];
  const columns = [['alone', 'check', C.alone], ['alone', 'notice', C.alone], ['mcp', 'check', C.tool], ['mcp', 'notice', C.tool]];
  const head = `
  <text x="${blockX[0]}" y="${top - 62}" font-size="13" font-weight="700" fill="${C.alone}">LLM alone</text>
  <text x="${blockX[2]}" y="${top - 62}" font-size="13" font-weight="700" fill="${C.tool}">LLM + ramas-engine (MCP)</text>
  ${columns.map(([, question], index) => `<text x="${blockX[index]}" y="${top - 40}" font-size="11.5" fill="${C.dim}">${question === 'check' ? 'Pattern before testing' : 'Who to notify'}</text>`).join('')}
  ${columns.map((_, index) => FAMILIES.map((_, f) => `<text x="${blockX[index] + f * (cell + gap) + cell / 2}" y="${top - 18}" font-size="10" fill="${C.faint}" text-anchor="middle">${f + 1}</text>`).join('')).join('')}`;
  const body = runs.map((run, row) => {
    const y = top + row * rowH + 10;
    const cells = columns.map(([condition, question, color], index) => {
      let right = 0;
      const marks = FAMILIES.map(([id, gene, country], f) => {
        const item = run.results.find(result => result.id === id && result.condition === condition);
        const ok = Boolean(item?.grade?.[question]);
        if (ok) right++;
        const cx = blockX[index] + f * (cell + gap);
        const label = `${MODELS[run.model].name}, ${condition === 'mcp' ? 'with ramas-engine' : 'alone'}, ${gene} ${country}: ${question === 'check' ? 'pattern' : 'notice list'} ${ok ? 'right' : 'wrong'}`;
        return ok
          ? `<rect x="${cx}" y="${y - cell / 2}" width="${cell}" height="${cell}" rx="4" fill="${color}"><title>${esc(label)}</title></rect>`
          : `<g><title>${esc(label)}</title><rect x="${cx + 0.75}" y="${y - cell / 2 + 0.75}" width="${cell - 1.5}" height="${cell - 1.5}" rx="4" fill="none" stroke="${C.miss}" stroke-width="1.5"/>
            <path d="M${cx + 5} ${y - 3.5}l7 7m0 -7l-7 7" stroke="${C.dim}" stroke-width="1.6" stroke-linecap="round"/></g>`;
      }).join('');
      return marks + `<text x="${blockX[index] + block / 2}" y="${y + cell / 2 + 15}" font-size="11" font-weight="600" fill="${right === 7 ? C.text : C.dim}" text-anchor="middle">${right}/7</text>`;
    }).join('');
    return modelCell(run, y) + cells;
  }).join('\n');
  const svg = card(width, height, `
  <text x="28" y="42" font-size="20" font-weight="700" fill="${C.text}">Seven real families: with Ramas as a tool, every model gets every family right</text>
  <text x="28" y="66" font-size="13" fill="${C.dim}">Pedigrees from open-access case reports, given as plain text without test results. Expected answers: Ramas on the curated pedigrees.</text>
  <text x="28" y="88" font-size="11.5" fill="${C.faint}">${esc(FAMILIES.map(([, gene, country], f) => `${f + 1} ${gene} ${country}`).join('  ·  '))}</text>
  <rect x="28" y="${height - 46}" width="12" height="12" rx="3" fill="${C.tool}"/><rect x="44" y="${height - 46}" width="12" height="12" rx="3" fill="${C.alone}"/>
  <text x="62" y="${height - 36}" font-size="11.5" fill="${C.dim}">right</text>
  <rect x="104.75" y="${height - 45.25}" width="10.5" height="10.5" rx="3" fill="none" stroke="${C.miss}" stroke-width="1.5"/><path d="M107 ${height - 43}l6 6m0 -6l-6 6" stroke="${C.dim}" stroke-width="1.4" stroke-linecap="round"/>
  <text x="122" y="${height - 36}" font-size="11.5" fill="${C.dim}">wrong</text>
  <text x="28" y="${height - 16}" font-size="11" fill="${C.faint}">Runs of December 11, 2026 in eval/agent/runs-published · node eval/agent/published.mjs --check re-scores without a key</text>
  ${head}
  ${body}`);
  writeFileSync(join(out, 'families.svg'), svg);
  return runs;
}

const rows = questions();
const published = families();
// The README table: both tests per model, with its logo.
const families7 = new Map(published.map(run => {
  const count = (condition, question) => FAMILIES.filter(([id]) => run.results.find(item => item.id === id && item.condition === condition)?.grade?.[question]).length;
  return [run.model, {alone:`${count('alone', 'check')}/7 · ${count('alone', 'notice')}/7`, tool:`${count('mcp', 'check')}/7 · ${count('mcp', 'notice')}/7`}];
}));
const models = [...new Set([...rows.map(row => row.run.model), ...published.map(run => run.model)])].sort((a, b) => MODELS[a].order - MODELS[b].order);
const runOf = model => rows.find(row => row.run.model === model)?.run ?? published.find(run => run.model === model);
console.log('| | Model | 16 questions, alone | through Relate MCP | 7 families, alone (pattern · notice) | with ramas-engine |');
console.log('| --- | --- | ---: | ---: | ---: | ---: |');
for (const model of models) {
  const row = rows.find(item => item.run.model === model);
  const fam = families7.get(model);
  console.log(`| <img src="docs/agents/logos/${MODELS[model].logo}.svg" width="20" height="20" alt=""> | ${MODELS[model].name} (${via(runOf(model))}) | ${row ? row.alone.correct + '/16' : '–'} | ${row ? '**' + row.tool.correct + '/16**' : '–'} | ${fam?.alone ?? '–'} | ${fam ? '**' + fam.tool + '**' : '–'} |`);
}
const share = key => rows.reduce((sum, row) => sum + row[key].correct, 0) / rows.reduce((sum, row) => sum + row[key].total, 0);
console.log(`\n16 questions, all models: ${Math.round(share('alone') * 100)}% alone, ${Math.round(share('tool') * 100)}% through Relate (${rows.length} models).`);
console.log(`Families chart: ${published.length} models.`);
