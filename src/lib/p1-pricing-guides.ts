import type { PricingGuide } from './pricing-guides';

const REVIEW_DATE = '2026-12-01';

/**
 * High-intent bilingual guides (optimized for Chinese developer search demand)
 * covering document-to-Markdown token savings, China direct AI API billing,
 * and AI coding subscriptions for China developers.
 *
 * All cited figures come strictly from official vendor docs, live catalog
 * snapshots, or verified aiplans.dev quota-bench reports — no fabricated prices.
 */
export const llmDocumentParsingTokenCostGuide: PricingGuide = {
  slug: 'llm-document-parsing-token-cost',
  title: {
    en: 'How to Cut LLM Document Token Costs: Parsing APIs vs Markdown Preprocessing',
    zh: 'PDF/文档喂给 LLM 怎么省钱：文件解析 API 价格 vs 转 Markdown 降 Token 指南',
  },
  description: {
    en: 'Compare paid document-parsing APIs with converting PDF, Word, and HTML files into clean Markdown before calling an LLM. Includes live token rates, reproducible formulas, and prompt-caching math.',
    zh: '拆解把 PDF、Word 与网页喂给大模型的两层成本：文件解析 API 与 LLM 输入 Token。附实时模型单价、可复算成本公式与先转干净 Markdown 的 35%–60% 降本方案。',
  },
  intro: {
    en: 'When an application ingests PDFs, DOCX files, slide decks, or web pages into an LLM, two costs stack together: the extraction/parsing step (OCR, layout parsing, or multimodal page tokens) and the downstream LLM input tokens billed on every summarization or RAG call. Comparing both layers side by side shows why normalizing documents to clean Markdown before prompting often beats switching to a cheaper model alone.',
    zh: '在知识库问答（RAG）和长文档总结场景中，把 PDF、Word、PPT 或网页喂给大模型会产生两层成本：前置的文件解析费用（OCR / 版面解析 API 或多模态图片页 Token），以及后续每次调用大模型消耗的输入 Token。把这两层账分开算清，就能看出为什么在送入模型前先把文档清洗为干净 Markdown，往往比单纯更换低价模型省得更多。',
  },
  queryPatterns: ['%gpt-5%', '%claude-sonnet%', '%deepseek%', '%gemini%'],
  providerSlugs: ['openai', 'anthropic', 'deepseek'],
  publishedAt: REVIEW_DATE,
  updatedAt: REVIEW_DATE,
  reviewedAt: REVIEW_DATE,
  summary: {
    conclusion: {
      en: 'Input tokens drive 85%–95% of RAG and long-document summarization bills. Converting raw PDF, Word, or HTML files into clean Markdown before prompting typically cuts input tokens by 35%–60%, compounding directly with Prompt Caching and 50% Batch discounts.',
      zh: 'RAG 与长文档摘要账单中，输入 Token 通常占总量的 85%–95%。在调用模型前先将 PDF / Word / 网页原文转为干净 Markdown，通常可减少 35%–60% 无效输入 Token，并可与 Prompt Caching 及 50% Batch 折扣叠加生效。',
    },
    keyFacts: [
      {
        en: 'Markdown preprocessing typically trims 35%–60% of layout/HTML token bloat without losing headings or tables.',
        zh: '剥离 HTML 标签、版式 XML 与冗余页眉页脚转为干净 Markdown，通常可压缩 35%–60% 输入 Token。',
      },
      {
        en: 'Paid OCR/parsing APIs charge per page or per image token; text-layer PDFs and Office files rarely need vision-model page billing.',
        zh: '付费解析/OCR API 通常按页或按图像 Token 计费；自带文本层的 PDF 与 Office 文档通常无需走昂贵的视觉逐页识别。',
      },
      {
        en: 'Free browser-ready conversion via toolkit.fun/document-to-markdown pairs cleanly with our RAG & PDF cost calculators.',
        zh: '配合姐妹工具 toolkit.fun/document-to-markdown 预处理与本站 RAG / PDF 场景计算器，可立即量化每月节省美元数。',
      },
    ],
  },
  sections: [
    {
      heading: {
        en: 'Where document token bloat actually comes from',
        zh: '把文档直接喂给模型，多余的 Token 花在哪了？',
      },
      body: {
        en: 'Raw HTML pages carry navigation bars, script snippets, inline styles, and deeply nested tags that easily double or triple token counts compared to the readable article body. Similarly, raw DOCX XML dumps and uncleaned PDF text extractions keep repeated headers, footers, page numbers, broken hyphenation, and scattered whitespace.\n\nIf you instead send PDF pages as images to a multimodal model, each page consumes hundreds to over a thousand image tokens depending on resolution and vendor tiling rules—even when the PDF already contains clean selectable text. Stripping files down to semantic Markdown preserves headings, lists, and tables while cutting noise before tokens are counted.',
        zh: '原始网页 HTML 往往包含导航栏、内联样式、脚本片段与多层嵌套标签，Token 体量常常是纯正文的 2–3 倍；未经清洗的 PDF 文本与 Word 导出内容同样夹杂重复页眉页脚、页码、断行空格与版式控制符。\n\n如果直接把 PDF 按页转图片喂给多模态大模型，哪怕原文件本身带有清晰文本层，每一页仍会按分辨率切块计入数百至上千图像 Token。先转换为结构化 Markdown，可以完整保留标题层级、列表与表格语义，同时在计费前把排版噪声剔除干净。',
      },
    },
    {
      heading: {
        en: 'Paid file-parsing APIs versus local / Markdown preprocessing',
        zh: '付费文件解析 API vs 转 Markdown 预处理：怎么选？',
      },
      body: {
        en: 'Dedicated OCR and layout-parsing APIs (such as cloud document-intelligence endpoints or specialized OCR models like DeepSeek OCR) are genuinely needed for scanned PDFs, handwritten forms, dense multi-column financial tables, and complex mathematical formulas. Those APIs charge per page, per image, or per million vision tokens—check official rate cards before committing high volume.\n\nFor born-digital PDFs, Word documents (.docx), spreadsheets, and web articles, converting to clean Markdown locally or via a dedicated converter like toolkit.fun/document-to-markdown avoids per-page API fees altogether and feeds significantly fewer tokens into downstream LLM calls.',
        zh: '专用的 OCR 与版面解析 API（例如各云厂商文档解析接口或 DeepSeek OCR 等模型）在扫描件 PDF、手写表格、复杂多栏财报与公式识别场景不可替代，但通常按页数、按图或按视觉 Token 单独收费。\n\n而对于自带文本层的电子版 PDF、Word（.docx）、PPT、网页文章与常规合同，优先通过本地解析或浏览器工具（如 aiplans.dev 姐妹工具 toolkit.fun/document-to-markdown）直接转为干净 Markdown，既能省去按页调用解析 API 的额外账单，又能显著减少下游大模型输入 Token。',
      },
    },
    {
      heading: {
        en: 'Reproducible cost formula: Markdown cleanup + caching + batch',
        zh: '可复算降本公式：转 Markdown + 缓存 + Batch 叠加',
      },
      body: {
        en: 'Let I, C, and O be a model’s live ordinary-input, cached-input, and output rates per 1M tokens from the table above. Suppose a batch summarization pipeline processes 15,000 documents per month averaging 25,000 raw input tokens and 1,500 output tokens (375M input and 22.5M output tokens total). Without preprocessing or batching, monthly cost = 375 × I + 22.5 × O.\n\nIf converting to clean Markdown reduces input tokens by 45% (within the typical 35%–60% range), input drops from 375M to 206.25M tokens, cutting the input bill to 206.25 × I. Add an eligible asynchronous Batch API (50% discount where offered by the provider), and the total becomes 0.5 × (206.25 × I + 22.5 × O). Plug your exact numbers into the PDF Summarization or RAG Document Q&A calculator presets to test live channel rates.',
        zh: '设上方实时表中某模型的普通输入、缓存输入、输出每百万 Token 单价分别为 I、C、O。假设某批量总结业务每月处理 15,000 份文档，原始平均输入 25,000 Token、输出 1,500 Token（月合计 3.75 亿输入、2,250 万输出）。未做预处理与批处理时，月费 = 375 × I + 22.5 × O。\n\n若先转为干净 Markdown 压降 45% 输入体量（处于常见 35%–60% 区间内），月输入降至 2.0625 亿 Token，输入成本直接降至 206.25 × I；若业务允许走官方异步 Batch API（在支持渠道享 50% 折扣），总月费进一步降至 0.5 ×（206.25 × I + 22.5 × O）。你可以直接打开本站「PDF 长文档总结」或「RAG 文档问答」场景计算器代入实时渠道报价验算。',
      },
    },
    {
      heading: {
        en: 'Easy-to-miss costs: long-context tiers and chunk overlap',
        zh: '容易忽略的成本：长上下文加价阈值与 RAG 切片重叠',
      },
      body: {
        en: 'Several flagship models jump to a higher price tier when a single prompt crosses 128K, 200K, or 272K tokens. Cleaning bloated documents into concise Markdown often keeps prompts below that threshold, preventing a sudden 2× rate jump.\n\nIn RAG pipelines, aggressive chunk overlap (for example, 25%–30% overlap across 10 retrieved chunks) also silently inflates input tokens on every query. Structure-aware Markdown splitting by heading boundaries reduces redundant overlap while improving retrieval precision.',
        zh: '多款主流大模型在单次输入超过 128K、200K 或 272K Token 时会切换到更高的长上下文费率档位。把冗长原文压缩为精简 Markdown，常常能刚好把请求留在标准费率区间内，避免触发翻倍加价。\n\n在 RAG 场景中，过高的切片重叠率（例如 Top-10 召回且每片重叠 25%–30%）也会让每次问答重复计费。按 Markdown 标题层级做结构化切分，既能降低冗余重叠，又能提升召回准确率。',
      },
    },
  ],
  faqs: [
    {
      question: {
        en: 'How much can converting PDFs or web pages to Markdown really save on LLM bills?',
        zh: '把 PDF 或网页先转成 Markdown，实际能省多少大模型 API 费用？',
      },
      answer: {
        en: 'For HTML, DOCX, and layout-heavy PDFs, clean Markdown conversion typically removes 35%–60% of redundant input tokens. Because input accounts for 85%–95% of tokens in RAG and summarization workloads, total monthly API spend usually drops by a similar proportion before even changing models.',
        zh: '对于网页 HTML、Word 以及版式冗余较多的 PDF，转为干净 Markdown 通常能减少 35%–60% 的输入 Token。由于 RAG 与长文档摘要中 85%–95% 的体量都是输入，在不更换模型的前提下，总月费往往能直接下降三到五成。',
      },
    },
    {
      question: {
        en: 'When should I pay for an OCR or document-parsing API instead of plain Markdown extraction?',
        zh: '什么情况下还是必须使用付费 OCR / 文档解析 API？',
      },
      answer: {
        en: 'Use dedicated OCR or vision-parsing APIs when files are image-only scans, photographed receipts, handwritten notes, or dense multi-column financial/academic layouts where embedded text extraction breaks reading order. For standard digital PDFs, Office files, and HTML, clean Markdown conversion is faster and far lower cost.',
        zh: '当源文档属于纯图片扫描件、拍照票据、手写稿，或存在跨栏嵌套表格/复杂数学公式导致常规文本抽取错位时，应使用专用 OCR 或版面解析 API。普通电子版 PDF、Word 与网页则优先走 Markdown 预处理。',
      },
    },
    {
      question: {
        en: 'Does Markdown preprocessing still help if I already enable Prompt Caching?',
        zh: '已经开启 Prompt Caching 提示词缓存，还需要先转 Markdown 吗？',
      },
      answer: {
        en: 'Yes. Prompt caching lowers the rate per repeated token, while Markdown cleanup reduces the total number of tokens written to cache, read from cache, and sent as uncached dynamic chunks. Both savings multiply together.',
        zh: '需要。Prompt Caching 降低的是重复命中部分的单价，而转 Markdown 直接减少总 Token 基数——无论是首次缓存写入、后续缓存读取还是未命中的动态片段都会同步缩小，两者效果相乘叠加。',
      },
    },
    {
      question: {
        en: 'How can I estimate my exact monthly savings for a RAG or PDF workflow?',
        zh: '如何按我自己的日请求量和文档长度测算每月能省多少钱？',
      },
      answer: {
        en: 'Open the RAG Document Q&A or PDF Summarization preset in the aiplans.dev cost calculator, enter your daily request count and average document token length, and inspect both the multi-channel monthly table and the dynamic Markdown savings estimate card.',
        zh: '打开本站「RAG 文档问答」或「PDF 长文档总结」场景计算器，填入你的日请求量与平均文档 Token 数，即可同时看到全网多渠道月费对比与动态测算的 Markdown 预处理省钱区间。',
      },
    },
  ],
  sources: [
    {
      label: { en: 'OpenAI API pricing: token rates, caching & Batch API', zh: 'OpenAI API 官方价格：Token、缓存与 Batch 折扣' },
      url: 'https://developers.openai.com/api/docs/pricing',
    },
    {
      label: { en: 'Anthropic Claude pricing & PDF support documentation', zh: 'Anthropic 官方 Claude 价格与文档处理计费说明' },
      url: 'https://docs.anthropic.com/en/docs/about-claude/pricing',
    },
    {
      label: { en: 'DeepSeek API pricing & caching documentation', zh: 'DeepSeek 开放平台官方 API 价格与缓存说明' },
      url: 'https://api-docs.deepseek.com/quick_start/pricing',
    },
  ],
  relatedLinks: [
    {
      label: { en: 'RAG Document Q&A API cost calculator preset', zh: 'RAG 文档问答 API 成本计算器（预设）' },
      url: { en: '/en/calculator/rag-document-qa', zh: '/zh/calculator/rag-document-qa' },
    },
    {
      label: { en: 'PDF & long-document summarization calculator preset', zh: 'PDF / 长文档批量总结成本计算器（预设）' },
      url: { en: '/en/calculator/pdf-summarization', zh: '/zh/calculator/pdf-summarization' },
    },
    {
      label: { en: 'OpenAI API pricing guide', zh: 'OpenAI API 价格指南' },
      url: { en: '/en/guides/openai-api-pricing', zh: '/zh/guides/openai-api-pricing' },
    },
    {
      label: { en: 'Claude & Anthropic pricing guide', zh: 'Claude 与 Anthropic 价格指南' },
      url: { en: '/en/guides/claude-anthropic-pricing', zh: '/zh/guides/claude-anthropic-pricing' },
    },
  ],
};

