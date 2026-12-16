import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'pixverse-v7';
const source = 'https://docs.platform.pixverse.ai/pixverse-api-pricing-2394995m0.md';
const bailianSource = 'https://help.aliyun.com/zh/model-studio/model-pricing';
const item = catalogForKind('video-model').find(entry => entry.slug === slug)!;

test('PixVerse V7 uses official USD resolution rates, independently of the V6 Max CNY channel', () => {
  assert.ok(item);
  assert.equal(catalogForKind('video-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.provider, 'PixVerse');
  assert.equal(item.providerSlug, 'pixverse');
  assert.equal(item.pricingProviderSlug, 'pixverse');
  assert.equal(item.pricingChannel, 'PixVerse API');
  assert.equal(item.currency, 'USD');
  assert.equal(item.billingUnit, 'per_second');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 0.036);
  assert.equal(item.pricePerUnitHigh, 0.267);
  assert.equal(item.approximatePrice, true);
  assert.deepEqual(item.usageRates, [
    { priceKind: 'PixVerse V7 480p', unit: 'second', price: 0.036, approximate: true },
    { priceKind: 'PixVerse V7 720p', unit: 'second', price: 0.071, approximate: true },
    { priceKind: 'PixVerse V7 1080p', unit: 'second', price: 0.142, approximate: true },
    { priceKind: 'PixVerse V7 2K', unit: 'second', price: 0.267, approximate: true },
  ]);
  assert.equal(item.lastVerified, '2026-12-16');
  assert.equal(item.verifiedAt, '2026-12-16');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [
    ['PixVerse', source],
    ['Alibaba Cloud', bailianSource],
  ]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
  const v6 = catalogForKind('video-model').find(entry => entry.slug === 'pixverse-v6-max')!;
  assert.equal(v6.currency, 'CNY');
  assert.equal(v6.pricingProviderSlug, 'qwen');
  assert.deepEqual(v6.usageRates?.map(rate => rate.price), [0.27, 0.33, 0.44, 0.83, 0.18, 0.27, 0.33, 0.65]);
});

test('both video detail routes render V7 rates and billing rules without any database rows', async () => {
  const catalog = loadQueryModule(new URL('./vertical-models.ts', import.meta.url), {
    '@/lib/db': { sql: Object.assign(async () => [], { array: (values: unknown[]) => values }) },
    '@/lib/vertical-benchmarks': { getVerticalBenchmarkSummary: () => assert.fail('no model rows to enrich') },
  });
  const detailModule = loadQueryModule(new URL('./vertical-model-detail.ts', import.meta.url), {
    '@/lib/vertical-models': catalog,
    '@/lib/model-usage-prices-query': { getModelUsagePrices: async (requestedSlug: string) => {
      assert.equal(requestedSlug, slug);
      return [];
    } },
  });
  const getDetail = detailModule.getVerticalModelDetail as (kind: string, slug: string, locale: string) => Promise<VerticalModelDetail>;
  const component = loadQueryModule(new URL('../components/vertical-model-detail-page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/components/SiteHeader': { default: () => null, __esModule: true },
  });
  const route = loadQueryModule(new URL('../app/[locale]/video-models/[slug]/page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/components/vertical-model-detail-page': component,
  });
  const Page = route.default as (props: { params: Promise<{ locale: string; slug: string }> }) => Promise<ReactElement>;
  for (const locale of ['en', 'zh']) {
    const detail = await getDetail('video-model', slug, locale);
    assert.equal(detail.source, 'catalog');
    assert.equal(detail.item, item);
    assert.equal(detail.usagePrices.length, 0);
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale, slug }) }));
    assert.match(html, /<h1[^>]*>PixVerse V7<\/h1>/);
    assert.ok(html.includes(`/${locale}/video-models/${slug}`));
    for (const price of ['0.036', '0.071', '0.142', '0.267']) assert.ok(html.includes(`≈$${price} /`));
    for (const resolution of ['480p', '720p', '1080p', '2K']) assert.ok(html.includes(resolution));
    assert.ok(html.includes(source));
    assert.match(html, /2026-12-15/);
    assert.match(html, /225 Credits = USD 1/);
    assert.ok(html.includes(`href="${bailianSource}"`));
    assert.match(html, /2026-12-16/);
    for (const [resolution, price] of [['480P', '0.235'], ['720P', '0.469'], ['1080P', '0.939'], ['2K', '1.76']]) {
      assert.ok(html.includes(`${resolution} ${price}`), `${locale}: Bailian ${resolution} ${price}`);
      assert.ok(!html.includes(`$${price}`), `${locale}: CNY ${price} must not render as USD`);
    }
    for (const phrase of locale === 'zh'
      ? ['百炼渠道人民币刊例', 'CNY 元/秒', '1.76；有声无声同价', '核对日期：2026-12-16']
      : ['Alibaba Model Studio (Bailian) channel list prices', 'CNY yuan/second', '1.76. Same rate with or without output audio.', 'Verified 2026-12-16']) {
      assert.ok(html.includes(phrase), `${locale}: ${phrase}`);
    }
    for (const phrase of locale === 'zh'
      ? ['有声无声同价', '参考图和音频不加价', '8 / 16 / 32 / 60 Credits', '输出秒数 × 每秒 Credits', '计费输入视频秒数 + 输出秒数', '所有参考视频时长先相加', '统一向上取整', '不逐条取整']
      : ['same', 'reference images and audio add no charge', '8 / 16 / 32 / 60 Credits', 'output seconds × Credits per second', 'billable input video seconds + output seconds', 'Sum all reference video durations', 'round up once']) {
      assert.ok(html.includes(phrase), `${locale}: ${phrase}`);
    }
  }
});
