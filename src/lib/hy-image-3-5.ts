import type { AiCatalogItem } from './ai-vertical-catalog';

const SOURCE = 'https://cloud.tencent.com/document/product/1823/130055';
const VERIFIED = '2026-12-17';

export const HY_IMAGE_3_5: AiCatalogItem = {
  kind: 'image-model',
  slug: 'hy-image-3-5',
  name: 'Hy Image 3.5',
  provider: 'Tencent (TokenHub)',
  providerSlug: 'tencent',
  modelCategory: 'image',
  status: 'available',
  pricing: '¥0.15 / image (standard 1K); ¥0.20 (standard 2K); ¥0.225 (transparent 1K); ¥0.30 (transparent 2K)',
  unit: 'image',
  pricingUnit: 'per_image',
  pricePerUnit: 0.15,
  priceStatus: 'priced',
  pricingConfidence: 'verified',
  currency: 'CNY',
  usageRates: [
    { priceKind: 'Hy Image 3.5 standard 1K', unit: 'image', price: 0.15 },
    { priceKind: 'Hy Image 3.5 standard 2K', unit: 'image', price: 0.20 },
    { priceKind: 'Hy Image 3.5 transparent 1K', unit: 'image', price: 0.225 },
    { priceKind: 'Hy Image 3.5 transparent 2K', unit: 'image', price: 0.30 },
  ],
  access: ['api'],
  inputModalities: ['text', 'image'],
  outputModalities: ['image'],
  capabilities: ['image generation', 'transparent background'],
  bestFor: 'Standard and transparent-background image generation through Tencent Cloud TokenHub.',
  notes: 'TokenHub bills by output image tokens: 10 CNY per 1M tokens on the domestic site. Standard 1K = 15,000 tokens (CNY 0.15/image), standard 2K = 20,000 tokens (CNY 0.20/image); transparent 1K = 22,500 tokens (CNY 0.225/image), transparent 2K = 30,000 tokens (CNY 0.30/image). International TokenHub lists 1.6 USD per 1M tokens, so standard 1K is $0.024/image, standard 2K is $0.032/image, transparent 1K is $0.036/image, and transparent 2K is $0.048/image. Official Tencent Cloud TokenHub pricing checked on 2026-12-17.',
  descriptionZh: 'Hy Image 3.5 是腾讯云 TokenHub 提供的图像生成模型，支持标准图与透明背景图。按输出图片 token 计费：国内站 TokenHub 10 元/百万 tokens，标准图 1K 为 15,000 tokens（0.15 元/张）、2K 为 20,000 tokens（0.20 元/张）；透明图 1K 为 22,500 tokens（0.225 元/张）、2K 为 30,000 tokens（0.30 元/张）。国际站 TokenHub 为 1.6 美元/百万 tokens，标准图 1K 约 $0.024/张、2K 约 $0.032/张；透明图 1K 约 $0.036/张、2K 约 $0.048/张。来源为腾讯云 TokenHub 官方价格页，核对日期 2026-12-17。',
  url: SOURCE,
  sourceUrls: [
    { label: 'Tencent Cloud TokenHub pricing (domestic)', url: SOURCE, publisher: 'Tencent Cloud' },
    { label: 'Tencent Cloud TokenHub pricing (international)', url: 'https://www.tencentcloud.com/document/product/1300/78937', publisher: 'Tencent Cloud' },
  ],
  lastVerified: VERIFIED,
  verifiedAt: VERIFIED,
};
