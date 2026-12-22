import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { NonLlmPage } from '../components/non-llm-pages';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'lingx-tts-2';
const source = 'https://lingx.cn/tts-api-doc.html';
const item = catalogForKind('voice-model').find(entry => entry.slug === slug)!;

test('LingX-TTS 2.0 preserves the official input-character price without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('voice-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.provider, 'LingX');
  assert.equal(item.providerSlug, 'lingx');
  assert.equal(item.modelCategory, 'speech');
  assert.equal(item.status, 'available');
  assert.equal(item.name, 'LingX-TTS 2.0');
  assert.equal(item.kind, 'voice-model');
  assert.deepEqual(item.inputModalities, ['text', 'audio']);
  assert.deepEqual(item.outputModalities, ['audio']);
  assert.ok(item.capabilities.includes('text-to-speech'));
  assert.deepEqual(item.access, ['api']);
  assert.equal(item.currency, 'USD');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 19.0);
  assert.equal(item.pricing, 'USD $19.0 / 1M characters');
  assert.equal(item.unit, 'per_1m_characters');
  assert.equal(item.pricingUnit, 'per_1m_characters');
  assert.deepEqual(item.usageRates, [
    { priceKind: 'LingX-TTS 2.0 input characters', unit: 'per_1m_characters', price: 19.0 },
  ]);
  assert.equal(item.billingUnit, undefined);
  assert.equal(item.costPerMinute, undefined);
  assert.equal(item.lastVerified, '2026-12-16');
  assert.equal(item.verifiedAt, '2026-12-16');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [['LingX', source]]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
});

test('English and Chinese voice detail routes render LingX pricing with no database records', async () => {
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
    assert.match(html, /<h1[^>]*>LingX-TTS 2.0<\/h1>/);
    assert.ok(html.includes(`/${locale}/voice-models/${slug}`));
    assert.ok(html.includes(source));
    assert.match(html, /2026-12-16/);
    assert.match(html, locale === 'zh' ? /\$19 \/ 百万字符/ : /\$19 \/ 1M characters/);
    assert.ok(html.includes(locale === 'zh' ? 'LingX-TTS 2.0 输入字符' : 'LingX-TTS 2.0 input characters'));
    assert.ok(html.includes(locale === 'zh'
      ? '按照 API 请求中的输入字符数计费'
      : 'billed by the number of input characters in the API request'));
    assert.ok(html.includes('POST https://lingx.cn/api/open/v1/audio/speech-v2'));
    assert.doesNotMatch(html, /conversation hour|对话小时|\/ minute|\/ 分钟/);
    const meta = await metadata({ params });
    assert.match(meta.title as string, /LingX-TTS 2.0/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/voice-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});
