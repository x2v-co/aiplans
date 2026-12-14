import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOfox, scrapeOfoxDynamic } from './ofox-dynamic';

const kimi = {
  id: 'moonshotai/kimi-k3',
  architecture: { output_modalities: ['text'] },
  pricing: { prompt: '0.000003', completion: '0.000015', input_cache_read: '0.0000003' },
};

test('Ofox converts per-token USD and does not substitute a cheaper Hosted alias', () => {
  const { prices, variants } = parseOfox({ data: [
    { ...kimi, id: 'ofox/kimi-k3', pricing: { ...kimi.pricing, prompt: '0.0000015' } },
    kimi, { ...kimi, id: 'moonshotai/kimi-k3.1-pro' },
  ] });
  assert.deepEqual(prices.map(p => p.modelSlug), ['kimi-k3', 'moonshotai-kimi-k3-1-pro']);
  const p = prices[0];
  assert.deepEqual([p.currency, p.inputPricePer1M, p.outputPricePer1M, p.cachedInputPricePer1M], ['USD', 3, 15, 0.3]);
  assert.equal(variants[0].variantName, kimi.id);
  assert.equal(variants[0].isHeadline, true);
});

test('Ofox warns on broken rates and media instead of publishing zero or retiring prices', () => {
  for (const row of [
    { ...kimi, pricing: null },
    { ...kimi, pricing: { ...kimi.pricing, completion: '0' } },
    { ...kimi, pricing: { ...kimi.pricing, prompt: '3 USD' } },
    { ...kimi, architecture: { output_modalities: ['image'] } },
  ]) {
    const result = parseOfox({ data: [row] });
    assert.equal(result.prices.length, 0);
    assert.equal(result.warnings.length, 1);
  }
  assert.throws(() => parseOfox({ data: [kimi, kimi] }), /Duplicate/);
  assert.throws(() => parseOfox({}), /Missing/);
});

test('Ofox fails a truncated catalog before any database write', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [kimi] }));
  const result = await scrapeOfoxDynamic();
  assert.equal(result.success, false);
  assert.deepEqual(result.prices, []);
  assert.match(String(result.errors), /Incomplete/);
});
