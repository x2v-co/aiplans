import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'perplexity-guardian-1-decider';
const source = 'https://docs.perplexity.ai/docs/decisions/guardian';
const changelog = 'https://docs.perplexity.ai/docs/resources/changelog';
const item = catalogForKind('decision-model').find(entry => entry.slug === slug)!;

test('Perplexity Guardian 1 Decider preserves official input-only pricing without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('decision-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.name, 'Perplexity Guardian 1 Decider');
  assert.equal(item.provider, 'Perplexity');
  assert.equal(item.providerSlug, 'perplexity');
  assert.equal(item.kind, 'decision-model');
  assert.equal(item.modelCategory, 'decision');
  assert.equal(item.status, 'available');
  assert.equal(item.releasedAt, '2026-12-15');
  assert.equal(item.currency, 'USD');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.inputPricePer1M, 0.02);
  assert.equal(item.outputPricePer1M, 0);
  assert.equal(item.pricePer1MTasks, null);
  assert.equal(item.contextWindow, 262_144);
  assert.equal(item.contextWindowLabel, '262144 tokens');
  assert.equal(item.unit, '$/1M input tokens');
  assert.equal(item.pricingUnit, 'per_1m_tokens');
  assert.equal(item.billingUnit, 'per_token');
  assert.equal(item.pricingProviderSlug, 'perplexity');
  assert.equal(item.pricingChannel, 'Perplexity Decisions API');
  assert.deepEqual(item.inputModalities, ['text', 'image']);
  assert.deepEqual(item.outputModalities, ['text']);
  assert.equal(item.lastVerified, '2026-12-17');
  assert.equal(item.verifiedAt, '2026-12-17');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [
    ['Perplexity', source],
    ['Perplexity', changelog],
  ]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
  assert.match(item.notes!, /cybersecurity/);
  assert.match(item.notes!, /guardian-1-decider/);
  assert.match(item.notes!, /Decisions API/);
  assert.match(item.notes!, /\$0\.02/);
  assert.match(item.notes!, /output tokens are free/i);
  assert.match(item.descriptionZh!, /网络安全/);
  assert.match(item.descriptionZh!, /guardian-1-decider/);
  assert.match(item.descriptionZh!, /Decisions API/);
  assert.match(item.descriptionZh!, /\$0\.02/);
  assert.match(item.descriptionZh!, /输出 tokens 免费/);
});

test('English and Chinese decision detail routes render Guardian pricing with no database records', async () => {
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
  const getDetail = detailModule.getVerticalModelDetail as (kind: string, slug: string, locale: string) => Promise<VerticalModelDetail>;
  const component = loadQueryModule(new URL('../components/vertical-model-detail-page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/components/SiteHeader': { default: () => null, __esModule: true },
  });
  const route = loadQueryModule(new URL('../app/[locale]/decision-models/[slug]/page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/components/vertical-model-detail-page': component,
  });
  const Page = route.default as (props: { params: Promise<{ locale: string; slug: string }> }) => Promise<ReactElement>;
  const metadata = route.generateMetadata as typeof import('../app/[locale]/decision-models/[slug]/page').generateMetadata;
  for (const locale of ['en', 'zh']) {
    const detail = await getDetail('decision-model', slug, locale);
    assert.equal(detail.source, 'catalog');
    assert.equal(detail.item, item);
    assert.equal(detail.plans.length, 0);
    assert.equal(detail.usagePrices.length, 0);
    assert.equal(detail.benchmarks.length, 0);
    const params = Promise.resolve({ locale, slug });
    const html = renderToStaticMarkup(await Page({ params }));
    assert.match(html, /<h1[^>]*>Perplexity Guardian 1 Decider<\/h1>/);
    assert.ok(html.includes(`/${locale}/decision-models/${slug}`));
    assert.ok(html.includes(source));
    assert.ok(html.includes(changelog));
    assert.match(html, /2026-12-17/);
    assert.ok(html.includes(locale === 'zh' ? item.descriptionZh! : item.notes!));
    assert.match(html, /\$0\.02/);
    assert.match(html, /\$0/);
    assert.match(html, /262144 tokens/);
    const meta = await metadata({ params });
    assert.match(meta.title as string, /Perplexity Guardian 1 Decider/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/decision-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});
