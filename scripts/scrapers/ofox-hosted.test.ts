import test from 'node:test';
import assert from 'node:assert/strict';
import { hostedCards, hostedDetail, scrapeOfoxHosted } from './ofox-hosted';
import { routeResult } from './lib/channel-route';
import { ofoxHosted } from '../../src/lib/channel-routes';

const id = 'ofox/kimi-k3';
const article = `<article><h3><a href="/models/${id}#providers-heading">Kimi K3</a></h3>
  <table><thead><tr><th>Compare API routes</th><th>Uncached input</th><th>Output</th></tr></thead>
  <tbody><tr><th>Moonshot direct</th><td>$3</td><td>$15</td></tr>
  <tr><th>Ofox Hosted</th><td>$1.50</td><td>$7.50</td></tr></tbody></table></article>`;
const listing = 'Launch offers · USD per million tokens ' + article;
const detail = `<section><h2 id="providers-heading">API routes</h2>
  Ofox Hosted <code>${id}</code> Input Tokens $1.5/M Output Tokens $7.5/M Cache Read $0.15/M
  <a href="/models/moonshotai/kimi-k3#providers-heading">View Ofox Standard</a></section>`;

test('Hosted uses the named row, verifies route identity and preserves independently published cache prices', () => {
  const card = hostedCards(listing).get(id)!;
  const quote = hostedDetail(detail, id, card);
  assert.deepEqual(quote, { id, standardId: 'moonshotai/kimi-k3', input: 1.5, output: 7.5, cache: 0.15 });
  const result = routeResult(ofoxHosted, [quote]);
  assert.equal(result.prices[0].modelSlug, 'kimi-k3');
  assert.equal(result.variants?.[0].sourceUrl, 'https://ofox.ai/models/ofox/kimi-k3');
  assert.equal(hostedDetail(detail.replace('Cache Read $0.15/M', ''), id, card).cache, null);
  assert.throws(() => routeResult(ofoxHosted, [{ ...quote, standardId: 'moonshotai/kimi-k3.1-pro' }]));
  assert.throws(() => routeResult(ofoxHosted, [quote, quote]));
  assert.throws(() => routeResult(ofoxHosted, [{ ...quote, cache: 10 }]));
});

test('rejects changed units, duplicate cards, mismatched prices and incomplete responses', async t => {
  assert.throws(() => hostedCards(listing.replace('million', 'thousand')));
  assert.throws(() => hostedCards(listing + article));
  assert.throws(() => hostedDetail(detail, id, { input: 3, output: 15 }));
  t.mock.method(globalThis, 'fetch', async (url: string) => url.endsWith('/v1/models')
    ? Response.json({ data: [{ id, architecture: { output_modalities: ['text'] } }] })
    : new Response(url.endsWith('/hosted') ? listing : detail));
  const result = await scrapeOfoxHosted();
  assert.equal(result.success, false);
  assert.deepEqual(result.prices, []);
});
