# LLM alone versus LLM + Relate MCP

Sixteen questions about Rosa’s fictional family. Each crosses at least two layers of the graph: kinship and history, ontology and rules. The expected answers come from the app’s own engine, for the year 2026 (`build.mjs`, checked by `npm test`). Each question runs under two conditions:

| Condition | The model receives | Tools |
| --- | --- | --- |
| **LLM alone** | The family as plain text, as a person would paste it into a chat: people, birth years, parent links and their kind, partners, recorded history | None |
| **LLM + Relate MCP** | Only the question, with [AGENTS.md](../../AGENTS.md) as the system prompt | `get_schema` and `read_cypher` from Relate’s own MCP server on `stores/family-demo.rl` |

Every answer ends with a line `ANSWER: <json>` and is scored exactly: names and check names ignore case and accents; numbers, booleans and choices must match.

## Results

| Model | LLM alone | LLM + Relate MCP |
| --- | ---: | ---: |
| DeepSeek `deepseek-chat` (December 10, 2026) | 11/16 | **15/16** |

Alone, the model makes the errors the graph prevents: it puts Rosa’s partner Luis, Luis’s sister Lucía and Irene (whose father is not recorded) on her notice list, answers that Luis may receive it, gives Mía signals she does not have, misses two of her four relatives behind the breast and ovarian cancer check, and miscounts the FHS-7 answers. With the MCP server it reads the stored verdicts. Its one miss lists the Lynch syndrome pattern among Mía’s undecided checks: that signal is met, and its `missing` field lists what a clinician confirms, not a missing input. Every answer, token count and Cypher statement is in [`runs/`](runs/), and [`RESULTS.md`](RESULTS.md) is regenerated from them.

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
