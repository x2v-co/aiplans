import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'bach-1-0-pro';
const source = 'https://www.videorebirth.com/';
const item = catalogForKind('video-model').find(entry => entry.slug === slug)!;

test('BACH 1.0 Pro publishes only the official 1080p USD per-second rate', () => {
  assert.ok(item);
  assert.equal(catalogForKind('video-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.name, 'BACH 1.0 Pro');
  assert.equal(item.provider, 'Video Rebirth');
  assert.equal(item.providerSlug, 'video-rebirth');
  assert.equal(item.pricingProviderSlug, 'video-rebirth');
  assert.equal(item.currency, 'USD');
  assert.equal(item.billingUnit, 'per_second');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 0.12);
  assert.equal(item.pricePerUnitHigh, undefined);
  assert.equal(item.approximatePrice, undefined);
  assert.equal(item.resolutionTier, '1080p');
  assert.deepEqual(item.usageRates, [{ priceKind: 'BACH 1.0 Pro 1080p', unit: 'second', price: 0.12 }]);
  assert.equal(item.lastVerified, '2026-12-15');
  assert.equal(item.verifiedAt, '2026-12-15');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [['Video Rebirth', source]]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
  assert.doesNotMatch(JSON.stringify(item), /0\.90|480p|720p|2K|4K/);
});

test('BACH video detail routes render localized pricing without database records', async () => {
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
    assert.equal(detail.plans.length, 0);
    assert.equal(detail.usagePrices.length, 0);
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale, slug }) }));
    assert.match(html, /<h1[^>]*>BACH 1\.0 Pro<\/h1>/);
    assert.ok(html.includes(`/${locale}/video-models/${slug}`));
    assert.match(html, /Video Rebirth/);
    assert.ok(html.includes(`$0.12 / ${locale === 'zh' ? '秒' : 'second'}`));
    assert.match(html, /BACH 1\.0 Pro 1080p/);
    assert.ok(html.includes(source));
    assert.match(html, /2026-12-15/);
    assert.ok(html.includes(locale === 'zh' ? item.descriptionZh! : item.notes!));
    assert.doesNotMatch(html, /0\.90|480p|720p|2K|4K|≈\$0\.12/);
  }
});
