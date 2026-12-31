import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTokenDesk } from './tokendesk';
import { parsePoixe } from './poixe';
import { parseDropRouter } from './droprouter';
import { parseSynap402, synapQwenSlug, synapQwenName, synapQwenContext } from './synap402';
import { parseIce } from './icodeeasy';
import { parseModelflare } from './modelflare';
import { gatewayScrapers } from './index';

const ids = ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'gpt-5.1', 'gpt-5.2',
  'gpt-5.4', 'gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-5.5', 'gpt-5.6-sol', 'gpt-5.6-terra',
  'gpt-6.1-terra', 'gpt-6.2-astra', 'gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6-sol',
  'gpt-6-luna', 'gpt-6-astra', 'gpt-6.1-sol', 'gpt-5.6-luna'];

test('Poixe applies one discount to active default text routes and separates long input', () => {
  const band = (condition: string, input: number) => ({ condition, components: [
    { name: '输入', price: input }, { name: '输出', price: 10 }, { name: '缓存读取', price: 0.25 },
  ] });
  const row = { level_config: { '2000': 0.8 }, price_config: { input: 2, output: 10 },
    billing: { type: 'chatgpt', rows: [band('标准', 2), band('上下文 > 272k tokens', 4), band('标准 · Fast', 6)] } };
  const feed = { chatgpt: { default: Object.fromEntries(ids.map(id => [id, row])) } };
  const available = { data: ids.slice(1).map(id => ({ id })) };
  const result = parsePoixe(feed, available);
  assert.equal(result.prices.length, 20);
  assert.equal(result.variants!.length, 40);
  assert.equal(result.prices[0].inputPricePer1M, 1.6);
  assert.equal(result.prices[0].cachedInputPricePer1M, 0.2);
  assert.equal(result.variants![1].inputPricePer1M, 3.2);
  assert.equal(result.variants![1].constraints?.prompt_tokens_gt, 272000);
  row.level_config['2000'] = 8;
  assert.throws(() => parsePoixe(feed, available));
});

test('Modelflare only includes public stable groups, with a single headline and native tier units', () => {
  const groups = ['openai-stable', 'openai-premium', 'openai-first-topup', 'private'];
  const row = { quota_type: 0, input_price: 8, completion_ratio: 5, enable_groups: groups,
    billing_mode: 'tiered_expr', pricing_rules: { version: 1, complete: true,
      has_request_rules: false, request_rules: [], tiers: [
        { conditions: [{ metric: 'input_context_tokens', operator: '<=', value: 272000 }], unit_prices: { input: 8, output: 40 } },
        { conditions: null, unit_prices: { input: 16, output: 60 } },
      ] } };
  const feed = {
    success: true, group_ratio: Object.fromEntries(groups.map(id => [id, 0.08])),
    group_definitions: groups.map(id => ({ id, ratio: 0.08, public: id !== 'private', kind: id.endsWith('topup') ? 'campaign' : 'stable' })),
    data: ids.map(model_name => ({ model_name, ...row })),
  };
  const result = parseModelflare(feed);
  assert.equal(result.variants!.length, 4 * ids.length);
  assert.equal(result.prices[0].inputPricePer1M, 0.64);
  assert.equal(result.variants![1].outputPricePer1M, 4.8);
  const noStandard = structuredClone(feed);
  const luna = noStandard.data.find(model => model.model_name === 'gpt-5.6-luna')!;
  luna.enable_groups = ['openai-premium', 'openai-enterprise', 'openai-award', 'openai-first-topup'];
  const partial = parseModelflare(noStandard);
  assert.equal(partial.prices.length, 20);
  assert.ok(partial.variants!.every(v => v.modelSlug !== 'gpt-5.6-luna'));
  assert.match(partial.warnings[0], /gpt-5.6-luna.*openai-stable/);
  assert.throws(() => parseModelflare({ ...noStandard, data: noStandard.data.slice(1) }));
  assert.throws(() => parseModelflare({ ...noStandard, data: [...noStandard.data, luna] }));
  noStandard.data[0].enable_groups = luna.enable_groups;
  assert.throws(() => parseModelflare(noStandard));
  row.pricing_rules.complete = false;
  assert.throws(() => parseModelflare(feed));
});

