import { isDuplicateModelSlug, JUNK_MODEL_SLUGS } from './duplicate-model-slugs';
import type { GroupedProduct } from './grouped-products';
import { selectVendorLeaders } from './flagship-models';
import { isPrimaryModelVariant } from './model-freshness';
import type { Locale } from './seo';

export type CalculatorScenarioSlug =
  | 'rag-document-qa'
  | 'pdf-summarization'
  | 'coding-agent'
  | 'customer-support-bot'
  | 'batch-translation'
  | 'china-api-cost'
  | 'mcp-agent-workflow'
  | 'ocr-pdf-extraction';

type LocalizedText = Record<Locale, string>;

export interface CalculatorScenarioDefaults {
  period: 'day' | 'month';
  requestsPerDay: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  cacheHitRate: number;
  batchRate: number;
  chinaOnly: boolean;
}

export interface CalculatorScenarioFaq {
  question: LocalizedText;
  answer: LocalizedText;
}

export interface CalculatorScenarioRelatedLink {
  path: string;
  label: LocalizedText;
}

export interface CalculatorScenario {
  slug: CalculatorScenarioSlug;
  shortLabel: LocalizedText;
  title: LocalizedText;
  metaDescription: LocalizedText;
  h1: LocalizedText;
  intro: LocalizedText;
  assumptionsNote: LocalizedText;
  defaults: CalculatorScenarioDefaults;
  strongToolkitFun: boolean;
  preferredModelPatterns?: readonly string[];
  faqs: readonly CalculatorScenarioFaq[];
  relatedLinks: readonly CalculatorScenarioRelatedLink[];
}

export interface CalculatorScenarioInitialState {
  period: 'day' | 'month';
  requests: number;
  inputTokens: number;
  outputTokens: number;
  cacheRate: number;
  batchRate: number;
  region: 'all' | 'china' | 'global';
  modelSlugs: string[];
}

export const CALCULATOR_SCENARIO_SLUGS: readonly CalculatorScenarioSlug[] = [
  'rag-document-qa',
  'pdf-summarization',
  'coding-agent',
  'customer-support-bot',
  'batch-translation',
  'china-api-cost',
  'mcp-agent-workflow',
  'ocr-pdf-extraction',
] as const;

