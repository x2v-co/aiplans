import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ModelPricingSummary from './model-pricing-summary';
import { buildModelPricingSeo, type PricingChannel } from '@/lib/model-pricing-seo';
import { pricingSeoUsage, type ModelUsagePriceRow } from '@/lib/model-usage-prices';

const now = new Date('2026-11-30T00:00:00Z');
const cutoff = new Date('2026-12-01T08:00:00Z');
const model = { name: 'GPT 6 Astra', slug: 'openai-gpt-6-astra' };
const channel: PricingChannel = {
  id: 1, input_price_per_1m: 2, output_price_per_1m: 10, cached_input_price_per_1m: 0.1,
  regular_input_price_per_1m: 4, regular_output_price_per_1m: 20, regular_cached_input_price_per_1m: 0.2,
  promo_ends_at: cutoff.toISOString(), currency: 'USD', price_unit: 'per_1m_tokens', last_verified: '2026-11-17',
  providers: { name: 'OpenAI', type: 'producer', website: 'https://example.com/pricing' },
};
const usage: ModelUsagePriceRow = {
  id: 1, model_id: 2, provider_id: 3, plan_id: null, price_kind: 'text_to_speech', unit: 'per_1k_characters',
  price: 0.08, currency: 'USD', is_available: true, constraints_json: null,
  source_url: 'https://example.com/tts', last_verified: '2026-11-17',
  provider_name: 'Official TTS', provider_slug: 'fixture-tts', provider_type: 'official', plan_name: null, plan_slug: null,
};

function render(locale: 'en' | 'zh', mode: 'token' | 'usage', rows: PricingChannel[] = [channel], prices: ModelUsagePriceRow[] = [], at = now) {
  const pricing = buildModelPricingSeo(model, rows, locale, at, mode === 'usage'
    ? { pricingUnit: 'per_1k_characters', usage: pricingSeoUsage(rows, prices, model.slug) } : {});
  return renderToStaticMarkup(createElement('main', { className: 'min-w-0 [overflow-wrap:anywhere]' },
    createElement(ModelPricingSummary, { pricing, locale, now: at, officialUsagePrices: prices })));
}

function assertLocalTable(html: string, mode: 'token' | 'usage') {
  // Structural/CSS contract for the observed GUI defect, not a pixel/scroll measurement.
  assert.match(html, /<section class="[^"]*min-w-0 max-w-full/);
  assert.match(html, /<div class="min-w-0 w-full max-w-full overflow-x-auto"><table/);
  const classes = html.match(/<table class="([^"]+)"/)![1];
  assert.ok(classes.includes(mode === 'token' ? 'min-w-[52rem]' : 'min-w-[36rem]'), classes);
  assert.ok(classes.includes('[overflow-wrap:normal]'), 'table must override inherited anywhere wrapping');
  assert.doesNotMatch(classes, /table-fixed|break-all|overflow-hidden/);
  const headers = [...html.matchAll(/<th[^>]*scope="col"[^>]*class="([^"]*)"/g)];
  assert.equal(headers.length, mode === 'token' ? 5 : 3);
  headers.forEach((header, i) => {
    assert.ok(header[1].includes('whitespace-nowrap'), `header ${i} must retain whole words`);
    assert.ok(header[1].includes(i === 0 ? 'min-w-64' : i === headers.length - 1 ? 'min-w-48' : 'min-w-32'));
  });
  assert.match(html, /<caption class="sr-only">[^<]+<\/caption>/);
  assert.doesNotMatch(html, /<script|overflow-x-hidden|text-overflow|truncate/);
}

test('token summary overrides inherited anywhere wrapping and keeps readable columns inside a local scroll frame in both locales', () => {
  for (const locale of ['en', 'zh'] as const) {
    const html = render(locale, 'token');
    assertLocalTable(html, 'token');
    assert.match(html, locale === 'en' ? />Cache read \/ 1M<\/th>/ : />缓存读取 \/ 1M<\/th>/);
    assert.match(html, /<th scope="row" class="[^"]*min-w-64/);
    assert.match(html, /aria-label="(?:Visit OpenAI website|访问 OpenAI 官网)"/);
    assert.match(html, /href="https:\/\/example.com\/pricing"/);
    for (const value of ['USD 2', 'USD 10', 'USD 0.1', '2026-11-17']) assert.ok(html.includes(value));
    assert.match(html, /data-limited-time-offer="active"/);
    assert.match(html, locale === 'en' ? /Limited-time offer/ : /限时优惠/);
    assert.match(html, /<s>[^<]+\$4<\/s>/);
  }
});

test('usage summary keeps its unit, three semantic columns and official usage source without token headers', () => {
  for (const locale of ['en', 'zh'] as const) {
    const html = render(locale, 'usage', [], [usage]);
    assertLocalTable(html, 'usage');
    assert.match(html, /<th scope="row"[^>]*>(?:Official|官方)<\/th><td colSpan="2"/);
    assert.match(html, locale === 'en' ? /per 1K characters/ : /按千字符计费/);
    assert.match(html, /USD 0.08/);
    assert.match(html, /href="https:\/\/example.com\/tts"/);
    assert.doesNotMatch(html, /Cache read \/ 1M|Input \/ 1M|缓存读取 \/ 1M|输入 \/ 1M/);
  }
});