export const chinaAiApiProvidersGuide: PricingGuide = {
  slug: 'china-ai-api-providers-guide',
  title: {
    en: 'China Direct AI API Providers Guide: CNY Billing, Alipay/WeChat Pay & Channels',
    zh: '中国大陆直连 AI API 渠道与支付宝/微信充值指南',
  },
  description: {
    en: 'Compare mainland China direct LLM API platforms (DeepSeek, Aliyun Bailian, Volcengine Ark, Zhipu BigModel, Moonshot Kimi, SiliconFlow): CNY rate cards, local payment methods, invoicing, and compliance checks.',
    zh: '系统梳理中国大陆直连大模型 API 官方与云平台渠道（DeepSeek、阿里云百炼、火山方舟、智谱 BigModel、月之暗面 Kimi、硅基流动等）：人民币计费口径、支付宝/微信充值、企业开票与国内/国际站价差核对。',
  },
  intro: {
    en: 'Developers and teams operating in Mainland China face practical constraints beyond headline USD token prices: direct network reachability without unstable proxies, CNY billing via Alipay/WeChat Pay or bank transfer, VAT invoicing (fapiao), and domestic compliance. This guide organizes tracked direct-access China channels and separates CNY domestic ledgers from international USD endpoints.',
    zh: '对中国大陆开发者和企业团队而言，选型大模型 API 远不止看美元单价：更关键的是大陆直连延迟与稳定性、能否通过支付宝/微信或对公转账以人民币充值、是否支持开具增值税发票，以及境内外站点的模型与价目表差异。本文结合站内实时快照，梳理主流直连渠道的核对要点与成本计算口径。',
  },
  queryPatterns: ['%deepseek%', '%qwen%', '%glm%', '%kimi%'],
  providerSlugs: ['zhipu-china', 'moonshot-china'],
  publishedAt: REVIEW_DATE,
  updatedAt: REVIEW_DATE,
  reviewedAt: REVIEW_DATE,
  summary: {
    conclusion: {
      en: 'Mainland China official platforms and domestic clouds (DeepSeek, Aliyun Bailian, Volcengine Ark, Zhipu BigModel, Moonshot Kimi, SiliconFlow) offer direct low-latency endpoints billed in CNY with Alipay/WeChat Pay and corporate invoicing. Always calculate CNY and USD channels in their native billing currency before comparing.',
      zh: 'DeepSeek 官方、阿里云百炼、火山方舟、智谱 BigModel、月之暗面 Kimi 及硅基流动等大陆直连平台均提供人民币计费、支付宝/微信充值与企业开票。比价时应先按各平台原币核算总账单，再统一换汇对比，避免混用国内站与国际站规则。',
    },
    keyFacts: [
      {
        en: 'Keep domestic CNY rate cards separate from international USD portals (e.g. BigModel vs Z.AI, Aliyun CN vs Intl).',
        zh: '同一厂商的国内站（人民币）与国际站（美元）常执行独立价目表与优惠策略，不可混算。',
      },
      {
        en: 'Watch peak vs off-peak windows (e.g. DeepSeek CNY peak/off-peak schedules) and prompt-cache rules.',
        zh: '留意峰谷时段差价（如 DeepSeek 人民币峰谷计费）与前缀缓存命中规则，实际账单可能相差数倍。',
      },
      {
        en: 'Use our China Direct API Calculator preset to filter strictly to China-region priced channels.',
        zh: '可直接使用本站「中国大陆直连 API」计算器预设，一键过滤中国可用渠道并同步查看人民币原币月费。',
      },
    ],
  },
  sections: [
    {
      heading: {
        en: 'First-party domestic APIs vs domestic cloud aggregators',
        zh: '官方直连平台 vs 国内云托管与聚合平台',
      },
      body: {
        en: 'Mainland China direct API channels fall into two practical tiers. First-party model vendors—DeepSeek, Zhipu BigModel, Moonshot Kimi, and MiniMax China—release flagship models first and publish official prompt-caching, peak/off-peak, and resource-pack pricing in CNY.\n\nDomestic cloud and inference platforms—such as Aliyun Bailian (DashScope), Volcengine Ark, and SiliconFlow—aggregate multiple open-weight and partner models behind one unified OpenAI-compatible API key, making them convenient when a team needs unified corporate billing, high concurrency quotas, or quick fallback across Qwen, DeepSeek, Kimi, and GLM models.',
        zh: '中国大陆直连 API 渠道大致分为两类。第一类是模型原厂开放平台（如 DeepSeek、智谱 BigModel、月之暗面 Kimi、MiniMax 国内站），通常首发最新旗舰模型，并提供官方人民币阶梯价、缓存折扣、峰谷价或预付资源包。\n\n第二类是国内云平台与推理托管平台（如阿里云百炼 DashScope、火山方舟、硅基流动），通过统一 OpenAI 兼容接口聚合 Qwen、DeepSeek、GLM、Kimi 等多家族模型，适合需要统一企业账户结算、高并发配额、单点开票或多模型容灾切换的团队。',
      },
    },
    {
      heading: {
        en: 'Payment methods, recharging, and corporate VAT invoicing',
        zh: '充值方式、支付渠道与企业开票核对清单',
      },
      body: {
        en: 'Most mainland official platforms and domestic clouds support instant CNY top-ups via Alipay and WeChat Pay for individual developers, plus corporate bank transfer and VAT electronic invoicing after real-name / enterprise verification.\n\nBefore topping up large prepaid balances or buying discounted resource packs, verify three items in the vendor console: (1) balance or pack expiry dates, (2) whether promotional credits apply to the exact model version you call, and (3) minimum invoice threshold and invoice category.',
        zh: '主流国内官方与云平台通常对个人开发者支持支付宝、微信实时充值，完成企业实名认证后支持对公转账及开具电子增值税发票。\n\n在大额预充值或购买优惠资源包前，建议在对应控制台逐一确认三项条款：（1）充值余额或资源包的有效期；（2）赠送额度或资源包是否覆盖你实际调用的具体模型版本；（3）开票门槛与发票类目是否满足财务报销要求。',
      },
    },
    {
      heading: {
        en: 'Keep domestic CNY and global USD pricing ledgers separate',
        zh: '国内站（CNY）与国际站（USD）价目表切勿混算',
      },
      body: {
        en: 'Several Chinese AI labs operate completely separate domestic and global developer portals—for example, Zhipu BigModel (CNY) vs Z.AI (USD), Alibaba Cloud Bailian China vs International, and DeepSeek’s CNY vs USD rate schedules. Beyond currency, these portals can differ in peak-hour windows, context-tier thresholds, free trial grants, and supported model snapshots.\n\nCalculate your workload in the native currency of the exact endpoint you will call: Monthly CNY = (uncached input ÷ 1M × I_cny) + (cached input ÷ 1M × C_cny) + (output ÷ 1M × O_cny), then convert only the final total for cross-region comparison.',
        zh: '多家国产大模型厂商将国内站与国际站完全拆分为两套独立计费体系——例如智谱 BigModel（人民币）与 Z.AI（美元）、阿里云百炼国内站与国际站、DeepSeek 人民币与美元价目表。除币种不同外，两者在峰谷时段、上下文加价档位、免费试用额度与模型快照上也可能存在差异。\n\n正确做法是严格按实际接入站点的原币计算月费：人民币月费 =（普通输入 ÷ 100 万 × I）+（缓存输入 ÷ 100 万 × C）+（输出 ÷ 100 万 × O），最后再对总金额换汇做跨区比较。',
      },
    },
    {
      heading: {
        en: 'Reliability, rate limits (RPM/TPM), and multi-channel fallback',
        zh: '稳定性、限速配额（RPM/TPM）与多渠道容灾',
      },
      body: {
        en: 'During peak daytime business hours in China (such as 09:00–12:00 and 14:00–18:00 CST), lower-priced official endpoints can enforce tighter concurrency or higher peak-hour rates. Production services often pair a primary first-party key with a secondary domestic cloud endpoint (such as Aliyun Bailian or Volcengine Ark) using the same OpenAI-compatible SDK so failover requires only changing base_url and model ID.',
        zh: '在工作日白天业务高峰时段（如北京时间 09:00–12:00、14:00–18:00），部分低单价官方接口可能触发更严格的并发限速或高峰费率。生产环境常见做法是将原厂接口作为主路，同时配置阿里云百炼或火山方舟等云托管渠道作为备路；借助统一的 OpenAI 兼容协议，只需切换 base_url 与模型 ID 即可实现平滑容灾。',
      },
    },
  ],
  faqs: [
    {
      question: {
        en: 'Can I call mainland China LLM APIs without an overseas credit card or proxy?',
        zh: '没有海外信用卡和代理网络，能直接稳定调用哪些大模型 API？',
      },
      answer: {
        en: 'Yes. DeepSeek, Aliyun Bailian (Qwen & hosted open models), Volcengine Ark (Doubao & hosted models), Zhipu BigModel (GLM), Moonshot Kimi, and SiliconFlow all provide mainland China direct endpoints with CNY recharge via Alipay or WeChat Pay.',
        zh: '可以。DeepSeek 官方、阿里云百炼（通义千问及托管开源模型）、火山方舟（豆包及托管模型）、智谱 BigModel（GLM）、月之暗面 Kimi 以及硅基流动均支持中国大陆直连访问，并支持支付宝或微信人民币充值。',
      },
    },
    {
      question: {
        en: 'Does DeepSeek offer a paid chat subscription, or is API billing separate?',
        zh: 'DeepSeek 有付费会员订阅吗？和开放平台 API 充值是一回事吗？',
      },
      answer: {
        en: 'DeepSeek’s official web/app chat assistant and its developer API platform are separate products. Developer API usage is billed per token via prepaid balance on platform.deepseek.com; see our dedicated DeepSeek subscription & API distinction guide for verified CNY and USD rate tables.',
        zh: '两者是完全独立的产品。DeepSeek 官方网页/App 对话与开放平台 API 账户余额不互通，API 调用需在开放平台按 Token 充值扣费。详细核验价格与峰谷时段规则可参阅本站《DeepSeek 订阅与套餐如何区分》指南。',
      },
    },
    {
      question: {
        en: 'How should I compare a CNY domestic API against an international USD aggregator?',
        zh: '如何公平对比国内人民币直连渠道与海外美元聚合渠道？',
      },
      answer: {
        en: 'Compare total monthly spend on your exact input/output/cache mix rather than headline input price alone, and factor in payment fees (FX spread on international cards), latency from your server region, and whether you need a domestic VAT invoice.',
        zh: '应按自身真实的输入/输出与缓存命中比例计算月总账单，而不要只看输入单价；同时把国际信用卡换汇手续费、服务器所在地域的直连延迟以及企业增值税发票需求一并计入综合成本。',
      },
    },
    {
      question: {
        en: 'Where can I compare China-available API channels with live CNY estimates?',
        zh: '在哪里可以一键筛选中国大陆可用渠道并估算人民币月费？',
      },
      answer: {
        en: 'Open our China Direct API Cost Calculator preset (/calculator/china-api-cost), which locks the region filter to China-available channels and displays both native CNY monthly costs and USD-normalized rankings.',
        zh: '直接打开本站「中国大陆直连 API 成本计算器」（/zh/calculator/china-api-cost），页面已自动锁定中国可用渠道，并在结果表中同步显示人民币原币预估月费与折算美元排名。',
      },
    },
  ],
  sources: [
    {
      label: { en: 'DeepSeek API official pricing documentation', zh: 'DeepSeek 开放平台官方价格文档' },
      url: 'https://api-docs.deepseek.com/quick_start/pricing',
    },
    {
      label: { en: 'Aliyun Model Studio (Bailian) pricing overview', zh: '阿里云百炼（DashScope）官方计费说明' },
      url: 'https://help.aliyun.com/zh/model-studio/billing-for-model-studio',
    },
    {
      label: { en: 'Zhipu BigModel official pricing (China)', zh: '智谱 BigModel 国内站官方价格' },
      url: 'https://open.bigmodel.cn/pricing',
    },
    {
      label: { en: 'Volcengine Ark official pricing', zh: '火山方舟官方模型计费说明' },
      url: 'https://www.volcengine.com/docs/82379/1544106',
    },
  ],
  relatedLinks: [
    {
      label: { en: 'China direct LLM API monthly cost calculator', zh: '中国大陆直连大模型 API 月费计算器' },
      url: { en: '/en/calculator/china-api-cost', zh: '/zh/calculator/china-api-cost' },
    },
    {
      label: { en: 'DeepSeek subscription vs API billing guide', zh: 'DeepSeek 订阅与套餐如何区分（官方核验）' },
      url: { en: '/en/guides/deepseek-subscription', zh: '/zh/guides/deepseek-subscription' },
    },
    {
      label: { en: 'GLM / ChatGLM API pricing guide', zh: 'GLM / ChatGLM API 价格指南' },
      url: { en: '/en/guides/glm-chatglm-api-pricing', zh: '/zh/guides/glm-chatglm-api-pricing' },
    },
    {
      label: { en: 'AI coding subscriptions for China developers', zh: '国内开发者 AI 编程订阅对比指南' },
      url: { en: '/en/guides/ai-coding-subscriptions-china', zh: '/zh/guides/ai-coding-subscriptions-china' },
    },
  ],
};

