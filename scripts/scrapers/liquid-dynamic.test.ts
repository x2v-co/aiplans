import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LIQUID_PRICING_URL,
  LIQUID_SOURCE,
  parseLiquidPricingHtml,
  scrapeLiquidDynamic,
} from './liquid-dynamic';

const fixture = readFileSync(
  join(__dirname, 'fixtures', 'liquid-pricing-2026-12-19.html'),
  'utf8',
);

test('parses Liquid Hosted API pricing list, mapping all 5 existing slugs and skipping Audio multimodal models', () => {
  const prices = parseLiquidPricingHtml(fixture);
  // 8 models total minus LFM3-Audio-2B and LFM3-Omni-2B = 6
  assert.equal(prices.length, 6);
  assert.ok(prices.every(price => price.currency === 'USD'));

  assert.deepEqual(
    prices.map(p => [
      p.modelSlug,
      p.inputPricePer1M,
      p.outputPricePer1M,
      p.cachedInputPricePer1M,
    ]),
    [
      ['liquid-d1-2', 0.02, 0, undefined],
      ['liquid-d1-3', 0.02, 0, undefined],
      ['liquid-d1-3-ultra', 0.042, 0, undefined],
      ['liquid-lfm-2-5-24b-a2b', 0.05, 0.7, 0.025],
      ['liquid-lfm-3-1-7b', 0.08, 0.2, 0.02],
      ['liquid-lfm3-vl-2b', 0.1, 0.5, 0.02],
    ],
  );
});

test('fails closed when Hosted API section or sr-only price markup changes', () => {
  assert.throws(
    () => parseLiquidPricingHtml('<html><body><section><h3>d1.3</h3></section></body></html>'),
    /missing Hosted API pricing section/,
  );
  assert.throws(
    () => parseLiquidPricingHtml(fixture.replace('$0.05', 'TBD')),
    /failed to parse Input\/Output/,
  );
});

test('scrapeLiquidDynamic uses fetchImpl and fails loud on HTTP errors', async () => {
  const urls: string[] = [];
  const ok = await scrapeLiquidDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(fixture, { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [LIQUID_PRICING_URL]);
  assert.equal(ok.source, LIQUID_SOURCE);
  assert.equal(ok.success, true);
  assert.equal(ok.prices.length, 6);

  const fail = await scrapeLiquidDynamic({
    fetchImpl: (async () => new Response('err', { status: 500 })) as typeof fetch,
  });
  assert.equal(fail.success, false);
  assert.ok(fail.errors && fail.errors.length > 0);
});
