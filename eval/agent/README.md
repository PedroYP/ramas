# LLM alone versus LLM + Relate MCP

Sixteen questions about Rosa’s fictional family. Each crosses at least two layers of the graph: kinship and history, ontology and rules. The expected answers come from the app’s own engine, for the year 2026 (`build.mjs`, checked by `npm test`). Each question runs under two conditions:

| Condition | The model receives | Tools |
| --- | --- | --- |
| **LLM alone** | The family as plain text, as a person would paste it into a chat: people, birth years, parent links and their kind, partners, recorded history | None |
| **LLM + Relate MCP** | Only the question, with [AGENTS.md](../../AGENTS.md) as the system prompt | `get_schema` and `read_cypher` from Relate’s own MCP server on `stores/family-demo.rl` |

Every answer ends with a line `ANSWER: <json>` and is scored exactly: names and check names ignore case and accents; numbers, booleans and choices must match.

## Results

![Dot plot of the 16 questions per model, alone and through Relate’s MCP server](../../docs/agents/questions.svg)

| Model | LLM alone | LLM + Relate MCP | Output tokens, alone |
| --- | ---: | ---: | ---: |
| DeepSeek `deepseek-chat` (December 10, 2026) | 11/16 | **15/16** | 4,786 |
| DeepSeek `deepseek-chat` (December 11, repeated) | 10/16 | **15/16** | 4,014 |
| DeepSeek `deepseek-reasoner` (December 11) | 14/16 | **16/16** | 38,756 |
| Anthropic `claude-sonnet-5.5`, through OpenRouter (December 11) | 13/16 | **16/16** | 10,152 |
| Google `gemini-4-hydrogen`, through OpenRouter | 12/16 | **16/16** | 73,054 |
| OpenAI `gpt-6.1-terra`, through OpenRouter | 12/16 | **16/16** | 3,850 |
| Qwen `qwen4-max`, through OpenRouter | 12/16 | **16/16** | 20,176 |
| Mistral `mistral-large-4-0`, through OpenRouter | 11/16 | **16/16** | 112,239 |

Seven models from six providers answer 10 to 14 of the 16 alone (75% of all answers) and 15 or 16 through Relate’s MCP server (99%); six of the seven answer all sixteen. All seven get Rosa’s notice list wrong alone and miss relatives behind Mía’s breast and ovarian cancer check. Writing more does not close the gap: `deepseek-reasoner`, `gemini-4-hydrogen` and `mistral-large-4-0` write 38,756 to 112,239 output tokens alone and still miss two to five. `node eval/agent/charts.mjs` draws the charts from the saved runs.

Alone, the model makes the errors the graph prevents: it puts Rosa’s partner Luis, Luis’s sister Lucía and Irene (whose father is not recorded) on her notice list, answers that Luis may receive it, gives Mía signals she does not have, misses two of her four relatives behind the breast and ovarian cancer check, and miscounts the FHS-7 answers. With the MCP server it reads the stored verdicts. Its one miss lists the Lynch syndrome pattern among Mía’s undecided checks: that signal is met, and its `missing` field lists what a clinician confirms, not a missing input. Every answer, token count and Cypher statement is in [`runs/`](runs/), and [`RESULTS.md`](RESULTS.md) is regenerated from them.

## Second test: real families, with Ramas as a tool

`published.mjs` uses the seven families from published case reports (see [eval/published](../published/RESULTS.md)). Each family is given as plain text, as a clinician might note it: people by pedigree label, sex, age or age at death, parents, partners and the history known before any genetic test. Test results are left out. Two questions per family:

1. Apply the syndrome’s published family-history check (Amsterdam II, FHS-7 or early heart disease in a first-degree relative) to the proband: signal, incomplete or no signal?
2. Once the proband’s syndrome is confirmed, which relatives may receive a notice (first and second degree, siblings only with both parents recorded)?

