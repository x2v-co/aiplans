import type { AiCatalogItem } from './ai-vertical-catalog';

export const QWEN_AUDIO_SLUG = 'qwen-audio-3.1-understanding';
export const QWEN_AUDIO_INTL = 'https://www.alibabacloud.com/help/en/model-studio/model-pricing';
export const QWEN_AUDIO_CN = 'https://help.aliyun.com/zh/model-studio/model-pricing';
export const QWEN_AUDIO_DOC = 'https://www.alibabacloud.com/help/en/model-studio/audio-understanding';
export const QWEN_AUDIO_REGIONS = [
  { key: 'singapore', label: 'International Singapore', currency: 'USD', input: 0.9, output: 0.41, source: QWEN_AUDIO_INTL, free: 1_000_000 },
  { key: 'beijing-usd', label: 'International site China (Beijing)', currency: 'USD', input: 0.848, output: 0.382, source: QWEN_AUDIO_INTL, free: 0 },
  { key: 'beijing-cny', label: 'Domestic site China (Beijing)', currency: 'CNY', input: 6, output: 2.7, source: QWEN_AUDIO_CN, free: 1_000_000 },
] as const;
export const QWEN_AUDIO_NOTE = 'International site, USD/1M tokens: Singapore input $0.9 / output $0.41 (1M free tokens); China (Beijing) $0.848 / $0.382 (no free quota listed). Domestic site Beijing, CNY/1M tokens: input ¥6 / output ¥2.7, 1M free tokens. Free quotas are valid for 90 days from activation, model release, or application approval, whichever is later. One audio per single-turn request, up to 10 minutes or 2 GB. Verified 2026-12-14.';
export const QWEN_AUDIO_CATALOG: AiCatalogItem = {
  kind: 'voice-model', slug: QWEN_AUDIO_SLUG, name: 'Qwen-Audio-3.1-Understanding',
  provider: 'Alibaba Cloud (Qwen)', providerSlug: 'qwen', modelCategory: 'speech', status: 'available',
  inputModalities: ['text', 'audio'], outputModalities: ['text'], access: ['cloud-api'],
  capabilities: ['audio understanding', 'speech transcription', 'speaker diarization'],
  pricing: 'International Singapore: $0.9/M input; $0.41/M output. International Beijing: $0.848/M input; $0.382/M output. Domestic Beijing: ¥6/M input; ¥2.7/M output.',
  unit: '1M tokens', pricingUnit: 'per_1m_tokens', billingUnit: 'per_token', currency: 'USD',
  priceStatus: 'priced', pricingConfidence: 'verified', inputPricePer1M: 0.9, outputPricePer1M: 0.41,
  usageRates: [
    { priceKind: 'singapore_input_tokens', unit: 'per_1m_tokens', price: 0.9 },
    { priceKind: 'singapore_output_tokens', unit: 'per_1m_tokens', price: 0.41 },
    { priceKind: 'beijing_input_tokens', unit: 'per_1m_tokens', price: 0.848 },
    { priceKind: 'beijing_output_tokens', unit: 'per_1m_tokens', price: 0.382 },
  ],
  bestFor: 'Audio understanding and speaker-labelled transcription on Alibaba Cloud Model Studio.',
  notes: QWEN_AUDIO_NOTE,
  descriptionZh: 'Qwen-Audio-3.1-Understanding 是音频理解模型，支持语音识别、说话人标注转写及通用音频理解。国际站 USD/百万 tokens：新加坡输入 $0.9、输出 $0.41，100 万 tokens 免费额度；北京输入 $0.848、输出 $0.382。国内站北京 CNY/百万 tokens：输入 ¥6、输出 ¥2.7，100 万 tokens 免费额度。免费额度有效期按开通/模型发布/申请通过较晚日期起 90 天。每请求单轮单音频，最多 10 分钟或 2 GB。核对日期 2026-12-14。',
  url: QWEN_AUDIO_DOC,
  sourceUrls: [
    { label: 'Model Studio international pricing (USD)', url: QWEN_AUDIO_INTL, publisher: 'Alibaba Cloud' },
    { label: '百炼国内北京价格 (CNY)', url: QWEN_AUDIO_CN, publisher: 'Alibaba Cloud' },
    { label: 'Audio understanding', url: QWEN_AUDIO_DOC, publisher: 'Alibaba Cloud' },
  ],
  lastVerified: '2026-12-14', verifiedAt: '2026-12-14', deferredDbSeed: true,
  deferredDbSeedScript: 'seed:catalog-2026-12-14-qwen-audio -- --apply',
};
