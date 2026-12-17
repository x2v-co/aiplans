import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { NonLlmPage } from '../components/non-llm-pages';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'hy-image-3-5';
const source = 'https://cloud.tencent.com/document/product/1823/130055';
const item = catalogForKind('image-model').find(entry => entry.slug === slug)!;

test('Hy Image 3.5 preserves the TokenHub per-image prices without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('image-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.kind, 'image-model');
  assert.equal(item.name, 'Hy Image 3.5');
  assert.equal(item.provider, 'Tencent (TokenHub)');
  assert.equal(item.providerSlug, 'tencent');
  assert.equal(item.modelCategory, 'image');
  assert.equal(item.status, 'available');
  assert.deepEqual(item.inputModalities, ['text', 'image']);
  assert.deepEqual(item.outputModalities, ['image']);
  assert.deepEqual(item.access, ['api']);
  assert.ok(item.capabilities.includes('image generation'));
  assert.equal(item.currency, 'CNY');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 0.15);
  assert.equal(item.pricing, '¥0.15 / image (standard 1K); ¥0.20 (standard 2K); ¥0.225 (transparent 1K); ¥0.30 (transparent 2K)');
  assert.equal(item.unit, 'image');
  assert.equal(item.pricingUnit, 'per_image');
  assert.deepEqual(item.usageRates, [
    { priceKind: 'Hy Image 3.5 standard 1K', unit: 'image', price: 0.15 },
    { priceKind: 'Hy Image 3.5 standard 2K', unit: 'image', price: 0.20 },
    { priceKind: 'Hy Image 3.5 transparent 1K', unit: 'image', price: 0.225 },
    { priceKind: 'Hy Image 3.5 transparent 2K', unit: 'image', price: 0.30 },
  ]);
  assert.equal(item.billingUnit, undefined);
  assert.equal(item.costPerMinute, undefined);
  assert.equal(item.lastVerified, '2026-12-17');
  assert.equal(item.verifiedAt, '2026-12-17');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [['Tencent Cloud', source], ['Tencent Cloud', 'https://www.tencentcloud.com/document/product/1300/78937']]);
  assert.match(item.notes!, /output image tokens/);
  assert.match(item.notes!, /10 CNY per 1M tokens/);
  assert.match(item.notes!, /\$0\.024/);
  assert.match(item.notes!, /\$0\.032/);
  assert.match(item.notes!, /\$0\.036/);
  assert.match(item.notes!, /\$0\.048/);
  assert.match(item.descriptionZh!, /按输出图片 token 计费/);
  assert.match(item.descriptionZh!, /10 元\/百万 tokens/);
  assert.match(item.descriptionZh!, /\$0\.024/);
  assert.match(item.descriptionZh!, /\$0\.032/);
  assert.match(item.descriptionZh!, /\$0\.036/);
  assert.match(item.descriptionZh!, /\$0\.048/);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
});

test('English and Chinese image detail routes render Hy Image 3.5 pricing with no database records', async () => {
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
    '@/lib/model-usage-prices-query': { getModelUsagePrices: () => assert.fail('image prices come from the static catalog') },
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
  const route = loadQueryModule(new URL('../app/[locale]/image-models/[slug]/page.tsx', import.meta.url), {
    '@/components/non-llm-pages': pages,
  });
  const getDetail = detailModule.getVerticalModelDetail as (kind: string, slug: string) => Promise<VerticalModelDetail>;
  const Page = route.default as (props: { params: Promise<{ locale: string; slug: string }> }) => ReactElement<Parameters<typeof NonLlmPage>[0]>;
  const renderPage = pages.NonLlmPage as typeof NonLlmPage;
  const metadata = route.generateMetadata as typeof import('../app/[locale]/image-models/[slug]/page').generateMetadata;
  for (const locale of ['en', 'zh']) {
    const detail = await getDetail('image-model', slug);
    assert.equal(detail.source, 'catalog');
    assert.equal(detail.item, item);
    assert.equal(detail.plans.length, 0);
    assert.equal(detail.usagePrices.length, 0);
    assert.equal(detail.benchmarks.length, 0);
    const params = Promise.resolve({ locale, slug });
    const element = Page({ params });
    assert.equal(element.type, renderPage);
    assert.equal(element.props.kind, 'image-model');
    const html = renderToStaticMarkup(await renderPage(element.props));
    assert.match(html, /<h1[^>]*>Hy Image 3\.5<\/h1>/);
    assert.ok(html.includes(`/${locale}/image-models/${slug}`));
    assert.ok(html.includes(source));
    assert.match(html, /2026-12-17/);
    assert.match(html, locale === 'zh' ? /Hy Image 3\.5 标准图 1K/ : /Hy Image 3\.5 standard 1K/);
    assert.match(html, locale === 'zh' ? /Hy Image 3\.5 透明图 2K/ : /Hy Image 3\.5 transparent 2K/);
    assert.ok(html.includes(locale === 'zh' ? '¥0.15 / 张' : '¥0.15 / image'));
    assert.ok(html.includes(locale === 'zh' ? '¥0.225 / 张' : '¥0.225 / image'));
    assert.ok(html.includes('$0.032'));
    assert.ok(html.includes(locale === 'zh' ? '按输出图片 token 计费' : 'TokenHub bills by output image tokens'));
    assert.ok(html.includes(locale === 'zh' ? '10 元/百万 tokens' : '10 CNY per 1M tokens'));
    const meta = await metadata({ params });
    assert.match(meta.title as string, /Hy Image 3\.5/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/image-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});
