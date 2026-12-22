import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import { catalogForKind } from './ai-vertical-catalog';
import { labelNonLlmPriceKey } from './non-llm-price-labels';
import type { VerticalModelDetail } from './vertical-model-detail';
import { loadQueryModule } from './test-helpers/query-module';

const slug = 'seedance';
const volcenginePricingZh = 'https://docs.volcengine.com/docs/ark/model-pricing?lang=zh';
const byteplusPricingDocs = 'https://docs.byteplus.com/en/docs/ModelArk/1544106';
const byteplusPricingRegion = 'https://ai.byteplus.com/ark/region:ap-southeast-1/docs/model-pricing';
const item = catalogForKind('video-model').find(entry => entry.slug === slug)!;

const cnyAmounts = ['¥70.00', '¥77.00', '¥31.00', '¥42.00', '¥46.00', '¥19.00', '¥1.51', '¥3.74', '¥6.03', '¥28.00', '¥25.00', '¥17.00', '¥15.00', '¥0.60', '¥1.22'];
const usdAmounts = ['$11.70', '$12.80', '$5.20', '$7.00', '$7.70', '$3.20', '$4.70', '$4.20', '$2.80', '$2.50'];
const seedanceTierKeys = [
  'Seedance 2.6 720p (no video input)',
  'Seedance 2.6 1080p (no video input)',
  'Seedance 2.6 4K (no video input)',
  'Seedance 2.6 720p (video input)',
  'Seedance 2.6 1080p (video input)',
  'Seedance 2.6 4K (video input)',
  'Seedance 2.6 Flash 720p (no video input)',
  'Seedance 2.6 Flash 1080p (no video input)',
  'Seedance 2.6 Flash 720p (video input)',
  'Seedance 2.6 Flash 1080p (video input)',
];

test('Seedance catalog entry keeps slug, legacy 2.0/2.5 info and adds verified 2.6 / 2.6 Flash CNY & USD pricing', () => {
  assert.ok(item);
  assert.equal(catalogForKind('video-model').filter(entry => entry.slug === slug).length, 1);
  assert.equal(item.slug, 'seedance');
  assert.equal(item.provider, 'ByteDance / Volcano Engine');
  assert.equal(item.providerSlug, 'volcengine');
  assert.equal(item.currency, 'CNY');
  assert.equal(item.billingUnit, 'per_1m_tokens');
  assert.equal(item.pricingUnit, 'per_1m_tokens');
  assert.equal(item.pricePerUnit, 46);
  assert.equal(item.pricePerUnitHigh, 51);
  assert.equal(item.priceStatus, 'priced');
  assert.equal(item.pricingConfidence, 'verified');
  assert.equal(item.lastVerified, '2026-12-19');
  assert.equal(item.verifiedAt, '2026-12-19');
  assert.equal(item.deferredDbSeed, undefined);
  assert.equal(item.deferredDbSeedScript, undefined);

  const sourceUrls = item.sourceUrls?.map(entry => entry.url) ?? [];
  for (const url of [
    volcenginePricingZh,
    byteplusPricingDocs,
    byteplusPricingRegion,
    'https://www.volcengine.com/docs/82379/1544106',
    'https://www.volcengine.com/product/ark',
    'https://www.volcengine.com/docs/82379/1520757',
  ]) {
    assert.ok(sourceUrls.includes(url), `missing source url: ${url}`);
  }

  // Legacy 2.0 / 2.5 pricing facts remain intact
  for (const legacy of ['2.0', '2.0-fast', '2.0-mini', '2.5', '¥46', '¥51', '¥37', '¥23', '¥70', '¥0.46', '¥0.99', '¥2.48', '¥5.05', '¥0.67']) {
    assert.ok(item.pricing.includes(legacy), `missing legacy pricing fact: ${legacy}`);
  }
  for (const legacyNote of ['¥4.97', '¥7.56']) {
    assert.ok(item.notes?.includes(legacyNote), `missing legacy English note fact: ${legacyNote}`);
    assert.ok(item.descriptionZh?.includes(legacyNote), `missing legacy Chinese note fact: ${legacyNote}`);
  }

  assert.doesNotMatch(item.notes ?? '', /not listed here/i);
  for (const amount of [...cnyAmounts, ...usdAmounts]) {
    assert.ok(item.pricing.includes(amount), `pricing missing ${amount}`);
    assert.ok(item.notes?.includes(amount), `notes missing ${amount}`);
    assert.ok(item.descriptionZh?.includes(amount), `descriptionZh missing ${amount}`);
  }
});

