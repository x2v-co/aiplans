import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  OPENCODE_ZEN_MODELS_URL,
  OPENCODE_ZEN_SOURCE,
  parseOpenCodeZenPayload,
  scrapeOpenCodeZenDynamic,
} from './opencode-zen-dynamic';

const fixture = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'opencode-zen-models-2026-12-19.json'), 'utf8'),
);

test('parses OpenCode Zen 2026-12-19 snapshot, mapping deepseek-v4.1-flash-free to deepseek-v4.1-flash without paid collision', () => {
  const prices = parseOpenCodeZenPayload(fixture);
  // 87 chat models minus skipped paid deepseek-v4.1-flash = 86
  assert.equal(prices.length, 86);
  assert.ok(prices.every(price => price.currency === 'USD'));

  const bySlug = new Map(prices.map(price => [price.modelSlug, price]));

  const deepseekFree = bySlug.get('deepseek-v4.1-flash');
  assert.ok(deepseekFree);
  assert.equal(deepseekFree.modelName, 'deepseek-v4.1-flash-free');
  assert.equal(deepseekFree.inputPricePer1M, 0);
  assert.equal(deepseekFree.outputPricePer1M, 0);
  assert.equal(deepseekFree.cachedInputPricePer1M, 0);
  // Must not duplicate under -free slug.
  assert.equal(bySlug.has('deepseek-v4.1-flash-free'), false);

  // Other -free models retain their own IDs.
  const mimoFree = bySlug.get('mimo-v2.6-flash-free');
  assert.ok(mimoFree);
  assert.equal(mimoFree.inputPricePer1M, 0);
  assert.equal(mimoFree.outputPricePer1M, 0);

  // Paid non-colliding models are parsed accurately.
  const deepseekPro = bySlug.get('deepseek-v4-pro');
  assert.ok(deepseekPro);
  assert.deepEqual(
    [deepseekPro.inputPricePer1M, deepseekPro.outputPricePer1M, deepseekPro.cachedInputPricePer1M],
    [1.74, 3.48, 0.145],
  );
});

test('fails closed on broken payload or invalid price values', () => {
  assert.throws(() => parseOpenCodeZenPayload({}), /missing data array/);
  assert.throws(() => parseOpenCodeZenPayload({ data: [] }), /No chat models with text pricing/);
  assert.throws(
    () =>
      parseOpenCodeZenPayload({
        data: [
          {
            id: 'bad-model',
            type: 'chat',
            cost: { text: { input: { price: 'bad' }, output: { price: 1 } } },
          },
        ],
      }),
    /expected finite number/,
  );
});

test('scrapeOpenCodeZenDynamic supports fetchImpl injection and fails loud on errors', async () => {
  const urls: string[] = [];
  const okResult = await scrapeOpenCodeZenDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(JSON.stringify(fixture), { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [OPENCODE_ZEN_MODELS_URL]);
  assert.equal(okResult.source, OPENCODE_ZEN_SOURCE);
  assert.equal(okResult.success, true);
  assert.equal(okResult.prices.length, 86);

  const failResult = await scrapeOpenCodeZenDynamic({
    fetchImpl: (async () => new Response('err', { status: 502 })) as typeof fetch,
  });
  assert.equal(failResult.success, false);
  assert.ok(failResult.errors && failResult.errors.length > 0);
});
