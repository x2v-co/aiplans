import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { NonLlmPage } from '../components/non-llm-pages';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'muse-realtime-voice';
const pricingSource = 'https://dev.meta.ai/docs/pricing-rate-limits';
const docsSource = 'https://dev.meta.ai/docs/muse-realtime-voice';
const item = catalogForKind('voice-model').find(entry => entry.slug === slug)!;

test('Meta Muse Realtime Voice preserves the official connected-minute price without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('voice-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.name, 'Muse Realtime Voice');
  assert.equal(item.provider, 'Meta');
  assert.equal(item.providerSlug, 'meta');
  assert.equal(item.modelCategory, 'speech');
  assert.equal(item.status, 'available');
  assert.equal(item.realtime, true);
  assert.deepEqual(item.inputModalities, ['audio', 'text']);
  assert.deepEqual(item.outputModalities, ['audio', 'text']);
  assert.ok(item.capabilities.includes('speech-to-speech'));
  assert.deepEqual(item.access, ['api']);
  assert.equal(item.currency, 'USD');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 0.02);
  assert.equal(item.pricing, 'USD $0.02 / connected minute');
  assert.equal(item.unit, 'connected_minute');
  assert.equal(item.pricingUnit, 'USD / connected minute');
  assert.deepEqual(item.usageRates, [
    { priceKind: 'Muse Realtime Voice connection', unit: 'connected_minute', price: 0.02 },
  ]);
  assert.equal(item.billingUnit, undefined);
  assert.equal(item.costPerMinute, undefined);
  assert.equal(item.lastVerified, '2026-12-18');
  assert.equal(item.verifiedAt, '2026-12-18');
  assert.equal(item.url, pricingSource);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [
    ['Meta', pricingSource],
    ['Meta', docsSource],
  ]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
});

test('English and Chinese voice detail routes render Meta Muse Realtime Voice pricing with no database records', async () => {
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
    assert.match(html, /<h1[^>]*>Muse Realtime Voice<\/h1>/);
    assert.ok(html.includes(`/${locale}/voice-models/${slug}`));
    assert.ok(html.includes(pricingSource));
    assert.ok(html.includes(docsSource));
    assert.match(html, /2026-12-18/);
    assert.match(html, locale === 'zh' ? /\$0\.02 \/ 连接分钟/ : /\$0\.02 \/ connected minute/);
    assert.ok(html.includes('muse-realtime-voice-1.0'));
    assert.ok(html.includes('wss://api.meta.ai/v1/voice/realtime'));
    assert.ok(html.includes(locale === 'zh'
      ? '按从握手建立到连接关闭的会话墙钟连接时长计费，按秒计量，静默时段同样计费'
      : 'billed by session wall-clock connection duration from handshake to socket close, metered per second; silence is also billed'));
    assert.ok(html.includes(locale === 'zh'
      ? '被调用 Muse 模型的 tokens 按该模型费率另行计费，每次 web_search 查询按搜索费率另行计费'
      : 'tokens of the invoked Muse model are billed separately at that model&#x27;s rate, and each web_search query is billed separately at the search rate'));
    const meta = await metadata({ params });
    assert.match(meta.title as string, /Muse Realtime Voice/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/voice-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});

test('sitemap includes both Meta Muse Realtime Voice detail URLs without database records', async () => {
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
    assert.equal(matches[0].lastModified?.toISOString(), '2026-12-18T00:00:00.000Z');
  }
});
