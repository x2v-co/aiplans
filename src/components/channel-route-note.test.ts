import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildModelPricingSeo } from '@/lib/model-pricing-seo';
import { routeInfo } from '@/lib/channel-routes';
import ModelPricingSummary from './model-pricing-summary';

test('one canonical model exposes distinct public route IDs and offers, independent of referral destinations', () => {
  const model = { name: 'Kimi K3', slug: 'kimi-k3' };
  const now = new Date();
  const rows = ['ofox', 'ofox-hosted'].map((slug, i) => ({
    id: i + 1, input_price_per_1m: i ? 1.5 : 3, output_price_per_1m: i ? 7.5 : 15, currency: 'USD',
    providers: { slug, website: i ? 'https://ofox.ai/hosted' : 'https://ofox.ai', name: routeInfo(slug, model.slug)!.name, type: 'aggregator' },
  }));
  for (const locale of ['en', 'zh'] as const) {
    const pricing = buildModelPricingSeo(model, rows, locale, now);
    const html = renderToStaticMarkup(createElement(ModelPricingSummary, {
      pricing, locale, now, affiliateConfig: { ofox: 'https://ofox.ai/?ref=test' },
    }));
    assert.match(html, /Ofox Hosted.*USD 1.5.*Ofox Standard.*USD 3/);
    const label = locale === 'zh' ? '当前挂牌价' : 'Current listed rate';
    const billing = locale === 'zh' ? '请求执行时账户显示的费率' : 'rate in your account when the request runs';
    assert.equal(html.split(label).length - 1, 1);
    assert.ok(html.includes(billing));
    assert.doesNotMatch(html, /上线优惠|Launch offer/i);
    assert.ok(html.includes('href="https://ofox.ai/models/ofox/kimi-k3"'));
    assert.ok(html.includes('href="https://ofox.ai/hosted"'));
    assert.equal(html.split('href="https://ofox.ai/?ref=test"').length - 1, 1);
    const offers = JSON.parse(JSON.stringify(pricing.aggregateOffer)).offers;
    assert.deepEqual(offers.map((o: { sku: string }) => o.sku), ['ofox/kimi-k3', 'moonshotai/kimi-k3']);
    assert.equal(offers[0].seller.name, 'Ofox');
    assert.equal(offers[0].priceValidUntil, undefined);
    assert.ok(offers[0].description.includes(label));
    assert.ok(offers[0].description.includes(billing));
    assert.equal(offers[1].description, undefined);
    assert.equal(offers[0].url, 'https://ofox.ai/models/ofox/kimi-k3');
    assert.doesNotMatch(JSON.stringify(offers), /ref=test/);
  }
  assert.equal(routeInfo('ofox', 'deepseek-v4.1-flash'), undefined);
  assert.equal(routeInfo('ofox-hosted', 'deepseek-v4.1-flash-1017')?.id, 'ofox/deepseek-v4.1-flash');
});
