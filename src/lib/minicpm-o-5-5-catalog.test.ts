import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import { MINICPM_O_5_5 } from './minicpm-o-5-5';
import { parseCatalogNoteLines } from '../components/pricing-facts-layout';
import type { NonLlmPage } from '../components/non-llm-pages';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'minicpm-o-5-5';
const repository = 'https://github.com/OpenBMB/MiniCPM-o';
const documentationZh = 'https://github.com/OpenBMB/MiniCPM-o/blob/main/docs/minicpm_o5dot5_zh.md';
const apiGuide = 'https://platform.modelbest.cn/console/docs/api/o5_5';
const item = catalogForKind('voice-model').find(entry => entry.slug === slug)!;

test('MiniCPM-o 5.5 has API-only release metadata and undisclosed pricing without a deferred seed', () => {
  assert.ok(item);
  assert.equal(item, MINICPM_O_5_5);
  assert.equal(catalogForKind('voice-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.slug, slug);
  assert.equal(item.name, 'MiniCPM-o 5.5');
  assert.equal(item.provider, 'ModelBest');
  assert.equal(item.providerSlug, 'modelbest');
  assert.equal(item.kind, 'voice-model');
  assert.equal(item.modelCategory, 'speech');
  assert.equal(item.status, 'available');
  assert.equal(item.releasedAt, '2026-12-23');
  assert.deepEqual(item.access, ['api']);
  assert.deepEqual(item.inputModalities, ['audio', 'video', 'image', 'text']);
  assert.deepEqual(item.outputModalities, ['audio', 'text']);
  assert.equal(item.realtime, true);
  assert.deepEqual(item.capabilities, [
    'full-duplex omni-modal interaction', 'native tool calling', 'speech-to-speech', 'realtime video understanding',
  ]);
  assert.match(item.bestFor, /listens, watches and speaks while thinking and acting/);
  assert.match(item.bestFor, /35B-A3B MoE/);

  assert.equal(item.priceStatus, 'undisclosed');
  assert.equal(item.pricingConfidence, 'unknown');
  assert.equal(item.pricing, 'Official API pricing not published (checked 2026-12-23)');
  assert.equal(item.unit, 'undisclosed');
  assert.equal(item.pricingUnit, 'undisclosed');
  for (const key of [
    'pricePerUnit', 'pricePerUnitHigh', 'inputPricePer1M', 'outputPricePer1M', 'pricePer1MTasks',
    'costPerMinute', 'currency', 'usageRates', 'planTiers', 'videoOutputPrices',
  ] as const) {
    assert.equal(item[key], undefined, `${key} must not invent a price`);
  }
  assert.equal(item.license, undefined);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);

  assert.equal(item.url, repository);
  assert.deepEqual(item.sourceUrls, [
    { label: 'MiniCPM-o repository (release notes)', url: repository, publisher: 'OpenBMB / ModelBest' },
    { label: 'MiniCPM-o 5.5 documentation (ZH)', url: documentationZh, publisher: 'OpenBMB / ModelBest' },
    { label: 'ModelBest API guide for MiniCPM-o 5.5', url: apiGuide, publisher: 'ModelBest' },
  ]);
  assert.equal(item.lastVerified, '2026-12-23');
  assert.equal(item.verifiedAt, '2026-12-23');

  assert.ok(item.notes);
  assert.ok(item.descriptionZh);
  for (const text of [item.notes, item.descriptionZh]) {
    for (const fact of [
      'MiniCPM-o 5.5', 'ModelBest', '面壁智能', 'Tsinghua NLP', '2026-12-23', '35B-A3B MoE',
      'OmniAgent-Flow', 'DuFlex', 'LES 2.0', '42.4 GiB', '7.58 GiB',
      'OmniDuplexBench', '75.1', 'FDB v1.5', '88.3', 'Hugging Face', 'ModelScope', 'platform.modelbest.cn',
    ]) {
      assert.ok(text.includes(fact), `expected ${fact} in localized notes`);
    }
    const parsed = parseCatalogNoteLines(text);
    assert.equal(parsed[0].kind, 'paragraph');
    assert.equal(parsed.length, 8);
    assert.ok(parsed.slice(1).every(line => line.kind === 'bullet'));
    assert.ok(text.split('\n').slice(1).every(line => line.startsWith('• ')));
    assert.doesNotMatch(text, /[$¥￥€£]\s*\d/);
  }
  assert.match(item.notes, /world's first native full-duplex omni-modal agent model/);
  assert.match(item.notes, /listens, watches and speaks while thinking and acting/);
  assert.match(item.notes, /full-duplex native tool calling/);
  assert.match(item.notes, /Model weights are not yet released/);
  assert.match(item.notes, /inference and fine-tuning code are pending/);
  assert.match(item.notes, /official playground and API/);
  assert.match(item.notes, /Official API unit pricing is not published/);
  assert.match(item.notes, /Official sources checked 2026-12-23/);
  assert.match(item.descriptionZh, /全球首个原生全双工全模态智能体模型/);
  assert.match(item.descriptionZh, /边听边看边说，边思考边行动/);
  assert.match(item.descriptionZh, /全双工原生工具调用/);
  assert.match(item.descriptionZh, /模型权重尚未发布/);
  assert.match(item.descriptionZh, /推理与微调代码仍待发布/);
  assert.match(item.descriptionZh, /官方体验平台和 API/);
  assert.match(item.descriptionZh, /官方 API 单价未公布/);
  assert.match(item.descriptionZh, /官方来源核验于 2026-12-23/);
});

function loadPagesWithoutDatabase() {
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
  return {
    pages,
    getDetail: detailModule.getVerticalModelDetail as (kind: string, slug: string) => Promise<VerticalModelDetail>,
    renderPage: pages.NonLlmPage as typeof NonLlmPage,
    queryCount: () => queries,
  };
}

test('English and Chinese MiniCPM-o 5.5 detail routes render undisclosed pricing with no database records', async () => {
  const { pages, getDetail, renderPage, queryCount } = loadPagesWithoutDatabase();
  const route = loadQueryModule(new URL('../app/[locale]/voice-models/[slug]/page.tsx', import.meta.url), {
    '@/components/non-llm-pages': pages,
  });
  const Page = route.default as (props: { params: Promise<{ locale: string; slug: string }> }) => ReactElement<Parameters<typeof NonLlmPage>[0]>;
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

    assert.match(html, /<h1[^>]*>MiniCPM-o 5\.5<\/h1>/);
    assert.ok(html.includes(`/${locale}/voice-models/${slug}`));
    for (const source of item.sourceUrls!) {
      assert.ok(html.includes(source.url), `expected ${locale} HTML to include ${source.url}`);
      assert.ok(html.includes(source.label));
    }
    assert.match(html, /2026-12-23/);
    assert.match(html, locale === 'zh' ? />未公开</ : />undisclosed</);
    assert.match(html, locale === 'zh' ? /官方 API 单价未公布/ : /Official API unit pricing is not published/);
    assert.doesNotMatch(html, /[$¥￥€£]\s*\d|\b(?:USD|CNY)\s*\d/);
    assert.doesNotMatch(html, />Needs verification<|>待核验</);

    const meta = await metadata({ params });
    assert.match(meta.title as string, /MiniCPM-o 5\.5/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/voice-models/${slug}`));
  }
  assert.ok(queryCount() > 0, 'exercise the real catalog loader with empty enrichment results');
});

test('English and Chinese voice-models list routes include MiniCPM-o 5.5 with undisclosed pricing', async () => {
  const { pages, renderPage, queryCount } = loadPagesWithoutDatabase();
  const route = loadQueryModule(new URL('../app/[locale]/voice-models/page.tsx', import.meta.url), {
    '@/components/non-llm-pages': pages,
  });
  const Page = route.default as (props: { params: Promise<{ locale: string }> }) => ReactElement<Parameters<typeof NonLlmPage>[0]>;

  for (const locale of ['en', 'zh']) {
    const element = Page({ params: Promise.resolve({ locale }) });
    assert.equal(element.type, renderPage);
    assert.equal(element.props.kind, 'voice-model');
    const html = renderToStaticMarkup(await renderPage(element.props));
    const card = html.match(new RegExp(`<a[^>]*href="/${locale}/voice-models/${slug}"[^>]*>([\\s\\S]*?)</a>`))?.[1];
    assert.ok(card, `expected ${locale} voice-models list to link to ${slug}`);
    assert.match(card, /<h2[^>]*>MiniCPM-o 5\.5<\/h2>/);
    assert.match(card, /ModelBest/);
    assert.match(card, locale === 'zh' ? />未公开</ : />undisclosed</);
    assert.doesNotMatch(card, /[$¥￥€£]\s*\d|\b(?:USD|CNY)\s*\d/);
    assert.doesNotMatch(card, /Needs verification|待核验/);
  }
  assert.ok(queryCount() > 0);
});

test('sitemap includes both MiniCPM-o 5.5 voice detail URLs without database records', async () => {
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
    assert.equal(matches[0].lastModified?.toISOString(), '2026-12-23T00:00:00.000Z');
  }
});
