import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MINIMAX_GLOBAL_PRICING_URL,
  MINIMAX_GLOBAL_SOURCE,
  parseMinimaxGlobalMarkdown,
  scrapeMinimaxGlobalDynamic,
} from './minimax-global-dynamic';

const fixture = readFileSync(
  join(__dirname, 'fixtures', 'minimax-global-paygo-2026-12-19.md'),
  'utf8',
);

test('parses MiniMax Global Official Models table while skipping US Hosting, Third-Party, and Legacy tables', () => {
  const prices = parseMinimaxGlobalMarkdown(fixture);
  assert.deepEqual(
    prices.map(p => [p.modelSlug, p.inputPricePer1M, p.outputPricePer1M, p.cachedInputPricePer1M, p.currency]),
    [
      ['minimax-minimax-m4', 0.8, 3.1, 0.05, 'USD'],
      ['minimax-m4-highspeed', 1.6, 6.2, 0.1, 'USD'],
      ['minimax-m3.1-flash', 0.15, 0.6, 0.015, 'USD'],
    ],
  );
});

test('fails closed when section, headers, or prices break', () => {
  assert.throws(
    () => parseMinimaxGlobalMarkdown(fixture.replace('### Official Models', '### Models')),
    /missing "### Official Models"/,
  );
  assert.throws(
    () => parseMinimaxGlobalMarkdown(fixture.replace('**Prompt caching Read**', '**Cache**')),
    /headers changed/,
  );
  assert.throws(
    () => parseMinimaxGlobalMarkdown(fixture.replace('\\$0.80', 'TBD')),
    /expected USD price/,
  );
});

test('scrapeMinimaxGlobalDynamic uses fetchImpl and fails loud on HTTP error', async () => {
  const urls: string[] = [];
  const ok = await scrapeMinimaxGlobalDynamic({
    fetchImpl: (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(fixture, { status: 200 });
    }) as typeof fetch,
  });
  assert.deepEqual(urls, [MINIMAX_GLOBAL_PRICING_URL]);
  assert.equal(ok.source, MINIMAX_GLOBAL_SOURCE);
  assert.equal(ok.success, true);
  assert.equal(ok.prices.length, 3);

  const fail = await scrapeMinimaxGlobalDynamic({
    fetchImpl: (async () => new Response('err', { status: 500 })) as typeof fetch,
  });
  assert.equal(fail.success, false);
  assert.ok(fail.errors && fail.errors.length > 0);
});
