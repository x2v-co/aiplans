import type { AiCatalogItem } from './ai-vertical-catalog';

/** Official snapshots independently fetched 2026-12-02, 08:23–08:29 Asia/Singapore. */
export const VERIFIED_1202 = '2026-12-02';
export const OPENAI_PRICING_1202 = 'https://developers.openai.com/api/docs/pricing';
export const OPENAI_DEPRECATIONS_1202 = 'https://developers.openai.com/api/docs/deprecations';
export const OPENAI_SEED_1202 = 'seed:catalog-2026-12-02-openai-sol-live-realtime:apply';
export const openaiModelDocs1202 = (slug: string) => `https://developers.openai.com/api/docs/models/${slug}`;

/** Matches existing official OpenAI standard/long-context variant identities.
 * Other service tiers remain variants of this model, never reseller channels. */
export const SOL_TIERS_1202 = [
  { key: 'standard', tier: 'Standard', context: 'short', input: 5, output: 30, cache: 0.5, write30m: 6.25, write12h: 12.5 },
  { key: 'long-context', tier: 'Standard', context: 'long', input: 10, output: 45, cache: 1, write30m: 12.5, write12h: 25 },
  { key: 'batch', tier: 'Batch', context: 'short', input: 2.5, output: 15, cache: 0.25, write30m: 3.125, write12h: 6.25 },
  { key: 'batch-long-context', tier: 'Batch', context: 'long', input: 5, output: 22.5, cache: 0.5, write30m: 6.25, write12h: 12.5 },
  { key: 'flex', tier: 'Flex', context: 'short', input: 2.5, output: 15, cache: 0.25, write30m: 3.125, write12h: 6.25 },
  { key: 'flex-long-context', tier: 'Flex', context: 'long', input: 5, output: 22.5, cache: 0.5, write30m: 6.25, write12h: 12.5 },
  { key: 'fast', tier: 'Fast', context: 'short', input: 10, output: 60, cache: 1, write30m: 12.5, write12h: 25 },
  { key: 'fast-long-context', tier: 'Fast', context: 'long', input: 20, output: 90, cache: 2, write30m: 25, write12h: 50 },
] as const;

export function openaiDeprecation1202(replacement: string): Partial<AiCatalogItem> {
  return {
    status: 'deprecated', deprecatedAt: '2026-12-01', shutdownDate: '2027-06-01',
    replacementModel: replacement, deprecationSourceUrl: OPENAI_DEPRECATIONS_1202,
    notes: `Upcoming deprecations: notice 2026-12-01; status Deprecated; API shutdown 2027-06-01. Replacement: ${replacement}.`,
  };
}

