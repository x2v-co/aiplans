import type { AiCatalogItem } from './ai-vertical-catalog';

const SOURCE = 'https://fish.audio/realtime1-mini/';
const VERIFIED = '2026-12-15';

export const FISH_AUDIO_REALTIME1_MINI: AiCatalogItem = {
  slug: 'fish-audio-realtime1-mini',
  name: 'Fish Audio Realtime1-Mini',
  provider: 'Fish Audio',
  providerSlug: 'fish-audio',
  kind: 'voice-model',
  modelCategory: 'speech',
  status: 'available',
  pricing: 'USD $1.20 / conversation hour',
  unit: 'conversation_hour',
  pricingUnit: 'USD / conversation hour',
  pricePerUnit: 1.2,
  priceStatus: 'priced',
  pricingConfidence: 'verified',
  currency: 'USD',
  usageRates: [{ priceKind: 'Fish Audio Realtime1-Mini conversation', unit: 'conversation_hour', price: 1.2 }],
  access: ['api', 'open-weights'],
  inputModalities: ['audio'],
  outputModalities: ['audio'],
  realtime: true,
  capabilities: ['speech-to-speech', 'realtime voice', 'tool calling', 'full duplex'],
  bestFor: 'Live voice agents using an open-weight speech-to-speech model.',
  notes: 'The API costs USD $1.20 per conversation hour, billed by the second from the start of the session until it closes. Open weights can be self-hosted under the Fish Audio Community License v1.1, which is not an OSI open-source license. Commercial use is free below $500,000 in annual revenue for the company and its affiliates; products must display “Built with Fish Audio”. At or above that threshold, or to offer the model as a hosted API or service, a separate license is required. Official model page and FAQ checked on 2026-12-15.',
  descriptionZh: 'Fish Audio Realtime1-Mini 是面向实时语音智能体的开放权重语音到语音（speech-to-speech）模型，直接接收语音并输出语音，支持工具调用和全双工对话。API 价格为 USD $1.20 / 对话小时，从会话开始到结束按秒计费。可在自己的 GPU 上部署开放权重，适用 Fish Audio Community License v1.1，并非 OSI 开源许可证。公司及关联方年收入低于 50 万美元时可免费商用，产品须展示“Built with Fish Audio”；达到该门槛或向他人提供托管 API / 服务需另行获得许可。来源为官方模型页及 FAQ，核对日期为 2026-12-15。',
  license: 'Fish Audio Community License v1.1',
  url: SOURCE,
  sourceUrls: [{ label: 'Fish Audio Realtime1-Mini model page and FAQ', url: SOURCE, publisher: 'Fish Audio' }],
  lastVerified: VERIFIED,
  verifiedAt: VERIFIED,
};
