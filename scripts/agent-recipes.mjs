// The Cypher recipes in AGENTS.md, read from its fenced blocks. A block tagged
// `cypher public-health` runs on the public health store; the rest on the family store.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function agentRecipes(path = fileURLToPath(new URL('../AGENTS.md', import.meta.url))) {
  const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  return [...text.matchAll(/```cypher( public-health)?\n([\s\S]*?)```/g)]
    .map(([, store, statement]) => ({store:store ? 'public-health' : 'family', statement:statement.trim()}));
}
