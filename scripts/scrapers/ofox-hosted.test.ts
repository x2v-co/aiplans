import test from 'node:test';
import assert from 'node:assert/strict';
import { hostedCards, hostedDetail, scrapeOfoxHosted } from './ofox-hosted';
import { routeResult } from './lib/channel-route';
import { parseOfox } from './ofox-dynamic';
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

test('Hosted cards do not require a campaign heading', () => {
  const plain = listing.replace('Launch offers · ', '');
  assert.deepEqual(hostedCards(plain).get(id), { input: 1.5, output: 7.5 });
  assert.throws(() => hostedCards(plain.replace('USD', 'EUR')), /unit changed/);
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

test('only explicit deprecation permits a missing card, and an empty catalog cannot retire every price', async t => {
  const data = Object.values(ofoxHosted.models).map(model => ({
    id: model.id, is_deprecated: model.id !== id, architecture: { output_modalities: ['text'] },
  }));
  t.mock.method(globalThis, 'fetch', async (url: string) => url.endsWith('/v1/models')
    ? Response.json({ data }) : new Response(url.endsWith('/hosted') ? listing : detail));
  const active = await scrapeOfoxHosted();
  assert.equal(active.success, true);
  assert.deepEqual(active.prices.map(p => p.modelSlug), ['kimi-k3']);
  const kimi = data.find(row => row.id === id)!;
  kimi.architecture.output_modalities.push('image');
  assert.equal((await scrapeOfoxHosted()).success, false);
  kimi.is_deprecated = true;
  assert.equal((await scrapeOfoxHosted()).success, false);
});

test('a second pricing tier cannot silently supply the cache price for another route', () => {
  const mixed = detail.replace('Cache Read $0.15/M', 'Input Tokens $3/M Output Tokens $15/M Cache Read $0.3/M');
  assert.throws(() => hostedDetail(mixed, id, { input: 1.5, output: 7.5 }), /does not match/);
});

test('accepts a short badge like Time-based between API routes and Ofox Hosted, and rejects wrong ids', () => {
  const dsId = 'ofox/deepseek-v4.1-flash';
  const timeBasedDetail = `<section><h2 id="providers-heading">API routes</h2>
    <span>Time-based</span> Ofox Hosted <code>${dsId}</code> 60% below DeepSeek direct · peak rate
    Input Tokens $0.12/M Output Tokens $0.48/M Cache Read $0.0024/M
    <a href="/models/deepseek/deepseek-v4.1-flash#providers-heading">View Ofox Standard</a></section>`;
  assert.deepEqual(
    hostedDetail(timeBasedDetail, dsId, { input: 0.12, output: 0.48 }),
    { id: dsId, standardId: 'deepseek/deepseek-v4.1-flash', input: 0.12, output: 0.48, cache: 0.0024 },
  );
  assert.throws(() => hostedDetail(timeBasedDetail, 'ofox/deepseek-v4.1-pro', { input: 0.12, output: 0.48 }), /does not match/);
  assert.throws(() => hostedDetail(timeBasedDetail, 'ofox/deepseek-v4.1', { input: 0.12, output: 0.48 }), /does not match/);
  const longNoise = timeBasedDetail.replace('Time-based', 'Too many unexpected badge words here');
  assert.throws(() => hostedDetail(longNoise, dsId, { input: 0.12, output: 0.48 }), /does not match/);
});

test('every Hosted route points to the same canonical model as its independent Standard listing', () => {
  for (const [slug, model] of Object.entries(ofoxHosted.models)) {
    const data = [model.standardId, model.id].map(id => ({
      id, architecture: { output_modalities: ['text'] },
      pricing: { prompt: '0.000003', completion: '0.000015' },
    }));
    const standard = parseOfox({ data });
    assert.deepEqual(standard.prices.map(p => p.modelSlug), [slug]);
    assert.equal(standard.variants[0].variantName, model.standardId);
  }
});
