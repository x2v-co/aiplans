import type { AiCatalogItem } from './ai-vertical-catalog';

export const VERIFIED_1203 = '2026-12-03';
export const GEMINI_LIVE_SEED_1203 = 'seed:catalog-2026-12-03-gemini-4-live:apply';
export const GEMINI_LIVE_SOURCES_1203 = {
  pricing: 'https://aistudio.google.com/docs/pricing',
  changelog: 'https://aistudio.google.com/docs/changelog',
  rateLimits: 'https://aistudio.google.com/docs/rate-limits',
  live: 'https://aistudio.google.com/docs/models/gemini-4-live',
  translate: 'https://aistudio.google.com/docs/models/gemini-4-live-translate',
};

function row(slug: string, fields: Partial<AiCatalogItem>): AiCatalogItem {
  const modelUrl = `${GEMINI_LIVE_SOURCES_1203.live}${slug.endsWith('-translate') ? '-translate' : ''}`;
  return {
    slug, name: 'Gemini 4 Live', provider: 'Google', providerSlug: 'google',
    kind: 'voice-model', modelCategory: 'speech', status: 'available',
    pricing: '', unit: 'per_1m_tokens', pricingUnit: 'per_1m_tokens',
    billingUnit: 'per_1m_tokens', priceStatus: 'priced', pricingConfidence: 'verified', currency: 'USD',
    access: ['api'], realtime: true, pricingChannel: 'Gemini Developer API / Google AI Studio / Gemini Live API',
    capabilities: [], bestFor: '', releasedAt: '2026-12-02',
    lastVerified: VERIFIED_1203, verifiedAt: VERIFIED_1203, url: modelUrl,
    sourceUrls: [
      { label: 'Google AI Studio pricing', url: GEMINI_LIVE_SOURCES_1203.pricing, publisher: 'Google' },
      { label: 'Official model card', url: modelUrl, publisher: 'Google' },
      { label: 'Changelog', url: GEMINI_LIVE_SOURCES_1203.changelog, publisher: 'Google' },
      { label: 'Rate limits', url: GEMINI_LIVE_SOURCES_1203.rateLimits, publisher: 'Google' },
    ],
    deferredDbSeed: true, deferredDbSeedScript: GEMINI_LIVE_SEED_1203,
    ...fields,
  };
}

