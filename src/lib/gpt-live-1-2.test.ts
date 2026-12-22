import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { NonLlmPage } from '../components/non-llm-pages';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'gpt-live-1-2';
const source = 'https://developers.openai.com/api/docs/pricing';
const item = catalogForKind('voice-model').find(entry => entry.slug === slug)!;

test('GPT-Live-1.2 preserves official per-minute rates and dates without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('voice-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.name, 'GPT-Live-1.2');
  assert.equal(item.provider, 'OpenAI');
  assert.equal(item.providerSlug, 'openai');
  assert.equal(item.modelCategory, 'speech');
  assert.equal(item.status, 'available');
  assert.deepEqual(item.inputModalities, ['audio', 'video', 'text']);
  assert.deepEqual(item.outputModalities, ['audio', 'text']);
  assert.equal(item.realtime, true);
  assert.ok(item.capabilities.includes('speech-to-speech'));
  assert.ok(item.capabilities.includes('WebRTC'));
  assert.deepEqual(item.access, ['api']);
  assert.equal(item.currency, 'USD');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 0.05);
  assert.equal(item.pricePerUnitHigh, 0.07);
  assert.equal(item.unit, 'minute');
  assert.equal(item.pricingUnit, 'USD / minute');
  assert.equal(item.billingUnit, 'per_minute');
  assert.deepEqual(item.usageRates, [
    { priceKind: 'Active audio', unit: 'minute', price: 0.05 },
    { priceKind: 'Active audio and video', unit: 'minute', price: 0.07 },
    { priceKind: 'Standby', unit: 'minute', price: 0.02 },
  ]);
  assert.equal(item.releasedAt, '2026-12-18');
  assert.equal(item.lastVerified, '2026-12-19');
  assert.equal(item.verifiedAt, '2026-12-19');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [['OpenAI', source]]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
});

test('English and Chinese voice detail routes render GPT-Live-1.2 pricing with no database records', async () => {
  let queries = 0;
  const catalog = loadQueryModule(new URL('./vertical-models.ts', import.meta.url), {
    '@/lib/db': { sql: Object.assign(async (strings: TemplateStringsArray) => {
      queries++;
      assert.match(strings.join('?'), /FROM models m/);
      return [];
    }, { array: (values: unknown[]) => values }) },
    '@/lib/vertical-benchmarks': { getVerticalBenchmarkSummary: () => assert.fail('no model rows to enrich') },
  });
  const detailModule = loadQueryModule(new URL('./vertical-model-detail.ts', import.meta.url), {
    '@/lib/vertical-models': catalog,
    '@/lib/model-usage-prices-query': { getModelUsagePrices: () => assert.fail('voice prices come from the static catalog') },
  });
  const component = loadQueryModule(new URL('../components/vertical-model-detail-page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/components/SiteHeader': { default: () => null, __esModule: true },
    'next/image': { default: () => null, __esModule: true },
  });
  const pages = loadQueryModule(new URL('../components/non-llm-pages.tsx', import.meta.url), {
    '@/lib/vertical-models': catalog,
    '@/lib/vertical-model-detail': detailModule,
    '@/components/vertical-model-detail-page': component,
    '@/components/SiteHeader': { default: () => null, __esModule: true },
  });
  const route = loadQueryModule(new URL('../app/[locale]/voice-models/[slug]/page.tsx', import.meta.url), {
    '@/components/non-llm-pages': pages,
  });
  const getDetail = detailModule.getVerticalModelDetail as (kind: string, slug: string) => Promise<VerticalModelDetail>;
  const Page = route.default as (props: { params: Promise<{ locale: string; slug: string }> }) => ReactElement<Parameters<typeof NonLlmPage>[0]>;
  const renderPage = pages.NonLlmPage as typeof NonLlmPage;
  const metadata = route.generateMetadata as typeof import('../app/[locale]/voice-models/[slug]/page').generateMetadata;
  for (const locale of ['en', 'zh']) {
    const detail = await getDetail('voice-model', slug);
    assert.equal(detail.source, 'catalog');
    assert.equal(detail.item, item);
    assert.equal(detail.plans.length, 0);
    assert.equal(detail.usagePrices.length, 0);
    assert.equal(detail.benchmarks.length, 0);
    const params = Promise.resolve({ locale, slug });
    const element = Page({ params });
    assert.equal(element.type, renderPage);
    assert.equal(element.props.kind, 'voice-model');
    const html = renderToStaticMarkup(await renderPage(element.props));
    assert.match(html, /<h1[^>]*>GPT-Live-1\.2<\/h1>/);
    assert.ok(html.includes(`/${locale}/voice-models/${slug}`));
    assert.ok(html.includes(source));
    assert.match(html, /2026-12-18/);
    assert.match(html, /2026-12-19/);
    assert.match(html, locale === 'zh' ? /活跃音频/ : /Active audio/);
    assert.match(html, locale === 'zh' ? /活跃音视频/ : /Active audio and video/);
    assert.match(html, locale === 'zh' ? /待机/ : /Standby/);
    assert.match(html, locale === 'zh' ? /\$0\.05 \/ 分钟/ : /\$0\.05 \/ minute/);
    assert.match(html, locale === 'zh' ? /\$0\.07 \/ 分钟/ : /\$0\.07 \/ minute/);
    assert.match(html, locale === 'zh' ? /\$0\.02 \/ 分钟/ : /\$0\.02 \/ minute/);
    assert.ok(html.includes(locale === 'zh' ? '通过 WebRTC 接收实时视频' : 'Live video is received over WebRTC'));
    assert.ok(html.includes(locale === 'zh'
      ? '仅共享视频期间计视频费'
      : 'with the video rate billed only while video is shared'));
    assert.ok(html.includes(locale === 'zh'
      ? '后端模型与工具调用费用另计'
      : 'Backend model and tool call costs are billed separately'));
    const meta = await metadata({ params });
    assert.match(meta.title as string, /GPT-Live-1\.2/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/voice-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});

test('sitemap includes both GPT-Live-1.2 voice detail URLs without database records', async () => {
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
    const matches = entries.filter(entry => entry.url === `https://aiplans.dev/${locale}/voice-models/${slug}`);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].lastModified?.toISOString(), '2026-12-19T00:00:00.000Z');
  }
});
