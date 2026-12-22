import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  VERCEL_AI_GATEWAY_MODELS_URL,
  VERCEL_AI_GATEWAY_SOURCE,
  parseVercelAiGatewayPayload,
  scrapeVercelAiGatewayDynamic,
} from './vercel-ai-gateway-dynamic';

const fixture = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'vercel-models-2026-12-19.json'), 'utf8'),
);

test('parses Vercel AI Gateway 2026-12-19 snapshot with explicit slug mappings and per-1M USD prices', () => {
  const prices = parseVercelAiGatewayPayload(fixture);
  assert.equal(prices.length, 355);
  assert.ok(prices.every(price => price.currency === 'USD'));
  assert.ok(prices.every(price => price.notes === undefined));

  const bySlug = new Map(prices.map(price => [price.modelSlug, price]));

  assert.deepEqual(
    [
      bySlug.get('baseten-elephant-1')?.inputPricePer1M,
      bySlug.get('baseten-elephant-1')?.outputPricePer1M,
    ],
    [0.035, 0],
  );
  assert.deepEqual(
    [
      bySlug.get('deepseek-v4.1-flash')?.inputPricePer1M,
      bySlug.get('deepseek-v4.1-flash')?.outputPricePer1M,
      bySlug.get('deepseek-v4.1-flash')?.cachedInputPricePer1M,
    ],
    [0.3, 1.2, 0.007],
  );
  assert.deepEqual(
    [
      bySlug.get('gemini-4-carbon')?.inputPricePer1M,
      bySlug.get('gemini-4-carbon')?.outputPricePer1M,
      bySlug.get('gemini-4-carbon')?.cachedInputPricePer1M,
    ],
    [4, 20, 0.2],
  );
  assert.deepEqual(
    [
      bySlug.get('elorian-glimpse')?.inputPricePer1M,
      bySlug.get('elorian-glimpse')?.outputPricePer1M,
      bySlug.get('elorian-glimpse')?.cachedInputPricePer1M,
    ],
    [0.6, 3, 0.06],
  );
  // Free nemotron-3.5-lightning channel must not be overwritten by paid nvidia/nemotron-3.5-lightning.
  assert.deepEqual(
    [
      bySlug.get('nemotron-3.5-lightning')?.modelName,
      bySlug.get('nemotron-3.5-lightning')?.inputPricePer1M,
      bySlug.get('nemotron-3.5-lightning')?.outputPricePer1M,
    ],
    ['nvidia/nemotron-3.5-lightning-free', 0, 0],
  );
  // reflection/beam has varies_by_provider aggregate pricing; skip to preserve manually maintained upstream variants.
  assert.equal(bySlug.get('reflection-beam-1-0-501b-a23b'), undefined);
  assert.equal(bySlug.get('beam'), undefined);
  assert.equal(prices.some(price => price.modelName === 'reflection/beam'), false);
  assert.deepEqual(
    [
      bySlug.get('perplexity-pplx-decider-v1-3')?.inputPricePer1M,
      bySlug.get('perplexity-pplx-decider-v1-3')?.outputPricePer1M,
    ],
    [0.02, 0],
  );
});

test('fails closed on missing data array or malformed price strings', () => {
  assert.throws(() => parseVercelAiGatewayPayload({}), /missing data array/);
  assert.throws(() => parseVercelAiGatewayPayload({ data: [] }), /No language\/evaluation models/);
  assert.throws(
    () =>
      parseVercelAiGatewayPayload({
        data: [{ id: 'vendor/bad', type: 'language', pricing: { input: 'N/A', output: '0' } }],
      }),
    /invalid decimal price/,
  );
});

test('scrapeVercelAiGatewayDynamic uses injected fetchImpl and returns errors on HTTP failure', async () => {
  const urls: string[] = [];
  const okResult = await scrapeVercelAiGatewayDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(JSON.stringify(fixture), { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [VERCEL_AI_GATEWAY_MODELS_URL]);
  assert.equal(okResult.source, VERCEL_AI_GATEWAY_SOURCE);
  assert.equal(okResult.success, true);
  assert.equal(okResult.prices.length, 355);
  assert.equal(okResult.variants, undefined);

  const failResult = await scrapeVercelAiGatewayDynamic({
    fetchImpl: (async () => new Response('down', { status: 503, statusText: 'Unavailable' })) as typeof fetch,
  });
  assert.equal(failResult.success, false);
  assert.equal(failResult.prices.length, 0);
  assert.ok(failResult.errors && failResult.errors.length > 0);
});
