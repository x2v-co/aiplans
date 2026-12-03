import type { PricingGuide } from './pricing-guides';

const REVIEW_DATE = '2026-12-03';

/**
 * Wave-3 high-intent bilingual pricing guides expanding organic search coverage
 * across Google Gemini API billing mechanics, OpenRouter pass-through/BYOK
 * aggregation, and MCP / AI Agent multi-turn token cost optimization.
 *
 * Editorial policy: all live per-1M token rates come strictly from the dynamic
 * catalog table above each article; prose explains verified billing mechanics,
 * formulas, and official documentation links without fabricating static prices.
 */
export const geminiApiPricingGuide: PricingGuide = {
  slug: 'gemini-api-pricing',
  title: {
    en: 'Gemini API Pricing Guide: Free Tier, 200K Context Jump, Caching & Batch',
    zh: 'Gemini API 价格与计费指南：免费层、200K 长上下文加价、缓存与 Batch 5 折',
  },
  description: {
    en: 'Compare live Google Gemini API token prices across Flash, Pro, and aggregator channels. Understand Free vs Paid tier data rules, the 200K long-context price jump, Context Caching, and 50% Batch discounts.',
    zh: '实时对比 Google Gemini API 各档模型（Flash / Pro）与多渠道每百万 Token 报价，拆解免费层与付费层差异、超过 200K 上下文加价规则、Context Caching 缓存及 Batch 异步 5 折策略。',
  },
  intro: {
    en: 'Google Gemini API is widely chosen for long-context document analysis, multimodal ingestion, and high-throughput Flash pipelines—but its real monthly bill depends heavily on four billing levers: whether traffic uses the Free or Paid tier, whether a single prompt crosses the 200K-token long-context threshold, whether Context Caching is enabled, and whether jobs can run asynchronously via the Batch API.',
    zh: 'Google Gemini API 凭借超大上下文窗口、原生多模态能力与高性价比 Flash 系列成为长文档与高吞吐业务的热门选择。但实际月账单往往取决于四个关键计费开关：免费层与付费层的限频/数据条款差异、单次请求是否跨过 200K 长上下文加价阈值、是否启用 Context Caching 缓存，以及能否走 Batch 异步 5 折通道。',
  },
  queryPatterns: ['%gemini%'],
  providerSlugs: ['google'],
  publishedAt: REVIEW_DATE,
  updatedAt: REVIEW_DATE,
  reviewedAt: REVIEW_DATE,
  summary: {
    conclusion: {
      en: 'For Gemini Pro-class models, crossing the 200K input-token threshold triggers a higher long-context rate tier for the entire prompt. Combining clean Markdown document preprocessing, Context Caching, and the 50% Batch API discount keeps large-document bills predictable.',
      zh: '使用 Gemini Pro 档模型时，单次请求超过 200K 输入 Token 会触发整条请求的长上下文高费率档位。把原始 PDF / 网页先转为精简 Markdown 留在标准档内，再叠加 Context Caching 与 Batch 5 折，可显著压低大文档月度账单。',
    },
    keyFacts: [
      {
        en: 'Free tier enforces strict RPM/RPD limits and allows Google to use prompts to improve products; Paid tier unlocks higher limits and zero-training terms.',
        zh: '免费层有严格 RPM/RPD 限额且输入可能用于改进产品；升级付费层后享受更高配额与不用于模型训练的数据条款。',
      },
      {
        en: 'Pro-tier models apply a higher per-1M rate once prompt input exceeds 200K tokens; trimming document bloat often avoids that jump.',
        zh: 'Pro 系列在单次输入超过 200K Token 后适用更高的每百万 Token 费率，先做 Markdown 清洗常可避免跨档加价。',
      },
      {
        en: 'Gemini Batch API offers a 50% discount on eligible asynchronous workloads, and Context Caching reduces repeated prefix input cost.',
        zh: '非实时批量任务走 Gemini Batch API 可享官方 5 折，高频复用长前缀可开启 Context Caching 降低重复输入费用。',
      },
    ],
  },
  sections: [
    {
      heading: {
        en: 'Free tier vs Paid tier: quotas, privacy, and production readiness',
        zh: '免费层 vs 付费层：限流额度、隐私条款与生产可用性',
      },
      body: {
        en: 'Google AI Studio provides a no-cost Free tier suitable for prototyping and small personal tests, capped by requests-per-minute (RPM), tokens-per-minute (TPM), and requests-per-day (RPD). Importantly, Google’s Free tier terms allow prompts and outputs to be reviewed and used to improve Google products.\n\nAttaching a Cloud Billing account upgrades the project to the Paid tier, where prompts are not used to train models and throughput scales with spend tiers. Always verify whether you are billing through Google AI Studio (Developer API) or Vertex AI, as enterprise commitments, regional availability, and grounding add-on fees can differ.',
        zh: 'Google AI Studio 提供零成本免费层用于原型验证，但设置了较严格的 RPM（每分钟请求）、TPM 与 RPD（每日请求）上限；同时免费层服务条款允许 Google 将输入输出用于产品改进与人工抽检。\n\n绑定结算账户进入付费层后，请求数据不再用于训练模型，且并发限额随消费等级提升。生产上线前还需区分 Google AI Studio（Developer API）与 Vertex AI 两条接入路径：两者在企业 SLA、地域节点及 Google Search Grounding 附加费上存在差异。',
      },
    },
    {
      heading: {
        en: 'The 200K long-context threshold and how to stay under it',
        zh: '200K 长上下文加价阈值与避坑策略',
      },
      body: {
        en: 'Flagship Gemini Pro models publish two pricing tiers: standard prompts (<= 200K input tokens) and long-context prompts (> 200K input tokens). When a single request crosses 200K tokens, the higher rate applies to all tokens in that request—not just the excess above 200K.\n\nRaw PDFs converted to page images or uncleaned HTML dumps can silently push a 90-page document past 200K tokens. Converting born-digital PDFs, DOCX files, and web articles to clean Markdown via toolkit.fun/document-to-markdown before calling Gemini typically trims 35%–60% of input bloat, frequently keeping requests safely inside the standard pricing tier.',
        zh: 'Gemini Pro 旗舰系列通常按「≤ 200K 输入 Token」与「> 200K 输入 Token」分档计价。一旦单次请求跨过 200K 门槛，整条请求的输入与输出都会按更高的长上下文费率结算，而非仅对超出部分加价。\n\n把几十页 PDF 直接转图片或塞入未经清洗的网页 HTML，很容易在无意间突破 200K 线。调用前先用姐妹工具 toolkit.fun/document-to-markdown 将文档转为干净 Markdown，通常能削减 35%–60% 无效体量，把大量长文档拉回标准费率区间。',
      },
    },
    {
      heading: {
        en: 'Reproducible budget math: Context Caching + Batch API',
        zh: '可复算预算公式：Context Caching 与 Batch 5 折叠加',
      },
      body: {
        en: 'Let I, C, and O denote a Gemini model’s live standard input, cached-input, and output prices per 1M tokens from the table above. For a workload running 50,000 requests per month with 12,000 average input tokens (600M input total) and 800 output tokens (40M output total), uncached real-time spend is 600 × I + 40 × O.\n\nWith 70% Context Caching hit rate on a shared document or system prefix, monthly input drops to 180 × I + 420 × C (plus modest cache storage fees per hour of TTL). For offline document extraction or summarization that tolerates asynchronous completion, routing through Gemini Batch API cuts token rates by 50% compared to standard synchronous pricing. Test live channel numbers directly in our PDF Summarization or RAG Document Q&A calculator.',
        zh: '设上方实时表中某 Gemini 模型的普通输入、缓存输入与输出每百万 Token 单价分别为 I、C、O。假设某业务月调用 50,000 次、平均输入 12,000 Token（月总输入 6 亿）、输出 800 Token（月总输出 4,000 万），无缓存实时调用月费 = 600 × I + 40 × O。\n\n若对共享知识库前缀或系统提示词开启 Context Caching 并达到 70% 命中率，输入费用降至 180 × I + 420 × C（外加少量按小时计费的缓存存储费）。对离线批量文档抽取或总结任务，改走 Gemini Batch API 可在标准价基础上直接享 50% 折扣。你可以直接打开本站计算器代入实时报价验算。',
      },
    },
  ],
  faqs: [
    {
      question: {
        en: 'Does Google Gemini API have a free tier without a credit card?',
        zh: 'Google Gemini API 免费层需要绑定信用卡吗？',
      },
      answer: {
        en: 'Google AI Studio offers a Free tier for eligible regions without enabling Cloud Billing, subject to strict RPM/RPD limits and product-improvement data usage terms. Production workloads requiring higher throughput and zero-training privacy must enable Paid billing.',
        zh: '在支持地区，Google AI Studio 提供无需绑定结算账户即可试用的免费层，但受限于较低的 RPM/RPD 速率上限，且输入可能用于改进产品。需要高并发与隐私不用于训练的生产环境应开启付费层。',
      },
    },
    {
      question: {
        en: 'How does the 200K long-context price tier work on Gemini Pro models?',
        zh: 'Gemini Pro 的 200K 长上下文加价是只对超出部分加价吗？',
      },
      answer: {
        en: 'No. When a single prompt exceeds 200K input tokens on tiered Gemini Pro models, the higher long-context rate applies to the entire prompt and response for that request. Keeping prompts under 200K via Markdown preprocessing or chunking avoids the rate jump.',
        zh: '不是。在分档计价的 Gemini Pro 模型上，只要单次输入超过 200K Token，该次请求的全部输入与输出 Token 均按高档费率计费。通过转 Markdown 清洗或合理切分控制在 200K 以内可有效避开加价。',
      },
    },
    {
      question: {
        en: 'Should I call Gemini directly through Google AI Studio or via OpenRouter?',
        zh: '调用 Gemini 应该直连 Google 官方还是走 OpenRouter？',
      },
      answer: {
        en: 'Direct Google AI Studio or Vertex AI gives full access to Context Caching, Batch 50% discounts, and official SLAs without aggregator top-up fees. OpenRouter is convenient for unified multi-model routing, instant fallback, and single-invoice billing when comparing Gemini alongside Claude, GPT, and DeepSeek.',
        zh: '直连 Google AI Studio 或 Vertex AI 可完整使用 Context Caching、Batch 5 折与官方 SLA，且无聚合平台充值手续费；若业务需要统一接口在 Gemini、Claude、GPT 与 DeepSeek 之间动态切换或容灾，OpenRouter 接入更省事。',
      },
    },
    {
      question: {
        en: 'Are Gemini thinking tokens billed as output tokens?',
        zh: 'Gemini 的思考（Thinking）Token 怎么计费？',
      },
      answer: {
        en: 'Yes. On Gemini models with thinking enabled, internal reasoning tokens are billed at the output token rate even when hidden from the final answer. Setting an explicit thinking budget prevents runaway output costs on simple extraction tasks.',
        zh: '是的。开启思考模式的 Gemini 模型会将内部推理过程按输出 Token 单价计费（即便最终界面隐藏了思考链）。对于简单抽取或分类任务，显式配置 thinking budget 可以避免输出账单失控。',
      },
    },
  ],
  sources: [
    {
      label: { en: 'Google Gemini API official pricing documentation', zh: 'Google Gemini API 官方价格文档' },
      url: 'https://ai.google.dev/gemini-api/docs/pricing',
    },
    {
      label: { en: 'Vertex AI generative models pricing', zh: 'Google Cloud Vertex AI 官方报价' },
      url: 'https://cloud.google.com/vertex-ai/generative-ai/pricing',
    },
  ],
  relatedLinks: [
    {
      label: { en: 'OpenRouter pricing & aggregator fee guide', zh: 'OpenRouter 收费机制与直连对比指南' },
      url: { en: '/en/guides/openrouter-pricing-guide', zh: '/zh/guides/openrouter-pricing-guide' },
    },
    {
      label: { en: 'PDF & Document to Markdown token savings guide', zh: 'PDF/文档转 Markdown 降 Token 指南' },
      url: { en: '/en/guides/llm-document-parsing-token-cost', zh: '/zh/guides/llm-document-parsing-token-cost' },
    },
    {
      label: { en: 'PDF Summarization API Cost Calculator', zh: 'PDF 长文档总结 API 成本计算器' },
      url: { en: '/en/calculator/pdf-summarization', zh: '/zh/calculator/pdf-summarization' },
    },
  ],
};

