import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOpenAIPricingTables, type OpenAIPricingTable } from './openai-dynamic';
import { parseOpenAIPricingTables as legacyParser } from './fixtures/openai-pricing-parser-origin-main';
import snapshot from './fixtures/openai-pricing-2026-12-15.json';

const header = ['Model', 'Input', 'Cached input', 'Output'];
const astraName = 'gpt-6.2-astra';
const isOther = (price: { modelName: string }) => price.modelName !== astraName;
const legacy = (tables: OpenAIPricingTable[]) => legacyParser(tables.map(table => table.rows));

function parse(tables: OpenAIPricingTable[]) {
  const warnings: string[] = [];
  const prices = parseOpenAIPricingTables(tables, warning => warnings.push(warning));
  // Compare complete objects in order, including models that only occur in faster tiers.
  assert.deepEqual(prices.filter(isOther), legacy(tables).filter(isOther));
  return { prices, warnings };
}

function assertStandardAstra(tables: OpenAIPricingTable[]) {
  const { prices, warnings } = parse(tables);
  assert.deepEqual(warnings, []);
  assert.deepEqual(prices.find(price => price.modelName === astraName), {
    modelName: astraName, inputPricePer1M: 8, outputPricePer1M: 40,
    cachedInputPricePer1M: 0.4, isAvailable: true, currency: 'USD',
  });
  return prices;
}

function encodeAstro(value: unknown): unknown {
  if (Array.isArray(value)) return [1, value.map(encodeAstro)];
  if (value && typeof value === 'object') {
    return [0, Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, encodeAstro(entry)]))];
  }
  return [0, value];
}

const propsWithRows = (rows: unknown[][], tier = 'standard') => JSON.stringify({
  tier: encodeAstro(tier), rows: encodeAstro(rows),
});

test('legacy array input still emits the same prices without inventing a context window', () => {
  const tables = [
    [header, ['gpt-6-sol', '$5.00', '$0.50', '$40.00'], ['gpt-5', '$1.25', '$0.125', '$10.00'], ['gpt-5', '$9', '$9', '$9']],
    [['Model', 'Training', 'Input'], ['gpt-4.1', '$25', '$3']],
  ];
  const warnings: string[] = [];
  const prices = parseOpenAIPricingTables(tables, warning => warnings.push(warning));
  assert.deepEqual(prices, legacyParser(tables));
  assert.equal(warnings.length, 1);
  for (const price of prices) assert.equal(price.contextWindow, undefined, price.modelName);
});

// Old output from all 16 rendered tables in the official 2026-12-15 snapshot.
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

test('full snapshot emits exactly the original 14 models in order, changing only Astra to 8/40/0.4', () => {
  const old = legacy(snapshot);
  assert.deepEqual(old.map(price => [price.modelName, price.inputPricePer1M,
    price.outputPricePer1M, price.cachedInputPricePer1M]), before);
  const prices = assertStandardAstra(snapshot);
  assert.equal(prices.length, 14);
  assert.deepEqual(prices.map(price => price.modelName), old.map(price => price.modelName));
  assert.deepEqual(prices, old.map(price => price.modelName === astraName ? {
    ...price, inputPricePer1M: 8, outputPricePer1M: 40, cachedInputPricePer1M: 0.4,
  } : price));
});

test('Standard collapsed Astra wins over rendered context and any Fast/Ultrafast/Batch order', () => {
  const standard = { ...snapshot[0], rows: [header, [astraName, '$16', '$0.8', '$60']] };
  const faster = snapshot.filter(table => ['fast', 'ultrafast', 'batch'].includes(table.tier!));
  for (const tables of [[...faster, standard], [standard, ...faster], [...faster].reverse().concat(standard)]) {
    const prices = assertStandardAstra(tables);
    assert.deepEqual(prices.map(price => price.modelName), legacy(tables).map(price => price.modelName));
    assert.equal(prices.some(price => price.modelName === 'gpt-5.4-mini'), false);
  }
});

