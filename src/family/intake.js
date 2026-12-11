import {RECORDABLE_CONDITIONS} from './catalog.js';
import {PEDIGREE_FORMAT, normalizePedigree} from './pedigree.js';

// Optional intake assistant: a language model of the person's choice turns a written
// family history (a clinic note, a case report, a family story) into ramas-pedigree/1.
// The model only transcribes; Ramas's rules then read the family. Used by the in-app
// dialog and by eval/agent. No key is stored here.
export const INTAKE_PROVIDERS = {
  openrouter:{label:'OpenRouter', kind:'openai', baseUrl:'https://openrouter.ai/api/v1', model:'deepseek/deepseek-chat', needsKey:true},
  deepseek:{label:'DeepSeek', kind:'openai', baseUrl:'https://api.deepseek.com', model:'deepseek-chat', needsKey:true},
  openai:{label:'OpenAI', kind:'openai', baseUrl:'https://api.openai.com/v1', model:'gpt-4.1-mini', needsKey:true},
  anthropic:{label:'Anthropic', kind:'anthropic', baseUrl:'https://api.anthropic.com/v1', model:'claude-sonnet-5-5', needsKey:true},
  ollama:{label:'Ollama on this computer', kind:'openai', baseUrl:'http://localhost:11434/v1', model:'qwen2.5:7b', needsKey:false},
};

export const INTAKE_SYSTEM = `You transcribe a written family health history into JSON in the ${PEDIGREE_FORMAT} format. Transcribe only what the text says; never guess a diagnosis, an age or a relationship.
Return one JSON object and nothing else:
{"format":"${PEDIGREE_FORMAT}","title":"<short title>","asOfYear":<year of the text if known, else null>,
 "proband":"<id of the person the history is about>",
 "people":[{"id":"<short unique id: a pedigree label such as III-5 if the text has one, else a word such as mother>","role":"<relationship to the proband, e.g. Mother>","sex":"f|m|unspecified","age":<current age or null>,"deceased":<true|false>,"ageAtDeath":<number or null>,"test":"carrier|non-carrier|obligate|untested"}],
 "parents":[{"parent":"<id>","child":"<id>","kind":"biological|adoptive"}],
 "partners":[["<id>","<id>"]],
 "history":[{"person":"<id>","condition":"<condition>","onsetAge":<age at diagnosis or null>,"afterTesting":<true only if diagnosed after the family's genetic test>}],
 "paper":{"syndrome":"lynch|hboc|fh or null","gene":"<gene or null>"}}
Rules:
- Every person mentioned gets an entry, including relatives without any disease.
- Add every parent link the text implies. A brother or sister needs both parents: if the parents are not named, add them as people with ids such as "mother" and "father" (or "parent-a", "parent-b").
- Use these condition names when they apply: ${RECORDABLE_CONDITIONS.map(item => item.label.toLowerCase()).join(', ')}. Colon or rectal cancer is colorectal cancer; a heart attack is heart disease. Keep any other disease under its own name.
- Set paper.syndrome only if the text names Lynch syndrome (MLH1, MSH2, MSH6, PMS2), hereditary breast and ovarian cancer (BRCA1, BRCA2) or familial hypercholesterolemia (LDLR, APOB, PCSK9).`;

// The JSON object in a model reply, with or without a fenced block around it.
export function parseIntakeReply(text) {
  const fenced = String(text ?? '').match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : String(text ?? '');
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model did not return a family in JSON.');
  return JSON.parse(body.slice(start, end + 1));
}

// One request, no tools: the reply is validated and normalized like any pedigree.
export async function readFamily({adapter, text}) {
  const trimmed = String(text ?? '').trim();
  if (trimmed.length < 20) throw new Error('Paste or write a family history of at least a few sentences.');
  const state = adapter.start({system:INTAKE_SYSTEM, user:trimmed.slice(0, 60000), tools:[]});
  const step = await adapter.step(state);
  const raw = parseIntakeReply(step.text);
  raw.paper = {...(raw.paper ?? {}), syndrome:raw.paper?.syndrome || null};
  const pedigree = normalizePedigree(raw, {requireSyndrome:false});
  return {pedigree, usage:step.usage};
}
