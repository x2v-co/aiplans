import type { AiCatalogItem } from './ai-vertical-catalog';

const BYTEPLUS_EN = 'https://docs.byteplus.com/en/docs/byteplusvoice/TTS_Billing';
const BYTEPLUS_ZH = 'https://docs.byteplus.com/zh-CN/docs/byteplusvoice/TTS_Billing';
const VOLCENGINE_BILLING = 'https://www.volcengine.com/docs/doubao-voice/billing-instructions';
const VOLCENGINE_OVERVIEW = 'https://www.volcengine.com/docs/doubao-voice/billing-overview';
const VERIFIED = '2026-12-21';

const NOTES_EN = [
  'ByteDance Seed TTS 3.0 is available internationally on BytePlus (USD) and in mainland China on Volcengine as Doubao-Seed-TTS-3.0 (豆包语音合成模型3.0, CNY).',
  '• BytePlus International: TTS 3.0 is pay-as-you-go only at USD $20 / million characters ($0.02 / 1K characters).',
  '• Volcengine China Postpaid: Doubao-Seed-TTS-3.0 (豆包语音合成模型3.0) pay-as-you-go postpaid (按调用后付费) is CNY ¥1.5 / 10K characters (¥150 / million characters, ¥0.15 / 1K characters).',
  '• Volcengine China Annual Prepaid Packs: 1-year validity resource packs (CNY) — 200,000 characters ¥29.4 (¥1.47 / 10K characters); 50,000,000 characters ¥7,200 (¥1.44 / 10K); 500,000,000 characters ¥69,000 (¥1.38 / 10K); 5,000,000,000 characters ¥660,000 (¥1.32 / 10K).',
  '• Volcengine China Concurrency & Trial: Default 10 concurrency; extra concurrency CNY ¥100 / concurrency / month. Free trial of 20,000 characters, valid for half a year.',
  '• Character Counting: Each Chinese character (汉字) counts as 2 characters; English/Greek letters, punctuation, special symbols, spaces and line breaks count as 1 character. SSML tags are billed as normal characters; on BytePlus, Audio tag characters are also billed at $20 / million characters.',
  '• Verification: Official BytePlus and Volcengine documentation verified 2026-12-21.',
].join('\n');

const DESCRIPTION_ZH = [
  '字节跳动 Seed TTS 3.0 语音合成模型，国际版通过 BytePlus 提供（美元计费），中国大陆版通过火山引擎提供，对应豆包语音合成模型3.0（Doubao-Seed-TTS-3.0，人民币计费）。',
  '• BytePlus 国际版（USD）：TTS 3.0 仅支持按量付费，价格为 USD $20 / 百万字符（折合 $0.02 / 千字符）。',
  '• 火山引擎中国大陆后付费（CNY）：豆包语音合成模型3.0（Doubao-Seed-TTS-3.0）按调用后付费为 CNY ¥1.5 / 万字符（折合 ¥150 / 百万字符、¥0.15 / 千字符）。',
  '• 火山引擎年付预付费资源包（CNY）：有效期 1 年，20 万字符 ¥29.4（¥1.47 / 万字符）；5,000 万字符 ¥7,200（¥1.44 / 万字符）；5 亿字符 ¥69,000（¥1.38 / 万字符）；50 亿字符 ¥660,000（¥1.32 / 万字符）。',
  '• 火山引擎并发与免费试用：默认提供 10 并发，增购并发为 ¥100 / 并发 / 月；免费试用额度 2 万字符，有效期半年。',
  '• 字符计费规则：每个汉字按 2 个字符计费，英文与希腊字母、标点符号、特殊符号、空格及换行符均按 1 个字符计费。SSML 标签按普通字符计费；BytePlus 上 Audio tag 字符同样按 $20 / 百万字符计费。',
  '• 核对日期：官方 BytePlus 与火山引擎计费文档核对日期为 2026-12-21。',
].join('\n');

export const SEED_TTS_3_0: AiCatalogItem = {
  slug: 'seed-tts-3-0',
  name: 'Seed TTS 3.0',
  provider: 'ByteDance',
  providerSlug: 'volcengine',
  kind: 'voice-model',
  modelCategory: 'speech',
  status: 'available',
  currency: 'USD',
  priceStatus: 'priced',
  pricingConfidence: 'verified',
  unit: 'per_1m_characters',
  pricingUnit: 'per_1m_characters',
  pricePerUnit: 20,
  pricing: 'BytePlus (international) pay-as-you-go USD $20 / 1M characters; Volcengine China (Doubao-Seed-TTS-3.0) postpaid CNY ¥1.5 / 10K characters (¥150 / 1M characters), annual prepaid packs ¥1.47–¥1.32 / 10K characters',
  usageRates: [{ priceKind: 'text_to_speech', unit: 'per_1m_characters', price: 20 }],
  access: ['api'],
  inputModalities: ['text'],
  outputModalities: ['audio'],
  capabilities: ['text-to-speech', 'multilingual synthesis', 'emotion and audio tag control'],
  bestFor: 'Expressive multilingual text-to-speech with emotion and audio tag control via BytePlus and Volcengine APIs.',
  notes: NOTES_EN,
  descriptionZh: DESCRIPTION_ZH,
  url: BYTEPLUS_EN,
  sourceUrls: [
    { label: 'BytePlus TTS billing (EN)', url: BYTEPLUS_EN, publisher: 'BytePlus' },
    { label: 'BytePlus TTS billing (ZH)', url: BYTEPLUS_ZH, publisher: 'BytePlus' },
    { label: 'Volcengine Doubao Voice billing instructions', url: VOLCENGINE_BILLING, publisher: 'Volcengine' },
    { label: 'Volcengine Doubao Voice billing overview (trial quota)', url: VOLCENGINE_OVERVIEW, publisher: 'Volcengine' },
  ],
  lastVerified: VERIFIED,
  verifiedAt: VERIFIED,
};
