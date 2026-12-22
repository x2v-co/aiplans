import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSeedTable, selectRegularSeedTable } from './seed-dynamic';

const CURRENT_HEADER = [
  '模型名称',
  '条件 K token',
  '输入 非音频 元/M token',
  '输入 音频 元/M token',
  '缓存命中 非音频 元/M token',
  '缓存命中 音频 元/M token',
  '输出 元/M token',
  '缓存存储 元/M token/小时',
];

const CURRENT_ROWS: string[][] = [
  CURRENT_HEADER,
  ['Doubao-Seed-Evolving', '输入长度 [0, 1024]', '3.00', '45.00', '0.15', '2.25', '15.00', '0.017'],
  ['Doubao-Seed-2.1-pro', '输入长度 [0, 1024]', '6.00', '-', '1.20', '-', '30.00', '0.017'],
  ['Doubao-Seed-2.1-lite', '输入长度 [0, 1024]', '0.80', '12.00', '0.16', '2.40', '2.70', '0.017'],
  ['Doubao-Seed-2.0-pro', '输入长度 [0, 32]', '3.20', '-', '0.64', '-', '16.00', '0.017'],
  ['', '输入长度 (32, 128]', '4.80', '-', '0.96', '-', '24.00', '0.017'],
  ['', '输入长度 (128, 256]', '9.60', '-', '1.92', '-', '48.00', '0.017'],
  ['Doubao-Seed-2.0-mini', '输入长度 [0, 32]', '0.20', '3.00', '0.04', '0.60', '2.00', '0.017'],
  ['', '输入长度 (32, 128]', '0.40', '6.00', '0.08', '1.20', '4.00', '0.017'],
  ['Doubao-Seed-Character', '输入长度 [0, 32]', '0.80', '-', '0.16', '-', '2.00', '0.017'],
  ['', '输入长度 (32, 128]', '1.20', '-', '0.16', '-', '6.00', '0.017'],
  ['Doubao-Seed-Translation', '-', '1.20', '-', '-', '-', '3.60', '-'],
  ['GLM-5.4', '-', '8.00', '-', '2.00', '-', '28.00', '0.017'],
];

test('parses current audio-split Volcengine Ark online inference table and excludes non-Doubao rows', () => {
  const prices = parseSeedTable(CURRENT_ROWS);
  const byName = new Map(prices.map(p => [p.modelName, p]));

  assert.equal(byName.has('glm-5.4'), false);

  assert.deepEqual(
    [byName.get('doubao-seed-evolving')?.inputPricePer1M, byName.get('doubao-seed-evolving')?.outputPricePer1M, byName.get('doubao-seed-evolving')?.cachedInputPricePer1M],
    [3, 15, 0.15],
  );
  assert.deepEqual(
    [byName.get('doubao-seed-2.1-pro')?.inputPricePer1M, byName.get('doubao-seed-2.1-pro')?.outputPricePer1M, byName.get('doubao-seed-2.1-pro')?.cachedInputPricePer1M],
    [6, 30, 1.2],
  );
  assert.deepEqual(
    [byName.get('doubao-seed-2.1-lite')?.inputPricePer1M, byName.get('doubao-seed-2.1-lite')?.outputPricePer1M, byName.get('doubao-seed-2.1-lite')?.cachedInputPricePer1M],
    [0.8, 2.7, 0.16],
  );
  // Base band [0, 32] only; longer input bands must not overwrite it.
  assert.deepEqual(
    [byName.get('doubao-seed-2.0-pro')?.inputPricePer1M, byName.get('doubao-seed-2.0-pro')?.outputPricePer1M, byName.get('doubao-seed-2.0-pro')?.cachedInputPricePer1M],
    [3.2, 16, 0.64],
  );
  assert.deepEqual(
    [byName.get('doubao-seed-2.0-mini')?.inputPricePer1M, byName.get('doubao-seed-2.0-mini')?.outputPricePer1M, byName.get('doubao-seed-2.0-mini')?.cachedInputPricePer1M],
    [0.2, 2, 0.04],
  );
  assert.deepEqual(
    [byName.get('doubao-seed-character')?.inputPricePer1M, byName.get('doubao-seed-character')?.outputPricePer1M, byName.get('doubao-seed-character')?.cachedInputPricePer1M],
    [0.8, 2, 0.16],
  );
  assert.deepEqual(
    [byName.get('doubao-seed-translation')?.inputPricePer1M, byName.get('doubao-seed-translation')?.outputPricePer1M, byName.get('doubao-seed-translation')?.cachedInputPricePer1M],
    [1.2, 3.6, undefined],
  );
});

test('selectRegularSeedTable prefers the regular table with 缓存存储 and skips 低延迟/低优/批量 tables', () => {
  const lowPriorityTable: string[][] = [
    ['模型名称', '条件 K token', '输入非音频元/M token', '输入音频元/M token', '缓存命中非音频元/M token', '缓存命中音频元/M token', '输出 元/M token'],
    ['Doubao-Seed-2.1-pro', '输入长度 [0, 1024]', '3.00', '-', '1.20', '-', '15.00'],
  ];
  const lowLatencyTable: string[][] = [
    CURRENT_HEADER,
    ['Doubao-Seed-2.1-pro', '输入长度 [0, 1024]', '9.00', '-', '1.80', '-', '45.00', '0.017'],
  ];

  const picked = selectRegularSeedTable([
    { heading: '在线推理（低延迟）', rows: lowLatencyTable },
    { heading: '在线推理（低优）', rows: lowPriorityTable },
    { heading: '在线推理（常规）', rows: CURRENT_ROWS },
    { heading: '批量推理', rows: lowPriorityTable },
  ]);
  assert.ok(picked);
  const prices = parseSeedTable(picked);
  assert.equal(prices.find(p => p.modelName === 'doubao-seed-2.1-pro')?.inputPricePer1M, 6);
  assert.equal(prices.find(p => p.modelName === 'doubao-seed-2.1-pro')?.outputPricePer1M, 30);

  // Even without headings, prefer the table whose header includes 缓存存储.
  const pickedNoHeading = selectRegularSeedTable([
    { rows: lowPriorityTable },
    { rows: CURRENT_ROWS },
  ]);
  assert.ok(pickedNoHeading);
  assert.equal(parseSeedTable(pickedNoHeading).find(p => p.modelName === 'doubao-seed-2.1-pro')?.inputPricePer1M, 6);
});

test('still parses legacy non-audio-split header layout and standard output tier', () => {
  const legacyRows: string[][] = [
    ['模型名称', '条件 K token', '输入 元/M token', '批量输入', '缓存创建', '缓存命中 元/M token', '缓存存储', '输出 元/M token'],
    ['Doubao-Seed-1.8', '输入长度 [0, 32] 输出长度 [0, 0.2]', '0.80', '0.40', '-', '0.16', '0.017', '2.00'],
    ['', '输入长度 [0, 32] 输出长度 (0.2, +∞)', '0.80', '0.40', '-', '0.16', '0.017', '8.00'],
    ['', '输入长度 (32, 128]', '1.20', '0.60', '-', '0.24', '0.017', '16.00'],
  ];
  const prices = parseSeedTable(legacyRows);
  assert.deepEqual(
    prices.map(p => [p.modelName, p.inputPricePer1M, p.outputPricePer1M, p.cachedInputPricePer1M]),
    [['doubao-seed-1.8', 0.8, 8, 0.16]],
  );
});
