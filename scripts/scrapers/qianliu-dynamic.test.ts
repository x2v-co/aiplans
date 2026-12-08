import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_QIANLIU_PRICES,
  QIANLIU_MODEL_SLUGS,
  parseQianliuPayload,
  qianliuHeadlineRank,
  scrapeQianliuDynamic,
} from './qianliu-dynamic';

function row(model_name: string, group_name: string, input: number, output: number, extra: Record<string, unknown> = {}) {
  return {
    model_name, group_name, enabled: true, input_price: input, output_price: output,
    cache_input_price: input / 5, cache_create_price: null, cache_create_price_1h: null,
    note: '普通文本，每百万 token 计价。',
    ...extra,
  };
}

const envelope = (models: unknown[]) => ({
  success: true,
  schema_version: '1.1',
  data: { currency: 'USD', price_unit: 'per_1m_tokens', updated_at: '2026-12-07T17:48:40.952Z', models },
});

test('Qianliu prefers Self-Deployed-1 over a higher suffix and over a wrapper group', () => {
  assert.ok(qianliuHeadlineRank('Self-Deployed-1') < qianliuHeadlineRank('Self-Deployed-2'));
  assert.ok(qianliuHeadlineRank('Vertex-Gemini-2') < qianliuHeadlineRank('Anti-Gemini-2'));
  const parsed = parseQianliuPayload(envelope([
    row('glm-5.3-flash', 'Self-Deployed-2', 0.2, 0.4),
    row('glm-5.3-flash', 'Self-Deployed-1', 0.0585, 0.195, { cache_input_price: 0.0117 }),
    row('claude-opus-5-5', 'Kiro-Claude-1', 0.45, 2.2),
    row('claude-opus-5-5', 'Claude-Code-1', 0.91, 4.5),
    row('unknown-model', 'Self-Deployed-1', 1, 2),
  ]));
  assert.deepEqual(parsed.errors, []);
  const flash = parsed.prices.find(price => price.modelSlug === 'glm-5.3-flash')!;
  assert.equal(flash.inputPricePer1M, 0.0585);
  assert.equal(flash.currency, 'USD');
  assert.match(flash.notes!, /Self-Deployed-1/);
  assert.match(flash.notes!, /Self-Deployed-2/);
  assert.doesNotMatch(flash.notes!, /最低价/);
  const opus = parsed.prices.find(price => price.modelSlug === 'anthropic-claude-opus-5-5')!;
  assert.equal(opus.inputPricePer1M, 0.91);
  assert.equal(parsed.variants!.filter(variant => variant.modelSlug === 'glm-5.3-flash' && variant.isHeadline).length, 1);
  assert.ok(parsed.skipped.some(reason => reason.startsWith('unknown-model')));
});

test('Qianliu keeps the source note and rejects the wrong currency', () => {
  const parsed = parseQianliuPayload(envelope([
    row('gpt-4o-mini-2024-07-18', 'Azure-Gpt-1', 0.00858, 0.03432, {
      note: '目录预告下架时间 2027-01-13T16:00:00.000Z。',
    }),
  ]));
  assert.equal(parsed.prices[0].modelSlug, 'gpt-4o-mini');
  assert.match(parsed.prices[0].notes!, /2027-01-13/);
  assert.match(parsed.prices[0].notes!, /gpt-4o-mini-2024-07-18/);
  assert.throws(() => parseQianliuPayload({
    success: true, schema_version: '1.1',
    data: { currency: 'CNY', price_unit: 'per_1m_tokens', models: [] },
  }), /expected USD/);
});

test('Qianliu scrape fails under the mapped-price floor and succeeds for the full map', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json(envelope([row('glm-5.3-flash', 'Self-Deployed-1', 0.05, 0.2)]));
  try {
    const small = await scrapeQianliuDynamic();
    assert.equal(small.success, false);
    assert.match(small.errors?.[0] ?? '', new RegExp(`minimum ${MIN_QIANLIU_PRICES}`));
  } finally {
    globalThis.fetch = original;
  }

  globalThis.fetch = async () => Response.json(envelope(
    Object.keys(QIANLIU_MODEL_SLUGS).map((name, index) => row(name, 'Self-Deployed-1', 0.1 + index / 100, 0.4 + index / 10)),
  ));
  try {
    const full = await scrapeQianliuDynamic();
    assert.equal(full.success, true);
    assert.equal(full.prices.length, Object.keys(QIANLIU_MODEL_SLUGS).length);
    assert.ok(full.prices.every(price => price.currency === 'USD'));
  } finally {
    globalThis.fetch = original;
  }
});