export const CALCULATOR_SCENARIOS: Record<CalculatorScenarioSlug, CalculatorScenario> = {
  'rag-document-qa': {
    slug: 'rag-document-qa',
    shortLabel: {
      en: 'RAG Document Q&A',
      zh: 'RAG 文档问答',
    },
    title: {
      en: 'RAG Document Q&A API Cost Calculator · Monthly Token Budget',
      zh: 'RAG 文档问答 API 成本计算器 · 按日请求与检索片段估算月费',
    },
    metaDescription: {
      en: 'Estimate monthly LLM API costs for RAG document Q&A workloads (2,000 req/day, 8,000 input + 600 output tokens, 40% cache hit). Compare models across channels and see Markdown preprocessing savings.',
      zh: '按 RAG 文档问答典型负载（每日 2,000 次请求、8,000 输入 + 600 输出 Token、40% 缓存命中）估算主流模型月度 API 费用，并测算文档转 Markdown 后的输入降本空间。',
    },
    h1: {
      en: 'RAG Document Q&A API Cost Calculator',
      zh: 'RAG 文档问答 API 成本估算',
    },
    intro: {
      en: 'Retrieval-Augmented Generation (RAG) prompts are heavily input-bound: system instructions plus top-k retrieved chunks routinely reach 6,000–12,000 input tokens while answers stay around 400–800 output tokens. Adjust the preset below to compare live channel rates and see how prompt caching and clean Markdown preprocessing shrink your monthly bill.',
      zh: 'RAG 知识库问答属于典型的重输入负载：系统提示词加上 Top-K 召回文档片段通常达到 6,000–12,000 输入 Token，而回答仅约 400–800 输出 Token。下方已预填典型参数，可即时对比多渠道实时报价，并查看缓存命中与文档转 Markdown 预处理带来的降本幅度。',
    },
    assumptionsNote: {
      en: 'Preset baseline: 2,000 queries/day (~60K/month), 8,000 avg input tokens (system prompt + 5–8 retrieved chunks), 600 avg output tokens, 40% prompt cache hit rate on shared instructions/hot chunks, 0% batch.',
      zh: '预设口径：每日 2,000 次问答（月约 6 万次），单次平均 8,000 输入 Token（系统提示词 + 5–8 个召回切片），600 输出 Token，公共前缀与高频知识片段缓存命中率 40%，实时交互 0% Batch。',
    },
    defaults: {
      period: 'day',
      requestsPerDay: 2000,
      avgInputTokens: 8000,
      avgOutputTokens: 600,
      cacheHitRate: 40,
      batchRate: 0,
      chinaOnly: false,
    },
    strongToolkitFun: true,
    preferredModelPatterns: ['gpt-5', 'claude-sonnet', 'gemini', 'deepseek'],
    faqs: [
      {
        question: {
          en: 'Why do input tokens dominate RAG document Q&A API bills?',
          zh: '为什么 RAG 文档问答的 API 账单主要由输入 Token 决定？',
        },
        answer: {
          en: 'In a typical RAG call, retrieved passages account for 85%–95% of total tokens (for example, 8,000 input vs 600 output tokens). Even when output rates per million tokens are 3×–5× higher than input rates, input volume still drives most of the monthly invoice—making chunk hygiene and prompt caching the highest-leverage levers.',
          zh: '典型 RAG 请求中，召回片段往往占总 Token 的 85%–95%（例如 8,000 输入对 600 输出）。即便输出单价是输入的 3–5 倍，绝对体量仍让输入成本占大头，因此精简切片噪声与提升前缀缓存命中率是最有效的降本手段。',
        },
      },
      {
        question: {
          en: 'How much can converting PDFs or HTML to Markdown save in a RAG pipeline?',
          zh: 'RAG 入库前把 PDF / 网页转成干净 Markdown 能省多少 Token？',
        },
        answer: {
          en: 'Raw HTML, Word XML, and poorly extracted PDFs carry repeated headers, layout wrappers, and boilerplate that inflate chunk length. Normalizing source files into structured Markdown before chunking typically trims input tokens by 35%–60% without removing semantic headings or tables.',
          zh: '原始 HTML、Word XML 或直接抽取的 PDF 往往夹杂页眉页脚、样式标签和冗余空行。在切分入库前先转成结构化 Markdown，通常可减少 35%–60% 的输入 Token，同时保留标题层级与表格结构。',
        },
      },
      {
        question: {
          en: 'Does prompt caching work well for RAG workloads?',
          zh: 'Prompt Caching 提示词缓存对 RAG 场景有用吗？',
        },
        answer: {
          en: 'Yes, when you place static system instructions, tool schemas, and frequently referenced policy/document prefixes at the start of the prompt. Dynamic per-query chunks placed after the static prefix still bill at standard input rates, so a 30%–50% cache hit rate is a realistic starting assumption.',
          zh: '有效。把固定的系统指令、工具定义以及高频公共背景文档放在提示词最前面，可稳定命中缓存读取折扣；每次随问题变化的动态召回片段仍按普通输入计费，因此 30%–50% 是较务实的初始命中率假设。',
        },
      },
      {
        question: {
          en: 'Are embedding and vector-database costs included in this calculator?',
          zh: '本计算器的估算包含向量化（Embedding）和向量数据库费用吗？',
        },
        answer: {
          en: 'No. This calculator covers LLM generation token costs (input, cached input, output, and optional batch discounts). Embedding and reranking APIs are billed separately; you can inspect their current rate cards on the Embedding Models and Rerank Models pages.',
          zh: '不包含。本页仅计算生成模型的推理 Token 成本（普通输入、缓存输入、输出及可选 Batch 折扣）。Embedding 与 Rerank API 单独计费，可在站内 Embedding / Rerank 模型定价页另行核对。',
        },
      },
    ],
    relatedLinks: [
      {
        path: '/guides/llm-document-parsing-token-cost',
        label: {
          en: 'Guide: Cut LLM document parsing & Markdown token costs',
          zh: '指南：PDF/文档喂给 LLM 怎么省钱（解析 API vs 转 Markdown）',
        },
      },
      {
        path: '/embedding-models',
        label: {
          en: 'Compare Embedding model API prices',
          zh: '对比 Embedding 向量模型 API 价格',
        },
      },
      {
        path: '/rerank-models',
        label: {
          en: 'Compare Rerank model API prices',
          zh: '对比 Rerank 重排模型 API 价格',
        },
      },
    ],
  },

  'pdf-summarization': {
    slug: 'pdf-summarization',
    shortLabel: {
      en: 'PDF Summarization',
      zh: 'PDF 长文档总结',
    },
    title: {
      en: 'PDF & Long-Document Summarization Token Cost Calculator',
      zh: 'PDF / 长文档批量总结 Token 成本计算器 · Batch 与降本测算',
    },
    metaDescription: {
      en: 'Calculate monthly LLM API spend for batch PDF and long-document summarization (500 docs/day, 25,000 input + 1,500 output tokens, 50% Batch). Compare models and Markdown cleanup savings.',
      zh: '按长文档批量总结典型负载（每日 500 份文档、平均 25,000 输入 + 1,500 输出 Token、50% Batch 批处理）对比各模型月费，测算 PDF 转 Markdown 的输入 Token 节省金额。',
    },
    h1: {
      en: 'PDF & Long-Document Summarization Cost Calculator',
      zh: 'PDF / 长文档批量总结 Token 成本估算',
    },
    intro: {
      en: 'Summarizing reports, contracts, and research PDFs sends tens of thousands of input tokens per file while producing concise structured outputs. Because many document pipelines run asynchronously, pairing clean Markdown extraction with 50% Batch API discounts can dramatically cut monthly spend.',
      zh: '研报、合同、论文等 PDF 长文档总结单次输入往往高达数万 Token，而输出仅为精炼摘要。由于此类任务大多支持异步处理，结合文档转 Markdown 清洗与 50% Batch 批处理折扣，通常能大幅压缩月度 API 支出。',
    },
    assumptionsNote: {
      en: 'Preset baseline: 500 documents/day (~15K/month), 25,000 avg input tokens per document, 1,500 avg summary output tokens, 10% cache hit rate (shared prompt template), 50% asynchronous Batch share.',
      zh: '预设口径：每日处理 500 份长文档（月约 1.5 万份），单份平均 25,000 输入 Token、1,500 输出 Token，公共摘要指令缓存命中率 10%，异步 Batch 请求比例 50%。',
    },
    defaults: {
      period: 'day',
      requestsPerDay: 500,
      avgInputTokens: 25000,
      avgOutputTokens: 1500,
      cacheHitRate: 10,
      batchRate: 50,
      chinaOnly: false,
    },
    strongToolkitFun: true,
    preferredModelPatterns: ['gemini', 'gpt-5', 'claude-sonnet', 'kimi'],
    faqs: [
      {
        question: {
          en: 'How many tokens is a typical 20-page PDF report?',
          zh: '一份 20 页的 PDF 报告大概有多少输入 Token？',
        },
        answer: {
          en: 'A text-dense 20-page PDF typically spans 12,000–25,000 tokens in English or Chinese depending on tokenizer efficiency, tables, and formatting artifacts. If you pass raw page images or uncleaned PDF dumps directly, token consumption can climb even higher.',
          zh: '一份图文适中的 20 页 PDF 文本通常在 12,000–25,000 Token 左右（受分词器效率、表格及排版噪声影响）。如果直接传入高分辨率页面图片或未经清洗的原始结构，Token 消耗会进一步放大。',
        },
      },
      {
        question: {
          en: 'Why does PDF-to-Markdown preprocessing matter so much for batch summarization?',
          zh: '批量总结 PDF 时，为什么建议先转为干净 Markdown？',
        },
        answer: {
          en: 'In this preset (375M input tokens/month vs 22.5M output tokens/month), input tokens represent over 94% of total volume. Stripping redundant layout artifacts into clean Markdown before calling the LLM typically cuts input tokens by 35%–60%, compounding directly with Batch API discounts.',
          zh: '按本预设（月均 3.75 亿输入 Token 对 2,250 万输出 Token），输入体量占比超过 94%。先把 PDF 清洗为干净 Markdown 通常可砍掉 35%–60% 无效输入 Token，并且与 Batch API 折扣直接叠加生效。',
        },
      },
      {
        question: {
          en: 'Do all API channels support the 50% Batch discount?',
          zh: '所有渠道都支持 50% 的 Batch 批处理折扣吗？',
        },
        answer: {
          en: 'No. Major first-party APIs (such as OpenAI, Anthropic, Google Gemini, and selected domestic clouds) publish asynchronous Batch endpoints with up to 50% off standard token rates, usually with a 24-hour completion SLA. Third-party aggregators may not offer Batch discounts—set Batch share to 0% when comparing interactive-only routes.',
          zh: '不是。OpenAI、Anthropic、Google Gemini 以及部分国内云厂商提供异步 Batch 接口（通常 24 小时内返回，享约 50% 折扣），但不少聚合渠道仅支持实时接口。如仅走实时接口，可将上方 Batch 比例拉至 0%。',
        },
      },
      {
        question: {
          en: 'Should I watch out for long-context tier surcharges on huge documents?',
          zh: '处理超长 PDF 时需要注意长上下文加价档位吗？',
        },
        answer: {
          en: 'Yes. Several flagship models switch to a higher input/output rate once a single prompt crosses 128K, 200K, or 272K tokens. For documents over 100 pages, check the model detail page for context-tier thresholds or split the file into structured Markdown sections.',
          zh: '需要。多款旗舰模型在单次输入超过 128K、200K 或 272K Token 后会触发更高费率档位。遇到百页以上文档，建议在模型详情页核对长上下文阈值，或按 Markdown 章节分段总结。',
        },
      },
    ],
    relatedLinks: [
      {
        path: '/guides/llm-document-parsing-token-cost',
        label: {
          en: 'Guide: Document parsing APIs vs Markdown preprocessing',
          zh: '指南：PDF/文档喂给 LLM 怎么省钱',
        },
      },
      {
        path: '/calculator/rag-document-qa',
        label: {
          en: 'Compare with RAG Document Q&A preset',
          zh: '切换至 RAG 文档问答成本预设',
        },
      },
    ],
  },

  'coding-agent': {
    slug: 'coding-agent',
    shortLabel: {
      en: 'Coding Agent',
      zh: 'AI 编程 Agent',
    },
    title: {
      en: 'AI Coding Agent Token Cost Calculator · Daily API vs Subscription',
      zh: 'AI 编程 Agent 日常 Token 消耗估算 · 按量 API 成本与订阅对比',
    },
    metaDescription: {
      en: 'Estimate monthly API spend for an AI coding agent (300 agent turns/day, 15,000 input + 1,200 output tokens, 75% prompt cache hit). Compare API pay-as-you-go against coding subscriptions.',
      zh: '按 AI 编程 Agent 高缓存多轮负载（每日 300 轮调用、15,000 输入 + 1,200 输出 Token、75% 缓存命中）估算月度 API 账单，并与 Claude Pro / Codex / 国产 Coding Plan 对比。',
    },
    h1: {
      en: 'AI Coding Agent API Token Cost Calculator',
      zh: 'AI 编程 Agent 日常 Token 消耗估算',
    },
    intro: {
      en: 'Autonomous coding agents (Claude Code, Codex CLI, Cline, Roo Code, OpenCode) resend repository context, tool definitions, and growing conversation history on every step. That creates huge input counts—but also very high prompt cache hit rates (65%–90%). Use this preset to see when pay-as-you-go API beats a flat subscription and when a subscription wins.',
      zh: 'Claude Code、Codex CLI、Cline、OpenCode 等编程 Agent 每一步都会携带仓库上下文、工具定义与历史对话，单轮输入很大，但前缀缓存命中率通常高达 65%–90%。通过下方预设可测算真实月度 API 费用，判断按量付费还是包月订阅更划算。',
    },
    assumptionsNote: {
      en: 'Preset baseline: 300 agent API turns/day (~9,000/month, roughly 15–30 coding tasks/day), 15,000 avg input tokens per turn, 1,200 avg output tokens, 75% prompt cache hit rate, 0% batch.',
      zh: '预设口径：每日 300 轮 Agent API 调用（月约 9,000 轮，约合每日 15–30 个编码任务），单轮平均 15,000 输入 Token、1,200 输出 Token，提示词缓存命中率 75%，0% Batch。',
    },
    defaults: {
      period: 'day',
      requestsPerDay: 300,
      avgInputTokens: 15000,
      avgOutputTokens: 1200,
      cacheHitRate: 75,
      batchRate: 0,
      chinaOnly: false,
    },
    strongToolkitFun: false,
    preferredModelPatterns: ['claude-sonnet', 'claude-opus', 'gpt-6', 'deepseek'],
    faqs: [
      {
        question: {
          en: 'Why is the cache hit rate set to 75% for coding agents?',
          zh: '为什么编程 Agent 预设把缓存命中率设为 75%？',
        },
        answer: {
          en: 'In multi-turn coding sessions, system prompts, MCP/tool schemas, and prior turns remain unchanged while only the newest tool output or diff is appended. In practice, agentic sessions commonly observe 70%–90% cached-input reads, which lowers input cost dramatically on channels with published cache-read pricing.',
          zh: '在多轮编程会话中，系统指令、工具定义和历史消息保持不变，仅末尾追加新的工具返回或代码 diff。实际 Agent 会话常出现 70%–90% 的缓存读取占比，在支持缓存读取折价的渠道上能大幅拉低输入费用。',
        },
      },
      {
        question: {
          en: 'When is a flat-rate coding subscription cheaper than paying per API token?',
          zh: '什么情况下包月编程订阅比按量 API 更划算？',
        },
        answer: {
          en: 'Heavy daily agent users frequently consume hundreds of dollars per month at list API prices. Our independent quota-bench measurements show that plans like Claude Pro ($20), Codex Pro 200 ($200), X Ultra ($200), and Volcengine Coding Plan Pro (CNY 200) can deliver roughly 22×–70× their monthly fee in list-price API value under measured workloads—subject to rolling window caps.',
          zh: '高频重度编程用户按 API 标价折算，月消耗常达数百美元。根据本站 quota-bench 有条件实测，Claude Pro（$20）、Codex Pro 200（$200）、X Ultra（$200）及火山方舟 Pro（¥200）在对应测试负载下可折合约 22×–70× 月费的 API 标价用量（受滚动时间窗限制）。',
        },
      },
      {
        question: {
          en: 'What about cache write fees and reasoning tokens?',
          zh: '缓存写入费和思考（Reasoning）Token 会影响实际账单吗？',
        },
        answer: {
          en: 'Yes. Some providers charge a cache-write premium (for example, 1.25× or 2× base input depending on TTL) when initializing a cached prefix, and reasoning models bill internal thinking tokens as output tokens. Treat this calculator as a clean baseline and add margin for long thinking traces.',
          zh: '会。部分厂商对首次缓存写入按基础输入价加价（例如 1.25× 或 2×，视缓存时长而定），且推理模型的内部思考过程按输出 Token 计费。使用深度思考模式时，建议调高「平均输出 Token」留出预算余量。',
        },
      },
    ],
    relatedLinks: [
      {
        path: '/quota-bench',
        label: {
          en: 'See Quota-Bench: measured API value of coding subscriptions',
          zh: '查看订阅额度实测榜（月费倍数排行）',
        },
      },
      {
        path: '/guides/ai-coding-subscriptions-china',
        label: {
          en: 'Guide: AI coding subscriptions comparison for developers',
          zh: '指南：国内开发者 AI 编程订阅对比指南',
        },
      },
      {
        path: '/coding-agents',
        label: {
          en: 'Compare AI Coding Agents catalog',
          zh: '浏览 AI 编程 Agent 对比目录',
        },
      },
    ],
  },

  'customer-support-bot': {
    slug: 'customer-support-bot',
    shortLabel: {
      en: 'Customer Support Bot',
      zh: 'AI 客服机器人',
    },
    title: {
      en: 'AI Customer Support Bot Monthly API Budget Calculator',
      zh: 'AI 客服机器人月度 API 预算计算器 · 高频对话成本对比',
    },
    metaDescription: {
      en: 'Estimate monthly LLM API costs for an AI customer support chatbot (10,000 turns/day, 2,500 input + 350 output tokens, 60% cache hit). Compare lightweight and flagship models.',
      zh: '按 AI 客服机器人典型高频对话负载（每日 10,000 轮对话、2,500 输入 + 350 输出 Token、60% 缓存命中）估算月度 API 预算，对比轻量级与旗舰模型渠道价格。',
    },
    h1: {
      en: 'AI Customer Support Bot Monthly API Calculator',
      zh: 'AI 客服机器人月度 API 预算估算',
    },
    intro: {
      en: 'Production customer support bots handle high daily turn volume with moderate prompt length: a shared policy/persona prompt, short conversation history, and concise 200–450 token replies. Because the system prompt and FAQ rules repeat on every turn, prompt caching combined with fast mini/flash tiers keeps per-ticket cost predictable.',
      zh: '生产级 AI 客服机器人的特点是日请求量高、单轮长度适中：固定的客服规则与人设提示词 + 数轮历史上下文 + 200–450 Token 精简回复。借助共享系统前缀的高缓存命中率与轻量级模型，可将单工单推理成本控制在极低水平。',
    },
    assumptionsNote: {
      en: 'Preset baseline: 10,000 turns/day (~300K turns/month, roughly 60K–100K support tickets/month), 2,500 avg input tokens, 350 avg output tokens, 60% prompt cache hit rate on shared policy instructions, 0% batch.',
      zh: '预设口径：每日 10,000 轮对话（月约 30 万轮，约合 6–10 万通客服会话），单轮平均 2,500 输入 Token、350 输出 Token，固定客服规则缓存命中率 60%，实时响应 0% Batch。',
    },
    defaults: {
      period: 'day',
      requestsPerDay: 10000,
      avgInputTokens: 2500,
      avgOutputTokens: 350,
      cacheHitRate: 60,
      batchRate: 0,
      chinaOnly: false,
    },
    strongToolkitFun: false,
    preferredModelPatterns: ['gpt-5', 'gemini', 'deepseek', 'claude-haiku'],
    faqs: [
      {
        question: {
          en: 'How do multi-turn support conversations affect average input tokens?',
          zh: '多轮客服对话会如何影响单轮平均输入 Token？',
        },
        answer: {
          en: 'Each new customer turn resends the system prompt plus prior turns in the ticket. A 5-turn conversation with a 1,500-token policy prompt and 400 tokens added per turn averages ~2,300–2,500 input tokens per API call—not just the length of the customer’s latest sentence.',
          zh: '用户每追问一轮，API 都需要重新携带系统提示词与前序对话历史。假设系统规则 1,500 Token、每轮新增 400 Token，5 轮会话的平均单次输入约 2,300–2,500 Token，不能只按用户最新一句话的长度估算。',
        },
      },
      {
        question: {
          en: 'Should a support bot route every message to a flagship model?',
          zh: '客服机器人需要把所有问题都交给旗舰大模型吗？',
        },
        answer: {
          en: 'Usually no. Many teams route 80%–90% of routine FAQ and order-status turns to low-latency mini/flash models and escalate only complex refund, policy, or multi-tool tickets to a stronger model. Compare both tiers side by side in the model picker above.',
          zh: '通常不需要。常见做法是将 80%–90% 的常规咨询与订单查询路由给低延迟轻量模型，仅把复杂售后、多工具调用工单升级给旗舰模型。可在上方同时勾选轻量与旗舰模型直观对比月费差。',
        },
      },
      {
        question: {
          en: 'What hidden costs should we budget beyond LLM tokens for a support bot?',
          zh: '除了模型 Token 费，AI 客服项目还应预留哪些成本？',
        },
        answer: {
          en: 'Account for retries/timeouts (often 3%–8% extra tokens), intent classification or guardrail moderation calls, knowledge-base retrieval/reranking, and any server-side web-search or voice/telephony charges if you add voice support.',
          zh: '建议额外预留超时重试（约 3%–8% 冗余 Token）、意图路由与安全审核调用、知识库检索/重排费用；如接入语音客服，还需单独核算 ASR/TTS 或实时语音接口费用。',
        },
      },
    ],
    relatedLinks: [
      {
        path: '/api-pricing',
        label: {
          en: 'Browse full LLM API pricing table',
          zh: '浏览全站大模型 API 实时价格表',
        },
      },
      {
        path: '/calculator/rag-document-qa',
        label: {
          en: 'Try RAG knowledge-base Q&A preset',
          zh: '切换至 RAG 知识库问答预设',
        },
      },
    ],
  },

  'batch-translation': {
    slug: 'batch-translation',
    shortLabel: {
      en: 'Batch Translation',
      zh: '批量文档翻译',
    },
    title: {
      en: 'Batch Document & Content Translation API Cost Calculator',
      zh: '批量文档 / 内容翻译 API 成本对比计算器 · 等长输出与 Batch 测算',
    },
    metaDescription: {
      en: 'Compare LLM API costs for batch document and localization translation (3,000 chunks/day, 2,000 input + 2,200 output tokens, 80% Batch). Output token rates drive translation spend.',
      zh: '按批量翻译高输出特征（每日 3,000 段、2,000 输入 + 2,200 输出 Token、80% Batch 批处理）估算多模型月度翻译 API 费用，直观对比输出单价对总成本的影响。',
    },
    h1: {
      en: 'Batch Document & Content Translation API Calculator',
      zh: '批量文档 / 内容翻译 API 成本对比',
    },
    intro: {
      en: 'Unlike RAG or summarization, translation is output-heavy: output tokens typically equal 1.0×–1.3× input tokens depending on the language pair. Because output rates are usually 3×–5× higher than input rates, a model with low output pricing and asynchronous Batch support delivers dramatically lower total translation spend.',
      zh: '与 RAG 或摘要不同，翻译属于典型的重输出场景：译文输出 Token 通常为原文输入的 1.0–1.3 倍（视语种对而定）。由于多数模型输出单价是输入的 3–5 倍，输出单价更低且支持 Batch 异步批处理的模型与渠道往往具备显著成本优势。',
    },
    assumptionsNote: {
      en: 'Preset baseline: 3,000 translation chunks/day (~90K/month), 2,000 avg input tokens (glossary + source text), 2,200 avg output tokens, 20% cache hit rate (shared glossary/style guide), 80% asynchronous Batch share.',
      zh: '预设口径：每日翻译 3,000 个文本块（月约 9 万块），平均 2,000 输入 Token（术语表 + 原文）、2,200 输出 Token，共享术语表缓存命中率 20%，异步 Batch 比例 80%。',
    },
    defaults: {
      period: 'day',
      requestsPerDay: 3000,
      avgInputTokens: 2000,
      avgOutputTokens: 2200,
      cacheHitRate: 20,
      batchRate: 80,
      chinaOnly: false,
    },
    strongToolkitFun: false,
    preferredModelPatterns: ['deepseek', 'qwen', 'gpt-5', 'gemini'],
    faqs: [
      {
        question: {
          en: 'Why does output token price matter more than input price for translation?',
          zh: '为什么批量翻译场景中，输出单价的影响远大于输入单价？',
        },
        answer: {
          en: 'Translation generates roughly as many output tokens as input tokens (often 1:1.1 or 1:1.2 across English and CJK languages). Since most LLM rate cards price output tokens at 3× to 5× the input rate, output tokens account for 75%–85% of your total translation bill.',
          zh: '中英互译等常见语种对的输出 Token 与输入基本在 1:1 到 1:1.2 之间，而主流大模型输出单价普遍是输入的 3–5 倍，因此输出费用往往占到翻译总账单的 75%–85%。',
        },
      },
      {
        question: {
          en: 'Does cleaning HTML/DOCX into Markdown help before batch translation?',
          zh: '批量翻译网页或 Word 文档前转成 Markdown 有帮助吗？',
        },
        answer: {
          en: 'Yes—and it saves twice! Removing verbose HTML/XML tags cuts both input tokens and the markup tokens the model has to reproduce in its translated output, while making formatting preservation far more reliable.',
          zh: '有帮助，而且是“双向省钱”：剥离冗余 HTML/XML 标签不仅减少输入 Token，也避免模型在译文中重复吐出大量格式标签，从而同时压缩输入与更昂贵的输出 Token。',
        },
      },
      {
        question: {
          en: 'How does Batch API cut translation costs by nearly half?',
          zh: '使用 Batch API 为什么几乎能把批量翻译成本砍半？',
        },
        answer: {
          en: 'Offline localization pipelines (docs, help centers, product catalogs, subtitles) rarely need sub-second responses. Submitting jobs to a provider’s Batch API typically applies a 50% discount to both input and output tokens within a 24-hour SLA.',
          zh: '帮助文档、商品目录、字幕本地化等离线翻译通常不要求秒级实时返回。通过官方 Batch API 异步提交任务，在 24 小时 SLA 内通常可对输入与输出同时享受 50% 折扣。',
        },
      },
    ],
    relatedLinks: [
      {
        path: '/guides/llm-document-parsing-token-cost',
        label: {
          en: 'Guide: Clean Markdown preprocessing before LLM calls',
          zh: '指南：文档转 Markdown 降 Token 实战指南',
        },
      },
      {
        path: '/compare/models',
        label: {
          en: 'Compare LLM models side by side',
          zh: '进入模型 API 横向对比工具',
        },
      },
    ],
  },

  'china-api-cost': {
    slug: 'china-api-cost',
    shortLabel: {
      en: 'China Direct API',
      zh: '中国大陆直连 API',
    },
    title: {
      en: 'China Direct LLM API Cost Calculator · CNY Billing & Domestic Channels',
      zh: '中国大陆直连大模型 API 月费计算器 · 人民币计费渠道对比',
    },
    metaDescription: {
      en: 'Compare monthly API costs across mainland China direct LLM channels (DeepSeek, Qwen/Aliyun Bailian, GLM/Zhipu, Kimi, Volcengine Ark, SiliconFlow). Filtered to China-region endpoints.',
      zh: '专攻中国大陆直连大模型 API 渠道（DeepSeek、阿里百炼 Qwen、智谱 BigModel GLM、月之暗面 Kimi、火山方舟、硅基流动等）月费估算与人民币原币/美元折算对比。',
    },
    h1: {
      en: 'China Direct LLM API Monthly Cost Calculator',
      zh: '中国大陆直连大模型 API 月费对比',
    },
    intro: {
      en: 'Filtered directly to mainland China endpoints with native CNY rate cards, domestic low-latency access, and local payment/invoice support (Alipay, WeChat Pay, corporate fapiao). Compare official vendor platforms and domestic cloud aggregators side by side with both native CNY and USD-normalized monthly estimates.',
      zh: '已自动筛选「中国可用」直连渠道，覆盖人民币官方价目表、大陆低延迟直连以及支付宝/微信充值与企业开票渠道。下方同时展示折算美元排名与人民币原币月费，方便快速核对 DeepSeek、Qwen、GLM、Kimi 等主流国产模型预算。',
    },
    assumptionsNote: {
      en: 'Preset baseline: Region locked to China-available channels, 2,000 requests/day (~60K/month), 3,000 avg input tokens, 800 avg output tokens, 30% prompt cache hit rate, 0% batch. Native CNY totals are displayed alongside USD-normalized rankings.',
      zh: '预设口径：默认仅筛选「中国可用」渠道；每日 2,000 次请求（月约 6 万次），平均 3,000 输入 Token、800 输出 Token，缓存命中率 30%，0% Batch。表格同时展示人民币原币与折算 USD 便于横向比较。',
    },
    defaults: {
      period: 'day',
      requestsPerDay: 2000,
      avgInputTokens: 3000,
      avgOutputTokens: 800,
      cacheHitRate: 30,
      batchRate: 0,
      chinaOnly: true,
    },
    strongToolkitFun: false,
    preferredModelPatterns: ['deepseek', 'qwen', 'glm', 'kimi'],
    faqs: [
      {
        question: {
          en: 'Which mainland China API platforms support direct CNY recharge and corporate invoices?',
          zh: '哪些中国大陆直连 API 渠道支持支付宝/微信充值与企业开票？',
        },
        answer: {
          en: 'Major domestic official and cloud platforms—including DeepSeek, Aliyun Bailian (DashScope), Volcengine Ark, Zhipu BigModel, Moonshot Kimi, and SiliconFlow—provide mainland endpoints billed in CNY with Alipay/WeChat Pay and VAT invoicing. Always confirm exact invoice and rate-limit terms on the vendor console before production rollout.',
          zh: 'DeepSeek 官方、阿里云百炼（DashScope）、火山方舟、智谱 BigModel、月之暗面 Kimi 以及硅基流动等主流国内平台均提供大陆直连节点、人民币计费，并支持支付宝/微信充值及增值税发票。生产接入前请在对应控制台确认具体并发限额与开票规则。',
        },
      },
      {
        question: {
          en: 'Why do China-region and global-region API prices differ for the same model family?',
          zh: '同一系列模型，为什么国内站（人民币）与国际站（美元）单价不同？',
        },
        answer: {
          en: 'Vendors such as Zhipu (BigModel vs Z.AI), Alibaba Cloud (China vs International), and MiniMax maintain separate regional pricing schedules, currencies, data-residency policies, and promotional discounts. Always calculate domestic bills in CNY and international bills in USD before comparing.',
          zh: '智谱（BigModel 与 Z.AI）、阿里云（国内站与国际站）、MiniMax 等厂商对境内外站点执行独立的价目表、币种、数据合规与促销策略。核算成本时应分别按实际扣款币种计算，再按汇率横向对照。',
        },
      },
      {
        question: {
          en: 'How does this calculator convert CNY channel prices for ranking?',
          zh: '本页如何将人民币报价折算为美元排序？',
        },
        answer: {
          en: 'To rank multi-currency channels in one table, native CNY totals are converted using aiplans.dev’s fixed reference exchange rate while still displaying the exact native CNY estimate directly underneath each USD figure. Your actual invoice is billed in the channel’s native currency.',
          zh: '为在同一张表内对多币种渠道排序，本页按站内统一参考汇率折算为美元排序，同时在每行下方直接展示人民币原币预估月费；实际扣款以各平台原币账单为准。',
        },
      },
    ],
    relatedLinks: [
      {
        path: '/guides/china-ai-api-providers-guide',
        label: {
          en: 'Guide: China direct AI API providers & CNY billing',
          zh: '指南：中国大陆直连 AI API 渠道与支付宝/微信充值指南',
        },
      },
      {
        path: '/guides/ai-coding-subscriptions-china',
        label: {
          en: 'Guide: AI coding subscriptions for China developers',
          zh: '指南：国内开发者 AI 编程订阅对比指南',
        },
      },
      {
        path: '/guides/glm-chatglm-api-pricing',
        label: {
          en: 'GLM / ChatGLM API pricing guide',
          zh: 'GLM / ChatGLM API 价格指南',
        },
      },
    ],
  },

  'mcp-agent-workflow': {
    slug: 'mcp-agent-workflow',
    shortLabel: {
      en: 'MCP & AI Agent Workflow',
      zh: 'MCP 与 AI Agent 工作流',
    },
    title: {
      en: 'MCP & AI Agent Workflow API Cost Calculator · Multi-Turn Token Budget',
      zh: 'MCP 与 AI Agent 工作流 API 成本计算器 · 多轮工具调用月费估算',
    },
    metaDescription: {
      en: 'Estimate monthly LLM API costs for multi-turn MCP and tool-calling AI agents (1,000 turns/day, 16,000 input + 1,200 output tokens, 65% cache hit). Compare models and Markdown savings.',
      zh: '按多轮 MCP 与工具调用型 AI Agent 典型负载（每日 1,000 轮调用、16,000 输入 + 1,200 输出 Token、65% 缓存命中）估算月度 API 费用，并测算文档转 Markdown 后的降本空间。',
    },
    h1: {
      en: 'MCP & AI Agent Workflow API Cost Calculator',
      zh: 'MCP 与 AI Agent 工作流 API 成本估算',
    },
    intro: {
      en: 'Production MCP agents (Cursor, Claude Desktop, Dify, n8n, or custom loops) resend system prompts, attached MCP tool schemas, and prior tool outputs on every turn. That creates heavy input volume with high prefix cache hits—making clean Markdown tool outputs and caching decisive cost levers.',
      zh: '生产级 MCP Agent（Cursor、Claude Desktop、Dify、n8n 或自研工作流）每一轮都会重复携带系统提示词、挂载的 MCP 工具 Schema 以及前序工具输出，导致输入体量显著放大。通过下方预设可量化多轮缓存命中与转 Markdown 清洗后的真实月费。',
    },
    assumptionsNote: {
      en: 'Preset baseline: 1,000 agent API turns/day (~30K turns/month, roughly 2,500–4,000 multi-step tasks), 16,000 avg input tokens per turn (tool schemas + history + fetched docs), 1,200 avg output tokens, 65% prompt cache hit rate, 0% batch.',
      zh: '预设口径：每日 1,000 轮 Agent API 调用（月约 3 万轮，约合 2,500–4,000 次多步任务），单轮平均 16,000 输入 Token（工具 Schema + 历史 + 文档内容）、1,200 输出 Token，提示词缓存命中率 65%，0% Batch。',
    },
    defaults: {
      period: 'day',
      requestsPerDay: 1000,
      avgInputTokens: 16000,
      avgOutputTokens: 1200,
      cacheHitRate: 65,
      batchRate: 0,
      chinaOnly: false,
    },
    strongToolkitFun: true,
    preferredModelPatterns: ['claude-sonnet', 'gpt-5', 'deepseek', 'gemini'],
    faqs: [
      {
        question: {
          en: 'Why does an MCP workflow average 16,000 input tokens per turn?',
          zh: '为什么 MCP 工作流单轮平均输入高达 16,000 Token？',
        },
        answer: {
          en: 'Each turn carries the system prompt, attached MCP tool JSON schemas, conversation history, and any web pages or documents returned by earlier tool calls. Because earlier tool outputs repeat on every later turn, shrinking raw HTML/PDF payloads into clean Markdown cuts cumulative spend sharply.',
          zh: '每一轮都需要同时发送系统指令、挂载的 MCP 工具 JSON Schema、多轮历史对话以及前序工具返回的网页或文档片段。由于工具输出会在后续每一轮被重复计费，提前将文档/网页压成干净 Markdown 能成倍减少消耗。',
        },
      },
      {
        question: {
          en: 'How can I keep MCP tool schema overhead small?',
          zh: '如何压低 MCP 工具定义本身的 Token 占用？',
        },
        answer: {
          en: 'Avoid exposing 50+ flat tools simultaneously. Prefer meta-tool discovery servers (search_tools -> get_tool -> run_tool) or scoped endpoints that attach only the 3–8 tools needed for the active task.',
          zh: '避免一次性平铺挂载 50 个以上工具。优先使用支持按需检索的元工具模式（search_tools → get_tool → run_tool）或按任务场景划分专用 Endpoint，只加载当前必需的 3–8 个工具。',
        },
      },
      {
        question: {
          en: 'Which models work best for MCP tool-calling loops?',
          zh: 'MCP 工具调用循环适合搭配哪些模型？',
        },
        answer: {
          en: 'Many teams pair fast Flash/Mini or DeepSeek models for routine retrieval/extraction turns with flagship Claude or GPT models for complex planning and synthesis, using live channel rates above to balance reliability and monthly budget.',
          zh: '常见做法是用高性价比的 Flash / Mini 或 DeepSeek 处理常规检索与抽取轮次，将复杂规划与最终综合交给 Claude / GPT 旗舰模型，对照上方实时多渠道报价即可算出最优组合预算。',
        },
      },
    ],
    relatedLinks: [
      {
        path: '/guides/mcp-agent-api-cost-guide',
        label: {
          en: 'Guide: MCP & AI Agent API cost optimization',
          zh: '指南：MCP 与 AI Agent 工作流 API 降本指南',
        },
      },
      {
        path: '/guides/llm-document-parsing-token-cost',
        label: {
          en: 'Guide: Document-to-Markdown token savings',
          zh: '指南：文档转 Markdown 降 Token 实战',
        },
      },
      {
        path: '/calculator/coding-agent',
        label: {
          en: 'Compare with Coding Agent calculator preset',
          zh: '对比：AI 编程 Agent 成本计算器',
        },
      },
    ],
  },

  'ocr-pdf-extraction': {
    slug: 'ocr-pdf-extraction',
    shortLabel: {
      en: 'Scanned PDF OCR & Extraction',
      zh: '扫描件 PDF OCR 与提取',
    },
    title: {
      en: 'Scanned PDF OCR & Structured Extraction API Cost Calculator',
      zh: '扫描件 PDF OCR 与结构化提取 API 成本计算器 · 批量文档预算',
    },
    metaDescription: {
      en: 'Estimate monthly LLM API costs for scanned PDF OCR, financial tables, and structured JSON/Markdown extraction (500 docs/day, 12,000 input + 1,500 output tokens, 50% batch).',
      zh: '按扫描件 PDF OCR、复杂财报表格与结构化提取典型负载（每日 500 份、12,000 输入 + 1,500 输出 Token、50% Batch）估算月度 API 费用，对比预处理降本空间。',
    },
    h1: {
      en: 'Scanned PDF OCR & Structured Extraction Cost Calculator',
      zh: '扫描件 PDF OCR 与结构化提取成本估算',
    },
    intro: {
      en: 'Invoice processing, contract review, and financial table extraction combine OCR / layout reconstruction with downstream LLM structured extraction. Running high-accuracy PDF-to-Markdown cleanup first—and batching asynchronous extraction jobs—avoids sending high-res page images repeatedly to expensive flagship models.',
      zh: '发票识别、合同审查与复杂财报表格提取通常包含「OCR / 版面表格重建」与「下游大模型结构化抽取」两步。先做高精度 PDF 转 Markdown 清洗，再配合异步 Batch 批量抽取，可避免反复向高价多模态旗舰模型发送整页图片。',
    },
    assumptionsNote: {
      en: 'Preset baseline: 500 documents/day (~15,000 docs/month), 12,000 avg input tokens (extracted Markdown + schema prompt), 1,500 avg output tokens (structured JSON/summary), 20% cache hit on shared extraction schema, 50% asynchronous Batch API.',
      zh: '预设口径：每日 500 份文档（月约 15,000 份），单份平均 12,000 输入 Token（清洗后 Markdown + 抽取 Schema）、1,500 输出 Token（结构化 JSON / 摘要），共享抽取模板缓存命中 20%，50% 走异步 Batch。',
    },
    defaults: {
      period: 'day',
      requestsPerDay: 500,
      avgInputTokens: 12000,
      avgOutputTokens: 1500,
      cacheHitRate: 20,
      batchRate: 50,
      chinaOnly: false,
    },
    strongToolkitFun: true,
    preferredModelPatterns: ['gemini', 'gpt-5', 'deepseek', 'claude-sonnet'],
    faqs: [
      {
        question: {
          en: 'Why separate PDF OCR / table cleanup from downstream LLM extraction?',
          zh: '为什么要把 PDF OCR / 表格清洗与下游 LLM 抽取拆开？',
        },
        answer: {
          en: 'Sending raw page images directly into a flagship LLM bills hundreds to thousands of image tokens per page on every re-prompt or schema tweak. Converting once into clean structured Markdown (with high-accuracy table and OCR handling) lets you re-run cheaper text extraction and RAG queries repeatedly.',
          zh: '把原始 PDF 页面图片直接塞给旗舰多模态模型，每次调试 Prompt 或二次提问都要重复按高分辨率图像 Token 计费。先一次性转为干净的结构化 Markdown（含表格重建与扫描件 OCR），后续抽取、检索与核验都能走更低廉的纯文本调用。',
        },
      },
      {
        question: {
          en: 'How does the 50% Batch setting affect extraction budgets?',
          zh: '50% Batch 异步批处理比例如何影响月度账单？',
        },
        answer: {
          en: 'Back-office document pipelines (overnight invoice ingestion, quarterly report indexing, contract archives) rarely need sub-second latency. Eligible asynchronous Batch APIs on OpenAI, Anthropic, and Google offer up to 50% off standard token rates.',
          zh: '后台文档流水线（如夜间发票入库、季报财报索引、合同归档）通常不要求秒级实时响应。在支持官方 Batch API 的渠道（如 OpenAI、Anthropic、Google）走异步批处理可享最高 50% 折扣。',
        },
      },
      {
        question: {
          en: 'When do I need high-accuracy OCR versus standard text-layer PDF conversion?',
          zh: '什么时候需要高精度 OCR，什么时候标准电子版转换就够了？',
        },
        answer: {
          en: 'Standard text-layer PDFs, DOCX files, and web articles convert cleanly without vision OCR. Use high-accuracy mode when PDFs contain scanned image pages, two-column research layouts, or dense multi-column financial tables where naive extractors scramble columns.',
          zh: '自带可选中文字层的普通 PDF、Word 与网页用标准模式即可极速完成；遇到纯图片扫描件、双栏科研论文或密集多列财报表格（普通抽取容易串行错列）时，应启用高精度表格与 OCR 模式。',
        },
      },
    ],
    relatedLinks: [
      {
        path: '/guides/llm-document-parsing-token-cost',
        label: {
          en: 'Guide: Document parsing APIs vs Markdown preprocessing',
          zh: '指南：文件解析 API vs 转 Markdown 降本对比',
        },
      },
      {
        path: '/guides/gemini-api-pricing',
        label: {
          en: 'Guide: Gemini API pricing & 200K threshold',
          zh: '指南：Gemini API 价格与 200K 长上下文规则',
        },
      },
      {
        path: '/calculator/pdf-summarization',
        label: {
          en: 'PDF Summarization API Cost Calculator',
          zh: 'PDF 长文档总结成本计算器',
        },
      },
    ],
  },
};

