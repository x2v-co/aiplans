import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from './ai-vertical-catalog';
import type { NonLlmPage } from '../components/non-llm-pages';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'fish-audio-realtime1-mini';
const source = 'https://fish.audio/realtime1-mini/';
const item = catalogForKind('voice-model').find(entry => entry.slug === slug)!;

test('Fish Audio Realtime1-Mini preserves the official conversation-hour price without a deferred seed', () => {
  assert.ok(item);
  assert.equal(catalogForKind('voice-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.provider, 'Fish Audio');
  assert.equal(item.providerSlug, 'fish-audio');
  assert.equal(item.modelCategory, 'speech');
  assert.equal(item.status, 'available');
  assert.deepEqual(item.inputModalities, ['audio']);
  assert.deepEqual(item.outputModalities, ['audio']);
  assert.ok(item.capabilities.includes('speech-to-speech'));
  assert.deepEqual(item.access, ['api', 'open-weights']);
  assert.equal(item.license, 'Fish Audio Community License v1.1');
  assert.equal(item.currency, 'USD');
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.pricePerUnit, 1.2);
  assert.equal(item.pricing, 'USD $1.20 / conversation hour');
  assert.equal(item.unit, 'conversation_hour');
  assert.equal(item.pricingUnit, 'USD / conversation hour');
  assert.deepEqual(item.usageRates, [
    { priceKind: 'Fish Audio Realtime1-Mini conversation', unit: 'conversation_hour', price: 1.2 },
  ]);
  assert.equal(item.billingUnit, undefined);
  assert.equal(item.costPerMinute, undefined);
  assert.equal(item.lastVerified, '2026-12-15');
  assert.equal(item.verifiedAt, '2026-12-15');
  assert.equal(item.url, source);
  assert.deepEqual(item.sourceUrls?.map(entry => [entry.publisher, entry.url]), [['Fish Audio', source]]);
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);
});

test('English and Chinese voice detail routes render Fish Audio pricing with no database records', async () => {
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
    assert.match(html, /<h1[^>]*>Fish Audio Realtime1-Mini<\/h1>/);
    assert.ok(html.includes(`/${locale}/voice-models/${slug}`));
    assert.ok(html.includes(source));
    assert.match(html, /2026-12-15/);
    assert.match(html, /Fish Audio Community License v1\.1/);
    assert.match(html, locale === 'zh' ? /\$1\.2 \/ 对话小时/ : /\$1\.2 \/ conversation hour/);
    assert.ok(html.includes(locale === 'zh'
      ? '从会话开始到结束按秒计费'
      : 'billed by the second from the start of the session until it closes'));
    assert.ok(html.includes(locale === 'zh' ? '自己的 GPU 上部署开放权重' : 'Open weights can be self-hosted'));
    assert.ok(html.includes(locale === 'zh' ? '并非 OSI 开源许可证' : 'not an OSI open-source license'));
    assert.doesNotMatch(html, /\$0\.02|\$0\.0003|\/ minute|\/ 分钟/);
    const meta = await metadata({ params });
    assert.match(meta.title as string, /Fish Audio Realtime1-Mini/);
    assert.ok(String(meta.alternates?.canonical).endsWith(`/${locale}/voice-models/${slug}`));
  }
  assert.ok(queries > 0, 'exercise the real catalog loader with empty enrichment results');
});
