import type { AiCatalogItem } from './ai-vertical-catalog';

const SOURCE = 'https://lingx.cn/tts-api-doc.html';
const VERIFIED = '2026-12-16';

export const LINGX_TTS_2: AiCatalogItem = {
  slug: 'lingx-tts-2',
  name: 'LingX-TTS 2.0',
  provider: 'LingX',
  providerSlug: 'lingx',
  kind: 'voice-model',
  modelCategory: 'speech',
  status: 'available',
  pricing: 'USD $19.0 / 1M characters',
  unit: 'per_1m_characters',
  pricingUnit: 'per_1m_characters',
  pricePerUnit: 19.0,
  priceStatus: 'priced',
  pricingConfidence: 'verified',
  currency: 'USD',
  usageRates: [{ priceKind: 'LingX-TTS 2.0 input characters', unit: 'per_1m_characters', price: 19.0 }],
  access: ['api'],
  inputModalities: ['text', 'audio'],
  outputModalities: ['audio'],
  capabilities: ['text-to-speech'],
  bestFor: 'Speech synthesis from text with reference audio and its transcript.',
  notes: 'LingX-TTS 2.0 costs USD $19.0 per 1M input characters, billed by the number of input characters in the API request. Use model "lingx-tts-2" with POST https://lingx.cn/api/open/v1/audio/speech-v2, supplying reference audio and its transcript. Official API documentation checked on 2026-12-16.',
  descriptionZh: 'LingX-TTS 2.0 是 LingX 的语音合成模型，使用输入文本、参考音频及其完整转写文本生成语音。API 价格为 USD $19.0 / 百万输入字符，按照 API 请求中的输入字符数计费。合成接口为 POST https://lingx.cn/api/open/v1/audio/speech-v2，model 为 "lingx-tts-2"。来源为官方 API 文档，核对日期为 2026-12-16。',
  url: SOURCE,
  sourceUrls: [{ label: 'LingX-TTS 2.0 API documentation and pricing', url: SOURCE, publisher: 'LingX' }],
  lastVerified: VERIFIED,
  verifiedAt: VERIFIED,
};
