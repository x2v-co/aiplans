import type { AiCatalogItem } from './ai-vertical-catalog';

/** Supplied official evidence verified 2026-12-06; catalog reviewed 2026-12-08. */
export const VERIFIED_1208 = '2026-12-08';
export const MAI_TRANSCRIBE_SEED_1208 = 'seed:catalog-2026-12-08-mai-transcribe-2.5:apply';
export const MAI_TRANSCRIBE_PROMO_THROUGH = '2026-12-31';
export const MAI_TRANSCRIBE_SOURCES_1208 = {
  model: 'https://microsoft.ai/models/mai-transcribe-2-5/',
  news: 'https://microsoft.ai/news/mai-transcribe-2-5/',
  announcement: 'https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/mai-transcribe-2-5-1-on-multilingual-accuracy-and-speed-at-0-10-per-hour-of-audi/4578746',
  azure: 'https://azure.microsoft.com/en-us/pricing/details/speech/',
  openrouter: 'https://openrouter.ai/microsoft/mai-transcribe-2.5',
  vercel: 'https://vercel.com/ai-gateway/models',
  foundry: 'https://ai.azure.com/catalog/models/MAI-Transcribe-2.5',
};

export const MAI_TRANSCRIBE_CATALOG_1208: AiCatalogItem[] = [{
  slug: 'microsoft-mai-transcribe-2.5', name: 'MAI Transcribe 2.5',
  provider: 'Microsoft', providerSlug: 'microsoft',
  kind: 'voice-model', modelCategory: 'speech', status: 'preview',
  pricing: 'Limited-time promo $0.10/hour of audio through 12/31/2026; post-promo list price unpublished',
  unit: 'hour', pricingUnit: 'per_hour', priceStatus: 'priced', pricingConfidence: 'verified', currency: 'USD',
  pricingChannel: 'Azure Speech in Microsoft Foundry',
  usageRates: [{ priceKind: 'transcription_promo', price: 0.10, unit: 'hour', validThrough: MAI_TRANSCRIBE_PROMO_THROUGH }],
  access: ['cloud-api'], inputModalities: ['audio'], outputModalities: ['text'],
  capabilities: ['speech-to-text', '65 languages'],
  bestFor: 'Multilingual speech-to-text across 65 languages through Azure Speech in Microsoft Foundry.',
  releasedAt: '2026-12-03', lastVerified: VERIFIED_1208, verifiedAt: VERIFIED_1208,
  url: MAI_TRANSCRIBE_SOURCES_1208.model,
  sourceUrls: [
    { label: 'Microsoft model and limited-time pricing', url: MAI_TRANSCRIBE_SOURCES_1208.model, publisher: 'Microsoft' },
    { label: 'Microsoft launch announcement', url: MAI_TRANSCRIBE_SOURCES_1208.news, publisher: 'Microsoft' },
    { label: 'Public preview announcement', url: MAI_TRANSCRIBE_SOURCES_1208.announcement, publisher: 'Microsoft' },
    { label: 'Azure Speech promotional deadline footnote', url: MAI_TRANSCRIBE_SOURCES_1208.azure, publisher: 'Microsoft Azure' },
    { label: 'OpenRouter Azure channel', url: MAI_TRANSCRIBE_SOURCES_1208.openrouter, publisher: 'OpenRouter' },
    { label: 'Vercel AI Gateway models', url: MAI_TRANSCRIBE_SOURCES_1208.vercel, publisher: 'Vercel' },
    { label: 'Foundry catalog lifecycle', url: MAI_TRANSCRIBE_SOURCES_1208.foundry, publisher: 'Microsoft' },
  ],
  notes: [
    'Public preview per the Tech Community announcement; the Foundry catalog separately labels lifecycle Generally available (GA). This page follows the public preview announcement for availability.',
    'Official support: 65 languages. OpenRouter’s description still says 60 languages and is stale; the official count takes precedence.',
    'Microsoft publishes $0.10 per hour of audio as a limited-time promo: “Promo price until end of year” / “Pricing (limited time)”.',
    'Azure Speech footnote 10 says “Limited-time promotional offer till 12/31/2026” on the MAI Transcribe-2 row; there is no separately named 2.5 row there. Azure numeric placeholders are not price evidence; the $0.10 figure comes from microsoft.ai and Tech Community. Post-promo list price is unpublished.',
    'Commercial API access: Azure Speech in Microsoft Foundry; OpenRouter microsoft/mai-transcribe-2.5 through Azure at $0.10/hour with no markup against the official promo; Vercel AI Gateway at $0.10/hr.',
    'MAI Labs is a limited preview intended for personal, non-commercial use only, not a commercial API substitute.',
    'No separate MAI Transcribe 2.5 streaming price is published.',
    'Published 2026-12-03T17:02:08Z (2026-12-04 01:02:08 Asia/Singapore).',
  ].join(' '),
  descriptionZh: [
    'MAI Transcribe 2.5 是 Microsoft 的多语言语音转文字模型，官方支持 65 种语言，通过 Microsoft Foundry 中的 Azure Speech 提供 API。Tech Community 公告称其为公开预览（public preview）；Foundry 目录另标为正式可用（GA），本页可用状态遵循公开预览公告。',
    '官方限时促销价为每小时音频 $0.10，Microsoft 模型页标注 “Promo price until end of year” / “Pricing (limited time)”，即促销至年底。Azure Speech 定价页脚注 10 在 MAI Transcribe-2 行注明 “Limited-time promotional offer till 12/31/2026”，即至 2026-12-31；该表未单列 2.5 行，数字占位符不作为价格依据，$0.10 来自 microsoft.ai 与 Tech Community。促销结束后的刊例价尚未公布。',
    '商业 API 渠道包括 Microsoft Foundry 中的 Azure Speech、OpenRouter 的 microsoft/mai-transcribe-2.5（Azure 提供，每小时 $0.10，相对官方促销价无加价），以及 Vercel AI Gateway（每小时 $0.10）。OpenRouter 描述仍写 60 种语言，属于过时信息，以官方 65 种为准。',
    'MAI Labs 仅为个人、非商业用途的有限预览，不能替代商业 API。MAI Transcribe 2.5 尚未公布单独的流式价格。',
    '公告发布时间为 2026-12-03T17:02:08Z，即新加坡时间 2026-12-04 01:02:08；本目录于 2026-12-08 复核。',
  ].join(' '),
  deferredDbSeed: true, deferredDbSeedScript: MAI_TRANSCRIBE_SEED_1208,
}];
