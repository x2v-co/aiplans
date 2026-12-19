import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseSiliconFlowBodyText,
  parseSiliconFlowCards,
  parseSiliconFlowTableRows,
  type SiliconFlowTableRow,
} from './siliconflow-dynamic';

test('SiliconFlow table parser skips output > 0 && output < input as warnings and keeps other rows unchanged', () => {
  const fixture: SiliconFlowTableRow[] = [
    { text: 'deepseek-ai/DeepSeek-V3', inputText: '2.00 元', outputText: '8.00 元' },
    // Legitimate audio model rate where output < input — would trip upsertChannelPrice guard
    { text: 'Qwen/Qwen3-ASR-1.7B', inputText: '3.00 元', outputText: '1.70 元' },
    // Duplicate of skipped row should not emit a duplicate warning
    { text: 'Qwen/Qwen3-ASR-1.7B', inputText: '3.00 元', outputText: '1.70 元' },
    // output === input is allowed by guard and must not be dropped
    { text: 'Qwen/Qwen2.5-7B-Instruct', inputText: '1.00 元', outputText: '1.00 元' },
    // output === 0 (e.g. input-only/embedding) is allowed by guard and must not be dropped
    { text: 'BAAI/bge-m3', inputText: '0.70 元', outputText: '0 元' },
    // Free tier (0 / 0) is allowed by guard and must not be dropped
    { text: 'THUDM/glm-4-9b-chat', inputText: '0 元', outputText: '0 元' },
    // Ambiguous tier-prefixed path must still be ignored by siliconFlowPath
    { text: 'Pro/deepseek-ai/DeepSeek-V3', inputText: '2.00 元', outputText: '8.00 元' },
  ];

  const { prices, warnings } = parseSiliconFlowTableRows(fixture);

  assert.equal(prices.length, 4);
  assert.deepEqual(
    prices.map(p => [p.modelName, p.inputPricePer1M, p.outputPricePer1M, p.currency]),
    [
      ['DeepSeek-V3', 2, 8, 'CNY'],
      ['Qwen2.5-7B-Instruct', 1, 1, 'CNY'],
      ['bge-m3', 0.7, 0, 'CNY'],
      ['glm-4-9b-chat', 0, 0, 'CNY'],
    ],
  );
  assert.equal(prices.some(p => p.modelName.includes('Qwen3-ASR')), false);
  assert.equal(prices[0].contextWindow, 128000);
  assert.equal(prices[1].contextWindow, 32000);
  assert.equal(prices[0].isAvailable, true);

  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Qwen\/Qwen3-ASR-1\.7B/);
  assert.match(warnings[0], /output \(1\.7 CNY\) < input \(3 CNY\)/);
});

test('SiliconFlow card and body-text fallback parsers also filter output < input into warnings', () => {
  const cardFixture = [
    'deepseek-ai/DeepSeek-Chat 输入 2.00 元 输出 8.00 元',
    'Qwen/Qwen-ASR 输入 3.00 元 输出 1.70 元',
  ];
  const cardResult = parseSiliconFlowCards(cardFixture);
  assert.deepEqual(
    cardResult.prices.map(p => [p.modelName, p.inputPricePer1M, p.outputPricePer1M]),
    [['DeepSeek-Chat', 2, 8]],
  );
  assert.equal(cardResult.warnings.length, 1);
  assert.match(cardResult.warnings[0], /Qwen\/Qwen-ASR/);
  assert.match(cardResult.warnings[0], /output \(1\.7 CNY\) < input \(3 CNY\)/);

  const bodyFixture = [
    'deepseek-ai/DeepSeek-Chat',
    '2.00 元 / 8.00 元',
    'Qwen/Qwen-ASR',
    '3.00 元 / 1.70 元',
  ].join('\n');
  const bodyResult = parseSiliconFlowBodyText(bodyFixture);
  assert.deepEqual(
    bodyResult.prices.map(p => [p.modelName, p.inputPricePer1M, p.outputPricePer1M]),
    [['DeepSeek-Chat', 2, 8]],
  );
  assert.equal(bodyResult.warnings.length, 1);
  assert.match(bodyResult.warnings[0], /Qwen\/Qwen-ASR/);
  assert.match(bodyResult.warnings[0], /output \(1\.7 CNY\) < input \(3 CNY\)/);
});
