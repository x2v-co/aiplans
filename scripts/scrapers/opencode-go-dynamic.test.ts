import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  OPENCODE_GO_MODELS_URL,
  OPENCODE_GO_SOURCE,
  parseOpenCodeGoPayload,
  scrapeOpenCodeGoDynamic,
} from './opencode-go-dynamic';

const fixture = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'opencode-go-models-2026-12-19.json'), 'utf8'),
);

test('parses OpenCode Go 2026-12-19 snapshot chat models and peak/off-peak variants', () => {
  const { prices, variants } = parseOpenCodeGoPayload(fixture);
  assert.equal(prices.length, 30);
  assert.ok(prices.every(price => price.currency === 'USD'));

  const bySlug = new Map(prices.map(price => [price.modelSlug, price]));
  assert.deepEqual(
    [
      bySlug.get('deepseek-v4.1-flash')?.inputPricePer1M,
      bySlug.get('deepseek-v4.1-flash')?.outputPricePer1M,
      bySlug.get('deepseek-v4.1-flash')?.cachedInputPricePer1M,
    ],
    [0.15, 0.6, 0.003],
  );
  assert.deepEqual(
    [
      bySlug.get('deepseek-v4-pro')?.inputPricePer1M,
      bySlug.get('deepseek-v4-pro')?.outputPricePer1M,
      bySlug.get('deepseek-v4-pro')?.cachedInputPricePer1M,
    ],
    [0.66, 1.98, 0.022],
  );
  assert.deepEqual(
    [
      bySlug.get('gemini-4-argon')?.inputPricePer1M,
      bySlug.get('gemini-4-argon')?.outputPricePer1M,
      bySlug.get('gemini-4-argon')?.cachedInputPricePer1M,
    ],
    [4, 20, 0.2],
  );

  // 3 DeepSeek models have 2x peak-hour multipliers -> 6 variants (off-peak + peak each)
  assert.equal(variants.length, 6);
  const flashVariants = variants.filter(v => v.modelSlug === 'deepseek-v4.1-flash');
  assert.deepEqual(
    flashVariants.map(v => [
      v.variantKey,
      v.isHeadline,
      v.inputPricePer1M,
      v.outputPricePer1M,
      v.cachedInputPricePer1M,
    ]),
    [
      ['off-peak', true, 0.15, 0.6, 0.003],
      ['peak', false, 0.3, 1.2, 0.006],
    ],
  );
});

test('fails closed on missing data array or malformed chat cost structure', () => {
  assert.throws(() => parseOpenCodeGoPayload({}), /missing data array/);
  assert.throws(
    () => parseOpenCodeGoPayload({ data: [{ id: 'broken', type: 'chat', cost: {} }] }),
    /missing cost\.text/,
  );
  assert.throws(
    () =>
      parseOpenCodeGoPayload({
        data: [{ id: 'only-embed', type: 'embedding', cost: { text: { input: { price: 0.01 } } } }],
      }),
    /No chat models found/,
  );
});

test('scrapeOpenCodeGoDynamic supports fetchImpl injection and fails loud on HTTP errors', async () => {
  const urls: string[] = [];
  const okResult = await scrapeOpenCodeGoDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(JSON.stringify(fixture), { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [OPENCODE_GO_MODELS_URL]);
  assert.equal(okResult.source, OPENCODE_GO_SOURCE);
  assert.equal(okResult.success, true);
  assert.equal(okResult.prices.length, 30);
  assert.equal(okResult.variants?.length, 6);

  const failResult = await scrapeOpenCodeGoDynamic({
    fetchImpl: (async () => new Response('err', { status: 500 })) as typeof fetch,
  });
  assert.equal(failResult.success, false);
  assert.ok(failResult.errors && failResult.errors.length > 0);
});
