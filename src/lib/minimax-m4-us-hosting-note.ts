export const MINIMAX_M4_US_HOSTING_SOURCE = 'https://platform.minimax.io/docs/pricing/overview.md';
export const MINIMAX_M4_US_HOSTING_MODELS_SOURCE = 'https://platform.minimax.io/docs/guides/models-intro.md';
export const MINIMAX_M4_US_HOSTING_VERIFIED = '2026-12-17';
export const MINIMAX_M4_US_HOSTING_ENDPOINT = 'api-us.minimax.io';

export const MINIMAX_M4_US_HOSTING_RATES = {
  m4: { model: 'MiniMax-M4 US Hosting (by partners)', input: 1.2, output: 4.65, cacheRead: 0.075 },
  highspeed: { model: 'MiniMax-M4-Highspeed US Hosting (by partners)', input: 2.4, output: 9.3, cacheRead: 0.15 },
} as const;

export function minimaxM4UsHostingCopy(locale: string) {
  const zh = locale === 'zh';
  return {
    heading: zh
      ? 'MiniMax US Hosting（by partners）刊例'
      : 'MiniMax US Hosting (by partners) list prices',
    body: zh
      ? '下表为 MiniMax 官方「US Hosting (by partners)」刊例，单位为美元（USD）/每百万 Token；仅 pay-as-you-go，端点独立于默认国际站。'
      : 'Official MiniMax “US Hosting (by partners)” list prices in USD per million tokens. Pay-as-you-go only; this endpoint is separate from the default international host.',
    endpoint: zh
      ? `美国独立推理端点 ${MINIMAX_M4_US_HOSTING_ENDPOINT}；请求在美国境内解密与路由，默认开启 Zero Data Retention (ZDR)。`
      : `US-only inference endpoint ${MINIMAX_M4_US_HOSTING_ENDPOINT}; requests are decrypted and routed in the United States, with Zero Data Retention (ZDR) on by default.`,
    model: zh ? '模型' : 'Model',
    input: zh ? '输入' : 'Input',
    output: zh ? '输出' : 'Output',
    cacheRead: zh ? '缓存读取' : 'Cache read',
    verifiedAt: zh ? '核验日期' : 'Last verified',
    source: zh ? 'MiniMax 官方定价页' : 'Official MiniMax pricing overview',
    modelsSource: zh ? 'MiniMax 模型介绍' : 'MiniMax models introduction',
  };
}
