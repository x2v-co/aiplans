import assert from 'node:assert/strict';
import test from 'node:test';
import grow from '../fixtures/aigrow-pricing.json';
import { parseAigrow, parseSpicyGate, spicySlug } from './reseller-feeds';

test('AIGROW uses USD once and only prices reviewed, available token routes', () => {
  const result = parseAigrow(grow);
  assert.equal(result.prices.length, 23);
  const first = result.variants![0];
  assert.equal(first.inputPricePer1M, 2);
  assert.equal(first.cachedInputPricePer1M, 0.2);
  assert.equal(first.cacheCreatePricePer1M, 2.5);
  assert.ok(!result.prices.some(p => /image|helium|fable/.test(p.modelName)));
  const models = structuredClone(grow.models);
  models[0].available = false;
  assert.equal(parseAigrow({ ...grow, models }).prices.length, 22);
});

test('AIGROW rejects unit drift, duplicate, missing and invalid quotes', () => {
  assert.throws(() => parseAigrow({ ...grow, unit: 'per_token' }));
  assert.throws(() => parseAigrow({ ...grow, models: grow.models.slice(1) }));
  assert.throws(() => parseAigrow({ ...grow, models: [...grow.models, grow.models[0]] }));
  const models = structuredClone(grow.models);
  models[0].usd.input = 0;
  assert.throws(() => parseAigrow({ ...grow, models }));
});

const row = {
  id: 'deepseek-v4.1-flash', type: 'chat', moderated: false, description: 'Uncensored and cheap',
  pricing: { prompt: '0.00000024', completion: '0.00000096', input_per_1m: 0.24, output_per_1m: 0.96 },
};
const feed = { provider: 'SpicyGate', currency: 'USD', data: [row, { id: 'roleplay-chat' }] };

test('SpicyGate maps only the confirmed distinct variant and checks both units', () => {
  const result = parseSpicyGate(feed);
  assert.deepEqual(result.prices.map(p => p.modelSlug), [spicySlug]);
  assert.match(spicySlug, /^spicygate-.*-uncensored$/);
  assert.equal(result.prices[0].inputPricePer1M, 0.24);
  assert.throws(() => parseSpicyGate({ ...feed, data: [row, row] }));
  for (const change of [{ type: 'video' }, { description: 'Standard' }, { available: false },
    { pricing: { ...row.pricing, completion: '0.96' } }]) {
    assert.throws(() => parseSpicyGate({ ...feed, data: [{ ...row, ...change }] }));
  }
});
