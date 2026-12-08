import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BEILUO_MODEL_SLUGS,
  MIN_BEILUO_PRICES,
  beiluoHeadlineRank,
  parseBeiluoPayload,
  scrapeBeiluoDynamic,
} from './beiluo-dynamic';

function row(model_name: string, group_name: string, input: number, output: number) {
  return {
    model_name, group_name, enabled: true, input_price: input, output_price: output,
    cache_input_price: input / 10, cache_create_price: null, cache_create_price_1h: null,
  };
}

const envelope = (models: unknown[]) => ({
  success: true,
  schema_version: '1.1',
  data: { currency: 'CNY', price_unit: 'per_1m_tokens', site_name: '北洛API', updated_at: '2026-12-08T06:18:26Z', models },
});

test('Beiluo headline prefers 正价 over 特价 and drops distill and key-account groups', () => {
  assert.ok(beiluoHeadlineRank('CC MAX 【正价】') < beiluoHeadlineRank('GPT-Pro【企业版】'));
  assert.ok(beiluoHeadlineRank('GPT 官key') < beiluoHeadlineRank('GPT【特惠组】'));
  const parsed = parseBeiluoPayload(envelope([
    row('claude-sonnet-4-6', '【claude-kiro】', 0.255, 1.275),
    row('claude-sonnet-4-6', 'Claude-kiro【企业正价】', 1.05, 5.25),
    row('claude-sonnet-4-6', 'CC MAX 【正价】', 3.9, 19.5),
    row('claude-sonnet-4-6', '【Claude-CC】 MAX特价 满血', 2.49, 12.45),
    row('claude-sonnet-4-6', 'Claude CC MAX 蒸馏', 3.9, 19.5),
    row('claude-sonnet-4-6', 'Claude-Max 毛子CC·可蒸·可破', 1.8, 9),
    row('gpt-6.2-sol', 'GPT【特惠组】速度优质/质量优质 （概率不降智）', 0.078, 0.39),
    row('gpt-6.2-sol', 'GPT 官key', 0.4, 2),
    row('gpt-6.2-sol', 'GPT-Pro【企业版】', 0.5, 2.5),
    row('gpt-6.2-sol', 'GPT 大客户对接专属（缓存98）', 0.16, 0.8),
    row('gpt-6.2-sol', '客服Pro-全模型专供不降智版（推荐）', 0.24, 1.2),
    row('gemini-3.5-flash', 'Gemini-【反重力】', 0.24, 1.2),
    row('gemini-3.5-flash', 'Gemini（4）反重力渠道【ultra池】', 0.36, 1.8),
    row('gpt-image-2', 'image生图-1k2k4k', 0.05, 0.05),
  ]));
  assert.deepEqual(parsed.errors, []);
  const sonnet = parsed.prices.find(price => price.modelSlug === 'anthropic-claude-sonnet-4-6')!;
  assert.equal(sonnet.currency, 'CNY');
  assert.equal(sonnet.inputPricePer1M, 3.9);
  assert.match(sonnet.notes!, /CC MAX 【正价】/);
  assert.doesNotMatch(sonnet.notes!, /蒸馏|可破|最低价/);
  const gpt = parsed.prices.find(price => price.modelSlug === 'gpt-6.2-sol')!;
  assert.equal(gpt.inputPricePer1M, 0.5);
  assert.match(gpt.notes!, /企业版/);
  const gemini = parsed.prices.find(price => price.modelSlug === 'gemini-3.5-flash')!;
  assert.equal(gemini.inputPricePer1M, 0.36);
  const groups = parsed.variants!.map(variant => variant.variantKey);
  assert.equal(groups.some(group => /蒸馏|可破|大客户|客服|生图/.test(group)), false);
  assert.equal(parsed.prices.some(price => price.modelSlug.includes('image')), false);
});

test('Beiluo rejects USD payloads and fails under the mapped-price floor', async () => {
  assert.throws(() => parseBeiluoPayload({
    success: true, schema_version: '1.1',
    data: { currency: 'USD', price_unit: 'per_1m_tokens', models: [] },
  }), /expected CNY/);

  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json(envelope([
    row('gpt-6.2-sol', 'GPT-Pro【企业版】', 0.5, 2.5),
  ]));
  try {
    const result = await scrapeBeiluoDynamic();
    assert.equal(result.success, false);
    assert.match(result.errors?.[0] ?? '', new RegExp(`minimum ${MIN_BEILUO_PRICES}`));
  } finally {
    globalThis.fetch = original;
  }
});

test('Beiluo scrape succeeds when every mapped model has a kept CNY group', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json(envelope(
    Object.keys(BEILUO_MODEL_SLUGS).map((name, index) => row(name, 'CC MAX 【正价】', 0.2 + index / 100, 1 + index / 10)),
  ));
  try {
    const result = await scrapeBeiluoDynamic();
    assert.equal(result.success, true);
    assert.equal(result.prices.length, Object.keys(BEILUO_MODEL_SLUGS).length);
    assert.ok(result.prices.every(price => price.currency === 'CNY'));
    assert.ok(result.prices.length >= MIN_BEILUO_PRICES);
  } finally {
    globalThis.fetch = original;
  }
});
