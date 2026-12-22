import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CLOUDFLARE_WORKERS_AI_PRICING_URL,
  CLOUDFLARE_WORKERS_AI_SOURCE,
  parseCloudflareWorkersAiMarkdown,
  scrapeCloudflareWorkersAiDynamic,
} from './cloudflare-workers-ai-dynamic';

const fixture = readFileSync(
  join(__dirname, 'fixtures', 'cloudflare-workers-ai-pricing-2026-12-19.md'),
  'utf8',
);

test('parses Cloudflare Workers AI Embeddings and Other token-priced models faithfully', () => {
  const prices = parseCloudflareWorkersAiMarkdown(fixture);
  // 7 Embeddings + 11 Other token models (resnet-50 per M images skipped) = 18
  assert.equal(prices.length, 18);
  assert.ok(prices.every(price => price.currency === 'USD'));

  const bySlug = new Map(prices.map(price => [price.modelSlug, price]));

  assert.deepEqual(
    [bySlug.get('cloudflare-clef')?.inputPricePer1M, bySlug.get('cloudflare-clef')?.outputPricePer1M],
    [0.24, 0],
  );
  assert.deepEqual(
    [bySlug.get('cloudflare-clef-flash')?.inputPricePer1M, bySlug.get('cloudflare-clef-flash')?.outputPricePer1M],
    [0.038, 0],
  );
  assert.deepEqual(
    [bySlug.get('cloudflare-clef-omni')?.inputPricePer1M, bySlug.get('cloudflare-clef-omni')?.outputPricePer1M],
    [0.15, 0],
  );
  // Live Workers AI page publishes clairic at $0.240 and clairic-flash at $0.100
  assert.deepEqual(
    [bySlug.get('cloudflare-clairic')?.inputPricePer1M, bySlug.get('cloudflare-clairic')?.outputPricePer1M],
    [0.24, 0],
  );
  assert.deepEqual(
    [bySlug.get('cloudflare-clairic-flash')?.inputPricePer1M, bySlug.get('cloudflare-clairic-flash')?.outputPricePer1M],
    [0.1, 0],
  );
  assert.deepEqual(
    [bySlug.get('cloudflare-embeddinggemma-2')?.inputPricePer1M, bySlug.get('cloudflare-embeddinggemma-2')?.outputPricePer1M],
    [0.0017, 0],
  );
  // Non-token image row is skipped
  assert.equal(bySlug.has('cloudflare-resnet-50'), false);
});

test('fails closed when required sections, headers, or token price syntax break', () => {
  assert.throws(
    () =>
      parseCloudflareWorkersAiMarkdown(
        fixture.replace('## Embeddings model pricing', '## Vector pricing'),
      ),
    /missing "## Embeddings model pricing"/,
  );
  assert.throws(
    () =>
      parseCloudflareWorkersAiMarkdown(
        fixture.replace('## Other model pricing', '## Misc'),
      ),
    /missing "## Other model pricing"/,
  );
  assert.throws(
    () =>
      parseCloudflareWorkersAiMarkdown(
        fixture.replace('$0.240 per M input tokens', 'TBD'),
      ),
    /unrecognized price cell/,
  );
});

test('scrapeCloudflareWorkersAiDynamic uses fetchImpl and fails loud on HTTP errors', async () => {
  const urls: string[] = [];
  const ok = await scrapeCloudflareWorkersAiDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(fixture, { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [CLOUDFLARE_WORKERS_AI_PRICING_URL]);
  assert.equal(ok.source, CLOUDFLARE_WORKERS_AI_SOURCE);
  assert.equal(ok.success, true);
  assert.equal(ok.prices.length, 18);

  const fail = await scrapeCloudflareWorkersAiDynamic({
    fetchImpl: (async () => new Response('err', { status: 500 })) as typeof fetch,
  });
  assert.equal(fail.success, false);
  assert.ok(fail.errors && fail.errors.length > 0);
});
