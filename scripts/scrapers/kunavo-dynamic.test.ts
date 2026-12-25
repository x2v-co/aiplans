import assert from 'node:assert/strict';
import test from 'node:test';
import { kunavoSlugs, parseKunavo, scrapeKunavoDynamic } from './kunavo-dynamic';

function catalog() {
  return {
    object: 'pricing',
    currency: 'USD',
    models: [...kunavoSlugs.keys()].map(id => ({
      id, vendor: id.startsWith('claude-') ? 'Anthropic' : 'OpenAI', category: 'text', endpoint: 'chat',
      pricing: { unit: 'per_1m_tokens', input: 0.7, output: 3.5, cache_read: 0.07, cache_write: 0.875,
        long_context: null, tiers: null, per_unit: null },
    })),
  };
}

const band = { above_input_tokens: 100000, input: 3, output: 8, cache_read: 0.4, cache_write: 4 };

test('only reviewed chat IDs map to unique existing slugs, without conversion', () => {
  const data = catalog();
  const parsed = parseKunavo({ ...data, models: [
    ...data.models, { id: 'image', pricing: { unit: 'per_image' } }, { id: 'video', pricing: { unit: 'per_second' } },
    { id: 'audio', pricing: { unit: 'per_call' } }, { ...data.models[0], id: 'future-model' },
  ] });
  assert.equal(parsed.prices.length, kunavoSlugs.size);
  assert.equal(new Set(parsed.prices.map(p => p.modelSlug)).size, kunavoSlugs.size);
  assert.equal(parsed.variants!.length, parsed.prices.length);
  const price = parsed.prices.find(p => p.modelSlug === 'openai-gpt-6-1-sol')!;
  assert.equal(price.modelName, 'gpt-6-1-sol');
  assert.equal(price.inputPricePer1M, 0.7);
  assert.equal(price.outputPricePer1M, 3.5);
  assert.equal(price.cachedInputPricePer1M, 0.07);
  assert.equal(price.currency, 'USD');
});

test('headline includes the boundary and the next band keeps its own cache rates', () => {
  const data = catalog();
  const row = data.models.find(m => m.id === 'claude-haiku-5-5')!;
  Object.assign(row.pricing, { long_context: band });
  const result = parseKunavo(data);
  const slug = 'claude-haiku-5.5';
  const [base, long] = result.variants!.filter(p => p.modelSlug === slug);
  assert.equal(result.prices.find(p => p.modelSlug === slug)?.inputPricePer1M, base.inputPricePer1M);
  assert.equal(base.isHeadline, true);
  assert.equal(base.cacheCreatePricePer1M, 0.875);
  assert.deepEqual(base.constraints, { prompt_tokens_lte: 100000 });
  assert.equal(long.isHeadline, false);
  assert.equal(long.inputPricePer1M, 3);
  assert.equal(long.outputPricePer1M, 8);
  assert.equal(long.cachedInputPricePer1M, 0.4);
  assert.equal(long.cacheCreatePricePer1M, 4);
  assert.deepEqual(long.constraints, { prompt_tokens_gt: 100000 });
});

test('unknown cache cost stays unknown and explicit zero survives', () => {
  const data = catalog();
  Object.assign(data.models[0].pricing, { cache_read: null, cache_write: null });
  data.models[1].pricing.cache_read = 0;
  const parsed = parseKunavo(data);
  assert.equal(parsed.prices[0].cachedInputPricePer1M, null);
  assert.equal(parsed.variants![0].cacheCreatePricePer1M, undefined);
  assert.equal(parsed.prices[1].cachedInputPricePer1M, 0);
});

test('rejects wrong envelopes, partial feeds and duplicate IDs', () => {
  const data = catalog();
  assert.throws(() => parseKunavo({ ...data, currency: 'CNY' }), /USD/);
  assert.throws(() => parseKunavo({ ...data, object: 'models' }), /catalog/);
  assert.throws(() => parseKunavo({ ...data, models: data.models.slice(1) }), /Missing/);
  assert.throws(() => parseKunavo({ ...data, models: data.models.concat(data.models[0]) }), /Duplicate/);
});

test('rejects unit, modality, vendor and rate changes for mapped IDs', () => {
  for (const edit of [
    { unit: 'per_token' }, { per_unit: 1 }, { tiers: [] }, { input: -1 }, { input: '1' }, { output: null },
    { output: Infinity }, { cache_read: 20 }, { cache_write: NaN }, { long_context: undefined },
    { long_context: { ...band, above_input_tokens: 0 } }, { long_context: { ...band, output: '8' } },
  ]) {
    const data = catalog();
    Object.assign(data.models[0].pricing, edit);
    assert.throws(() => parseKunavo(data));
  }
  for (const edit of [{ category: 'image' }, { vendor: 'Other' }, { endpoint: 'video' }]) {
    const data = catalog();
    Object.assign(data.models[0], edit);
    assert.throws(() => parseKunavo(data), /model/);
  }
});

test('fetch uses only the public JSON feed and returns no partial prices on failure', async t => {
  const responses = [Response.json(catalog()), new Response(null, { status: 503 }), Response.json({ ...catalog(), models: [] })];
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', (url: string) => {
    requests.push(url);
    return Promise.resolve(responses.shift());
  });
  assert.equal((await scrapeKunavoDynamic()).success, true);
  for (const reason of [/503/, /Missing/]) {
    const result = await scrapeKunavoDynamic();
    assert.equal(result.success, false);
    assert.deepEqual(result.prices, []);
    assert.match(result.errors![0], reason);
  }
  assert.deepEqual(requests, Array(3).fill('https://kunavo.com/pricing.json'));
});

test('Luna alone can be absent with a retirement warning and no synthetic quote', () => {
  const data = catalog();
  const models = data.models.filter(m => m.id !== 'gpt-6-luna');
  const result = parseKunavo({ ...data, models });
  assert.equal(result.success, true);
  assert.match(result.warnings?.[0] ?? '', /gpt-6-luna/);
  assert.equal(result.prices.length, kunavoSlugs.size - 1);
  assert.ok([...result.prices, ...result.variants!].every(p => p.modelSlug !== 'openai-gpt-6-luna'));
  assert.throws(() => parseKunavo({ ...data, models: models.slice(1) }), /Missing/);
  assert.equal(parseKunavo(data).warnings, undefined);
  data.models.find(m => m.id === 'gpt-6-luna')!.pricing.input = -1;
  assert.throws(() => parseKunavo(data), /Invalid/);
});
