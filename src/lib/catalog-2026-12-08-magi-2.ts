import type { AiCatalogItem } from './ai-vertical-catalog';

/** Official pricing and batch documentation verified 2026-12-08. */
export const VERIFIED_1208 = '2026-12-08';
export const MAGI_2_SEED_1208 = 'seed:catalog-2026-12-08-magi-2:apply';
export const MAGI_2_SOURCES_1208 = {
  domestic: 'https://platform.sandai.cn/docs/model-pricing/',
  international: 'https://platform.sand.ai/docs/model-pricing/',
  domesticBatch: 'https://platform.sandai.cn/docs/batches/',
  internationalBatch: 'https://platform.sand.ai/docs/batches/',
};

export const MAGI_2_CATALOG_1208: AiCatalogItem[] = [{
  slug: 'magi-2', name: 'Sand.ai MAGI-2', provider: 'Sand.ai', providerSlug: 'sand-ai',
  kind: 'video-model', modelCategory: 'video', status: 'available',
  pricing: 'Official Standard: domestic CNY 0.5/s; international USD 0.08/s (both 1080p; original currencies, no FX conversion)',
  unit: 'second', pricingUnit: 'per_second', billingUnit: 'per_second',
  priceStatus: 'priced', pricingConfidence: 'verified', resolutionTier: '1080p',
  // No single item currency or headline amount: each official rate retains its currency.
  usageRates: [
    { priceKind: 'magi_2_standard_domestic_cny_1080p', price: 0.5, currency: 'CNY', unit: 'second' },
    { priceKind: 'magi_2_standard_international_usd_1080p', price: 0.08, currency: 'USD', unit: 'second' },
  ],
  access: ['api'], inputModalities: ['text', 'image'], outputModalities: ['video'],
  capabilities: ['video generation', '1080p'], bestFor: '1080p video generation through Sand.ai’s official platforms.',
  lastVerified: VERIFIED_1208, verifiedAt: VERIFIED_1208,
  url: MAGI_2_SOURCES_1208.international,
  sourceUrls: [
    { label: 'Domestic Standard pricing', url: MAGI_2_SOURCES_1208.domestic, publisher: 'Sand.ai' },
    { label: 'International Standard pricing', url: MAGI_2_SOURCES_1208.international, publisher: 'Sand.ai' },
    { label: 'Domestic offline batch documentation', url: MAGI_2_SOURCES_1208.domesticBatch, publisher: 'Sand.ai' },
    { label: 'International offline batch documentation', url: MAGI_2_SOURCES_1208.internationalBatch, publisher: 'Sand.ai' },
  ],
  notes: [
    'Official Standard domestic pricing is CNY 0.5 per second at 1080p on platform.sandai.cn; international pricing is USD 0.08 per second at 1080p on platform.sand.ai.',
    'Both rates are recorded independently in their original currencies, without FX conversion.',
    'As verified on 2026-12-08, both official pricing page banners say top-up is unsupported.',
    "Official offline batch docs do not publish a unit price (billed at the organization's batch rate).",
  ].join(' '),
  descriptionZh: [
    'Sand.ai MAGI-2 是提供 1080p 视频生成的模型。官方 Standard 国内平台 platform.sandai.cn 定价为 0.5 元/秒（1080p）；国际平台 platform.sand.ai 定价为 0.08 USD/s（1080p）。',
    '两条价格分别按官方原币记录，不作汇率换算或跨币种比价。',
    '截至 2026-12-08 核验，两站官方定价页横幅仍标注暂不支持充值。',
    '官方离线批量文档未公布单价（按组织批量单价计费）。',
  ].join(' '),
  deferredDbSeed: true, deferredDbSeedScript: MAGI_2_SEED_1208,
}];
