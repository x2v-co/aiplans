import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDMXAPIBaseExpr,
  parseDMXAPIPublicPricing,
  type DMXAPIPublicPayload,
} from './dmxapi-dynamic';

test('parseDMXAPIBaseExpr accepts simple base-tier token expressions and rejects complex forms', () => {
  assert.deepEqual(
    parseDMXAPIBaseExpr('tier("base", p * 0.3 + c * 1.2 + cr * 0.015)'),
    { input: 0.3, output: 1.2, cached: 0.015 },
  );
  assert.deepEqual(
    parseDMXAPIBaseExpr('tier("base", p * 7.446 + c * 37.23 + cr * 0.3706 + cc * 9.3092)'),
    { input: 7.446, output: 37.23, cached: 0.3706 },
  );
  assert.deepEqual(
    parseDMXAPIBaseExpr('tier("base", p * 1 + c * 4)'),
    { input: 1, output: 4, cached: undefined },
  );

  // Non-base tier name, tiered len, time-of-day hour(), fixed(), u("...tokens") must be rejected.
  assert.equal(parseDMXAPIBaseExpr('tier("分时缓存", p * 10 + c * 50 + cr * 1)'), null);
  assert.equal(
    parseDMXAPIBaseExpr('((len <= 100000)) ? (tier("分段缓存", p * 0.5 + c * 2.5)) : (tier("分段缓存", p * 2.5 + c * 12.5))'),
    null,
  );
  assert.equal(
    parseDMXAPIBaseExpr('(tier("分时计费", p * 0.79 + c * 3.16)) * (hour("Asia/Shanghai") >= 9 ? 2 : 1)'),
    null,
  );
  assert.equal(parseDMXAPIBaseExpr('tier("base", fixed(0.05))'), null);
  assert.equal(
    parseDMXAPIBaseExpr('tier("base", u("input_tokens") * 0.3 / 1000000 + u("output_tokens") * 0 / 1000000)'),
    null,
  );
});

test('parseDMXAPIPublicPricing filters by 文本 tag, hidden flag, base tier, and validator bounds', () => {
  const payload: DMXAPIPublicPayload = {
    success: true,
    data: {
      currency: 'CNY',
      models: [
        { key: 'Xing4.1-Preview', name: 'Xing4.1-Preview', supplier: 'Xing', tags: ['文本'], hidden: false },
        { key: 'mimo-v2.6-pro', name: 'mimo-v2.6-pro', supplier: 'MiMo', tags: ['文本', '推理'], hidden: false },
        { key: 'hidden-model', name: 'hidden', supplier: 'Test', tags: ['文本'], hidden: true },
        { key: 'image-gen-1', name: 'image', supplier: 'Test', tags: ['生图'], hidden: false },
        { key: 'claude-haiku-5-5', name: 'haiku', supplier: 'Anthropic', tags: ['文本'], hidden: false },
        { key: 'deepseek-v4.1-flash-1214', name: 'ds', supplier: 'DeepSeek', tags: ['文本'], hidden: false },
        { key: 'decision-model-preview', name: 'free', supplier: 'Test', tags: ['文本'], hidden: false },
        { key: 'gpt-5.4-pro-ssvip', name: 'vip', supplier: 'OpenAI', tags: ['文本'], hidden: false },
        { key: 'parallel/decisions-fast', name: 'dec', supplier: 'Parallel', tags: ['文本'], hidden: false },
      ],
      billingExpr: {
        'Xing4.1-Preview': 'tier("base", p * 0.3 + c * 1.2 + cr * 0.015)',
        'mimo-v2.6-pro': 'tier("base", p * 3 + c * 6)',
        'hidden-model': 'tier("base", p * 1 + c * 2)',
        'image-gen-1': 'tier("base", p * 1 + c * 2)',
        'claude-haiku-5-5': '((len <= 100000)) ? (tier("分段缓存", p * 0.5 + c * 2.5)) : (tier("分段缓存", p * 2.5 + c * 12.5))',
        'deepseek-v4.1-flash-1214': '(tier("分时计费", p * 0.79 + c * 3.16)) * (hour("Asia/Shanghai") >= 9 ? 2 : 1)',
        'decision-model-preview': 'tier("base", p * 0 + c * 0)',
        'gpt-5.4-pro-ssvip': 'tier("base", p * 219 + c * 1314)',
        'parallel/decisions-fast': 'tier("base", u("input_tokens") * 0.08 / 1000000)',
      },
      modelParams: {
        'Xing4.1-Preview': { context_length: '1000000' },
        'mimo-v2.6-pro': { context_length: '256000' },
      },
    },
  };

  const prices = parseDMXAPIPublicPricing(payload);
  assert.deepEqual(prices, [
    {
      modelName: 'xing4.1-preview',
      modelSlug: 'xing4.1-preview',
      inputPricePer1M: 0.3,
      outputPricePer1M: 1.2,
      cachedInputPricePer1M: 0.015,
      contextWindow: 1_000_000,
      isAvailable: true,
      currency: 'CNY',
    },
    {
      modelName: 'mimo-v2.6-pro',
      modelSlug: 'mimo-v2.6-pro',
      inputPricePer1M: 3,
      outputPricePer1M: 6,
      cachedInputPricePer1M: undefined,
      contextWindow: 256_000,
      isAvailable: true,
      currency: 'CNY',
    },
  ]);
});

test('parseDMXAPIPublicPricing returns empty array on failed payload or non-CNY currency', () => {
  assert.deepEqual(parseDMXAPIPublicPricing({ success: false }), []);
  assert.deepEqual(
    parseDMXAPIPublicPricing({
      success: true,
      data: {
        currency: 'USD',
        models: [{ key: 'foo', tags: ['文本'], hidden: false }],
        billingExpr: { foo: 'tier("base", p * 1 + c * 2)' },
      },
    }),
    [],
  );
});
