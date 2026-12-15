import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOpenAIPricingTables, type OpenAIPricingTable } from './openai-dynamic';
import snapshot from './fixtures/openai-pricing-2026-12-15.json';

const header = ['Model', 'Input', 'Cached input', 'Output'];

test('OpenAI pricing parser emits prices but never invents a context window', () => {
  const prices = parseOpenAIPricingTables([
    { tier: 'standard', rows: [header, ['gpt-6-sol', '$5.00', '$0.50', '$40.00'], ['gpt-5', '$1.25', '$0.125', '$10.00'], ['gpt-5', '$9', '$9', '$9']] },
    { tier: 'standard', rows: [['Model', 'Training', 'Input'], ['gpt-4.1', '$25', '$3']] },
  ]);
  assert.deepEqual(prices.map(price => [price.modelName, price.inputPricePer1M, price.cachedInputPricePer1M, price.outputPricePer1M]), [
    ['gpt-6-sol', 5, 0.5, 40], ['gpt-5', 1.25, 0.125, 10]]);
  for (const price of prices) assert.equal(price.contextWindow, undefined, price.modelName);
});

const summary = (tables: OpenAIPricingTable[]) => parseOpenAIPricingTables(tables).map(price =>
  [price.modelName, price.inputPricePer1M, price.outputPricePer1M, price.cachedInputPricePer1M]);

test('Standard collapsed All models props win regardless of tier order or rendered context', () => {
  const standard = snapshot[0];
  const faster = snapshot.filter(table => ['fast', 'ultrafast', 'batch'].includes(table.tier!));
  const tables = [...faster, { ...standard, rows: [header, ['gpt-6.2-astra', '$16', '$0.8', '$60']] }];
  const prices = summary(tables);
  assert.deepEqual(prices.find(row => row[0] === 'gpt-6.2-astra'), ['gpt-6.2-astra', 8, 40, 0.4]);
  assert.deepEqual(prices.find(row => row[0] === 'gpt-5.4-mini'), ['gpt-5.4-mini', 0.75, 4.5, 0.075]);
  assert.deepEqual(prices.find(row => row[0] === 'gpt-5.4-nano'), ['gpt-5.4-nano', 0.2, 1.25, 0.02]);
  assert.deepEqual(prices.find(row => row[0] === 'gpt-5.2-pro'), ['gpt-5.2-pro', 21, 168, null]);
  assert.deepEqual(summary(faster), []);
  assert.deepEqual(summary([{ tier: 'flex', rows: [header, ['gpt-only-fast', '$1', '$0.1', '$5']] }]), []);
});

test('missing, malformed, wrong-tier or invalid Standard props fail instead of using partial DOM', () => {
  const standard = snapshot[0];
  for (const raw of [null, '', '{}', '{bad json', snapshot[1].latestProps]) {
    assert.throws(() => parseOpenAIPricingTables([{ ...standard, latestProps: raw }]));
  }
  for (const row of [[], [[0, 'gpt-bad'], [0, '8'], [0, 0.4], [0, 40]], [[0, 'gpt-bad'], [0, -8], [0, 0.4], [0, 40]]]) {
    const props = { tier: [0, 'standard'], rows: [1, [[1, row]]] };
    assert.throws(() => parseOpenAIPricingTables([{ ...standard, latestProps: JSON.stringify(props) }]));
  }
});

// Extracted from all 16 main tables in the official 2026-12-15 oai.html snapshot.
// The old parser emitted these 14 rows; only Astra's rates should change among them.
const before = [
  ['gpt-6.3-astra', 8, 40, 0.4], ['gpt-6.2-sol', 2, 10, 0.1],
  ['gpt-6.1-terra', 1, 5, 0.05], ['gpt-6-luna', 0.1, 0.5, 0.01],
  ['gpt-6.2-astra', 24, 120, 1.2],
  ['gpt-image-2.6-sunburst', 8, 30, 2], ['gpt-image-2.6-flare', 8, 30, 2],
  ['gpt-realtime-2.1', 32, 64, 0.4], ['gpt-realtime-2.1-mini', 10, 20, 0.3],
  ['gpt-6-cyber', 20, 100, 2], ['gpt-6-rosalind', 10, 50, 1],
  ['gpt-6.2-astra-law', 8, 40, 0.4], ['gpt-6.3-astra-healthcare', 8, 40, 0.4],
  ['chat-latest', 5, 30, 0.5],
];

test('full snapshot preserves all 13 other existing prices and recovers exactly 19 collapsed rows', () => {
  const after = summary(snapshot);
  for (const row of before) {
    assert.deepEqual(after.find(price => price[0] === row[0]),
      row[0] === 'gpt-6.2-astra' ? ['gpt-6.2-astra', 8, 40, 0.4] : row);
  }
  assert.deepEqual(after.filter(row => !before.some(old => old[0] === row[0])), [
    ['gpt-6-astra', 10, 50, 1], ['gpt-6.1-sol', 2, 10, 0.1], ['gpt-6-sol', 2, 10, 0.2],
    ['gpt-5.6-sol', 5, 30, 0.5], ['gpt-5.6-terra', 2, 12, 0.2], ['gpt-5.6-luna', 0.2, 1.2, 0.02],
    ['gpt-5.5 (<272k context length)', 5, 30, 0.5], ['gpt-5.5-pro (<272k context length)', 30, 180, null],
    ['gpt-5.4 (<272k context length)', 2.5, 15, 0.25], ['gpt-5.4-mini', 0.75, 4.5, 0.075],
    ['gpt-5.4-nano', 0.2, 1.25, 0.02], ['gpt-5.4-pro (<272k context length)', 30, 180, null],
    ['gpt-5.2', 1.75, 14, 0.175], ['gpt-5.2-pro', 21, 168, null], ['gpt-5.1', 1.25, 10, 0.125],
    ['gpt-4.1', 2, 8, 0.5], ['gpt-4.1-mini', 0.4, 1.6, 0.1], ['gpt-4o', 2.5, 10, 1.25], ['gpt-4o-mini', 0.15, 0.6, 0.075],
  ]);
  assert.equal(after.length, 33);
});
