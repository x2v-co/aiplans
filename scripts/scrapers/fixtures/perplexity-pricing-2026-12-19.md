---
agent:
  instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
  endpoint: https://docs.perplexity.ai/.well-known/search?q={query}
  method: GET
  documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
---

> ## Documentation Index
> Fetch the complete documentation index at: https://docs.perplexity.ai/llms.txt
> Use this file to discover all available pages before exploring further.

# Pricing

> Understand Perplexity API pricing, model rates, request fees, billing setup, and rate-limit references.

Each Perplexity API bills differently. The rates are in the sections below.

* **Orchestrator API:** per token, at each model's rates. The [service tier](https://docs.perplexity.ai/docs/orchestrator/models.md#billing) can change token rates on supported OpenAI models. No per-request fees. Requests rejected with a `429` are not billed.
* **Agent API:** per token, at each model's rates, plus tool fees. Most tools bill per call; `sandbox` bills per started 20-minute block of container time, plus each SDK web search made inside it. The `flex` (0.5×) and `priority` (2×) service tiers change the token rates only for models that list that tier on the [Agent API Models page](https://docs.perplexity.ai/docs/agent-api/models.md). Other models always bill at the listed rate.
* **Search API:** per successful request.
* **Monitor API:** per succeeded Search run or counted fetched Page URL from a succeeded run. Perplexity bills Agent runs as [Agent API usage](#agent-api-pricing).
* **Context API:** per URL returned with status `ok` or `not_modified`. With `criteria`, scoring tokens bill as Decisions API input tokens.
* **Embeddings API:** per token.
* **Decisions API:** per input token, including fetched page text and search evidence. Output tokens are free. [Web grounding](#web-grounding) adds fees for web searches and URL fetches.

For billing setup, payment methods, and usage monitoring, see the [Admin section](https://docs.perplexity.ai/docs/getting-started/projects.md). For rate limits, see [Rate Limits & Usage Tiers](https://docs.perplexity.ai/docs/admin/rate-limits-usage-tiers.md).

## Orchestrator API Pricing

Orchestrator API usage is billed per token at each model's published rates, with no per-request fees. Every model has its own input and output rate, with cache reads billed at the model's cache-read rate and reasoning tokens billed at the output rate. Some models also charge for cache writes; see [Orchestrator billing](https://docs.perplexity.ai/docs/orchestrator/models.md#billing). You are billed at the requested model's rates regardless of which deployment serves the request; with `perplexity/auto`, at the rates of the model that served it.

See [Orchestrator Models & Pricing](https://docs.perplexity.ai/docs/orchestrator/models.md) for the full per-model rate card, including cache-read rates and usage tiers.

For supported OpenAI models, [service tiers](https://docs.perplexity.ai/docs/orchestrator/models.md#billing) scale token rates by 0.5× for `flex` and 2× for `priority`. The listed rates for `google/gemini-3.7-flash` and `google/gemini-3.8-flash` apply through December 31, 2026.

## Agent API Pricing

The Agent API charges for model tokens and tool calls. The catalog includes models from OpenAI, Anthropic, Google, xAI, Z.AI, DeepSeek, Moonshot AI, NVIDIA, and Perplexity.

### Model Pricing

See the [Agent API Models page](https://docs.perplexity.ai/docs/agent-api/models.md) for input, output, and cache-read rates. For models that charge for cache writes, see [Prompt Caching](https://docs.perplexity.ai/docs/agent-api/prompt-caching.md).

The listed rates for `google/gemini-3.7-flash` and `google/gemini-3.8-flash` apply through December 31, 2026.

### Tool Pricing

When using tools with the Agent API:

| Tool | Price | Description |
| - | :-: | - |
| **`web_search` (standard)** | \$0.0025 per invocation | Standard web search with `search_type: "web"`. \$2.50 per 1,000 invocations |
| **`web_search` (Fast Search)** | \$0.001 per invocation | The same tool with `search_type: "fast"`. \$1.00 per 1,000 invocations. See [Fast Search](https://docs.perplexity.ai/docs/search/fast-search.md) |
| **`image_search`** | \$0.0025 per successful invocation | Finds structured image results with domain, format, and safe-search filters. \$2.50 per 1,000 successful invocations |
| **`fetch_url`** | \$0.0005 per invocation | Fetches web pages. If the tool uses a model to extract content, you also pay for that model's tokens. |
| **`people_search`** | \$0.005 per invocation | Looks up professionals, employees, and people. \$5 per 1,000 tool invocations |
| **`finance_search`** | \$0.005 per invocation | Retrieves financial data and market information. \$5 per 1,000 tool invocations |
| **`sandbox`** | \$0.03 per 20-minute block | Isolated container for running code during an Agent API request. Billed for each started 20-minute block of container time, measured from the container's start through its last command. The block is a billing unit, not a runtime cap. |
| **`sandbox` SDK web search** | \$0.001 per invocation | Web searches made with the SDK preinstalled in the sandbox. \$1.00 per 1,000 invocations |

> [!NOTE]
>
> Most tool costs are per invocation. `sandbox` is billed per started 20-minute block of container time, plus each SDK web search made inside it. Tool costs are separate from model token costs.

## Search API Pricing

| API | Price per 1K requests | Description |
| - | :-: | - |
| **Search API** | \$5.00 | Ranked web results as JSON, with page text extracted into each result's `snippet`. No model, no generated answer, no token billing. Filter by domain, language, and date, and bias results by country. |
| **Search API with [Fast Search](https://docs.perplexity.ai/docs/search/fast-search.md)** | \$1.00 | Lower-latency results in the same response format. Set `search_type: "fast"` |

> [!NOTE]
>
> **Billing unit:** Search API charges for each successful `POST /search` request, not for each query in the request. A successful request containing an array of up to five queries is one billing unit. Invalid requests, rate-limited requests, and upstream failures are not billed. A successful response is billed even when it returns no results. There are no additional token-based charges.

Search API cost = successful requests ÷ 1,000 × the price per 1K requests. The amount of page text set by `max_tokens_per_page` does not change the price.

| Request | Billing units | Cost |
| - | :-: | -: |
| One `POST /search` with one query, up to 20 results | 1 | \$5.00 ÷ 1,000 = \$0.005 |
| One `POST /search` with one query and `search_type: "fast"` | 1 | \$1.00 ÷ 1,000 = \$0.001 |
| One `POST /search` with a `query` array of five queries | 1 | \$0.005 (standard) or \$0.001 (Fast Search) |
| 10,000 successful standard requests in a month | 10,000 | 10 × \$5.00 = \$50.00 |

What a result contains, the request controls, and the limits on queries and results are in [How Search Works](https://docs.perplexity.ai/docs/search/overview.md).

## Monitor API Pricing

| Monitor type | Price | Price per 1,000 units |
| - | - | - |
| Search | \$0.001 per succeeded Search run | \$1 per 1,000 runs |
| Page | \$0.001 per counted fetched URL in a succeeded Page run | \$1 per 1,000 counted URLs |
| Agent | Perplexity bills an Agent run as [Agent API usage](#agent-api-pricing). | No separate Monitor API fee |

Search and Page cost = (succeeded Search runs + counted fetched URLs from succeeded Page runs) × \$0.001. Failed and skipped Search and Page runs are free.

A succeeded Search run is billed once, even if it performs multiple searches or returns no findings.

In the [calculator](#estimate-your-cost), choose Monitor API to estimate Search and Page costs. Enter both totals for the same period. The run's `usage.cost` reports list-price cost, not the invoice or amount charged.

### Rate limits

See [Monitor API limits](https://docs.perplexity.ai/docs/admin/rate-limits-usage-tiers.md#monitor-api-limits) for HTTP request limits by usage tier.

## Context API Pricing

The [Context API](https://docs.perplexity.ai/docs/context/quickstart.md) returns the content of web pages you already have URLs for. It costs \$1.00 per 1,000 fetched URLs (\$0.001 per URL). Requests without `criteria` have no token billing.

> [!NOTE]
>
> **Billing unit:** each URL in a successful `POST /v1/context` response whose `status.type` is `ok` or `not_modified`, whatever `formats` asks for. Highlights and metadata-only requests with `"formats": []` are billed the same way. URLs that fail are free, including invalid, blocked, empty, and timed-out URLs.

Context API cost without `criteria` = billable URLs (`ok` or `not_modified`) ÷ 1,000 × \$1.00.

With [`criteria`](https://docs.perplexity.ai/docs/context/criteria), scoring is billed as [Decisions API input tokens](#decisions-api-pricing) on top of the per-URL price: the page text plus your questions, for each scored page whose `status.type` is `ok`. The response reports the count as `usage.criteria.input_tokens`.

To estimate your cost, open the [calculator](https://docs.perplexity.ai/docs/getting-started/pricing.md?calc=context#estimate-your-cost) and enter the URLs you expect to fetch per month.

Each successful response reports the billed URL count in `usage.fetched_urls` and the request's list-price cost in `usage.cost.total_cost`, before any account-specific discounts, credits, or adjustments. With `criteria`, this cost includes the list price of the scoring tokens.

## Embeddings API Pricing

Generate high-quality text embeddings for semantic search, retrieval-augmented generation (RAG), and other machine learning applications.

### Contextualized Embeddings v2

| Model | Dimensions | Price (\$/1M tokens) | Images (\$/1M tokens) |
| - | :-: | :-: | :-: |
| `pplx-embed-v2-context-0.6b` | 1024 | \$0.02 | \$0.40 |
| `pplx-embed-v2-context-9b` | 2048 or 1024 | \$0.12 | \$0.42 |

Text inputs use the token price. Image inputs use the image price.

### Standard Embeddings

| Model | Dimensions | Price (\$/1M tokens) |
| - | :-: | :-: |
| `pplx-embed-v1-0.6b` | 1024 | \$0.004 |
| `pplx-embed-v1-4b` | 2560 | \$0.03 |

### Contextualized Embeddings

| Model | Dimensions | Price (\$/1M tokens) |
| - | :-: | :-: |
| `pplx-embed-context-v1-0.6b` | 1024 | \$0.008 |
| `pplx-embed-context-v1-4b` | 2560 | \$0.05 |

Embeddings cost = tokens ÷ 1,000,000 × the model's rate. For example, 40M tokens on `pplx-embed-context-v1-4b` cost 40 × \$0.05 = \$2.00.

To use the Embeddings API, see the [Embeddings quickstart](https://docs.perplexity.ai/docs/embeddings/quickstart.md).

## Decisions API Pricing

The Decisions API answers yes/no, multiple-choice, and scored questions about text and images with calibrated probabilities, and finds matching text spans with `locate` questions.

| Model | Price (\$/1M input tokens) | Output tokens | Per-request fee |
| - | :-: | :-: | :-: |
| `pplx-decider-v1.3` | \$0.02 | Free | None |
| `pplx-decider-flash-v1.3` | \$0.01 | Free | None |
| `guardian-1-decider` | \$0.02 | Free | None |
| `pplx-decider-v1.2` | \$0.02 | Free | None |
| `pplx-decider-flash-v1.2` | \$0.01 | Free | None |

> [!NOTE]
>
> **Aliases:** `pplx-decider-latest` and `perplexity/pplx-decider-latest` select `pplx-decider-v1.3`. `pplx-decider-flash-latest` and `perplexity/pplx-decider-flash-latest` select `pplx-decider-flash-v1.3`. `guardian-decider-latest` and `perplexity/guardian-decider-latest` select `guardian-1-decider`. An alias bills at the rate of the model it selects. `pplx-decider-v1.1-27b` is a legacy alias of `pplx-decider-v1-27b`; both bill at \$0.02.
>
> **Billing unit:** you pay for input tokens, plus web searches and URL fetches if you set `mode: "web_grounding"`. The `state`, every question, any images, fetched page text, and any search results added to the `state` count as input; the response reports the exact number as `usage.input_tokens`, so you can compute the token cost of a request from the response you already receive. A request with 600 input tokens costs \$0.000012 on `pplx-decider-v1.3`, `guardian-1-decider`, or `pplx-decider-v1.2` and \$0.000006 on `pplx-decider-flash-v1.3` or `pplx-decider-flash-v1.2`.
>
> **Batch:** Decisions requests in the [Batch API](https://docs.perplexity.ai/docs/agent-api/batch.md#decisions-requests) bill input tokens at the same prices. There is no separate batch price.

### Web grounding

A request with `mode: "web_grounding"` runs one [Fast Search](https://docs.perplexity.ai/docs/search/fast-search.md) for each of its questions, up to 100, before the model answers. Each search costs \$0.001 (\$1 per 1,000), in addition to input tokens, so at most \$0.10 in searches per request. Questions that produce the same search query share one search.

When `state` is a page URL, the API also fetches the page before searching. Each successful URL fetch costs \$0.0005; a failed fetch is not billed. One successful fetch and three successful searches cost \$0.0035, plus input tokens.

* **Billed:** every search that returns, even with no results. Completed searches and successful URL fetches remain billable if the request later fails, for example because the input exceeds the token limit.
* **Not billed:** a search that fails or runs out of time, a question with no text to search, and requests rejected before search: an invalid `mode`, more than 100 questions, a missing or unknown `model`, or a `state` that is not a string, object, or array. A request can be billed for fewer searches than it has questions.
* **Input tokens:** fetched page text and search evidence are billed as input tokens and included in `usage.input_tokens`.

See [Web grounding](https://docs.perplexity.ai/docs/decisions/decisions.md#web-grounding).

To use the Decisions API, see the [Decisions quickstart](https://docs.perplexity.ai/docs/decisions/quickstart.md).

Token counts: 1 token is about 4 characters of English text. The exact count varies with language and content.

## Cost Examples

To estimate an Agent API request, calculate these costs for each model call:

* Fresh input tokens × the model's input rate ÷ 1,000,000.
* Cache reads × the model's cache-read rate ÷ 1,000,000.
* Cache writes × the model's cache-write rate ÷ 1,000,000, if the model charges for writes. Otherwise, use the model's input rate for those tokens.
* Output tokens × the model's output rate ÷ 1,000,000. Output tokens already include reasoning tokens.

Use the [model rate](https://docs.perplexity.ai/docs/agent-api/models.md) for the full input size of each call. On supported models, multiply token costs by 0.5 for `flex` or 2 for `priority`. Add each applicable [tool fee](#tool-pricing) once. Service tiers do not change tool fees.

Actual effort level costs vary with the model, token usage, and tool calls. When present, `usage.cost.total_cost` reports an estimate. Check Billing in the API Console for charged amounts.

## Purchase Options

* [Perplexity API Platform on AWS Marketplace](https://docs.perplexity.ai/docs/resources/aws-marketplace.md): buy API credits through AWS Marketplace with consolidated billing and enterprise procurement.
* [Contact the sales team](https://perplexity.typeform.com/to/m3WnMaG6): ask about custom pricing, dedicated support, and enterprise features.