export function isCalculatorScenarioSlug(value: string): value is CalculatorScenarioSlug {
  return Object.prototype.hasOwnProperty.call(CALCULATOR_SCENARIOS, value);
}

export function getCalculatorScenario(slug: string): CalculatorScenario | null {
  return isCalculatorScenarioSlug(slug) ? CALCULATOR_SCENARIOS[slug] : null;
}

function hasPricedRegionChannel(product: GroupedProduct, chinaOnly: boolean): boolean {
  const slug = product.slug.toLowerCase();
  if (slug.startsWith('~') || !isPrimaryModelVariant(slug)) return false;
  if (isDuplicateModelSlug(product.slug) || JUNK_MODEL_SLUGS.has(product.slug)) return false;
  if (product.modelCategory && product.modelCategory !== 'text') return false;
  return product.versions.some((channel) => {
    if (channel.input_price_per_1m == null || channel.output_price_per_1m == null) return false;
    if (chinaOnly && channel.providers.region !== 'china') return false;
    return true;
  });
}

function productRankScore(product: GroupedProduct): number {
  const arena = product.benchmark_arena_elo ?? -1;
  const channels = Math.min(product.versionCounts ?? product.versions.length, 20);
  return arena * 10 + channels;
}

/**
 * Select up to `maxModels` default model slugs for a preset scenario from live
 * catalog products. When `chinaOnly` is true, prioritizes models with priced
 * China-region channels so the calculator never opens with an empty table.
 */