test('I Code Easy checks the exact CNY row and excludes ambiguous and image prices', () => {
  const names = ['Claude Opus 5.5', 'Grok 4.7', 'Gemini 3.8 Flash', 'GLM-5.3', 'GLM-5.3-Flash', 'GPT-6.2 Sol'];
  const pricing = [...names, 'GPT-6.1 Sol'].map(model_display => ({ model_display, rate: 0.4, input_rmb: 6, output_rmb: 30 }));
  const html = '人民币 / 百万 Token ' + names.map(name =>
    '<a href="/models/' + name.toLowerCase().replace(/[ .]/g, '-') + '/"></a>' +
    (name.startsWith('GPT') ? '输入 ≤500K ' : '') + '输入 ¥6 输出 ¥30').join('');
  const result = parseIce({ pricing, image_seedream_pricing: [{ model: 'test' }] }, html);
  assert.equal(result.prices.length, 6);
  const reasoningCards = html.replaceAll('输出 ¥30', '输出（含推理） ¥30');
  assert.equal(parseIce({ pricing }, reasoningCards).prices.length, 6);
  for (const changed of ['输出（含推理） ¥31', '输出（仅推理） ¥30', '输出（含推理） 官方价 ¥30']) {
    assert.throws(() => parseIce({ pricing }, reasoningCards.replace('输出（含推理） ¥30', changed)),
      /Unverified I Code Easy row claude-opus-5-5/);
  }
  const sol = { model_id: 'gpt-6.1-sol', model_display: 'GPT-6.1 Sol', input_rmb: 0.6, output_rmb: 3 };
  const card = '<a href="/models/gpt-6-1-sol/">输入 ≤500K 输入 ¥0.6 输出 ¥3</a>';
  const details = 'GPT-6.1 Sol 长输入档 站内报价 · 人民币 / 百万 Token · 单次请求的输入超过 500K Token 时，整次请求按长输入档计费。' +
    ' 输入 ¥1.2 输出 ¥4.5 缓存读取 ¥0.15 缓存写入 ¥0 查看官方价目';
  const feed = { pricing: [...pricing, sol] };
  const updated = parseIce(feed, html + card, details);
  assert.equal(updated.prices.length, 7);
  assert.equal(updated.prices.at(-1)?.inputPricePer1M, 0.6);
  const long = updated.variants!.find(v => v.constraints?.prompt_tokens_gt === 500000)!;
  assert.equal(long.outputPricePer1M, 4.5);
  assert.equal(long.constraints?.applies_to, 'entire_request');
  const partial = parseIce(feed, html + card, details.replace('500K', '600K'));
  assert.equal(partial.prices.length, 6);
  assert.equal(partial.variants!.length, 6);
  assert.match(partial.warnings[0], /gpt-6.1-sol/);
  assert.equal(result.prices[0].currency, 'CNY');
  assert.equal(result.prices[0].inputPricePer1M, 6);
  assert.equal(result.variants!.at(-1)?.constraints?.prompt_tokens_lte, 500000);
  assert.throws(() => parseIce({ pricing }, html.replace('¥6', '¥8')));
  assert.throws(() => parseIce({ pricing: pricing.concat(pricing) }, html));
});

test('TokenDesk keeps pool pricing separate from the prepaid relay and detects column drift', () => {
  const html = 'USD per 1M tokens, input / output, 6% tax is added<table><tr><th>Model</th>' +
    '<th>Official list in / out</th><th>OpenAI pool 10%</th><th>Azure official relay 40%</th></tr>' +
    ids.map(id => '<tr><td>' + id + '</td><td>$8 / $40</td><td>$0.80 / $4</td><td>$3.20 / $16</td></tr>').join('') + '</table>';
  const result = parseTokenDesk(html);
  assert.equal(result.prices[0].inputPricePer1M, 3.2);
  assert.equal(result.variants![0].inputPricePer1M, 0.8);
  assert.equal(result.variants![0].isSelfService, false);
  assert.throws(() => parseTokenDesk(html.replace('10%', '20%')));
  assert.throws(() => parseTokenDesk(html.replace('1M tokens', 'image')));
});