export const GEMINI_LIVE_CATALOG_1203: AiCatalogItem[] = [
  row('gemini-4-live', {
    pricing: 'Paid USD/M tokens: input text $0.75, audio $3.00, image/video $1.00; output text $4.50, audio $12.00',
    bestFor: 'Real-time multimodal voice conversations with optional configurable thinking on the Gemini Live API.',
    capabilities: ['real-time speech', 'thinking', 'function calling', 'Google Search grounding', 'Proactive Video'],
    inputModalities: ['text', 'image', 'audio', 'video'], outputModalities: ['text', 'audio'],
    contextWindow: 131072, contextWindowLabel: '131,072 input / 65,536 output tokens',
    usageRates: [
      { priceKind: 'text input', price: 0.75, unit: 'per_1m_tokens' },
      { priceKind: 'audio input', price: 3, unit: 'per_1m_tokens' },
      { priceKind: 'image input', price: 1, unit: 'per_1m_tokens' },
      { priceKind: 'video input', price: 1, unit: 'per_1m_tokens' },
      { priceKind: 'text output', price: 4.5, unit: 'per_1m_tokens' },
      { priceKind: 'audio output', price: 12, unit: 'per_1m_tokens' },
    ],
    notes: 'Gemini Developer API / Google AI Studio / Gemini Live API. Stable version: gemini-4-live; latest update December 2026. Paid prices are USD per 1M tokens. Input: $0.75 (text), $3.00 or $0.005/min (audio), $1.00 or $0.002/min (image/video, one combined official rate). Output price (including thinking tokens): $4.50 (text), $12.00 or $0.018/min (audio). Minute quotes are alternatives to the token rates, not additional charges. Free tier input and output: Free of charge. Input token limit 131,072; output token limit 65,536. Context caching, Batch, Flex and Priority: not supported. Token pricing matches Gemini 3.8 Live; paid-tier TPM limits increase. Published TPM: Free 65,000; Tier 1 250,000; Tier 2 600,000; Tier 3 15,000,000. RPM/RPD: Not set. No previous-generation TPM comparison table is published on the rate-limits page. Paid Grounding with Google Search: 5,000 free search requests/month shared across Gemini 3 and newer, then $14 per 1,000 requests, daily cap 1,500/day. One customer request may cause multiple Search queries; each query is billed.',
    descriptionZh: 'Gemini 4 Live（gemini-4-live）是 Google Gemini Developer API / Google AI Studio 的 Gemini Live API 实时多模态语音模型，可配置思考。稳定版本为 gemini-4-live，2026-12-02 发布，最近更新为 2026 年 12 月，2026-12-03 核验。输入支持文本、图像、音频、视频，输出文本和音频；输入上限 131,072 tokens，输出上限 65,536 tokens。付费档（USD/百万 tokens）：输入文本 $0.75，音频 $3.00（或 $0.005/分钟），图像/视频合并官方费率 $1.00（或 $0.002/分钟）；输出价格（含思考 tokens，官方栏名 “Output price (including thinking tokens)”）：文本 $4.50，音频 $12.00（或 $0.018/分钟）。分钟价为同一用量的另一报价方式，不叠加计费。免费档输入和输出均免费（Free of charge）。不支持上下文缓存、Batch、Flex、Priority。Token 定价与 Gemini 3.8 Live 相同，付费档 TPM 限额提高；公布的 TPM：Free 65,000，Tier 1 250,000，Tier 2 600,000，Tier 3 15,000,000；RPM/RPD 均为 Not set。速率限制页未公布上一代 TPM 对照表。付费档 Google Search grounding：每月免费 5,000 次搜索请求，与 Gemini 3 及更新模型共享；之后 $14/1,000 次，每日上限 1,500 次。一次用户请求可能触发多次搜索查询，每次查询单独计费。',
  }),
  row('gemini-4-live-translate', {
    name: 'Gemini 4 Live Translate',
    pricing: 'Paid USD/M audio tokens: input $3.50; output $21.00',
    bestFor: 'Real-time speech-to-speech translation across more than 70 languages with translated audio and transcript output.',
    capabilities: ['real-time speech translation', 'instant voice replication', 'transcript'],
    inputModalities: ['audio'], outputModalities: ['audio', 'text'],
    contextWindow: 16384, contextWindowLabel: '16,384 input / 32,768 output tokens',
    usageRates: [
      { priceKind: 'audio input', price: 3.5, unit: 'per_1m_tokens' },
      { priceKind: 'audio output', price: 21, unit: 'per_1m_tokens' },
    ],
    notes: 'Gemini Developer API / Google AI Studio / Gemini Live API. Stable version: gemini-4-live-translate; latest update December 2026. Input audio (speech); output audio (translated speech) and text (transcript). Paid prices are USD per 1M audio tokens. Input: $3.50 or $0.0053/min (audio). Output price: $21.00 or $0.0315/min (audio). The official output column is “Output price”. Billing is total input + output audio tokens at 25 tokens/second, effective price approximately $0.0368/min; this is a blended explanatory estimate, not a third billable rate. Minute quotes are alternatives to the token rates, not additional charges. Free tier input and output: Free of charge. Input token limit 16,384; output token limit 32,768. Context caching, Batch, Flex, Priority, thinking and grounding: not supported. Token pricing is unchanged from gemini-3.5-live-translate-preview; Tier 2 and Tier 3 TPM limits increase. Published TPM: Free 20,000; Tier 1 100,000; Tier 2 1,000,000; Tier 3 5,000,000. RPM/RPD: Not set. No previous-generation TPM comparison table is published on the rate-limits page.',
    descriptionZh: 'Gemini 4 Live Translate（gemini-4-live-translate）是 Google Gemini Developer API / Google AI Studio 的 Gemini Live API 实时语音翻译模型，支持超过 70 种语言。稳定版本为 gemini-4-live-translate，2026-12-02 发布，最近更新为 2026 年 12 月，2026-12-03 核验。输入为语音音频，输出为翻译语音和文字转录；输入上限 16,384 tokens，输出上限 32,768 tokens。付费档（USD/百万音频 tokens）：输入 $3.50 或 $0.0053/分钟；输出价格（官方栏名 “Output price”）$21.00 或 $0.0315/分钟。按每秒 25 音频 tokens 计算输入加输出的总消耗，合计有效价约 $0.0368/分钟；该合计仅为说明，不是第三项计费费率。分钟价为同一用量的另一报价方式，不叠加计费。免费档输入和输出均免费（Free of charge）。不支持上下文缓存、Batch、Flex、Priority、思考和 grounding。Token 定价与 gemini-3.5-live-translate-preview 相同，仅 Tier 2 和 Tier 3 的 TPM 限额提高；公布的 TPM：Free 20,000，Tier 1 100,000，Tier 2 1,000,000，Tier 3 5,000,000；RPM/RPD 均为 Not set。速率限制页未公布上一代 TPM 对照表。',
  }),
];