test('both Seedance video detail routes render 2.6 / 2.6 Flash CNY and BytePlus USD notes without DB rows', async () => {
  const catalog = loadQueryModule(new URL('./vertical-models.ts', import.meta.url), {
    '@/lib/db': { sql: Object.assign(async () => [], { array: (values: unknown[]) => values }) },
    '@/lib/vertical-benchmarks': { getVerticalBenchmarkSummary: () => assert.fail('no model rows to enrich') },
  });
  const detailModule = loadQueryModule(new URL('./vertical-model-detail.ts', import.meta.url), {
    '@/lib/vertical-models': catalog,
    '@/lib/model-usage-prices-query': { getModelUsagePrices: async (requestedSlug: string) => {
      assert.equal(requestedSlug, slug);
      return [];
    } },
  });
  const getDetail = detailModule.getVerticalModelDetail as (kind: string, slug: string, locale: string) => Promise<VerticalModelDetail>;
  const component = loadQueryModule(new URL('../components/vertical-model-detail-page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/lib/vertical-provider-logos': { getVerticalProviderLogo: () => '/providers/volcengine.ico' },
    '@/components/SiteHeader': { default: () => null, __esModule: true },
  });
  const route = loadQueryModule(new URL('../app/[locale]/video-models/[slug]/page.tsx', import.meta.url), {
    '@/lib/vertical-model-detail': detailModule,
    '@/components/vertical-model-detail-page': component,
  });
  const Page = route.default as (props: { params: Promise<{ locale: string; slug: string }> }) => Promise<ReactElement>;

  for (const locale of ['en', 'zh']) {
    const detail = await getDetail('video-model', slug, locale);
    assert.equal(detail.source, 'catalog');
    assert.equal(detail.item, item);
    assert.equal(detail.usagePrices.length, 0);

    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale, slug }) }));
    assert.match(html, /<h1[^>]*>Seedance<\/h1>/);
    assert.ok(html.includes(`/${locale}/video-models/${slug}`));
    assert.ok(html.includes('2026-12-18'));
    assert.ok(html.includes('2026-12-19'));
    assert.ok(html.includes('dreamina-seedance-2-6-261215'));
    assert.ok(html.includes('dreamina-seedance-2-6-flash-261215'));
    assert.ok(html.includes(`href="${volcenginePricingZh}"`));
    assert.ok(html.includes(`href="${byteplusPricingDocs}"`));
    assert.ok(html.includes(`href="${byteplusPricingRegion}"`));

    for (const amount of [...cnyAmounts, ...usdAmounts]) {
      assert.ok(html.includes(amount), `${locale}: missing ${amount}`);
    }

    for (const phrase of locale === 'zh'
      ? ['火山方舟国内', 'Seedance 2.6', 'Seedance 2.6 Flash', '不支持 4K', 'BytePlus 国际', '不含 480p', '2026-12-19 核验']
      : ['Volcengine Ark China', 'Seedance 2.6', 'Seedance 2.6 Flash', '4K not supported', 'BytePlus international', 'no 480p', 'verified 2026-12-19']) {
      assert.ok(html.includes(phrase), `${locale}: missing phrase ${phrase}`);
    }
  }
});

test('messages/zh.json and messages/en.json keep Seedance 2.6 / 2.6 Flash copy and numbers aligned', () => {
  const zhNonLlm = zh.nonLlmModels as Record<string, string>;
  const enNonLlm = en.nonLlmModels as Record<string, string>;

  for (const key of seedanceTierKeys) {
    assert.ok(zhNonLlm[key]?.trim(), `missing zh key: ${key}`);
    assert.ok(enNonLlm[key]?.trim(), `missing en key: ${key}`);
    assert.equal(labelNonLlmPriceKey(key, 'zh'), zhNonLlm[key]);
    assert.equal(labelNonLlmPriceKey(key, 'en'), enNonLlm[key]);
  }

  const zhNote = zhNonLlm.seedancePricingNote;
  const enNote = enNonLlm.seedancePricingNote;
  assert.ok(zhNote, 'missing zh seedancePricingNote');
  assert.ok(enNote, 'missing en seedancePricingNote');

  for (const token of [
    '2026-12-18',
    '2026-12-19',
    'dreamina-seedance-2-6-261215',
    'dreamina-seedance-2-6-flash-261215',
    ...cnyAmounts,
    ...usdAmounts,
  ]) {
    assert.ok(zhNote.includes(token), `zh seedancePricingNote missing ${token}`);
    assert.ok(enNote.includes(token), `en seedancePricingNote missing ${token}`);
  }
  assert.ok(zhNote.includes('不支持 4K'));
  assert.ok(zhNote.includes('不含 480p'));
  assert.ok(enNote.includes('4K not supported'));
  assert.ok(enNote.includes('no 480p'));
});