export const openrouterPricingGuide: PricingGuide = {
  slug: 'openrouter-pricing-guide',
  title: {
    en: 'OpenRouter Pricing & Fees Guide: Direct API vs Aggregator Cost & BYOK',
    zh: 'OpenRouter 价格与手续费指南：官方直连 vs 聚合渠道差价与 BYOK',
  },
  description: {
    en: 'How OpenRouter pricing works across DeepSeek, Claude, GPT, and Gemini: pass-through token rates, credit purchase fees, BYOK rules, and when direct vendor APIs save more.',
    zh: '全面拆解 OpenRouter 计费机制：模型透传单价、充值平台服务费、BYOK 自带密钥费用，以及在 DeepSeek / Claude / GPT / Gemini 上何时走聚合、何时走官方直连更省钱。',
  },
  intro: {
    en: 'OpenRouter lets developers call hundreds of models from OpenAI, Anthropic, Google, DeepSeek, Qwen, and open-weight hosts through one OpenAI-compatible endpoint. While OpenRouter passes through upstream provider token prices without per-token markup, real total cost still differs from direct APIs because of credit top-up fees, BYOK rules, prompt-caching support differences across sub-providers, and regional access.',
    zh: 'OpenRouter 允许开发者通过一个兼容 OpenAI 协议的接口调用 OpenAI、Anthropic、Google、DeepSeek、Qwen 与多家开源算力厂商的模型。虽然 OpenRouter 对模型 Token 单价本身采用透传不加价机制，但实际总成本仍会因充值手续费、BYOK 规则、不同底层算力商对缓存/Batch 的支持差异而与官方直连有所不同。',
  },
  queryPatterns: ['%deepseek%', '%claude-sonnet%', '%gpt-5%', '%gemini%'],
  providerSlugs: ['openrouter'],
  publishedAt: REVIEW_DATE,
  updatedAt: REVIEW_DATE,
  reviewedAt: REVIEW_DATE,
  summary: {
    conclusion: {
      en: 'OpenRouter passes through underlying provider token prices with 0% token markup, collecting its margin via credit purchase / platform fees. It wins for multi-model routing, rapid fallback, and unified billing—while high-volume single-vendor workloads often save more via direct Batch APIs and enterprise commitments.',
      zh: 'OpenRouter 对底层渠道 Token 单价本身 0% 加价，通过充值服务费/平台费盈利。它在多模型路由、自动容灾与统一账单场景效率最高；而单一主力模型的高频批量业务，走官方直连（叠加 Batch 5 折与完整缓存）往往总成本更低。',
    },
    keyFacts: [
      {
        en: 'Token rates are pass-through from the selected upstream inference provider, so two routes for the same open-weight model can carry very different prices.',
        zh: 'Token 单价由实际命中的底层算力提供商决定，同一款开源模型在不同路由节点上的单价与速度可能差距显著。',
      },
      {
        en: 'Compare total landed cost—including credit purchase fees and whether your target sub-provider supports Prompt Caching or Zero Data Retention.',
        zh: '核算真实落地成本时，需把充值手续费以及目标底层节点是否支持 Prompt Caching 与零数据留存（ZDR）一并计入。',
      },
      {
        en: 'Use aiplans.dev provider A vs B pages to compare OpenRouter directly against DeepSeek, Together AI, and official channels.',
        zh: '可通过本站渠道对比页直接对比 OpenRouter 与 DeepSeek 官方、Together AI 等渠道的实时价差。',
      },
    ],
  },
  sections: [
    {
      heading: {
        en: 'Pass-through token pricing vs platform purchase fees',
        zh: '透传 Token 单价与充值平台费：真实成本怎么算？',
      },
      body: {
        en: 'Unlike resellers that mark up per-million token rates silently, OpenRouter publishes the exact per-token rate billed by each upstream provider (such as Anthropic, Google, DeepSeek, Together, Fireworks, or DeepInfra). Instead, OpenRouter charges a transparent platform fee when purchasing credits (and publishes separate fee rules for Bring Your Own Key / BYOK usage beyond free allowances).\n\nWhen evaluating total spend, multiply expected monthly token usage by the effective credit-purchase overhead and check whether the specific provider route honors prompt caching—missing a 75% cache discount on an agent loop can cost far more than a single-digit platform fee.',
        zh: '与暗中加价的第三方中转不同，OpenRouter 会透明展示每个底层提供商（如 Anthropic、Google、DeepSeek、Together、Fireworks、DeepInfra 等）的每百万 Token 透传单价，并在购买 Credits 时收取透明的平台服务费（BYOK 自带密钥在免费额度之外亦有公开费率规则）。\n\n因此核算总账单时，不能只看标价是否一致，还要结合充值费率与底层节点是否完整透传 Prompt Caching：在多轮 Agent 场景下，漏掉 75% 缓存折价带来的成本差距往往远大于几个百分点的充值手续费。',
      },
    },
    {
      heading: {
        en: 'Provider routing for open-weight models (DeepSeek, Qwen, Llama)',
        zh: '开源模型的多算力节点路由：低价、速度与零留存权衡',
      },
      body: {
        en: 'For open-weight models like DeepSeek and Qwen, OpenRouter can route requests across multiple hosts with different quantization, context limits, throughput, and privacy policies. Routing strictly by price can sometimes hit slower or quantized endpoints; conversely, pinning Zero Data Retention (ZDR) or high-throughput providers can raise per-token cost above the lowest-listed route.\n\nBefore locking a production route, compare OpenRouter against direct official APIs and dedicated open-model hosts on our live provider comparison pages.',
        zh: '对于 DeepSeek、Qwen 等开源模型，OpenRouter 背后往往挂接了多家算力商，各自在量化精度、上下文上限、吞吐速度与隐私留存策略上存在差异。如果只按低价优先路由，可能命中低速或量化节点；若开启零数据留存（ZDR）或锁定高速节点，实际单价又会高于价格排序靠前的节点。\n\n生产锁路由前，建议结合本站实时渠道对比页，把 OpenRouter 与官方直连及专用开源推理平台并排核对。',
      },
    },
    {
      heading: {
        en: 'When to use OpenRouter vs direct vendor APIs',
        zh: '什么时候选 OpenRouter，什么时候切回官方直连？',
      },
      body: {
        en: 'Choose OpenRouter when your product supports model switching, needs automatic failover across regions/providers, wants one invoice for 5+ vendors, or needs fast access to newly released models without setting up separate billing accounts.\n\nSwitch high-volume workloads to direct official APIs once monthly spend concentrates on one or two models and you need asynchronous Batch API 50% discounts, enterprise BAAs/DPAs, or direct committed-use tiers.',
        zh: '当你的产品需要支持用户切换多模型、需要跨供应商自动故障转移、希望用一张账单覆盖 5 家以上厂商，或想第一时间尝鲜新模型而不想逐家开户时，OpenRouter 是极高效率的选择。\n\n当月度消费高度集中在 1–2 款主力模型，且需要官方异步 Batch 5 折、企业合规协议（DPA/BAA）或大客户阶梯折扣时，切回官方直连（或通过 BYOK 混合路由）通常更省钱。',
      },
    },
  ],
  faqs: [
    {
      question: {
        en: 'Does OpenRouter mark up model token prices?',
        zh: 'OpenRouter 会对模型 Token 单价加价吗？',
      },
      answer: {
        en: 'OpenRouter passes through upstream provider token rates at 0% token markup and collects revenue through credit purchase fees and published BYOK platform fees. Check OpenRouter’s official pricing docs for current credit and BYOK fee schedules.',
        zh: 'OpenRouter 对底层渠道的 Token 单价本身实行 0% 透传，主要通过 Credits 充值平台费及公开的 BYOK 服务费盈利。最新充值与 BYOK 费率请以 OpenRouter 官方文档为准。',
      },
    },
    {
      question: {
        en: 'Does Prompt Caching work through OpenRouter?',
        zh: '通过 OpenRouter 调用还能享受 Prompt Caching 吗？',
      },
      answer: {
        en: 'Yes on supported upstream providers (such as Anthropic, OpenAI, Google, and DeepSeek), though exact cache-control syntax and sticky provider routing matter so repeated turns hit the same upstream cache. Verify cache hits in OpenRouter generation metadata.',
        zh: '在支持缓存的底层渠道（如 Anthropic、OpenAI、Google、DeepSeek 等）上可用，但需要注意遵循对应缓存标记格式并保持路由稳定（避免请求漂移到不同底层节点导致缓存未命中），建议在生成日志中核验缓存命中率。',
      },
    },
    {
      question: {
        en: 'Is OpenRouter cheaper than DeepSeek or Together AI directly?',
        zh: 'OpenRouter 比直连 DeepSeek 或 Together AI 更便宜吗？',
      },
      answer: {
        en: 'Token rates match the underlying provider, so direct accounts avoid credit-purchase fees and unlock vendor-specific Batch or off-peak discounts. Use our DeepSeek vs OpenRouter and OpenRouter vs Together AI live comparison pages to inspect exact per-model spreads.',
        zh: '由于 Token 为透传价，官方直连可省去充值手续费并完整享受官方 Batch 或错峰优惠；OpenRouter 的优势在于多节点比价与统一容灾。可直接打开本站 DeepSeek vs OpenRouter 与 OpenRouter vs Together AI 页面对比实时单价。',
      },
    },
  ],
  sources: [
    {
      label: { en: 'OpenRouter official documentation: Pricing & Credits', zh: 'OpenRouter 官方文档：计费与 Credits 说明' },
      url: 'https://openrouter.ai/docs/faq#how-does-pricing-work',
    },
    {
      label: { en: 'OpenRouter Provider Routing & Zero Data Retention', zh: 'OpenRouter 供应商路由与零数据留存说明' },
      url: 'https://openrouter.ai/docs/features/provider-routing',
    },
  ],
  relatedLinks: [
    {
      label: { en: 'Compare DeepSeek vs OpenRouter live pricing', zh: '实时对比：DeepSeek 官方 vs OpenRouter' },
      url: { en: '/en/compare/providers/deepseek-vs-openrouter', zh: '/zh/compare/providers/deepseek-vs-openrouter' },
    },
    {
      label: { en: 'Compare OpenRouter vs Together AI live pricing', zh: '实时对比：OpenRouter vs Together AI' },
      url: { en: '/en/compare/providers/openrouter-vs-together-ai', zh: '/zh/compare/providers/openrouter-vs-together-ai' },
    },
    {
      label: { en: 'Gemini API pricing guide', zh: 'Gemini API 价格与计费指南' },
      url: { en: '/en/guides/gemini-api-pricing', zh: '/zh/guides/gemini-api-pricing' },
    },
  ],
};