test('upstream failures cannot create products or retire other rates', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  for (const scraper of gatewayScrapers) {
    assert.equal(scraper.createProducts, false);
    assert.equal(scraper.fullCatalog, false);
    const result = await scraper.fn();
    assert.equal(result.success, false);
    assert.deepEqual(result.prices, []);
  }
});

test('Synap402 uses active text quotes in USD, excluding aliases, plan credits and batch rates', () => {
  const ids = ['qwen/qwen3-vl-30b-a3b-instruct', 'z-ai/glm-5.3', 'z-ai/glm-5.3-flash',
    'deepseek/deepseek-v4-pro', 'deepseek/deepseek-v4-flash', 'deepseek/deepseek-v4-flash-0731',
    'minimax/minimax-m3.1-flash', 'team-worker', 'synap-v1', 'qwen3-embedding-0.6b'];
  const data = ids.map((id, i) => ({
    id, available: i !== 6, route: i ? 'upstream' : 'fleet',
    architecture: { output_modalities: ['text'] },
    pricing: { currency: 'USD', basis: i ? 'brokered' : 'engine', prompt_per_million: 0.14,
      completion_per_million: 0.55, cached_prompt_per_million: 0.07,
      batch_prompt_per_million: 0.04, plan_credit_prompt_per_million: 1 },
  }));
  const result = parseSynap402({ data });
  assert.equal(result.prices.length, 6);
  assert.equal(result.prices[0].modelSlug, 'qwen-qwen3-vl-30b-a3b-instruct');
  assert.equal(result.prices[0].inputPricePer1M, 0.14);
  assert.equal(result.prices[0].cachedInputPricePer1M, 0.07);
  const switched = structuredClone(data);
  switched[1].route = 'fleet';
  switched[1].pricing.basis = 'engine';
  switched[1].pricing.prompt_per_million = 0.3;
  const before = result.variants![1];
  const after = parseSynap402({ data: switched }).variants![1];
  assert.equal(before.variantName, 'upstream');
  assert.equal(after.variantKey, before.variantKey);
  assert.equal(after.variantName, 'fleet');
  assert.equal(after.sourceGroupKey, 'fleet');
  assert.equal(after.constraints?.basis, 'engine');
  assert.equal(after.inputPricePer1M, 0.3);
  assert.throws(() => parseSynap402({ data: [...data, data[0]] }));
  assert.deepEqual(result.unavailableModelSlugs, ['minimax-m3.1-flash']);
  assert.throws(() => parseSynap402({ data: data.slice(2) }));
  const withdrawn = parseSynap402({ data: data.slice(1).map(({ id }) => ({ id, available: false })) });
  assert.equal(withdrawn.prices.length, 0);
  assert.equal(withdrawn.unavailableModelSlugs.length, 6);
  assert.ok(!withdrawn.unavailableModelSlugs.includes('qwen-qwen3-vl-30b-a3b-instruct'));
  data[0].pricing.currency = 'CNY';
  assert.throws(() => parseSynap402({ data }));
});

const synapQwen = {
  id: 'qwen/qwen4-35b-a3b', available: true, route: 'fleet',
  runtime_variant: {
    fleet: 'Abliterated: refusal tuning removed from the Qwen4 weights served by the Synap fleet.',
    fallback: 'When fleet capacity is unavailable, a zero-retention upstream provider may answer with the standard upstream Qwen4 weights, so refusal behavior can differ.',
  },
  context_length: 131072,
  architecture: { output_modalities: ['text'] },
  pricing: { currency: 'USD', basis: 'engine', prompt_per_million: 0.022,
    completion_per_million: 0.13, cached_prompt_per_million: 0.011 },
};
const synapOtherIds = ['qwen/qwen3-vl-30b-a3b-instruct', 'z-ai/glm-5.3', 'z-ai/glm-5.3-flash',
  'deepseek/deepseek-v4-pro', 'deepseek/deepseek-v4-flash', 'deepseek/deepseek-v4-flash-0731',
  'deepseek/deepseek-v4.1-flash-1017', 'minimax/minimax-m3.1-flash'];
