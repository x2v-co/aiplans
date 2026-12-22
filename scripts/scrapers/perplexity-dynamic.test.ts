import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PERPLEXITY_PRICING_URL,
  PERPLEXITY_SOURCE,
  parsePerplexityDecisionsMarkdown,
  scrapePerplexityDynamic,
} from './perplexity-dynamic';

const fixture = readFileSync(
  join(__dirname, 'fixtures', 'perplexity-pricing-2026-12-19.md'),
  'utf8',
);

test('parses Perplexity Decisions API Pricing table with input-only rates and output=0', () => {
  const prices = parsePerplexityDecisionsMarkdown(fixture);
  assert.deepEqual(
    prices.map(p => [p.modelSlug, p.inputPricePer1M, p.outputPricePer1M, p.currency]),
    [
      ['perplexity-pplx-decider-v1-3', 0.02, 0, 'USD'],
      ['perplexity-pplx-decider-flash-v1-3', 0.01, 0, 'USD'],
      ['perplexity-guardian-1-decider', 0.02, 0, 'USD'],
      ['perplexity-pplx-decider-v1-2', 0.02, 0, 'USD'],
      ['perplexity-pplx-decider-flash-v1-2', 0.01, 0, 'USD'],
    ],
  );
});

test('fails closed when Decisions API section, headers, or rates break', () => {
  assert.throws(
    () => parsePerplexityDecisionsMarkdown(fixture.replace('## Decisions API Pricing', '## Other')),
    /missing "## Decisions API Pricing"/,
  );
  assert.throws(
    () =>
      parsePerplexityDecisionsMarkdown(
        fixture.replace('Price (\\$/1M input tokens)', 'Price'),
      ),
    /headers changed/,
  );
  assert.throws(
    () => parsePerplexityDecisionsMarkdown(fixture.replace('| `pplx-decider-v1.3` | \\$0.02 |', '| `pplx-decider-v1.3` | TBD |')),
    /expected USD price/,
  );
});

test('scrapePerplexityDynamic uses fetchImpl and fails loud on HTTP errors', async () => {
  const urls: string[] = [];
  const ok = await scrapePerplexityDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(fixture, { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [PERPLEXITY_PRICING_URL]);
  assert.equal(ok.source, PERPLEXITY_SOURCE);
  assert.equal(ok.success, true);
  assert.equal(ok.prices.length, 5);

  const fail = await scrapePerplexityDynamic({
    fetchImpl: (async () => new Response('err', { status: 500 })) as typeof fetch,
  });
  assert.equal(fail.success, false);
  assert.ok(fail.errors && fail.errors.length > 0);
});
