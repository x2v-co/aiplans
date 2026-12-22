import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import { parseCatalogNoteLines } from '../components/pricing-facts-layout';
import type { NonLlmPage } from '../components/non-llm-pages';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'seed-tts-3-0';
const byteplusEn = 'https://docs.byteplus.com/en/docs/byteplusvoice/TTS_Billing';
const byteplusZh = 'https://docs.byteplus.com/zh-CN/docs/byteplusvoice/TTS_Billing';
const volcengineBilling = 'https://www.volcengine.com/docs/doubao-voice/billing-instructions';
const volcengineOverview = 'https://www.volcengine.com/docs/doubao-voice/billing-overview';
const item = catalogForKind('voice-model').find(entry => entry.slug === slug)!;

test('Seed TTS 3.0 preserves verified USD BytePlus rates, CNY notes, and metadata without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('voice-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.slug, slug);
  assert.equal(item.name, 'Seed TTS 3.0');
  assert.equal(item.provider, 'ByteDance');
  assert.equal(item.providerSlug, 'volcengine');
  assert.equal(item.kind, 'voice-model');
  assert.equal(item.modelCategory, 'speech');
  assert.equal(item.status, 'available');
  assert.deepEqual(item.access, ['api']);
  assert.deepEqual(item.inputModalities, ['text']);
  assert.deepEqual(item.outputModalities, ['audio']);
  assert.deepEqual(item.capabilities, ['text-to-speech', 'multilingual synthesis', 'emotion and audio tag control']);

  assert.equal(item.currency, 'USD');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.unit, 'per_1m_characters');
  assert.equal(item.pricingUnit, 'per_1m_characters');
  assert.equal(item.pricePerUnit, 20);
  assert.deepEqual(item.usageRates, [
    { priceKind: 'text_to_speech', unit: 'per_1m_characters', price: 20 },
  ]);

  assert.equal(item.url, byteplusEn);
  assert.deepEqual(item.sourceUrls, [
    { label: 'BytePlus TTS billing (EN)', url: byteplusEn, publisher: 'BytePlus' },
    { label: 'BytePlus TTS billing (ZH)', url: byteplusZh, publisher: 'BytePlus' },
    { label: 'Volcengine Doubao Voice billing instructions', url: volcengineBilling, publisher: 'Volcengine' },
    { label: 'Volcengine Doubao Voice billing overview (trial quota)', url: volcengineOverview, publisher: 'Volcengine' },
  ]);
  assert.equal(item.lastVerified, '2026-12-21');
  assert.equal(item.verifiedAt, '2026-12-21');
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);

  assert.ok(item.notes);
  assert.ok(item.descriptionZh);
  for (const text of [item.notes, item.descriptionZh]) {
    assert.ok(text.includes('$20'));
    assert.ok(text.includes('$0.02'));
    assert.ok(text.includes('¥1.5'));
    assert.ok(text.includes('¥150'));
    assert.ok(text.includes('¥0.15'));
    assert.ok(text.includes('¥29.4'));
    assert.ok(text.includes('¥1.47'));
    assert.ok(text.includes('¥7,200'));
    assert.ok(text.includes('¥1.44'));
    assert.ok(text.includes('¥69,000'));
    assert.ok(text.includes('¥1.38'));
    assert.ok(text.includes('¥660,000'));
    assert.ok(text.includes('¥1.32'));
    assert.ok(text.includes('¥100'));
    assert.ok(text.includes('2026-12-21'));
    assert.ok(text.includes('\n• '));
    const parsed = parseCatalogNoteLines(text);
    assert.equal(parsed[0].kind, 'paragraph');
    assert.ok(parsed.filter(line => line.kind === 'bullet').length >= 5);
  }
});

test('English and Chinese voice detail routes render Seed TTS 3.0 pricing with no database records', async () => {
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

    assert.match(html, /<h1[^>]*>Seed TTS 3\.0<\/h1>/);
    assert.ok(html.includes(`/${locale}/voice-models/${slug}`));
    for (const url of [byteplusEn, byteplusZh, volcengineBilling, volcengineOverview]) {
      assert.ok(html.includes(url), `expected ${locale} HTML to include ${url}`);
    }
    assert.match(html, /2026-12-21/);
    assert.match(html, locale === 'zh' ? /\$20 \/ 百万字符/ : /\$20 \/ 1M characters/);
    assert.ok(html.includes('$20'));
    assert.ok(html.includes('¥1.5'));
    assert.ok(html.includes('¥0.15'));
    assert.ok(html.includes('¥1.47'));
    assert.ok(html.includes('¥1.32'));
    assert.ok(html.includes('¥100'));
    assert.ok(html.includes(locale === 'zh' ? '豆包语音合成模型3.0' : 'Doubao-Seed-TTS-3.0'));
    assert.ok(html.includes(locale === 'zh' ? '每个汉字按 2 个字符计费' : 'Each Chinese character (汉字) counts as 2 characters'));

    const meta = await metadata({ params });
    assert.match(meta.title as string, /Seed TTS 3\.0/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/voice-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});

test('sitemap includes both Seed TTS 3.0 voice detail URLs without database records', async () => {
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
    assert.equal(matches[0].lastModified?.toISOString(), '2026-12-21T00:00:00.000Z');
  }
});
