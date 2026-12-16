export const DOUBAO_SOURCE = 'https://www.volcengine.com/docs/82379/1544106';
export const DOUBAO_VERIFIED = '2026-12-16';

/** Manual seed data for the database-backed /models page. */
export const DOUBAO_SEED_2_2_TURBO = {
  slug: 'doubao-seed-2.2-turbo',
  name: 'Doubao Seed 2.2 Turbo',
  providerSlug: 'seed',
  inputModalities: ['text'],
  outputModalities: ['text'],
  pricingUnit: 'per_1m_tokens',
  inputPricePer1M: 3,
  outputPricePer1M: 15,
  cachedInputPricePer1M: 0.15,
  currency: 'CNY',
  url: DOUBAO_SOURCE,
  verifiedAt: DOUBAO_VERIFIED,
  deferredDbSeed: true,
  deferredDbSeedScript: 'seed:catalog-2026-12-16-doubao -- --apply',
  description: `Doubao Seed 2.2 Turbo by ByteDance Seed. Volcengine Ark official regular online inference pricing in CNY per 1M tokens: non-audio input ¥3, output ¥15, non-audio cached input ¥0.15. Audio input, audio cache hits and cache storage are billed separately and are not included in these token rates. Source: ${DOUBAO_SOURCE}. Verified ${DOUBAO_VERIFIED}.`,
  descriptionZh: `字节 Seed 的 Doubao Seed 2.2 Turbo。火山方舟官方在线推理常规价格为每百万 tokens（CNY 人民币元）：非音频输入 ¥3、输出 ¥15、非音频缓存命中 ¥0.15。音频输入、音频缓存命中与缓存存储单独计费，不包含在上述 token 单价中。来源：${DOUBAO_SOURCE}，核对日期 ${DOUBAO_VERIFIED}。`,
};
