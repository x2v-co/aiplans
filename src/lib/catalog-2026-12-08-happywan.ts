import type { AiCatalogItem } from './ai-vertical-catalog';

export const VERIFIED_1208 = '2026-12-08';
export const HAPPYWAN_SEED_1208 = 'seed:catalog-2026-12-08-happywan:apply';
export const HAPPYWAN_PRICING = 'https://help.aliyun.com/zh/model-studio/model-pricing#happywan-video-pricing';

// Each pair is input/output, priced by OUTPUT resolution (480P, 720P, 1080P).
const prices = [
  ['beijing/global', 'happywan', [[0.3, 0.3], [0.6, 0.6], [1.2, 1.2]]],
  ['beijing/global', 'happywan-prime', [[0.27, 0.45], [0.54, 0.9], [1.08, 1.8]]],
  ['singapore international', 'happywan', [[0.37471, 0.37471], [0.74942, 0.74942], [1.49884, 1.49884]]],
  ['singapore international', 'happywan-prime', [[0.297503, 0.495838], [0.612506, 1.020844], [1.225012, 2.041687]]],
] as const;

export const HAPPYWAN_CATALOG_1208: AiCatalogItem[] = [{
  kind: 'video-model', slug: 'happywan', name: 'HappyWan / happywan-prime',
  provider: 'Alibaba', providerSlug: 'qwen', status: 'available', modelCategory: 'video',
  releasedAt: '2026-12-07', lastVerified: VERIFIED_1208, verifiedAt: VERIFIED_1208,
  deferredDbSeed: true, deferredDbSeedScript: HAPPYWAN_SEED_1208,
  pricing: 'Beijing / global official list price: CNY 0.27–1.8 / second; Singapore international: separate CNY rates',
  unit: 'second', pricingUnit: 'per_second', billingUnit: 'per_second', currency: 'CNY',
  pricePerUnit: 0.27, pricePerUnitHigh: 1.8, priceStatus: 'priced', pricingConfidence: 'verified',
  pricingChannel: 'Alibaba Model Studio',
  usageRates: prices.flatMap(([region, model, resolutions]) => resolutions.flatMap((pair, index) =>
    pair.map((price, direction) => ({
      priceKind: `${region} ${model} ${['480P', '720P', '1080P'][index]} ${direction === 0 ? 'input' : 'output'}`,
      unit: 'second', price,
    })))),
  capabilities: ['video generation'], inputModalities: ['text', 'image', 'video'], outputModalities: ['video'],
  access: ['cloud-api'], resolutionTier: '480P / 720P / 1080P', maxSessionLen: '45 seconds',
  bestFor: 'Alibaba Model Studio video generation with separately billed input and output video seconds.',
  notes: 'Listed 2026-12-07: happywan (standard) and happywan-prime (faster task completion, capabilities aligned with standard). Output: 480P / 720P / 1080P, up to 45 seconds. Input and output video seconds are billed separately; both unit prices are determined by the output resolution. Cost = input video duration × input unit price + output video duration × output unit price. Without input video, only output duration is billed. Failed requests incur no charge. Standard input and output unit prices are equal but remain separate rates; prime input unit prices are lower than its output unit prices. Two region groups: Beijing / global (Tokyo, Frankfurt, Virginia and Hong Kong use Beijing prices), and Singapore international. All regions have no free quota. All rates, including Singapore international, are official CNY list prices; no USD price or FX conversion. Promotions are excluded; check the Model Studio console for current offers. The headline CNY 0.27–1.8/second covers only Beijing/global across input and output: prime 480P input to prime 1080P output. Singapore rates are listed separately. HappyWan is a standalone family, distinct from wan3.0 and HappyHorse.',
  descriptionZh: '阿里云百炼 HappyWan：happywan（标准版）与 happywan-prime（优速版），2026-12-07 上架。优速版任务完成更快，能力对齐标准版。输出支持 480P / 720P / 1080P，最长 45 秒。输入视频与输出视频分别按秒计费，两种单价均由输出分辨率确定。费用 = 输入视频时长 × 输入单价 + 输出视频时长 × 输出单价；无输入视频时仅按输出时长计费；请求失败不产生费用。标准版输入单价 = 输出单价，仍分列；优速版输入单价低于其输出单价。地域仅分北京／全球（东京、法兰克福、弗吉尼亚、香港同北京）与新加坡（国际）两组。所有地域均无免费额度。全部为官方人民币原价（元/秒），新加坡国际价格也为 CNY；不生成美元价或作汇率换算，不含限时优惠等活动信息，活动以百炼控制台为准。headline 0.27–1.8 元/秒仅覆盖北京／全球输入与输出区间（优速版 480P 输入至 1080P 输出），新加坡价格单列。本页为独立 HappyWan 系列，与 wan3.0、HappyHorse 不同。',
  url: 'https://help.aliyun.com/zh/model-studio/happywan',
  sourceUrls: [
    { label: 'HappyWan pricing', url: HAPPYWAN_PRICING, publisher: 'Alibaba Cloud' },
    { label: 'HappyWan standard', url: 'https://help.aliyun.com/zh/model-studio/happywan', publisher: 'Alibaba Cloud' },
    { label: 'HappyWan prime', url: 'https://help.aliyun.com/zh/model-studio/happywan-prime', publisher: 'Alibaba Cloud' },
    { label: 'Model releases (2026-12-07)', url: 'https://www.alibabacloud.com/help/zh/model-studio/newly-released-models', publisher: 'Alibaba Cloud' },
  ],
}];
