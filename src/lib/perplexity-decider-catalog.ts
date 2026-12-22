import type { AiCatalogItem } from './ai-vertical-catalog';

export const DECIDER_SOURCE = 'https://vercel.com/changelog/perplexity-decider-v1-2-models-now-available-on-ai-gateway';
export const PPLX_DECISIONS_DOCS = 'https://docs.perplexity.ai/docs/decisions/decisions';
export const PPLX_DECISIONS_CHANGELOG = 'https://docs.perplexity.ai/docs/resources/changelog';

const FLASH_V12_DEPRECATED: Partial<AiCatalogItem> = {
  status: 'deprecated',
  shutdownDate: '2026-12-28',
  replacementModel: 'perplexity-pplx-decider-flash-v1-3',
  deprecationSourceUrl: PPLX_DECISIONS_CHANGELOG,
  lastVerified: '2026-12-18',
  verifiedAt: '2026-12-18',
  notes: 'Deprecated; pplx-decider-flash-v1.2 sunsets on 2026-12-28. Migrate to pplx-decider-flash-v1.3 or alias pplx-decider-flash-latest ($0.01/M input tokens; output free). pplx-decider-v1.2 is unaffected. Vercel AI Gateway ID: perplexity/pplx-decider-flash-v1.2. Vercel AI Gateway rates apply only to Vercel AI Gateway; billed on input tokens only; output $0. Apache-2.0 open weights. Cache and per-task rates are unverified.',
  descriptionZh: 'pplx-decider-flash-v1.2 已弃用，将于 2026-12-28 停止服务。请迁移至 pplx-decider-flash-v1.3 或别名 pplx-decider-flash-latest（输入 $0.01/M tokens，输出免费）。pplx-decider-v1.2 不受影响。Vercel AI Gateway 标识：perplexity/pplx-decider-flash-v1.2（所列费率仅适用于 Vercel AI Gateway，仅按输入 tokens 计费，输出 $0，Apache-2.0 开源权重，缓存与按任务费率未核验）。',
  sourceUrls: [
    { label: 'Vercel AI Gateway announcement', url: DECIDER_SOURCE, publisher: 'Vercel' },
    { label: 'Perplexity Decisions API documentation', url: PPLX_DECISIONS_DOCS, publisher: 'Perplexity' },
    { label: 'Perplexity API changelog', url: PPLX_DECISIONS_CHANGELOG, publisher: 'Perplexity' },
  ],
};

/** Verified 2026-10-17 (flash v1.2 deprecation verified 2026-12-18). Listed rates apply only to Vercel AI Gateway. */
export const PERPLEXITY_DECIDER_CATALOG: AiCatalogItem[] = [
  { slug: 'perplexity-pplx-decider-v1-2', name: 'Perplexity Decider V1.2 27B', input: 0.02,
    endpoint: 'perplexity/pplx-decider-v1.2' },
  { slug: 'perplexity-pplx-decider-flash-v1-2', name: 'Perplexity Decider V1.2 Flash', input: 0.01,
    endpoint: 'perplexity/pplx-decider-flash-v1.2' },
].map(({ slug, name, input, endpoint }) => ({
  kind: 'decision-model', slug, name, provider: 'Perplexity', providerSlug: 'perplexity',
  modelCategory: 'decision', status: 'available',
  pricing: `Vercel AI Gateway: $${input}/M input; output free`,
  unit: '$/1M input tokens', pricingUnit: 'per_1m_tokens', billingUnit: 'per_token',
  inputPricePer1M: input, outputPricePer1M: 0, pricePer1MTasks: null,
  priceStatus: 'priced', pricePerUnit: null, currency: 'USD',
  contextWindow: 262_144, contextWindowLabel: '262144 tokens',
  license: 'Apache-2.0', access: ['api', 'open-weights'],
  inputModalities: ['text'], outputModalities: ['text'],
  capabilities: [], bestFor: 'Decision tasks.',
  pricingProviderSlug: 'vercel-ai-gateway', pricingChannel: 'Vercel AI Gateway',
  pricingConfidence: 'verified', lastVerified: '2026-10-17', verifiedAt: '2026-10-17',
  notes: `Vercel AI Gateway ID: ${endpoint}. Billed on input tokens only; output $0. Apache-2.0 open weights. Cache and per-task rates are unverified.`,
  url: DECIDER_SOURCE,
  sourceUrls: [{ label: 'Vercel AI Gateway announcement', url: DECIDER_SOURCE, publisher: 'Vercel' }],
  deferredDbSeed: true, deferredDbSeedScript: 'seed:glimpse-decider:apply',
  ...(slug === 'perplexity-pplx-decider-flash-v1-2' ? FLASH_V12_DEPRECATED : {}),
}));
