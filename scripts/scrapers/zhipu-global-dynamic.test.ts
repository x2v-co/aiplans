import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ZHIPU_GLOBAL_PRICING_URL,
  ZHIPU_GLOBAL_SOURCE,
  parseZhipuGlobalMarkdown,
  scrapeZhipuGlobalDynamic,
} from './zhipu-global-dynamic';

const fixture = readFileSync(join(__dirname, 'fixtures', 'zai-pricing-2026-12-19.md'), 'utf8');

test('parses Zhipu Global Latest Models and Text Models tables including Free and dash cache cells', () => {
  const prices = parseZhipuGlobalMarkdown(fixture);
  // 4 Latest + 6 primary Text + 8 Other Pricing Text = 18
  assert.equal(prices.length, 18);
  assert.ok(prices.every(price => price.currency === 'USD'));

  const bySlug = new Map(prices.map(price => [price.modelSlug, price]));

  assert.deepEqual(
    [bySlug.get('z-ai-glm-5-4')?.inputPricePer1M, bySlug.get('z-ai-glm-5-4')?.outputPricePer1M, bySlug.get('z-ai-glm-5-4')?.cachedInputPricePer1M],
    [1.4, 4.4, 0.26],
  );
  assert.deepEqual(
    [bySlug.get('z-ai-glm-5-3-flashx')?.inputPricePer1M, bySlug.get('z-ai-glm-5-3-flashx')?.outputPricePer1M, bySlug.get('z-ai-glm-5-3-flashx')?.cachedInputPricePer1M],
    [0.37, 1.25, 0.075],
  );
  assert.deepEqual(
    [bySlug.get('glm-5.3-flash')?.inputPricePer1M, bySlug.get('glm-5.3-flash')?.outputPricePer1M, bySlug.get('glm-5.3-flash')?.cachedInputPricePer1M],
    [0.15, 0.5, 0.03],
  );
  assert.deepEqual(
    [bySlug.get('glm-5.2')?.inputPricePer1M, bySlug.get('glm-5.2')?.outputPricePer1M, bySlug.get('glm-5.2')?.cachedInputPricePer1M],
    [1.4, 4.4, 0.26],
  );
  // '-' cached input means no cached price published
  assert.deepEqual(
    [bySlug.get('glm-4-32b-0414-128k')?.inputPricePer1M, bySlug.get('glm-4-32b-0414-128k')?.outputPricePer1M, bySlug.get('glm-4-32b-0414-128k')?.cachedInputPricePer1M],
    [0.1, 0.1, undefined],
  );
  // 'Free' parses to 0
  assert.deepEqual(
    [bySlug.get('glm-4.7-flash')?.inputPricePer1M, bySlug.get('glm-4.7-flash')?.outputPricePer1M, bySlug.get('glm-4.7-flash')?.cachedInputPricePer1M],
    [0, 0, 0],
  );
  // Vision/Image/Audio tables must not leak in
  assert.equal(bySlug.has('glm-4.6v'), false);
  assert.equal(bySlug.has('glm-image'), false);
});

test('fails closed when required sections, headers, or prices break', () => {
  assert.throws(
    () => parseZhipuGlobalMarkdown(fixture.replace('### Latest Models', '### New Models')),
    /missing "Latest Models" table/,
  );
  assert.throws(
    () => parseZhipuGlobalMarkdown(fixture.replace('| Cached Input Storage |', '| Storage |')),
    /headers changed/,
  );
  assert.throws(
    () => parseZhipuGlobalMarkdown(fixture.replace('\\$1.4', '¥10')),
    /expected USD price/,
  );
});

test('scrapeZhipuGlobalDynamic uses fetchImpl and fails loud on HTTP errors', async () => {
  const urls: string[] = [];
  const ok = await scrapeZhipuGlobalDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(fixture, { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [ZHIPU_GLOBAL_PRICING_URL]);
  assert.equal(ok.source, ZHIPU_GLOBAL_SOURCE);
  assert.equal(ok.success, true);
  assert.equal(ok.prices.length, 18);

  const fail = await scrapeZhipuGlobalDynamic({
    fetchImpl: (async () => new Response('err', { status: 503 })) as typeof fetch,
  });
  assert.equal(fail.success, false);
  assert.ok(fail.errors && fail.errors.length > 0);
});