const synapOtherRows = synapOtherIds.map(id => {
  const { runtime_variant, ...row } = synapQwen;
  return { ...row, id };
});

test('Synap402 separates disclosed modified Qwen weights and explicitly retires the old standard quote', () => {
  const result = parseSynap402({ data: [synapQwen, ...synapOtherRows] });
  assert.deepEqual(result.unavailableModelSlugs, ['qwen-qwen4-35b-a3b']);
  assert.deepEqual(result.warnings, []);
  assert.ok(result.prices.every(p => p.modelSlug !== 'qwen-qwen4-35b-a3b'));
  assert.ok(result.variants!.every(p => p.modelSlug !== 'qwen-qwen4-35b-a3b'));
  const p = result.prices[0];
  assert.equal(p.modelSlug, synapQwenSlug);
  assert.equal(p.modelSlug, 'synap402-qwen4-35b-a3b-abliterated');
  assert.equal(p.modelName, synapQwenName);
  assert.equal(p.inputPricePer1M, 0.022);
  assert.equal(p.outputPricePer1M, 0.13);
  assert.equal(p.cachedInputPricePer1M, 0.011);
  assert.match(p.notes!, /modified Qwen4 weights/);
  assert.match(p.notes!, /128K/);
  assert.match(p.notes!, /fall back to standard upstream/);
  assert.equal(result.variants![0].variantKey, 'default');
  assert.equal(result.variants![0].constraints?.context_length, synapQwenContext);
  assert.deepEqual(result.variants![0].constraints?.runtime_variant, synapQwen.runtime_variant);
  assert.deepEqual(result.prices.slice(1), parseSynap402({ data: synapOtherRows }).prices);
  assert.equal(parseSynap402({ data: [synapQwen, ...synapOtherRows.slice(0, 5)] }).prices.length, 6);
  assert.throws(() => parseSynap402({ data: [synapQwen, ...synapOtherRows.slice(0, 4)] }), /Incomplete/);
  assert.throws(() => parseSynap402({ data: [synapQwen, ...synapOtherRows, synapQwen] }), /Duplicate/);
  const withdrawn = parseSynap402({ data: [{ ...synapQwen, available: false, pricing: null }, ...synapOtherRows] });
  assert.deepEqual(withdrawn.unavailableModelSlugs, ['qwen-qwen4-35b-a3b', synapQwenSlug]);
  assert.deepEqual(withdrawn.prices, result.prices.slice(1));
});

test('Synap402 restores standard routing only without runtime_variant and withdraws unreviewed modifications', () => {
  const { runtime_variant, ...standard } = synapQwen;
  for (const row of [standard, { ...standard, runtime_variant: null }]) {
    const result = parseSynap402({ data: [row, ...synapOtherRows] });
    assert.equal(result.prices[0].modelSlug, 'qwen-qwen4-35b-a3b');
    assert.deepEqual(result.unavailableModelSlugs, [synapQwenSlug]);
  }
  for (const row of [
    { ...synapQwen, runtime_variant: {} },
    { ...synapQwen, runtime_variant: { fleet: 'Different modified checkpoint', fallback: 'standard' } },
    { ...synapQwen, context_length: 1048576 },
  ]) {
    const result = parseSynap402({ data: [row, ...synapOtherRows] });
    assert.deepEqual(result.prices, parseSynap402({ data: synapOtherRows }).prices);
    assert.deepEqual(result.unavailableModelSlugs, ['qwen-qwen4-35b-a3b', synapQwenSlug]);
    assert.match(result.warnings[0], /Unreviewed Synap402 runtime_variant or context/);
  }
  const result = parseSynap402({ data: [...synapOtherRows, { ...synapQwen, id: 'z-ai/glm-5.3' }]
    .filter((row, i) => i !== 1) });
  assert.ok(!result.prices.some(p => p.modelSlug === 'glm-5.3' || p.modelSlug === synapQwenSlug));
  assert.deepEqual(result.unavailableModelSlugs, ['glm-5.3']);
  const omitted = parseSynap402({ data: synapOtherRows });
  assert.deepEqual(omitted.unavailableModelSlugs, []);
});