test('other tier-only models, first-seen prices, null cache, column order and invalid rows retain legacy behavior', () => {
  const tables: OpenAIPricingTable[] = [
    { tier: 'fast', rows: [header, ['gpt-only-fast', '$9', '-', '$20'], ['gpt-6.3-astra', '$16', '$0.8', '$80']] },
    { tier: 'ultrafast', rows: [header, ['o3-only-ultrafast', '$4', '$1', '$20']] },
    { tier: 'batch', rows: [header, ['gpt-only-batch', '$1', '$0.1', '$3']] },
    { tier: 'flex', rows: [header, ['gpt-only-flex', '$2', '$0.2', '$4']] },
    { tier: null, rows: [['Output / cost', 'Model', 'Cached input', 'Input'], ['$30', 'CHAT-LATEST', '-', '$5']] },
    { tier: null, rows: [header, ['gpt-bad-input', '-', '$1', '$8'], ['gpt-bad-output', '$8', '$1', '$2'],
      ['not-a-model', '$1', '$1', '$2'], ['gpt-only-fast', '$1', '$1', '$2']] },
    { tier: null, rows: [['Model', 'Training', 'Input', 'Cached input', 'Output'], ['gpt-trained', '$9', '$1', '$1', '$2']] },
    { tier: null, rows: [['Model', 'Input', 'Output'], ['gpt-no-cache-column', '$1', '$2']] },
    ...snapshot,
  ];
  assertStandardAstra(tables);
});

test('Astra alone is added from collapsed Standard data if absent from all rendered tables', () => {
  const tables = snapshot.map(table => ({
    ...table, rows: table.rows.filter(row => !row.some(cell => cell.toLowerCase() === astraName)),
  }));
  const prices = assertStandardAstra(tables);
  assert.deepEqual(prices.slice(0, -1), legacy(tables));
  assert.equal(prices.at(-1)?.modelName, astraName);
});

test('Astra supports four/five cells and label objects, taking output after cache-write price', () => {
  for (const row of [[astraName, 8, 0.4, 40], [astraName, 8, 0.4, 10, 40],
    [{ label: astraName, deprecated: true }, 8, 0.4, 10, 40]]) {
    assertStandardAstra([{ ...snapshot[0], latestProps: propsWithRows([row]) }]);
  }
});

test('missing, malformed, wrong-tier, ambiguous or invalid Standard data warns and preserves all legacy output', () => {
  const invalidProps = [
    undefined, null, '', '{}', 'null', '{bad json', snapshot[1].latestProps,
    propsWithRows([]), propsWithRows([['gpt-other', 8, 0.4, 40]]),
    propsWithRows([[astraName]]), propsWithRows([[astraName, '8', 0.4, 40]]),
    propsWithRows([[astraName, -8, 0.4, 40]]), propsWithRows([[astraName, 8, '-', 40]]),
    propsWithRows([[astraName, 8, 0.4, 4]]), propsWithRows([[astraName, 8, 0.4, null]]),
    propsWithRows([[astraName, 8, 0.4, 40], [astraName, 8, 0.4, 40]]),
  ];
  const cases: OpenAIPricingTable[][] = invalidProps.map(raw => snapshot.map((table, index) =>
    index === 0 ? { ...table, latestProps: raw } : table));
  cases.push(snapshot.slice(1), [snapshot[0], ...snapshot],
    [{ ...snapshot[0], tier: 'fast' }, ...snapshot.slice(1)]);
  for (const tables of cases) {
    const { prices, warnings } = parse(tables);
    assert.deepEqual(prices, legacy(tables));
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /Keeping legacy gpt-6\.2-astra pricing:/);
  }
});

test('Fast, Ultrafast and Batch props never serve as a Standard Astra override', () => {
  for (const tier of ['fast', 'ultrafast', 'batch', 'flex']) {
    const tables = [{
      tier, rows: [header, [astraName, '$24', '$1.2', '$120']],
      latestProps: propsWithRows([[astraName, 8, 0.4, 40]], tier),
    }];
    const { prices, warnings } = parse(tables);
    assert.deepEqual(prices, legacy(tables));
    assert.equal(prices[0].inputPricePer1M, 24);
    assert.equal(warnings.length, 1);
  }
});
