import type { AiCatalogItem } from './ai-vertical-catalog';

const SOURCE = 'https://developers.openai.com/api/docs/pricing';
const RELEASED = '2026-12-18';
const VERIFIED = '2026-12-19';

export const GPT_LIVE_1_2: AiCatalogItem = {
  slug: 'gpt-live-1-2',
  name: 'GPT-Live-1.2',
  provider: 'OpenAI',
  providerSlug: 'openai',
  kind: 'voice-model',
  modelCategory: 'speech',
  status: 'available',
  releasedAt: RELEASED,
  pricing: 'Active audio: USD $0.05 / minute; active audio and video: USD $0.07 / minute; standby: USD $0.02 / minute',
  unit: 'minute',
  pricingUnit: 'USD / minute',
  billingUnit: 'per_minute',
  pricePerUnit: 0.05,
  pricePerUnitHigh: 0.07,
  priceStatus: 'priced',
  pricingConfidence: 'verified',
  currency: 'USD',
  usageRates: [
    { priceKind: 'Active audio', unit: 'minute', price: 0.05 },
    { priceKind: 'Active audio and video', unit: 'minute', price: 0.07 },
    { priceKind: 'Standby', unit: 'minute', price: 0.02 },
  ],
  access: ['api'],
  inputModalities: ['audio', 'video', 'text'],
  outputModalities: ['audio', 'text'],
  realtime: true,
  capabilities: ['speech-to-speech', 'realtime voice', 'realtime video', 'WebRTC'],
  bestFor: 'Real-time voice and video conversations with live video input over WebRTC.',
  notes: 'GPT-Live-1.2 is billed per second at USD $0.05 per minute for active audio, USD $0.07 per minute for active audio and video ($0.05 audio + $0.02 video, with the video rate billed only while video is shared), and USD $0.02 per minute on standby. Live video is received over WebRTC. Backend model and tool call costs are billed separately. Released 2026-12-18; official pricing page verified 2026-12-19.',
  descriptionZh: 'GPT-Live-1.2 是 OpenAI 推出的实时音视频语音模型，支持通过 WebRTC 接收实时视频。按秒计费，以美元/分钟标价：活跃音频 USD $0.05 / 分钟；活跃音视频 USD $0.07 / 分钟（含音频 $0.05 + 视频 $0.02，仅共享视频期间计视频费）；待机 USD $0.02 / 分钟。后端模型与工具调用费用另计。发布日期 2026-12-18，官方定价页核验日期 2026-12-19。',
  url: SOURCE,
  sourceUrls: [{ label: 'OpenAI API pricing', url: SOURCE, publisher: 'OpenAI' }],
  lastVerified: VERIFIED,
  verifiedAt: VERIFIED,
};
