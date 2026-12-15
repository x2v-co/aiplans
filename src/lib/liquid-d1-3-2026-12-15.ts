import type { AiCatalogItem } from './ai-vertical-catalog';

export const LIQUID_D1_DOCS = 'https://docs.liquid.ai/lfm/models/d1.md';
export const LIQUID_DECISION_DOCS = 'https://docs.liquid.ai/lfm/models/decision-models';
export const LIQUID_D1_VERIFIED = '2026-12-15';
export const LIQUID_D1_SEED = 'seed:catalog-2026-12-15-liquid';

export const LIQUID_D1_3_SPECS = [
  { slug: 'liquid-d1-3', model: 'd1.3', input: 0.02,
    positioning: 'Faster, lower-cost hosted decision model with the same question types as d1.3-ultra.',
    positioningZh: '速度更快、价格更低的托管决策模型，支持与 d1.3-ultra 相同的问题类型。' },
  { slug: 'liquid-d1-3-ultra', model: 'd1.3-ultra', input: 0.042,
    positioning: 'The latest, most capable hosted decision model in the d1 family, for harder decisions.',
    positioningZh: 'd1 系列最新、能力最强的托管决策模型，适合更复杂的决策。' },
] as const;

/** Official Liquid API tariffs; separate from the legacy Vercel d1 / d1-ultra rows. */
export const LIQUID_D1_3_CATALOG: AiCatalogItem[] = LIQUID_D1_3_SPECS.map(spec => ({
  kind: 'decision-model', slug: spec.slug, name: `Liquid ${spec.model}`,
  provider: 'Liquid AI', providerSlug: 'liquid', modelCategory: 'decision', status: 'available',
  pricingProviderSlug: 'liquid', pricingChannel: 'Liquid API',
  pricing: `Liquid API: $${spec.input}/1M input tokens; output $0`,
  unit: '$/1M input tokens', pricingUnit: 'per_1m_tokens', billingUnit: 'per_token', currency: 'USD',
  inputPricePer1M: spec.input, outputPricePer1M: 0, pricePer1MTasks: null, pricePerUnit: null,
  priceStatus: 'priced', pricingConfidence: 'verified',
  contextWindow: 65_536, contextWindowLabel: '65,536 input tokens per question (question + state + media)',
  inputModalities: ['text', 'image', 'audio'], outputModalities: ['text'], access: ['api'],
  capabilities: ['classification', 'routing', 'scoring', 'typed extraction'],
  bestFor: spec.positioning,
  notes: `Liquid API model ID: ${spec.model}. ${spec.positioning} Text, image and audio input; structured answers and calibrated probabilities with zero generated tokens. Input limit: 65,536 tokens per question, including question, state and media; a separate 250,000-byte text limit also applies. Only input tokens are billed: state and media once per request, plus each question's instructions, options and answer slots. USD $${spec.input}/1M input tokens; output $0; no per-task fee. Source: docs.liquid.ai (${LIQUID_D1_DOCS}). Verified ${LIQUID_D1_VERIFIED}.`,
  descriptionZh: `Liquid ${spec.model}，官方 Liquid API 型号 ${spec.model}。${spec.positioningZh}支持文本、图像、音频输入，返回结构化答案和校准概率，不生成输出 tokens。每个问题的输入上限为 65,536 tokens（含问题、状态和媒体），另有 250,000 字节的文本上限。仅按输入 tokens 收费：每请求的状态和媒体计一次，加上各问题的指令、选项和答案槽位。官方刊例为每百万输入 tokens $${spec.input}（USD），输出 $0，无按任务收费。来源 docs.liquid.ai，核对日期 ${LIQUID_D1_VERIFIED}。`,
  url: LIQUID_D1_DOCS,
  sourceUrls: [
    { label: 'Hosted d1 models: official pricing, limits and token accounting', url: LIQUID_D1_DOCS, publisher: 'Liquid AI' },
    { label: 'Decision Models: model selection', url: LIQUID_DECISION_DOCS, publisher: 'Liquid AI' },
  ],
  lastVerified: LIQUID_D1_VERIFIED, verifiedAt: LIQUID_D1_VERIFIED,
  deferredDbSeed: true, deferredDbSeedScript: `${LIQUID_D1_SEED} -- --apply`,
}));