export const mcpAgentApiCostGuide: PricingGuide = {
  slug: 'mcp-agent-api-cost-guide',
  title: {
    en: 'MCP & AI Agent API Cost Guide: Multi-Turn Token Math & Markdown Savings',
    zh: 'MCP 与 AI Agent 工作流 API 成本指南：多轮调用 Token 膨胀与降本方案',
  },
  description: {
    en: 'Why multi-turn MCP and tool-calling agents multiply input token spend—and how Prompt Caching, lean tool schemas, and Markdown document preprocessing cut monthly agent API bills.',
    zh: '拆解 MCP 与工具调用型 AI Agent 为何会产生数倍输入 Token 膨胀，附多轮累积计费公式、Prompt Caching 缓存优化、工具 Schema 瘦身与文档转 Markdown 预处理降本实操。',
  },
  intro: {
    en: 'A single user task executed by an MCP-enabled AI agent (in Cursor, Claude Desktop, Dify, n8n, or a custom loop) rarely equals one LLM call. Instead, it triggers 6–20 sequential turns where every turn resends the system prompt, all attached MCP tool schemas, conversation history, and every previous tool output. Understanding that quadratic input growth—and shrinking tool payloads before they enter context—is the fastest way to cut production agent bills.',
    zh: '在 Cursor、Claude Desktop、Dify、n8n 或自研 Agent 循环中，用户发出的一个任务往往不是 1 次大模型调用，而是 6–20 轮连续推理：每一轮都会重复发送系统提示词、全部挂载的 MCP 工具 Schema、历史对话以及前序工具返回结果。搞清这种「二次方级」输入膨胀公式，并在源头压缩文档与工具返回体量，是降低 Agent 线上账单最有效的方法。',
  },
  queryPatterns: ['%claude-sonnet%', '%gpt-5%', '%deepseek%', '%gemini%'],
  providerSlugs: ['anthropic', 'openai', 'deepseek'],
  publishedAt: REVIEW_DATE,
  updatedAt: REVIEW_DATE,
  reviewedAt: REVIEW_DATE,
  summary: {
    conclusion: {
      en: 'In an N-turn MCP agent run, every bloated tool result (raw HTML, verbose JSON, or uncleaned PDF dumps) is paid for on every subsequent turn. Trimming tool outputs to clean Markdown (35%–60% smaller) and maintaining 65%–85% Prompt Cache hits routinely halves monthly agent spend.',
      zh: '在 N 轮 MCP Agent 执行中，工具返回的每一份冗余内容（原始 HTML、冗长 JSON 或脏 PDF 文本）都会在后续每一轮被反复计费。将文档工具输出压为干净 Markdown（省 35%–60%）并保持 65%–85% 提示词缓存命中，常可将月度 Agent API 费用腰斩。',
    },
    keyFacts: [
      {
        en: 'Attaching 50+ flat MCP tool definitions can add 10,000+ input tokens to turn 1 before the user even asks a question; meta-tool discovery patterns avoid that tax.',
        zh: '一次性挂载 50+ 扁平 MCP 工具定义，开场第一轮就会白耗上万输入 Token；采用元工具检索（meta-tool）模式可大幅瘦身。',
      },
      {
        en: 'Every 10K extra tokens dumped by a file-read or web-fetch tool on turn 2 gets re-billed across turns 3..12 unless summarized or converted to clean Markdown.',
        zh: '第 2 轮文件读取或网页抓取工具多吐出的 1 万 Token，会在第 3–12 轮被重复计费 10 次；先转干净 Markdown 可在源头阻断滚雪球。',
      },
      {
        en: 'Hosted MCP document converters like toolkit.fun/document-to-markdown return clean GFM Markdown directly to Cursor, Claude Desktop, and agent workflows.',
        zh: '使用托管 MCP 文档转换工具（如 toolkit.fun/document-to-markdown）可直接向 Cursor、Claude Desktop 与工作流返回精简 GFM Markdown。',
      },
    ],
  },
  sections: [
    {
      heading: {
        en: 'The multi-turn compounding formula for MCP agents',
        zh: 'MCP Agent 多轮调用的 Token 滚雪球公式',
      },
      body: {
        en: 'Suppose an agent starts with S tokens of system instructions and MCP tool schemas, executes N turns, and appends an average of D tokens (tool output + assistant step) on each turn. Total input tokens across the task are approximately N × S + D × N × (N − 1) / 2.\n\nNotice the N² term on D: if an early web-fetch or PDF-read tool injects 20,000 tokens of noisy HTML or raw layout tags into a 10-turn workflow, that single bloated tool output generates 20,000 × 9 = 180,000 cumulative input tokens before the task finishes. Converting the same source to clean Markdown (cutting payload size by 45% to 11,000 tokens) eliminates 81,000 cumulative input tokens in just one agent run.',
        zh: '设 Agent 初始系统提示词与 MCP 工具 Schema 共占 S Token，完成一次任务共跑 N 轮，每轮新增工具返回与助手思考共 D Token，则单次任务的累计输入 Token 约等于：N × S + D × N × (N − 1) / 2。\n\n注意其中 D 乘以了 N² 量级：如果在 10 轮工作流的第 1 轮，网页抓取或 PDF 读取工具吐出了 20,000 Token 的脏 HTML 或版式噪声，后续 9 轮每轮都会重算一次，单单这一份噪声文件就会制造 180,000 累计输入 Token。若先转为干净 Markdown 压缩 45%（降至 11,000 Token），单次任务就能直接砍掉 81,000 无效输入 Token。',
      },
    },
    {
      heading: {
        en: 'Three high-leverage levers: Prompt Caching, meta-tool MCP, and Markdown outputs',
        zh: '三大高杠杆降本手段：前缀缓存、元工具 MCP 与 Markdown 工具输出',
      },
      body: {
        en: 'First, keep system instructions and MCP tool lists byte-identical across turns so providers deliver 65%–85% cached-input reads (avoid injecting live timestamps into the top of the system prompt).\n\nSecond, avoid attaching dozens of unused MCP tools to every prompt; use lazy discovery / meta-tool MCP servers (search_tools -> get_tool -> run_tool) so S stays compact.\n\nThird, ensure document and web tools return clean Markdown instead of raw HTML or unparsed file dumps—for example, calling a dedicated MCP tool like document_to_markdown on toolkit.fun/document-to-markdown (including Pro high-accuracy mode for complex PDF tables and scans) keeps every downstream turn concise.',
        zh: '第一，保持系统提示词与工具定义在多轮间字节级稳定（切忌在顶部塞入动态时间戳），以便稳定触发 65%–85% 的 Prompt Caching 缓存读取折价。\n\n第二，避免把几十上百个低频 MCP 工具全量塞进上下文；优先选用支持按需发现的元工具模式（search_tools → get_tool → run_tool）压低基础 Schema 体积 S。\n\n第三，让文档与网页工具默认返回干净 Markdown 而非原始 HTML 或脏文本——例如直接接入 toolkit.fun/document-to-markdown 托管 MCP（含面向复杂 PDF 表格与扫描件的高精度模式），从源头缩小每轮上下文滚雪球体积。',
      },
    },
    {
      heading: {
        en: 'Model routing: pair cheap tool-orchestration turns with flagship synthesis',
        zh: '分层路由策略：轻量模型做工具调度，旗舰模型做最终综合',
      },
      body: {
        en: 'Not every turn in an MCP workflow needs the most expensive flagship model. Routine steps—such as deciding which search query to run, extracting fields from a converted Markdown table, or formatting JSON arguments—run reliably on Flash/Mini or DeepSeek-class models at a fraction of flagship rates.\n\nReserving flagship Claude or GPT models for final synthesis, complex architectural planning, or high-stakes code edits routinely cuts blended workflow cost by 40%–70%. Model your exact turn volume and cache rate in our MCP & AI Agent Workflow cost calculator.',
        zh: 'MCP 工作流里并非每一轮都需要最贵的旗舰模型。常规步骤（如拆解检索关键词、从干净 Markdown 表格抽取字段、拼装工具 JSON 参数）交给 Flash / Mini 或 DeepSeek 系列即可稳定胜任，单价仅为旗舰模型的几分之一。\n\n将 Claude / GPT 旗舰模型留给最终综合决策、复杂规划或核心代码修改，通常可将整体工作流混合成本再降 40%–70%。你可以打开本站「MCP 与 AI Agent 工作流」场景计算器直接代入日调用轮次测算。',
      },
    },
  ],
  faqs: [
    {
      question: {
        en: 'Why are AI agent API bills so much higher than single-turn chat estimates?',
        zh: '为什么 AI Agent 的实际 API 账单比单轮问答估算高出好几倍？',
      },
      answer: {
        en: 'Because an agent loops 6–20 times per task and resends the entire growing transcript plus tool schemas on every turn. Even a modest 2,000-token tool response paid across 10 subsequent turns adds 20,000 input tokens per task.',
        zh: '因为 Agent 完成一个任务通常会循环调用 6–20 轮，每轮都会重传完整工具 Schema 与不断增长的上下文历史。哪怕工具多返回 2,000 Token，在后续 10 轮里也会累加出 20,000 输入 Token。',
      },
    },
    {
      question: {
        en: 'How much does Prompt Caching save on MCP agent workflows?',
        zh: 'Prompt Caching 在 MCP Agent 工作流里能省多少钱？',
      },
      answer: {
        en: 'When system prompts, tool schemas, and prior turns stay immutable, multi-turn agent loops typically achieve 65%–85% cached input reads. On channels offering 75%–90% cache-read discounts, that cuts effective input spend dramatically—provided you do not bust the prefix between turns.',
        zh: '当系统提示词、工具列表与前序历史保持不变时，多轮 Agent 通常能达到 65%–85% 的缓存读取占比。在提供 75%–90% 缓存读取折扣的渠道上，只要不破坏前缀稳定性，有效输入成本可大幅下降。',
      },
    },
    {
      question: {
        en: 'How does converting PDFs or web pages to Markdown help an MCP agent?',
        zh: '给 MCP Agent 接入「文档/网页转 Markdown」工具为什么能省钱？',
      },
      answer: {
        en: 'Converting raw PDFs, Office files, or web pages into clean Markdown before injecting them into the agent transcript cuts tool-output tokens by 35%–60%—and because agent turns resend prior tool outputs repeatedly, that single cleanup multiplies across every remaining turn in the run.',
        zh: '把原始 PDF、Office 文件或网页转为干净 Markdown 再放进 Agent 对话，单份文件即可少耗 35%–60% Token；而在多轮循环中，这份精简收益会在后续每一轮重复放大。',
      },
    },
  ],
  sources: [
    {
      label: { en: 'Model Context Protocol (MCP) specification', zh: 'Model Context Protocol（MCP）官方协议规范' },
      url: 'https://modelcontextprotocol.io/specification',
    },
    {
      label: { en: 'Anthropic Prompt Caching & tool-use pricing documentation', zh: 'Anthropic 官方 Prompt Caching 与工具调用计费文档' },
      url: 'https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching',
    },
  ],
  relatedLinks: [
    {
      label: { en: 'MCP & AI Agent Workflow API Cost Calculator', zh: 'MCP 与 AI Agent 工作流 API 成本计算器' },
      url: { en: '/en/calculator/mcp-agent-workflow', zh: '/zh/calculator/mcp-agent-workflow' },
    },
    {
      label: { en: 'PDF & Document to Markdown token savings guide', zh: 'PDF/文档转 Markdown 降 Token 指南' },
      url: { en: '/en/guides/llm-document-parsing-token-cost', zh: '/zh/guides/llm-document-parsing-token-cost' },
    },
    {
      label: { en: 'Scanned PDF OCR & Extraction Cost Calculator', zh: '扫描件 PDF OCR 与提取成本计算器' },
      url: { en: '/en/calculator/ocr-pdf-extraction', zh: '/zh/calculator/ocr-pdf-extraction' },
    },
  ],
};