| Condition | The model receives | Tools |
| --- | --- | --- |
| **LLM alone** | The family text and the rule’s published criterion | None |
| **LLM + ramas-engine** | The same text | `pedigree_format` and `evaluate_family` from [`ramas-engine`](../../scripts/ramas-mcp.mjs), Ramas’s rules on Relate WASM as an MCP server: the model turns the text into a `ramas-pedigree/1` and asks Ramas |

The expected answers come from Ramas on the curated pedigrees.

![Grid of the seven families per model, alone and with ramas-engine](../../docs/agents/families.svg)

| Model | Alone: criterion right | Alone: notice list exactly right | With `ramas-engine` |
| --- | ---: | ---: | ---: |
| DeepSeek `deepseek-chat` | 7/7 | 4/7 | **7/7 and 7/7** |
| DeepSeek `deepseek-reasoner` | 6/7 | 7/7 | **7/7 and 7/7** |
| Anthropic `claude-sonnet-5.5` | 7/7 | 7/7 | **7/7 and 7/7** |
| OpenAI `gpt-6.1-terra` | 4/7 | 7/7 | **7/7 and 7/7** |
| Mistral `mistral-large-4-0` | 4/7 | 7/7 | **7/7 and 7/7** |
| Google `gemini-4-hydrogen` | 7/7 | 7/7 | **7/7 and 7/7** |
| Qwen `qwen4-max` | 7/7 | 7/7 | **7/7 and 7/7** |

Alone, each model slips somewhere different: `deepseek-chat` adds cousins and in-laws to the Italian family’s notice list (precision 0.56), and GPT and Mistral call the three Lynch families that meet Amsterdam II “incomplete”, waiting for details the criterion leaves to the clinician, such as whether polyposis was excluded. With `ramas-engine` all seven get every family right on both questions. [`RESULTS-published.md`](RESULTS-published.md) has every model; runs are in [`runs-published/`](runs-published/).

```sh
node --env-file=.env eval/agent/published.mjs --provider deepseek
node --env-file=.env eval/agent/published.mjs --provider openrouter --model <model>
node eval/agent/published.mjs --check --report
```

## Run it with any provider

The runner uses plain HTTP and no SDK. It speaks the OpenAI-compatible Chat Completions API (DeepSeek, OpenAI, OpenRouter, Ollama and others) and Anthropic’s Messages API. The key is read from the environment and is never printed or saved. A `.env` file in the repository root is ignored by Git.

```sh
# DeepSeek (default model deepseek-chat)
node --env-file=.env eval/agent/run.mjs --provider deepseek

# Anthropic (default model claude-opus-5-5), OpenAI or OpenRouter (name the model)
node --env-file=.env eval/agent/run.mjs --provider anthropic
node --env-file=.env eval/agent/run.mjs --provider openai --model <model>

# Any other OpenAI-compatible endpoint, for example a local model
LLM_API_KEY=none node eval/agent/run.mjs --provider custom --base-url http://localhost:11434/v1 --model <model>
```

| Option | Default | Use |
| --- | --- | --- |
| `--conditions` | `alone,mcp` | Run one condition only |
| `--only` | all | A comma-separated list of question ids |
| `--max-turns` | 10 | Tool rounds per question in the MCP condition |

The keys are `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` and `OPENROUTER_API_KEY`, with `LLM_API_KEY` as a fallback for any provider. `LLM_MODEL` and `LLM_BASE_URL` override the defaults.

Each run is saved in `runs/` with the provider, model, answers, scores, token counts and the Cypher the model wrote; the key is not stored. The MCP condition needs the Relate 1.6 CLI (see [AGENTS.md](../../AGENTS.md)). The tool results passed back to the model keep the columns, rows and any error, and drop the query plan.

## Check without a key

```sh
node eval/agent/run.mjs --check    # re-scores every saved run against the engine's answers
node eval/agent/run.mjs --report   # also writes RESULTS.md
node eval/agent/build.mjs --check  # the questions still match the engine
```

`npm run judge` runs both checks.
