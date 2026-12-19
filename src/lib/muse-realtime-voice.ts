import type { AiCatalogItem } from './ai-vertical-catalog';

const PRICING_SOURCE = 'https://dev.meta.ai/docs/pricing-rate-limits';
const DOCS_SOURCE = 'https://dev.meta.ai/docs/muse-realtime-voice';
const VERIFIED = '2026-12-18';

export const MUSE_REALTIME_VOICE_ITEM: AiCatalogItem = {
  slug: 'muse-realtime-voice',
  name: 'Muse Realtime Voice',
  provider: 'Meta',
  providerSlug: 'meta',
  kind: 'voice-model',
  modelCategory: 'speech',
  status: 'available',
  pricing: 'USD $0.02 / connected minute',
  unit: 'connected_minute',
  pricingUnit: 'USD / connected minute',
  pricePerUnit: 0.02,
  priceStatus: 'priced',
  pricingConfidence: 'verified',
  currency: 'USD',
  usageRates: [{ priceKind: 'Muse Realtime Voice connection', unit: 'connected_minute', price: 0.02 }],
  access: ['api'],
  inputModalities: ['audio', 'text'],
  outputModalities: ['audio', 'text'],
  realtime: true,
  capabilities: ['speech-to-speech', 'realtime voice', '11 languages', 'server-side delegation'],
  bestFor: 'Low-latency multilingual real-time voice sessions over WebSocket with optional server-side model and web search delegation.',
  notes: 'Muse Realtime Voice (model ID: muse-realtime-voice-1.0) connects via WebSocket at wss://api.meta.ai/v1/voice/realtime and supports 11 languages. Pricing is USD $0.02 per connected minute, billed by session wall-clock connection duration from handshake to socket close, metered per second; silence is also billed. If server-side delegation is enabled, tokens of the invoked Muse model are billed separately at that model\'s rate, and each web_search query is billed separately at the search rate. Official pricing and documentation pages checked on 2026-12-18.',
  descriptionZh: 'Muse Realtime Voice（模型 ID：muse-realtime-voice-1.0）是 Meta 提供的实时语音模型，通过 WebSocket 端点 wss://api.meta.ai/v1/voice/realtime 接入，支持 11 种语言。价格为 USD $0.02 / 连接分钟，按从握手建立到连接关闭的会话墙钟连接时长计费，按秒计量，静默时段同样计费。若启用服务端委派（server-side delegation），被调用 Muse 模型的 tokens 按该模型费率另行计费，每次 web_search 查询按搜索费率另行计费。来源为 Meta 官方定价页与文档页，核对日期为 2026-12-18。',
  url: PRICING_SOURCE,
  sourceUrls: [
    { label: 'Meta AI API pricing and rate limits', url: PRICING_SOURCE, publisher: 'Meta' },
    { label: 'Meta Muse Realtime Voice docs', url: DOCS_SOURCE, publisher: 'Meta' },
  ],
  lastVerified: VERIFIED,
  verifiedAt: VERIFIED,
};