export function selectScenarioDefaultModels(
  scenario: CalculatorScenario,
  products: GroupedProduct[],
  maxModels = 4,
): string[] {
  const limit = Math.max(1, Math.min(4, maxModels));
  const pool = scenario.defaults.chinaOnly
    ? products.filter((p) => hasPricedRegionChannel(p, true))
    : products.filter((p) => hasPricedRegionChannel(p, false));

  const candidates = pool.length > 0 ? pool : products;
  const chosen: string[] = [];
  const seen = new Set<string>();

  const tryAdd = (product: GroupedProduct | undefined) => {
    if (!product || seen.has(product.slug) || chosen.length >= limit) return;
    seen.add(product.slug);
    chosen.push(product.slug);
  };

  // 1. Match preferred scenario patterns first (picking highest-ranked match per pattern)
  if (scenario.preferredModelPatterns?.length) {
    const sortedCandidates = [...candidates].sort((a, b) => {
      const scoreDiff = productRankScore(b) - productRankScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.released_at || '').localeCompare(a.released_at || '');
    });

    for (const pattern of scenario.preferredModelPatterns) {
      const needle = pattern.toLowerCase();
      const match = sortedCandidates.find(
        (product) =>
          !seen.has(product.slug)
          && !product.slug.toLowerCase().includes('batch')
          && (product.slug.toLowerCase().includes(needle)
            || product.name.toLowerCase().includes(needle)),
      );
      tryAdd(match);
    }
  }

  // 2. Backfill from vendor leaders within the region-filtered pool
  if (chosen.length < limit) {
    for (const leader of selectVendorLeaders(candidates)) {
      tryAdd(leader.product);
      if (chosen.length >= limit) break;
    }
  }

  // 3. Final deterministic backfill from highest-ranked candidates
  if (chosen.length < limit) {
    const remaining = [...candidates].sort((a, b) => productRankScore(b) - productRankScore(a));
    for (const product of remaining) {
      tryAdd(product);
      if (chosen.length >= limit) break;
    }
  }

  return chosen.slice(0, limit);
}

export function scenarioToCalculatorInitialState(
  scenario: CalculatorScenario,
  products: GroupedProduct[],
): CalculatorScenarioInitialState {
  return {
    period: scenario.defaults.period,
    requests: scenario.defaults.requestsPerDay,
    inputTokens: scenario.defaults.avgInputTokens,
    outputTokens: scenario.defaults.avgOutputTokens,
    cacheRate: scenario.defaults.cacheHitRate,
    batchRate: scenario.defaults.batchRate,
    region: scenario.defaults.chinaOnly ? 'china' : 'all',
    modelSlugs: selectScenarioDefaultModels(scenario, products, 4),
  };
}
