import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTokenDesk } from './tokendesk';
import { parsePoixe } from './poixe';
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