export const aiCodingSubscriptionsChinaGuide: PricingGuide = {
  slug: 'ai-coding-subscriptions-china',
  title: {
    en: 'AI Coding Subscriptions for Developers in China: Global Plans vs Domestic Coding Plans',
    zh: '国内开发者 AI 编程订阅对比指南：国际套餐与国产 Coding Plan 选型',
  },
  description: {
    en: 'Compare AI coding subscriptions accessible from China: domestic Coding Plans (Volcengine Ark Pro, Aliyun Bailian Coding Pro, Zhipu GLM Coding) vs global plans (Claude Pro, Codex Pro 200, X Ultra, GitHub Copilot) using real quota-bench fee multiples.',
    zh: '全面对比国内开发者主流 AI 编程订阅方案：国产直连 Coding Plan（火山方舟 Pro、阿里云百炼 Coding Pro、智谱 GLM Coding）与国际主力订阅（Claude Pro、Codex Pro 200、X Ultra、GitHub Copilot），结合 quota-bench 实测月费倍数与限额陷阱选型。',
  },
  intro: {
    en: 'Developers in China choosing an AI coding subscription generally weigh two paths: domestic Coding Plans that offer direct mainland connectivity and CNY payment via Alipay/WeChat, versus international flagship plans (Claude, OpenAI Codex, X/Cursor, GitHub Copilot) that require overseas billing but deliver frontier coding models. This guide separates real quota-bench measurements from marketing claims and highlights the metering traps to check before subscribing.',
    zh: '国内开发者挑选 AI 编程包月订阅，通常在两条路线之间权衡：一条是支持大陆直连与支付宝/微信人民币支付的国产 Coding Plan（如火山方舟、阿里云百炼、智谱 GLM Coding）；另一条是搭载海外旗舰编程模型但需跨境支付的国际订阅（Claude Pro/Max、Codex Pro 200、X Subscription/Cursor、GitHub Copilot）。本文结合本站 quota-bench 实测倍数与各厂商计量陷阱，帮你按真实工作流做决定。',
  },
  queryPatterns: ['%claude%', '%gpt-6%', '%glm%', '%kimi%'],
  priceTable: false,
  badge: { en: 'Coding subscription guide', zh: 'AI 编程订阅指南' },
  providerSlugs: ['zhipu-china'],
  publishedAt: REVIEW_DATE,
  updatedAt: REVIEW_DATE,
  reviewedAt: REVIEW_DATE,
  summary: {
    conclusion: {
      en: 'Domestic Coding Plans (Volcengine Pro, Aliyun Bailian Coding Pro, GLM Coding) win on direct China access and CNY billing, while international plans (Claude Pro, Codex Pro 200, X Ultra) lead on frontier coding models and measured quota-bench multiples. Always check whether a plan meters prompts, model calls, credits, or rolling windows.',
      zh: '国产 Coding Plan（火山方舟 Pro、阿里百炼 Coding Pro、智谱 GLM Coding）胜在大陆直连、人民币支付与合规开票；国际主力套餐（Claude Pro、Codex Pro 200、X Ultra）在前沿编程模型与实测额度上具备优势。选型前务必分清计量单位是“提问次数”、“模型调用次数”、“积分”还是“滚动时间窗”。',
    },
    keyFacts: [
      {
        en: 'Quota-bench measured monthly fee multiples (conditional x2v tests, not official allowances): Claude Pro ($20) ≈ 42–70×, X Ultra ($200) ≈ 33×, Codex Pro 200 ($200) ≈ 27×, Volcengine Pro (CNY 200) ≈ 22×.',
        zh: '本站 quota-bench 有条件实测月费倍数（非官方承诺额度）：Claude Pro（$20）约 42–70×，X Ultra（$200）约 33×，Codex Pro 200（$200）约 27×，火山方舟 Pro（¥200）约 22×。',
      },
      {
        en: 'Aliyun Bailian Coding Pro meters model calls (6,000/5h, 45,000/wk, 90,000/mo), where one coding prompt uses 5–30+ calls.',
        zh: '阿里云百炼 Coding Pro 按“模型调用次数”计量（5 小时 6,000 次 / 周 45,000 次 / 月 90,000 次），一次编程提问通常消耗 5–30+ 次调用。',
      },
      {
        en: 'Zhipu GLM Coding Lite/Pro/Max meter weekly credits (10,000 / 60,000 / 140,000 credits/week) on a closed coding model list.',
        zh: '智谱 GLM Coding Lite/Pro/Max 按周积分计量（每周 10,000 / 60,000 / 140,000 积分），仅覆盖指定编程模型与专用端点。',
      },
    ],
  },
  sections: [
    {
      heading: {
        en: 'Track 1: Mainland China direct-access Coding Plans (CNY)',
        zh: '路线一：中国大陆直连国产 Coding Plan（人民币支付）',
      },
      body: {
        en: 'If you need zero-proxy stability inside China, Alipay/WeChat Pay checkout, or corporate VAT invoicing, domestic Coding Plans are the most frictionless starting point. Three representative lines tracked on aiplans.dev illustrate how their billing structures differ:\n\n1. Volcengine Coding Plan Pro (CNY 200/month, ~USD 29 at CNY 6.90/USD): x2v independently measured its 5h, weekly, and monthly windows on kimi-k3 and estimated roughly $640/month in list-price API value (~22× monthly fee; rough conditional estimate).\n2. Aliyun Bailian Coding Pro: publishes nested ceilings of 6,000 model calls per 5h, 45,000 per week, and 90,000 per month. Remember that one Agent prompt triggers roughly 5–10 calls for simple edits and 10–30+ calls for complex multi-file tasks.\n3. Zhipu GLM Coding Plan (Lite / Pro / Max on bigmodel.cn): publishes 10,000 credits/week for Lite, with Pro at 6× Lite (60,000/week) and Max at 14× Lite (140,000/week) for its dedicated coding endpoint.',
        zh: '如果团队或个人优先要求大陆直连低延迟、支付宝/微信便捷付款或企业开票，国产 Coding Plan 是摩擦成本较低的选择。站内追踪的三条代表性产品线计费方式各不相同：\n\n1. 火山方舟 Coding Plan Pro（¥200/月，按 6.90 汇率折合约 $29/月）：本站独立实测其 5 小时、周、月三个窗口调用 kimi-k3，月窗口粗估约合 $640/月公开 API 标价（月费倍数约 22×，有条件实测，非跨模型通用上限）。\n2. 阿里云百炼 Coding Pro：公开嵌套三窗口限额——每 5 小时 6,000 次、每周 45,000 次、每月 90,000 次模型调用。需注意官方说明：一次简单提问约消耗 5–10 次调用，复杂任务消耗 10–30+ 次，不能直接等同于提问次数。\n3. 智谱 GLM Coding Plan（国内站 bigmodel.cn 的 Lite / Pro / Max）：Lite 档公开每周 10,000 积分，Pro 为 6× Lite（60,000 积分/周），Max 为 14× Lite（140,000 积分/周），需走编程专用端点。',
      },
    },
    {
      heading: {
        en: 'Track 2: International flagship coding subscriptions (USD)',
        zh: '路线二：国际主流 AI 编程订阅（美元结算）',
      },
      body: {
        en: 'For frontier multi-file refactoring and complex reasoning, many developers in China still subscribe to international plans via overseas payment methods. Our quota-bench leaderboard compares their conditional API-value multiples on the same basis:\n\n• Claude Pro ($20/mo): x2v measured roughly 42–70× monthly fee (≈ $800–$1,390/mo extrapolated from weekly Opus 5.5 tests across output-heavy and agentic mixes).\n• X Subscription Ultra ($200/mo, shared across Grok & Cursor CLI): x2v measured roughly 33× monthly fee (≈ $1,500/wk ±25% on grok-4.7-medium, extrapolated ×4.35 to ≈ $6,500/mo).\n• ChatGPT Pro 200 / Codex ($200/mo): x2v measured roughly 27× monthly fee (≈ $1,222/wk on gpt-6-astra, extrapolated ×4.35 to ≈ $5,300/mo).\n• GitHub Copilot Pro ($10/mo) and Pro+ ($39/mo): publish explicit monthly AI credit structures ($15 total credits on Pro, $70 on Pro+) with broad IDE integration.\n\nNote that Claude Pro, Codex Pro 200, and X Ultra were measured on weekly windows only; monthly totals multiply weekly figures by 4.35 and remain rough conditional estimates, not vendor guarantees.',
        zh: '若日常开发高度依赖海外前沿模型进行大型跨文件重构与深度推理，许多国内开发者仍会通过合规海外支付渠道订阅国际套餐。结合本站 quota-bench 同口径有条件实测：\n\n• Claude Pro（$20/月）：实测周额度按 4.35 推算月度约 42–70× 月费（约 $800–$1,390/月，覆盖输出为主与 Agent 两种 Opus 5.5 负载）。\n• X Subscription Ultra（$200/月，与 Cursor CLI 共享周池）：实测 grok-4.7-medium 约 $1,500/周（±25%），推算月度约 33× 月费（约 $6,500/月）。\n• ChatGPT Pro 200 / Codex（$200/月）：实测 gpt-6-astra 周额度约 $1,222/周，推算月度约 27× 月费（约 $5,300/月）。\n• GitHub Copilot Pro（$10/月）与 Pro+（$39/月）：官方直接公布月度 AI 信用额度（Pro 含 $15、Pro+ 含 $70），IDE 原生集成度高。\n\n请注意：Claude Pro、Codex Pro 200 与 X Ultra 均为周窗口实测，月度数字按周 × 4.35 粗估，属于有条件实测而非官方承诺额度。',
      },
    },
    {
      heading: {
        en: 'Metering traps to check before paying for any coding plan',
        zh: '付款前务必核对的 4 个常见计量陷阱',
      },
      body: {
        en: '1. Model calls ≠ user prompts: Agentic loops read files, run tests, and inspect diffs automatically. A single prompt can consume 10–30 model calls.\n2. Nested windows bind at the tightest cap: If a plan gives 6,000 calls/5h and 90,000 calls/month, the monthly cap is the binding ceiling—you cannot spend 6,000 every 5 hours all month.\n3. Coding subscriptions are not general API balances: Unless a plan explicitly states console API credits (such as Claude Max 5x $100 / Max 20x $200 in Claude Console), do not expect a subscription to pay for standalone production API calls.\n4. Third-party models on new plans: As detailed in our Cursor / X Subscription guide, some new tiers include a shared pool for first-party models while billing third-party models separately at API list price.',
        zh: '1. “模型调用次数”不等于“提问次数”：Agent 模式下模型会自动读文件、跑测试、改 diff，一次自然语言指令可能触发 10–30 次底层调用。\n2. 多层嵌套时间窗以最紧上限为准：例如同时限制 5 小时 6,000 次与每月 90,000 次时，全月真实天花板是 90,000 次，不可把短周期上限简单乘以天数。\n3. 编程订阅不能抵扣独立 API 账单：除非官方明确声明附赠 Console API 额度（例如 Claude Max 5x 附赠 $100、Max 20x 附赠 $200 且限定 Claude Console 使用），否则编程套餐无法用于生产应用的 API Key 扣费。\n4. 留意新旧套餐第三方模型计费变化：部分平台（如新版 X Subscription 与旧版 Cursor 套餐）对自家模型给共享池，而对第三方模型改按 API 标价单独计费。',
      },
    },
    {
      heading: {
        en: 'When to skip subscriptions and use pay-as-you-go API instead',
        zh: '什么时候直接用按量 API 反而比包月订阅更合适？',
      },
      body: {
        en: 'Light or intermittent coding users (for example, a few dozen turns per week) often spend well under $10–$20/month using direct CNY API keys (DeepSeek, Qwen, GLM, Kimi) with prompt caching enabled in tools like Cline, Roo Code, or OpenCode—with zero 5-hour cooldowns.\n\nConversely, full-time engineers running daily autonomous coding agents frequently exceed $200–$1,000/month at raw API rates, where a flat subscription or a hybrid setup (one domestic Coding Plan for routine tasks + one international plan or API key for tough architecture/debugging) offers the strongest value.',
        zh: '如果你只是轻度或间歇性使用 AI 编程（例如每周仅几十轮对话），在 Cline、Roo Code、OpenCode 等客户端直接配置 DeepSeek、Qwen、GLM 或 Kimi 的人民币按量 API（开启提示词缓存），月花销往往远低于包月门槛，且不受 5 小时冷却窗口打断。\n\n相反，全职高频运行编程 Agent 的工程师按 API 原价月消耗动辄数百至上千美元，此时采用包月订阅或“主力国产 Coding Plan 处理日常 + 国际旗舰订阅/按量 API 攻坚复杂问题”的混合组合，综合性价比与稳定性往往最佳。',
      },
    },
  ],
  faqs: [
    {
      question: {
        en: 'Which AI coding subscriptions can developers in China buy directly with Alipay or WeChat Pay?',
        zh: '国内开发者可以直接用支付宝或微信购买哪些 AI 编程订阅？',
      },
      answer: {
        en: 'Domestic Coding Plans including Volcengine Ark Coding Plan, Aliyun Bailian Coding Plan, and Zhipu GLM Coding Plan (bigmodel.cn) support direct mainland access and CNY checkout via Alipay/WeChat Pay. Confirm current availability and enterprise invoice rules on each official pricing page.',
        zh: '火山方舟 Coding Plan、阿里云百炼 Coding Plan 以及智谱 GLM Coding Plan（国内站 bigmodel.cn）等国产编程套餐均支持大陆直连与人民币（支付宝/微信）支付，具体档位与企业开票规则以各官方页为准。',
      },
    },
    {
      question: {
        en: 'How does Volcengine Coding Plan Pro compare to Claude Pro or Codex Pro 200 on quota-bench?',
        zh: '按 quota-bench 实测月费倍数，火山方舟 Pro 对比 Claude Pro 和 Codex Pro 200 表现如何？',
      },
      answer: {
        en: 'In x2v’s conditional quota-bench measurements (valued at public API list prices, not official allowances), Claude Pro ($20) measured ≈ 42–70×, Codex Pro 200 ($200) ≈ 27×, and Volcengine Coding Plan Pro (CNY 200 ≈ $29) ≈ 22× (≈ $640/mo on kimi-k3). Each plan runs different models and window structures, so compare both model capability and access friction.',
        zh: '在 x2v 同口径有条件实测中（按公开 API 标价折算，非官方额度）：Claude Pro（$20）约 42–70×，Codex Pro 200（$200）约 27×，火山方舟 Pro（¥200 ≈ $29）约 22×（kimi-k3 约合 $640/月）。三者对应模型与窗口机制不同，需兼顾模型能力、直连体验与支付门槛。',
      },
    },
    {
      question: {
        en: 'Can I share one coding subscription across an automated CI pipeline or backend app?',
        zh: '可以把个人 AI 编程订阅拿来跑自动化 CI 或给后端应用提供接口吗？',
      },
      answer: {
        en: 'No. Consumer and individual coding subscriptions are intended for interactive developer use inside authorized IDEs or CLIs and enforce strict rolling-window rate limits and terms of service. Automated pipelines and production apps should use metered API keys.',
        zh: '不可以。个人编程订阅通常仅限在官方授权的 IDE 或 CLI 中交互式使用，受严格的滚动限速与服务条款约束。自动化流水线或线上应用必须使用按量计费的 API Key。',
      },
    },
    {
      question: {
        en: 'How can I tell if my coding workload is cheaper on API pay-as-you-go or a subscription?',
        zh: '如何判断我自己的编程用量是按量 API 便宜，还是包月订阅更划算？',
      },
      answer: {
        en: 'Start with our AI Coding Agent API Cost Calculator preset (/calculator/coding-agent), adjust daily turns and prompt-cache hit rate (typically 65%–85%), and compare the resulting monthly USD/CNY bill directly against our Subscription A vs B pages and Quota-Bench leaderboard.',
        zh: '打开本站「AI 编程 Agent 成本计算器」（/zh/calculator/coding-agent），按你的日调用轮数与缓存命中率（通常 65%–85%）算出按量月费，再对照本站「订阅套餐 A vs B 对比」与「套餐额度实测榜」即可直观判断。',
      },
    },
  ],
  sources: [
    {
      label: { en: 'Aliyun Bailian Coding Plan official documentation', zh: '阿里云百炼 Coding Plan 官方文档' },
      url: 'https://help.aliyun.com/zh/model-studio/coding-plan',
    },
    {
      label: { en: 'Zhipu GLM Coding Plan official page (China)', zh: '智谱 GLM Coding Plan 国内官方页' },
      url: 'https://bigmodel.cn/glm-coding',
    },
    {
      label: { en: 'Anthropic Claude subscription plans', zh: 'Anthropic 官方 Claude 订阅套餐页' },
      url: 'https://claude.com/pricing',
    },
    {
      label: { en: 'OpenAI Codex pricing & subscription documentation', zh: 'OpenAI Codex 官方计费与订阅文档' },
      url: 'https://developers.openai.com/codex/pricing/',
    },
    {
      label: { en: 'GitHub Copilot plans & pricing', zh: 'GitHub Copilot 官方套餐价格' },
      url: 'https://github.com/features/copilot/plans',
    },
  ],
  relatedLinks: [
    {
      label: { en: 'Subscription quota leaderboard (Quota-Bench)', zh: '套餐额度实测榜（月费倍数排行）' },
      url: { en: '/en/quota-bench', zh: '/zh/quota-bench' },
    },
    {
      label: { en: 'AI Coding Agent API cost calculator preset', zh: 'AI 编程 Agent 日常 Token 成本计算器' },
      url: { en: '/en/calculator/coding-agent', zh: '/zh/calculator/coding-agent' },
    },
    {
      label: { en: 'Compare AI subscription plans', zh: '浏览与对比全部 AI 订阅套餐' },
      url: { en: '/en/compare/plans', zh: '/zh/compare/plans' },
    },
    {
      label: { en: 'Codex Pro 200 quota benchmark guide', zh: 'Codex Pro 200 额度实测指南' },
      url: { en: '/en/guides/codex-pro-200-quota-benchmark', zh: '/zh/guides/codex-pro-200-quota-benchmark' },
    },
    {
      label: { en: 'Claude Pro · Opus 5.5 quota guide', zh: 'Claude Pro · Opus 5.5 额度实测指南' },
      url: { en: '/en/guides/claude-pro-opus-5-5-quota', zh: '/zh/guides/claude-pro-opus-5-5-quota' },
    },
  ],
};