const sources = (slug: string, deprecated = false) => [
  { label: 'OpenAI official API pricing', url: OPENAI_PRICING_1202, publisher: 'OpenAI' },
  { label: 'OpenAI API model documentation', url: openaiModelDocs1202(slug), publisher: 'OpenAI' },
  ...(deprecated ? [{ label: 'OpenAI upcoming deprecations', url: OPENAI_DEPRECATIONS_1202, publisher: 'OpenAI' }] : []),
];
function live(slug: 'gpt-live-1' | 'gpt-live-1.1'): AiCatalogItem {
  const deprecated = slug === 'gpt-live-1';
  return {
    kind: 'voice-model', slug, name: slug === 'gpt-live-1' ? slug : 'GPT-Live-1.1',
    provider: 'OpenAI', providerSlug: 'openai', modelCategory: 'speech', status: 'available',
    pricing: 'Active $0.05/minute; Standby $0.02/minute (billed per second)',
    unit: 'minute', pricingUnit: 'per_minute', billingUnit: 'per_minute', pricePerUnit: 0.05,
    priceStatus: 'priced', pricingConfidence: 'verified', currency: 'USD', access: ['api'],
    accessNote: 'OpenAI API: v1/live/sessions supported.',
    capabilities: ['realtime voice', 'speech-to-speech'],
    inputModalities: ['audio', 'text'], outputModalities: ['audio', 'text'],
    // Preserve the existing speech_to_speech identity for the Active rate.
    usageRates: [
      { priceKind: 'speech_to_speech', price: 0.05, unit: 'minute' },
      { priceKind: 'speech_to_speech_standby', price: 0.02, unit: 'minute' },
    ],
    bestFor: deprecated ? 'OpenAI API realtime voice model; migrate to the GPT-Live-1.1 API model before June 1, 2027.' : 'Real-time voice conversations through the OpenAI API (v1/live/sessions).',
    descriptionZh: deprecated
      ? 'OpenAI API 实时语音模型。已弃用：公告日期 2026-12-01，API 将于 2027-06-01 关闭；替代模型为 gpt-live-1.1（支持 API）。Active 每分钟 $0.05，Standby 每分钟 $0.02，按秒计费。'
      : 'OpenAI API 实时语音模型，支持 v1/live/sessions。Active 每分钟 $0.05，Standby 每分钟 $0.02，按秒计费。',
    ...(deprecated ? openaiDeprecation1202('gpt-live-1.1') : {}),
    lastVerified: VERIFIED_1202, verifiedAt: VERIFIED_1202,
    url: openaiModelDocs1202(slug), sourceUrls: sources(slug, deprecated),
    deferredDbSeed: true, deferredDbSeedScript: OPENAI_SEED_1202,
  };
}
export const GPT_LIVE_1_1202 = live('gpt-live-1');
export const GPT_LIVE_11_1202 = live('gpt-live-1.1');

export const GPT_REALTIME_2_1202: AiCatalogItem = {
  kind: 'voice-model', slug: 'gpt-realtime-2', name: 'GPT-Realtime-2',
  provider: 'OpenAI', providerSlug: 'openai', modelCategory: 'speech', status: 'deprecated',
  pricing: 'Audio $32/$64/$0.40; text $4/$24/$0.40 input/output/cache per 1M tokens; image input $5, cache $0.50',
  unit: 'per_1m_tokens', pricingUnit: 'per_1m_tokens', billingUnit: 'per_1m_tokens',
  priceStatus: 'priced', pricingConfidence: 'verified', currency: 'USD',
  inputPricePer1M: 32, outputPricePer1M: 64,
  usageRates: [
    { priceKind: 'audio_input', price: 32, unit: 'per_1m_tokens' },
    { priceKind: 'audio_output', price: 64, unit: 'per_1m_tokens' },
    { priceKind: 'cached_audio_input_tokens', price: 0.4, unit: 'per_1m_tokens' },
    { priceKind: 'text_input_tokens', price: 4, unit: 'per_1m_tokens' },
    { priceKind: 'text_output_tokens', price: 24, unit: 'per_1m_tokens' },
    { priceKind: 'cached_text_input_tokens', price: 0.4, unit: 'per_1m_tokens' },
    { priceKind: 'image_input_tokens', price: 5, unit: 'per_1m_tokens' },
    { priceKind: 'cached_image_input_tokens', price: 0.5, unit: 'per_1m_tokens' },
  ],
  contextWindow: 128000, contextWindowLabel: '128,000 tokens; max output 32,000 tokens',
  inputModalities: ['text', 'audio', 'image'], outputModalities: ['text', 'audio'],
  access: ['api'], accessNote: 'OpenAI API: v1/realtime supported.',
  capabilities: ['realtime voice', 'speech-to-speech'],
  bestFor: 'OpenAI realtime API voice model; migrate to GPT-Realtime-2.1 before June 1, 2027.',
  ...openaiDeprecation1202('gpt-realtime-2.1'),
  descriptionZh: 'OpenAI 实时语音 API 模型，支持 v1/realtime。已弃用：公告日期 2026-12-01，API 将于 2027-06-01 关闭；替代模型为 gpt-realtime-2.1。',
  lastVerified: VERIFIED_1202, verifiedAt: VERIFIED_1202,
  url: openaiModelDocs1202('gpt-realtime-2'), sourceUrls: sources('gpt-realtime-2', true),
  deferredDbSeed: true, deferredDbSeedScript: OPENAI_SEED_1202,
};
