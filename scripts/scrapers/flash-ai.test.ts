import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFlashListing, FLASH_URL } from './flash-ai';

const opus = '| claude-opus-5-5 | $2.00 (50% Discount) | $10.00 (50% Discount) | `/messages` |';
const publicProduct = {
  workspace: { slug: 'flash-ai' }, slug: 'claude', status: 'PUBLISHED',
  pricingPlans: [{ currentProductConfig: {
    name: 'Start', access: 'public',
    pricingPlanConfig: { subscriptionPricePerMonth: 1, apiCallLimit: 1000000, aPILimitType: 'HARD' },
  } }],
  description: [
    '1,000,000 credits = $1 ⚡', 'Prices **already include the 50% discount**.',
    '| Model | Input Cost (per 1M tokens) | Output Cost (per 1M tokens) | Supported Endpoints |',
    '|---|---:|---:|---|', opus,
    '| claude-sonnet-5-5 | $1.00 (50% Discount) | $5.00 (50% Discount) | `/messages` |',
    '| claude-haiku-5-5 | $0.05 (50% Discount) | $0.25 (50% Discount) | `/messages` |',
    opus.replace('opus-5-5', 'opus-5'),
  ].join('\n'),
};
const html = '<script id="__NEXT_DATA__" type="application/json">' +
  JSON.stringify({ props: { pageProps: { publicProduct } } }) + '</script>';

test('flash-ai keeps three already-discounted Start rates and source', () => {
  const result = parseFlashListing(html);
  assert.deepEqual(result.prices.map(p => [p.modelSlug, p.inputPricePer1M, p.outputPricePer1M]), [
    ['anthropic-claude-opus-5-5', 2, 10], ['anthropic-claude-sonnet-5-5', 1, 5], ['claude-haiku-5.5', 0.05, 0.25],
  ]);
  assert.equal(result.variants?.length, 3);
  assert.ok(result.variants?.every(v => v.sourceUrl === FLASH_URL && v.variantKey === 'start'));
});

test('flash-ai rejects changed terms, wrong seller, ambiguous or incomplete quotes', () => {
  for (const [from, to] of [
    ['flash-ai', 'other'], ['PUBLISHED', 'DRAFT'], ['1000000', '500000'], ['public"', 'private"'],
    ['1M tokens', '1K tokens'], ['already include', 'exclude'], ['$2.00', '$20.00'], ['$2.00', '$0.00'],
    [opus, opus + '\\n' + opus], ['claude-haiku-5-5', 'unknown'],
  ]) assert.throws(() => parseFlashListing(html.replace(from, to)), from);
});
