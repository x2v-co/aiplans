import type { AiCatalogItem } from './ai-vertical-catalog';

export const PERPLEXITY_GUARDIAN_DOCS = 'https://docs.perplexity.ai/docs/decisions/guardian';
export const PERPLEXITY_GUARDIAN_CHANGELOG = 'https://docs.perplexity.ai/docs/resources/changelog';
const VERIFIED = '2026-12-17';

export const PERPLEXITY_GUARDIAN_1_DECIDER: AiCatalogItem = {
  slug: 'perplexity-guardian-1-decider',
  name: 'Perplexity Guardian 1 Decider',
  provider: 'Perplexity',
  providerSlug: 'perplexity',
  kind: 'decision-model',
  modelCategory: 'decision',
  status: 'available',
  releasedAt: '2026-12-15',
  pricing: 'Decisions API: $0.02/1M input tokens; output free',
  unit: '$/1M input tokens',
  pricingUnit: 'per_1m_tokens',
  billingUnit: 'per_token',
  inputPricePer1M: 0.02,
  outputPricePer1M: 0,
  pricePer1MTasks: null,
  priceStatus: 'priced',
  pricePerUnit: null,
  pricingConfidence: 'verified',
  currency: 'USD',
  contextWindow: 262_144,
  contextWindowLabel: '262144 tokens',
  pricingProviderSlug: 'perplexity',
  pricingChannel: 'Perplexity Decisions API',
  access: ['api'],
  inputModalities: ['text', 'image'],
  outputModalities: ['text'],
  capabilities: ['cybersecurity', 'noul', 'choice', 'score'],
  bestFor: 'Cybersecurity decisions: triage logs and agent sessions, or screen untrusted content with probability scores.',
  notes: 'Guardian 1 Decider is a cybersecurity decision model on the Perplexity Decisions API. Model ID guardian-1-decider; alias guardian-decider-latest tracks the latest Guardian Decider version. Each request bills input tokens at USD $0.02 per million, and output tokens are free, with no per-request fee. Context window is 262,144 tokens (256K) for state plus one question. Supports noul, choice and score questions (not locate); state can include images. Listed on the Decisions API from 2026-12-15. Official docs checked 2026-12-17.',
  descriptionZh: 'Perplexity Guardian 1 Decider 是 Perplexity Decisions API 上面向网络安全的决策模型，模型 ID 为 guardian-1-decider，别名 guardian-decider-latest 会跟随最新的 Guardian Decider 版本。每次请求按每百万输入 tokens $0.02（USD）计费，输出 tokens 免费，且不收取按请求费用。上下文窗口为 262,144 tokens（256K），覆盖 state 与一个问题。支持 noul、choice 和 score 问题（不支持 locate），state 可包含图像。自 2026-12-15 起在 Decisions API 上架。来源为官方文档，核对日期 2026-12-17。',
  url: PERPLEXITY_GUARDIAN_DOCS,
  sourceUrls: [
    { label: 'Perplexity Guardian 1 Decider docs', url: PERPLEXITY_GUARDIAN_DOCS, publisher: 'Perplexity' },
    { label: 'Perplexity API changelog', url: PERPLEXITY_GUARDIAN_CHANGELOG, publisher: 'Perplexity' },
  ],
  lastVerified: VERIFIED,
  verifiedAt: VERIFIED,
};
