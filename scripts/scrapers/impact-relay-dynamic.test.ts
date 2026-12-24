import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IMPACT_MODEL_SLUGS,
  MIN_IMPACT_PRICES,
  parseImpactRelayPayload,
  scrapeImpactRelayDynamic,
} from './impact-relay-dynamic';

function row(id: string, input: number, output: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    owned_by: 'openai',
    context_length: 128000,
    pricing: {
      input, output, cached_input: input / 10, cache_write: input * 1.25, unit: 'usd_per_1m_tokens',
    },
    ...extra,
  };
}

test('Impact Relay maps the live canonical ids and skips free, modified, and router rows', () => {
  const payload = {
    currency: 'USD',
    data: [
      row('gpt-6.2-sol', 0.1, 0.5),
      row('gpt-6-sol', 0.1, 0.5),
      row('claude-haiku-5-5', 0.015, 0.075),
      row('qwen3.8-27b-free', 0, 0, { owned_by: 'free' }),
      row('glm-5.4-uncensored', 0.5, 1.6, { owned_by: 'zai' }),
      row('auto', 0.05, 0.25, { owned_by: 'impact' }),
      row('not-a-catalog-model', 1, 2),
    ],
  };
  const parsed = parseImpactRelayPayload(payload);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.prices.map(price => price.modelSlug).sort(), [
    'claude-haiku-5.5', 'gpt-6.2-sol', 'openai-gpt-6-sol',
  ]);
  const headline = parsed.prices.find(price => price.modelSlug === 'gpt-6.2-sol')!;
  assert.equal(headline.currency, 'USD');
  assert.equal(headline.inputPricePer1M, 0.1);
  assert.equal(headline.outputPricePer1M, 0.5);
  assert.equal(headline.cachedInputPricePer1M, 0.01);
  assert.match(headline.notes!, /Impact Relay default tier/);
  assert.doesNotMatch(headline.notes!, /最低价|saving/i);
  const variant = parsed.variants!.find(item => item.modelSlug === 'gpt-6.2-sol')!;
  assert.equal(variant.isHeadline, true);
  assert.equal(variant.priceUnit, 'per_1m_tokens');
  assert.equal(variant.cacheCreatePricePer1M, 0.125);
  assert.equal(variant.sourceUrl, 'https://api.impact-relay.com/v1/models');
  assert.ok(parsed.skipped.some(reason => reason.includes('qwen3.8-27b-free')));
  assert.ok(parsed.skipped.some(reason => reason.includes('glm-5.4-uncensored')));
  assert.ok(parsed.skipped.some(reason => reason.startsWith('auto:')));
});

test('Impact Relay rejects a non-USD catalog and inverted prices', () => {
  assert.throws(() => parseImpactRelayPayload({ currency: 'CNY', data: [] }), /expected USD/);
  const parsed = parseImpactRelayPayload({
    currency: 'USD',
    data: [row('gpt-6.2-sol', 2, 1)],
  });
  assert.equal(parsed.prices.length, 0);
  assert.match(parsed.errors[0], /output < input/);
});

test('Impact Relay scrape fails loud below the mapped-price floor', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({
    currency: 'USD',
    data: [row('gpt-6.2-sol', 0.1, 0.5)],
  });
  try {
    const result = await scrapeImpactRelayDynamic();
    assert.equal(result.success, false);
    assert.match(result.errors?.[0] ?? '', new RegExp(`minimum ${MIN_IMPACT_PRICES}`));
  } finally {
    globalThis.fetch = original;
  }
});

test('Impact Relay scrape succeeds when every mapped id is still billed in USD per 1M', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({
    currency: 'USD',
    data: Object.keys(IMPACT_MODEL_SLUGS).map((id, index) => row(id, 0.1 + index / 1000, 0.5 + index / 100)),
  });
  try {
    const result = await scrapeImpactRelayDynamic();
    assert.equal(result.success, true);
    assert.equal(result.prices.length, Object.keys(IMPACT_MODEL_SLUGS).length);
    assert.ok(result.prices.length >= MIN_IMPACT_PRICES);
    assert.ok(result.prices.every(price => price.currency === 'USD'));
    assert.equal(new Set(result.prices.map(price => price.modelSlug)).size, result.prices.length);
  } finally {
    globalThis.fetch = original;
  }
});

test('reduced catalog requires both complete matching feeds and preserves unseen rows', async () => {
  const original = globalThis.fetch;
  const ids = Object.keys(IMPACT_MODEL_SLUGS).filter(id => !id.startsWith('claude-') && id !== 'gemini-3.5-flash-lite');
  const data = ids.map(id => row(id, 0.1, 0.5));
  const rates = ids.map(model_name => ({
    model_name, enable_groups: ['default'], quota_type: 0, model_ratio: 0.05, completion_ratio: 5,
  }));
  globalThis.fetch = async url => Response.json(String(url).endsWith('/models')
    ? { currency: 'USD', data }
    : { currency: 'USD', success: true, group_ratio: { default: 1 },
      model_ratio_unit: '2 USD per 1M input tokens', data: rates });
  try {
    const result = await scrapeImpactRelayDynamic();
    assert.equal(result.success, true);
    assert.equal(result.prices.length, 18);
    assert.ok(result.warnings?.length);
    rates[0].completion_ratio = 4;
    assert.equal((await scrapeImpactRelayDynamic()).success, false);
    rates[0].completion_ratio = 5;
    rates.pop();
    assert.equal((await scrapeImpactRelayDynamic()).success, false);
    data.pop();
    assert.equal((await scrapeImpactRelayDynamic()).success, false);
  } finally {
    globalThis.fetch = original;
  }
});
