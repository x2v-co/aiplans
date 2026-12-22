import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  XIAOMI_MIMO_CHINA_SOURCE,
  XIAOMI_MIMO_GLOBAL_SOURCE,
  XIAOMI_MIMO_PRICING_URL,
  parseXiaomiMiMoMarkdown,
  scrapeXiaomiMiMoChinaDynamic,
  scrapeXiaomiMiMoGlobalDynamic,
} from './xiaomi-mimo-dynamic';

const fixture = readFileSync(join(__dirname, 'fixtures', 'mimo-payg-zh-CN-2026-12-19.md'), 'utf8');

test('parses Xiaomi MiMo China CNY language model prices and realtime/batch variants', () => {
  const { prices, variants } = parseXiaomiMiMoMarkdown(fixture, 'china');
  assert.deepEqual(
    prices.map(p => [p.modelSlug, p.inputPricePer1M, p.outputPricePer1M, p.cachedInputPricePer1M, p.currency]),
    [
      ['xiaomi-mimo-v2-6-pro', 3, 6, 0.025, 'CNY'],
      ['xiaomi-mimo-v2-6-flash', 1, 2, 0.02, 'CNY'],
      ['xiaomi-mimo-v2-6-pro-ultraspeed', 30, 60, 0.25, 'CNY'],
    ],
  );
  assert.deepEqual(
    variants.map(v => [v.modelSlug, v.variantKey, v.isHeadline, v.inputPricePer1M, v.outputPricePer1M, v.cachedInputPricePer1M]),
    [
      ['xiaomi-mimo-v2-6-pro', 'realtime', true, 3, 6, 0.025],
      ['xiaomi-mimo-v2-6-pro', 'batch', false, 1.5, 3, 0.0125],
      ['xiaomi-mimo-v2-6-flash', 'realtime', true, 1, 2, 0.02],
      ['xiaomi-mimo-v2-6-flash', 'batch', false, 0.5, 1, 0.01],
      ['xiaomi-mimo-v2-6-pro-ultraspeed', 'realtime', true, 30, 60, 0.25],
    ],
  );
});

test('parses Xiaomi MiMo Global USD language model prices and realtime/batch variants', () => {
  const { prices, variants } = parseXiaomiMiMoMarkdown(fixture, 'global');
  assert.deepEqual(
    prices.map(p => [p.modelSlug, p.inputPricePer1M, p.outputPricePer1M, p.cachedInputPricePer1M, p.currency]),
    [
      ['xiaomi-mimo-v2-6-pro', 0.435, 0.87, 0.0036, 'USD'],
      ['xiaomi-mimo-v2-6-flash', 0.14, 0.28, 0.0028, 'USD'],
      ['xiaomi-mimo-v2-6-pro-ultraspeed', 4.35, 8.7, 0.036, 'USD'],
    ],
  );
  assert.deepEqual(
    variants.map(v => [v.modelSlug, v.variantKey, v.isHeadline, v.inputPricePer1M, v.outputPricePer1M, v.cachedInputPricePer1M]),
    [
      ['xiaomi-mimo-v2-6-pro', 'realtime', true, 0.435, 0.87, 0.0036],
      ['xiaomi-mimo-v2-6-pro', 'batch', false, 0.2175, 0.435, 0.0018],
      ['xiaomi-mimo-v2-6-flash', 'realtime', true, 0.14, 0.28, 0.0028],
      ['xiaomi-mimo-v2-6-flash', 'batch', false, 0.07, 0.14, 0.0014],
      ['xiaomi-mimo-v2-6-pro-ultraspeed', 'realtime', true, 4.35, 8.7, 0.036],
    ],
  );
});

test('fails closed when section headings, headers, or currency symbols change', () => {
  assert.throws(
    () => parseXiaomiMiMoMarkdown(fixture.replace('### 模型国内定价', '### Domestic'), 'china'),
    /missing section heading/,
  );
  assert.throws(
    () => parseXiaomiMiMoMarkdown(fixture.replace('输入（未命中缓存）', '输入'), 'china'),
    /table headers changed/,
  );
  assert.throws(
    () => parseXiaomiMiMoMarkdown(fixture.replace('¥3.00', '$3.00'), 'china'),
    /expected ¥<number>/,
  );
  assert.throws(
    () => parseXiaomiMiMoMarkdown(fixture.replace('$0.435', '¥0.435'), 'global'),
    /expected \$<number>/,
  );
});

test('china and global scrapers work with injected fetchImpl and fail loud on 404', async () => {
  const urls: string[] = [];
  const fetchImpl = (async (url: string | URL | Request) => {
    urls.push(String(url));
    return new Response(fixture, { status: 200 });
  }) as typeof fetch;

  const china = await scrapeXiaomiMiMoChinaDynamic({ fetchImpl });
  const global = await scrapeXiaomiMiMoGlobalDynamic({ fetchImpl });
  assert.deepEqual(urls, [XIAOMI_MIMO_PRICING_URL, XIAOMI_MIMO_PRICING_URL]);
  assert.equal(china.source, XIAOMI_MIMO_CHINA_SOURCE);
  assert.equal(global.source, XIAOMI_MIMO_GLOBAL_SOURCE);
  assert.equal(china.success, true);
  assert.equal(global.success, true);
  assert.equal(china.prices.length, 3);
  assert.equal(global.prices.length, 3);

  const failed = await scrapeXiaomiMiMoChinaDynamic({
    fetchImpl: (async () => new Response('Not Found', { status: 404 })) as typeof fetch,
  });
  assert.equal(failed.success, false);
  assert.equal(failed.prices.length, 0);
  assert.ok(failed.errors && failed.errors.length > 0);
});
