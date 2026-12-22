import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MEITUAN_LONGCAT_MODEL_SLUG,
  MEITUAN_LONGCAT_PRICING_URL,
  MEITUAN_LONGCAT_SOURCE,
  parseMeituanLongCatHtml,
  scrapeMeituanLongCatDynamic,
} from './meituan-longcat-dynamic';

const fixture = readFileSync(
  join(__dirname, 'fixtures', 'longcat-2-5-pricing-2026-12-19.html'),
  'utf8',
);

test('parses only the CNY table for Meituan LongCat-2.5 and ignores the USD table', () => {
  const prices = parseMeituanLongCatHtml(fixture);
  assert.equal(prices.length, 1);
  assert.deepEqual(
    [
      prices[0].modelSlug,
      prices[0].inputPricePer1M,
      prices[0].outputPricePer1M,
      prices[0].cachedInputPricePer1M,
      prices[0].currency,
    ],
    [MEITUAN_LONGCAT_MODEL_SLUG, 2, 8, 0.04, 'CNY'],
  );
});

test('fails closed when CNY table is absent or rows/prices break', () => {
  assert.throws(
    () => parseMeituanLongCatHtml(fixture.replace(/¥/g, '$')),
    /No CNY pricing table found/,
  );
  assert.throws(
    () => parseMeituanLongCatHtml(fixture.replace('输入（命中缓存）', '缓存')),
    /unexpected billing item/,
  );
  assert.throws(
    () => parseMeituanLongCatHtml('<html><body>no table</body></html>'),
    /contains no <table>/,
  );
});

test('scrapeMeituanLongCatDynamic uses fetchImpl and fails loud on HTTP errors', async () => {
  const urls: string[] = [];
  const ok = await scrapeMeituanLongCatDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(fixture, { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [MEITUAN_LONGCAT_PRICING_URL]);
  assert.equal(ok.source, MEITUAN_LONGCAT_SOURCE);
  assert.equal(ok.success, true);
  assert.equal(ok.prices.length, 1);

  const fail = await scrapeMeituanLongCatDynamic({
    fetchImpl: (async () => new Response('err', { status: 503 })) as typeof fetch,
  });
  assert.equal(fail.success, false);
  assert.ok(fail.errors && fail.errors.length > 0);
});
