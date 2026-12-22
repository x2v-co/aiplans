import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { NonLlmPage } from '../components/non-llm-pages';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'soniox-omnio';
const source = 'https://soniox.com/pricing';
const item = catalogForKind('voice-model').find(entry => entry.slug === slug)!;

test('Soniox Omnio v1 preserves the official connected-hour price without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('voice-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.provider, 'Soniox');
  assert.equal(item.providerSlug, 'soniox');
  assert.equal(item.modelCategory, 'speech');
  assert.equal(item.status, 'available');
  assert.deepEqual(item.inputModalities, ['audio', 'text']);
  assert.deepEqual(item.outputModalities, ['audio', 'text']);
  assert.ok(item.capabilities.includes('speech-to-speech'));
  assert.deepEqual(item.access, ['api']);
  assert.equal(item.currency, 'USD');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 2.4);
  assert.equal(item.pricing, 'USD $2.40 / connected hour');
  assert.equal(item.unit, 'connected_hour');
  assert.equal(item.pricingUnit, 'USD / connected hour');
  assert.deepEqual(item.usageRates, [
    { priceKind: 'Soniox Omnio v1 connection', unit: 'connected_hour', price: 2.4 },
  ]);
  assert.equal(item.billingUnit, undefined);
  assert.equal(item.costPerMinute, undefined);
  assert.equal(item.lastVerified, '2026-12-16');
  assert.equal(item.verifiedAt, '2026-12-16');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [['Soniox', source]]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
});

test('English and Chinese voice detail routes render Soniox pricing with no database records', async () => {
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
    assert.match(html, /<h1[^>]*>Soniox Omnio v1<\/h1>/);
    assert.ok(html.includes(`/${locale}/voice-models/${slug}`));
    assert.ok(html.includes(source));
    assert.match(html, /2026-12-16/);
    assert.match(html, locale === 'zh' ? /\$2\.4 \/ 连接小时/ : /\$2\.4 \/ connected hour/);
    assert.ok(html.includes(locale === 'zh' ? '$0.04 / 连接分钟' : '$0.04 per connected minute'));
    assert.ok(html.includes(locale === 'zh'
      ? '输入与输出音频 tokens 均包含在连接时长价格内'
      : 'Input and output audio tokens are included in the connected duration price'));
    assert.ok(html.includes(locale === 'zh'
      ? '200,000 个输入文本 tokens（发送给 Omnio 的文本）和 20,000 个输出文本 tokens（Omnio 生成的文本）'
      : '200,000 input text tokens (text sent to Omnio) and 20,000 output text tokens (text generated by Omnio)'));
    assert.ok(html.includes(locale === 'zh'
      ? '包含的文本额度按每次会话时长折算'
      : 'Included text tokens are prorated to the length of each session'));
    assert.ok(html.includes(locale === 'zh'
      ? '超出额度的文本 tokens 按 USD $5.00 / 百万 tokens 计费'
      : 'Text tokens beyond the included amount cost USD $5.00 per 1M tokens'));
    const meta = await metadata({ params });
    assert.match(meta.title as string, /Soniox Omnio v1/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/voice-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});

test('sitemap includes both Soniox voice detail URLs without database records', async () => {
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
    assert.equal(matches[0].lastModified?.toISOString(), '2026-12-16T00:00:00.000Z');
  }
});