test('empty token and usage fallbacks retain captions, row headers and correct column spans', () => {
  for (const locale of ['en', 'zh'] as const) for (const mode of ['token', 'usage'] as const) {
    const html = render(locale, mode, []);
    assertLocalTable(html, mode);
    assert.match(html, new RegExp(`colSpan="${mode === 'token' ? 4 : 2}"`));
    assert.match(html, new RegExp(`colSpan="${mode === 'token' ? 5 : 3}"`));
    assert.match(html, locale === 'en' ? /No official quote recorded/ : /暂无官方报价/);
    assert.match(html, locale === 'en' ? /No channel quotes available/ : /暂无可用渠道报价/);
  }
});

test('long channel names and promotion content remain in SSR, with strict render-time expiry and no source price mutation', () => {
  const original = structuredClone(channel);
  const long = { ...channel, providers: { ...channel.providers!, name: `International Channel ${'LongIdentifier'.repeat(20)}` } };
  const pricing = buildModelPricingSeo(model, [long], 'en', now);
  const live = renderToStaticMarkup(createElement(ModelPricingSummary, { pricing, locale: 'en', now }));
  assertLocalTable(live, 'token');
  assert.ok(live.includes(long.providers.name));
  assert.match(live, /Limited-time offer/);
  const ended = render('en', 'token', [channel], [], cutoff);
  assertLocalTable(ended, 'token');
  assert.doesNotMatch(ended, /data-limited-time-offer="active"/);
  assert.match(ended, /USD 4/);
  assert.match(ended, /USD 20/);
  assert.deepEqual(channel, original);
});

test('summary keeps official and three lowest rows visible and offers remaining priced channels in price order', () => {
  const rows = [5, 1, 4, 2, 3].map(id => ({
    id, currency: 'USD', input_price_per_1m: id, output_price_per_1m: id * 2,
    providers: { name: id === 5 ? 'Ofox' : 'Route ' + id, website: id === 5 ? 'https://ofox.ai' : null },
  }));
  for (const locale of ['en', 'zh'] as const) {
    const pricing = buildModelPricingSeo(model, [
      ...rows, { ...channel, id: 6, input_price_per_1m: 8 },
      { ...rows[0], id: 7, is_available: false },
    ], locale, now);
    const html = renderToStaticMarkup(createElement(ModelPricingSummary, {
      pricing, locale, now, affiliateConfig: { ofox: 'https://ofox.ai/?ref=fixture' },
    }));
    const [initial, more] = html.split('</tbody>');
    assert.match(initial, /OpenAI.*Route 1.*Route 2.*Route 3/);
    assert.doesNotMatch(initial, /Route 4|Ofox/);
    assert.match(more, /<tbody [^>]*hidden=""[^>]*>.*Route 4.*Ofox/);
    assert.match(more, /href="https:\/\/ofox.ai\/\?ref=fixture"[^>]*rel="sponsored nofollow noopener noreferrer"/);
    assert.ok(more.includes(locale === 'zh' ? '联盟推广链接' : 'Affiliate link'));
    assert.match(html, /aria-expanded="false"/);
    assert.ok(html.includes(locale === 'zh' ? '查看全部 6 个渠道' : 'View all 6 channels'));
    assert.doesNotMatch(render(locale, 'token'), /aria-expanded/);
  }
});

test('unranked output and cache quotes follow ranked channels without inflating the count', () => {
  const partial = [
    { id: 5, providers: { name: 'Output only' }, input_price_per_1m: null, output_price_per_1m: 10 },
    { id: 6, providers: { name: 'Cache only' }, cached_input_price_per_1m: 0 },
    { id: 7, providers: { name: 'Missing prices' }, output_price_per_1m: null },
    { id: 8, providers: { name: 'Unavailable' }, output_price_per_1m: 1, is_available: false },
  ];
  const ranked = [4, 2, 3, 1].map(id => ({ id, providers: { name: 'Rank ' + id }, input_price_per_1m: id }));
  const html = render('en', 'token', [...partial, ...ranked]);
  assert.match(html, /View all 6 channels/);
  assert.match(html, /Rank 1.*Lowest input.*Rank 2.*Rank 3.*<\/tbody>.*Rank 4.*Output only.*USD 10.*Cache only.*USD 0/);
  assert.doesNotMatch(html, /Missing prices|Unavailable/);
  const only = render('en', 'token', partial);
  assert.match(only, /Output only.*Cache only/);
  assert.doesNotMatch(only, /No channel quotes available|Lowest input|aria-expanded/);
  const official = render('en', 'token', [...ranked, { ...partial[0], providers: { type: 'official', name: 'Official partial' } }]);
  assert.equal(official.split('Official partial').length - 1, 1);
  assert.match(official, /View all 5 channels/);
});
