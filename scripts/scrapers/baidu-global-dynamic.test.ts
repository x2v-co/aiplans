import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BAIDU_GLOBAL_PRICING_URL,
  BAIDU_GLOBAL_SOURCE,
  parseBaiduGlobalHtml,
  scrapeBaiduGlobalDynamic,
} from './baidu-global-dynamic';

const fixture = readFileSync(
  join(__dirname, 'fixtures', 'baidu-global-pricing-2026-12-19.html'),
  'utf8',
);

test('parses Baidu Global 3 tables, deduplicates repeated models, skips tiered ERNIE 5.1, and maps ERNIE-5.5-Flash-Preview', () => {
  const prices = parseBaiduGlobalHtml(fixture);
  // 13 unique flat-rate models across the 3 tables (ERNIE 5.1 tiered rows skipped)
  assert.equal(prices.length, 13);
  assert.ok(prices.every(price => price.currency === 'USD'));

  const bySlug = new Map(prices.map(price => [price.modelSlug, price]));

  assert.deepEqual(
    [
      bySlug.get('baidu-ernie-5-5-flash-preview')?.inputPricePer1M,
      bySlug.get('baidu-ernie-5-5-flash-preview')?.outputPricePer1M,
      bySlug.get('baidu-ernie-5-5-flash-preview')?.cachedInputPricePer1M,
    ],
    [0.28, 1.13, 0.028],
  );
  assert.deepEqual(
    [
      bySlug.get('baidu-ernie-light-dt-1-0-intl')?.inputPricePer1M,
      bySlug.get('baidu-ernie-light-dt-1-0-intl')?.outputPricePer1M,
      bySlug.get('baidu-ernie-light-dt-1-0-intl')?.cachedInputPricePer1M,
    ],
    [1.13, 3.94, 0.113],
  );
  assert.deepEqual(
    [
      bySlug.get('deepseek-v4.1-flash-1017')?.inputPricePer1M,
      bySlug.get('deepseek-v4.1-flash-1017')?.outputPricePer1M,
      bySlug.get('deepseek-v4.1-flash-1017')?.cachedInputPricePer1M,
    ],
    [0.28, 1.13, 0.006],
  );
  assert.deepEqual(
    [
      bySlug.get('glm-5.4')?.inputPricePer1M,
      bySlug.get('glm-5.4')?.outputPricePer1M,
      bySlug.get('glm-5.4')?.cachedInputPricePer1M,
    ],
    [1.4, 4.4, 0.26],
  );
  // Tiered ERNIE 5.1 must be skipped
  assert.equal(bySlug.has('ernie-5.1'), false);
});

test('fails closed on unit change, header drift, or conflicting duplicate table rates', () => {
  assert.throws(
    () => parseBaiduGlobalHtml(fixture.replace('$/M tokens', 'CNY/M tokens')),
    /unexpected unit/,
  );
  assert.throws(
    () => parseBaiduGlobalHtml(fixture.replace('Online Inference', 'Price')),
    /headers changed/,
  );
  // Corrupt the second occurrence of ERNIE-5.5-Flash-Preview Input price to trigger dedup conflict
  const firstIdx = fixture.indexOf('ERNIE-5.5-Flash-Preview');
  const secondIdx = fixture.indexOf('ERNIE-5.5-Flash-Preview', firstIdx + 1);
  assert.ok(secondIdx > firstIdx);
  const priceIdx = fixture.indexOf('0.28', secondIdx);
  assert.ok(priceIdx > secondIdx);
  const conflicting = fixture.slice(0, priceIdx) + '0.99' + fixture.slice(priceIdx + 4);
  assert.throws(() => parseBaiduGlobalHtml(conflicting), /inconsistent duplicate prices/);
});

test('scrapeBaiduGlobalDynamic uses fetchImpl and fails loud on HTTP errors', async () => {
  const urls: string[] = [];
  const ok = await scrapeBaiduGlobalDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(fixture, { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [BAIDU_GLOBAL_PRICING_URL]);
  assert.equal(ok.source, BAIDU_GLOBAL_SOURCE);
  assert.equal(ok.success, true);
  assert.equal(ok.prices.length, 13);

  const fail = await scrapeBaiduGlobalDynamic({
    fetchImpl: (async () => new Response('err', { status: 500 })) as typeof fetch,
  });
  assert.equal(fail.success, false);
  assert.ok(fail.errors && fail.errors.length > 0);
});