test('I Code Easy still refreshes other models when the Sol detail page returns 503', async t => {
  const names = ['Claude Opus 5.5', 'Grok 4.7', 'Gemini 3.8 Flash', 'GLM-5.3', 'GLM-5.3-Flash', 'GPT-6.2 Sol', 'GPT-6.1 Sol'];
  const pricing = names.map(model_display => ({
    model_display, model_id: model_display === 'GPT-6.1 Sol' ? 'gpt-6.1-sol' : null,
    input_rmb: 1, output_rmb: 5,
  }));
  const html = '人民币 / 百万 Token ' + names.map(name =>
    '<a href="/models/' + name.toLowerCase().replace(/[ .]/g, '-') + '/"></a>' +
    (name.startsWith('GPT') ? '输入 ≤500K ' : '') + '输入 ¥1 输出 ¥5').join('');
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('/models/')) return new Response(null, { status: 503 });
    return url.includes('/api/') ? Response.json({ pricing }) : new Response(html);
  });
  const result = await gatewayScrapers.find(s => s.name === 'I Code Easy')!.fn();
  assert.equal(result.success, true);
  assert.equal(result.prices.length, 6);
  assert.equal(result.variants!.length, 6);
  assert.match(result.warnings![0], /gpt-6.1-sol.*503/);
});

test('DropRouter keeps live primary text quotes and distinguishes free cache from unknown', () => {
  const data = [...ids, 'glm-5.3', 'glm-5.3-flash', 'kimi-k3', 'qwen4-max', 'grok-4.7'].map((id, i) => ({
    id, kind: i === 25 ? 'embedding' : 'text', status: i === 24 ? 'offline' : 'live',
    pricing: { input_per_million: 1, output_per_million: 5, cached_input_per_million: i ? undefined : 0 },
    fallback_pricing: { input_per_million: 4, output_per_million: 20 },
  }));
  const feed = { object: 'list', data };
  const result = parseDropRouter(feed);
  assert.equal(result.prices.length, 24);
  assert.equal(result.prices[0].inputPricePer1M, 1);
  assert.equal(result.prices[0].outputPricePer1M, 5);
  assert.equal(result.prices[0].cachedInputPricePer1M, 0);
  assert.equal(result.prices[1].cachedInputPricePer1M, null);
  assert.deepEqual(result.unavailableModelSlugs, ['qwen-qwen4-max']);
  assert.throws(() => parseDropRouter({ ...feed, data: [...data, data[0]] }));
  assert.throws(() => parseDropRouter({ ...feed, data: data.slice(1) }));
  assert.throws(() => parseDropRouter({ ...feed, data: [{ ...data[0], pricing: null }, ...data.slice(1)] }));
});

test('Synap402 accepts the six current routes including modified Qwen4 but rejects partial catalogs', () => {
  const data = ['qwen/qwen4-35b-a3b', 'qwen/qwen3-vl-30b-a3b-instruct', 'z-ai/glm-5.3',
    'z-ai/glm-5.3-flash', 'deepseek/deepseek-v4-pro', 'minimax/minimax-m3.1-flash'].map(id => ({
    id, available: true, route: 'fleet', architecture: { output_modalities: ['text'] },
    pricing: { currency: 'USD', basis: 'engine', prompt_per_million: 0.022,
      completion_per_million: 0.13, cached_prompt_per_million: 0.011, plan_credit_prompt_per_million: 0.098516 },
    ...(id === synapQwen.id ? { runtime_variant: synapQwen.runtime_variant, context_length: synapQwen.context_length } : {}),
  }));
  const { prices, unavailableModelSlugs } = parseSynap402({ data });
  assert.equal(prices.length, 6);
  assert.equal(prices[0].modelSlug, synapQwenSlug);
  assert.deepEqual(unavailableModelSlugs, ['qwen-qwen4-35b-a3b']);
  assert.equal(prices[0].inputPricePer1M, 0.022);
  assert.equal(prices[0].outputPricePer1M, 0.13);
  assert.equal(prices[0].cachedInputPricePer1M, 0.011);
  data[0].id += '-batch';
  assert.throws(() => parseSynap402({ data }), /Incomplete Synap402/);
});
