export const FUGU_SOURCE = 'https://sakana.ai/fugu/';
export const FUGU_VERIFIED = '2026-12-15';

/** Manual seed data for the database-backed /models page. */
export const FUGU_MAX_V2 = {
  slug: 'sakana-fugu-max-v2',
  name: 'Fugu Max v2',
  modelId: 'fugu-max-v2.0',
  providerSlug: 'sakana',
  inputModalities: ['text'],
  outputModalities: ['text'],
  pricingUnit: 'per_1m_tokens',
  inputPricePer1M: 1,
  outputPricePer1M: 4.50,
  cachedInputPricePer1M: 0.10,
  currency: 'USD',
  url: FUGU_SOURCE,
  verifiedAt: FUGU_VERIFIED,
  deferredDbSeed: true,
  deferredDbSeedScript: 'seed:catalog-2026-12-15-fugu -- --apply',
  description: `Fugu Max v2 by Sakana, official model ID fugu-max-v2.0. Official API pricing in USD per 1M tokens: input $1, output $4.50, cached input $0.10. Fixed rates regardless of context length. The web_search and web_fetch tools each cost $0.007 per call, billed separately from token prices. Source: ${FUGU_SOURCE}. Verified ${FUGU_VERIFIED}.`,
  descriptionZh: `Sakana 的 Fugu Max v2，官方模型 ID 为 fugu-max-v2.0。官方 API 价格为每百万 tokens（USD）：输入 $1、输出 $4.50、缓存输入 $0.10，与上下文长度无关。web_search 和 web_fetch 工具均为每次调用 $0.007，与 token 费用分开计费。来源：${FUGU_SOURCE}，核对日期 ${FUGU_VERIFIED}。`,
};
