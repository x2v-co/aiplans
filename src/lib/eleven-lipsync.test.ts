import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import { auditedPrice } from '../components/audited-catalog';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'eleven-lipsync';
const pricingSource = 'https://elevenlabs.io/pricing/api';
const blogSource = 'https://elevenlabs.io/blog/eleven-lipsync';
const item = catalogForKind('video-model').find(entry => entry.slug === slug)!;

test('Eleven Lipsync records official per-minute USD rates and modalities without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('video-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.name, 'Eleven Lipsync');
  assert.equal(item.provider, 'ElevenLabs');
  assert.equal(item.providerSlug, 'elevenlabs');
  assert.equal(item.pricingProviderSlug, 'elevenlabs');
  assert.equal(item.pricingChannel, 'ElevenLabs API');
  assert.equal(item.modelCategory, 'video');
  assert.equal(item.status, 'available');
  assert.deepEqual(item.inputModalities, ['video', 'audio']);
  assert.deepEqual(item.outputModalities, ['video']);
  assert.deepEqual(item.access, ['api']);
  assert.equal(item.currency, 'USD');
  assert.equal(item.billingUnit, 'per_minute');
  assert.equal(item.pricingUnit, 'per_minute');
  assert.equal(item.unit, 'minute');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 3.3);
  assert.equal(item.pricePerUnitHigh, 4.95);
  assert.equal(item.approximatePrice, undefined);
  assert.equal(item.resolutionTier, '1080p / 4K');
  assert.deepEqual(item.usageRates, [
    { priceKind: 'Eleven Lipsync 1080p (up to 60 min)', unit: 'minute', price: 3.3 },
    { priceKind: 'Eleven Lipsync 4K (up to 15 min)', unit: 'minute', price: 4.95 },
  ]);
  assert.equal(item.releasedAt, '2026-12-17');
  assert.equal(item.lastVerified, '2026-12-18');
  assert.equal(item.verifiedAt, '2026-12-18');
  assert.equal(item.url, pricingSource);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [
    ['ElevenLabs', pricingSource],
    ['ElevenLabs', blogSource],
  ]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
  assert.equal(auditedPrice(item, 'en'), '$3.30–$4.95 / minute');
  assert.equal(auditedPrice(item, 'zh'), '$3.30–$4.95 / 分钟');
});

test('Eleven Lipsync video detail routes render localized per-minute pricing without database records', async () => {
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
  const metadata = route.generateMetadata as typeof import('../app/[locale]/video-models/[slug]/page').generateMetadata;

  for (const locale of ['en', 'zh']) {
    const detail = await getDetail('video-model', slug, locale);
    assert.equal(detail.source, 'catalog');
    assert.equal(detail.item, item);
    assert.equal(detail.plans.length, 0);
    assert.equal(detail.usagePrices.length, 0);

    const params = Promise.resolve({ locale, slug });
    const html = renderToStaticMarkup(await Page({ params }));
    assert.match(html, /<h1[^>]*>Eleven Lipsync<\/h1>/);
    assert.ok(html.includes(`/${locale}/video-models/${slug}`));
    assert.match(html, /ElevenLabs/);
    assert.ok(html.includes(locale === 'zh' ? '$3.30–$4.95 / 分钟' : '$3.30–$4.95 / minute'));
    assert.ok(html.includes(locale === 'zh' ? '$3.3 / 分钟' : '$3.3 / minute'));
    assert.ok(html.includes(locale === 'zh' ? '$4.95 / 分钟' : '$4.95 / minute'));
    assert.ok(html.includes(locale === 'zh' ? 'Eleven Lipsync 1080p（最长 60 分钟）' : 'Eleven Lipsync 1080p (up to 60 min)'));
    assert.ok(html.includes(locale === 'zh' ? 'Eleven Lipsync 4K（最长 15 分钟）' : 'Eleven Lipsync 4K (up to 15 min)'));
    assert.ok(html.includes(pricingSource));
    assert.ok(html.includes(blogSource));
    assert.match(html, /2026-12-17/);
    assert.match(html, /2026-12-18/);
    assert.ok(html.includes(locale === 'zh' ? item.descriptionZh! : item.notes!));

    const meta = await metadata({ params });
    assert.match(meta.title as string, /Eleven Lipsync/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/video-models/${slug}`));
  }
});

test('sitemap includes both Eleven Lipsync video detail URLs without database records', async () => {
  const sitemap = loadQueryModule(new URL('./build-sitemap.ts', import.meta.url), {
    './plan-lifecycle-query': { currentPlanCondition: () => true },
    '@/lib/db': { sql: async () => [] },
    '@/lib/seo-index-data': { getSeoIndexCatalog: async () => [] },
    '@/lib/quota/data': { getVerifiedQuotaEstimates: async () => [] },
    '@/lib/quota/estimates': { quotaChanges: () => [] },
    '@/lib/grouped-products': { getGroupedProducts: async () => [] },
    '@/lib/compare-model-pairs': { generateWhitelistModelPairs: () => [] },
    '@/lib/compare-provider-pairs': { generateWhitelistProviderPairs: () => [] },
    '@/lib/plans': { getPlans: async () => [] },
    '@/lib/compare-plan-pairs': { generateWhitelistPlanPairs: () => [] },
  });
  const build = sitemap.buildSitemap as () => Promise<Array<{ url: string; lastModified?: Date }>>;
  const entries = await build();
  for (const locale of ['en', 'zh']) {
    const matches = entries.filter(entry => entry.url === `https://aiplans.dev/${locale}/video-models/${slug}`);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].lastModified?.toISOString(), '2026-12-18T00:00:00.000Z');
  }
});
