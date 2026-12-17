import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NON_LLM_CATALOG } from './non-llm-catalog';
import { catalogForKind } from './ai-vertical-catalog';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'jev-1.16.0';
const source = 'https://docs.typesafe.ai/models';
const item = NON_LLM_CATALOG.find(entry => entry.slug === slug)!;

test('TypeSafe Jev 1.16.0 carries standard and introductory pricing without a deferred seed', () => {
  assert.ok(item);
  assert.equal(NON_LLM_CATALOG.filter(entry => entry.slug === slug).length, 1);
  assert.equal(catalogForKind('decision-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.kind, 'decision-model');
  assert.equal(item.name, 'TypeSafe Jev 1.16.0');
  assert.equal(item.provider, 'TypeSafe');
  assert.equal(item.providerSlug, 'typesafe');
  assert.equal(item.modelCategory, 'decision');
  assert.equal(item.status, 'available');
  assert.equal(item.currency, 'USD');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.inputPricePer1M, 0.042);
  assert.equal(item.outputPricePer1M, 0);
  assert.equal(item.pricePer1MTasks, null);
  assert.equal(item.contextWindow, 64000);
  assert.match(item.contextWindowLabel!, /64k\/request; 32k\/question/);
  assert.deepEqual(item.usageRates, [
    { priceKind: 'input_tokens', unit: 'per_1m_tokens', price: 0.042 },
    { priceKind: 'output_tokens', unit: 'per_1m_tokens', price: 0 },
  ]);
  assert.match(item.pricing, /\$0\.042\/1M input tokens/);
  assert.match(item.pricing, /\$0\.021\/1M input tokens/);
  assert.match(item.pricing, /2026-12-31 \(UTC\)/);
  assert.match(item.pricing, /2027-01-01 00:00 UTC/);
  assert.match(item.notes!, /\$0\.021\/1M input tokens/);
  assert.match(item.notes!, /2026-12-31 \(UTC\)/);
  assert.match(item.notes!, /2027-01-01 00:00 UTC/);
  assert.match(item.notes!, /\$0\.042\/1M input tokens/);
  assert.match(item.notes!, /LTSafe/);
  assert.match(item.notes!, /2028-12-16/);
  assert.match(item.descriptionZh!, /首发价 \$0\.021/);
  assert.match(item.descriptionZh!, /2026-12-31（UTC）/);
  assert.match(item.descriptionZh!, /2027-01-01 00:00 UTC/);
  assert.match(item.descriptionZh!, /\$0\.042/);
  assert.match(item.descriptionZh!, /LTSafe/);
  assert.match(item.descriptionZh!, /2028-12-16/);
  assert.equal(item.lastVerified, '2026-12-17');
  assert.equal(item.verifiedAt, '2026-12-17');
  assert.equal(item.releasedAt, '2026-12-16');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [['TypeSafe', source]]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
  assert.equal('deferredDbSeed' in item, false);
  assert.equal('deferredDbSeedScript' in item, false);
});

test('English and Chinese decision detail routes render Jev 1.16.0 pricing with no database records', async () => {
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
    '@/lib/model-usage-prices-query': { getModelUsagePrices: () => assert.fail('decision prices come from the static catalog') },
  });
  const component = loadQueryModule(new URL('../components/vertical-model-detail-page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/components/SiteHeader': { default: () => null, __esModule: true },
  });
  const route = loadQueryModule(new URL('../app/[locale]/decision-models/[slug]/page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/components/vertical-model-detail-page': component,
  });
  const getDetail = detailModule.getVerticalModelDetail as (kind: string, slug: string) => Promise<VerticalModelDetail>;
  const Page = route.default as (props: { params: Promise<{ locale: string; slug: string }> }) => Promise<ReactElement>;
  const metadata = route.generateMetadata as typeof import('../app/[locale]/decision-models/[slug]/page').generateMetadata;
  for (const locale of ['en', 'zh']) {
    const detail = await getDetail('decision-model', slug);
    assert.equal(detail.source, 'catalog');
    assert.equal(detail.item, item);
    assert.equal(detail.plans.length, 0);
    assert.equal(detail.usagePrices.length, 0);
    assert.equal(detail.benchmarks.length, 0);
    const params = Promise.resolve({ locale, slug });
    const html = renderToStaticMarkup(await Page({ params }));
    assert.match(html, /<h1[^>]*>TypeSafe Jev 1\.16\.0<\/h1>/);
    assert.ok(html.includes(`/${locale}/decision-models/${slug}`));
    assert.ok(html.includes(source));
    assert.match(html, /2026-12-17/);
    assert.match(html, /2026-12-16/);
    assert.match(html, /\$0\.042\/1M input tokens/);
    assert.match(html, /\$0\.021/);
    assert.match(html, /2026-12-31/);
    assert.match(html, /2027-01-01 00:00 UTC/);
    assert.match(html, /2028-12-16/);
    assert.match(html, /LTSafe/);
    assert.ok(html.includes(locale === 'zh'
      ? '首发价 $0.021/百万输入 tokens'
      : 'introductory rate $0.021/1M input tokens'));
    const meta = await metadata({ params });
    assert.match(meta.title as string, /TypeSafe Jev 1\.16\.0/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/decision-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});
