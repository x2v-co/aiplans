import assert from 'node:assert/strict';
import test from 'node:test';
import { existingChannel } from './existing-channel';

test('refreshers cannot add a price, change currency or add a new variant', () => {
  const price = { modelName: 'A', modelSlug: 'a', currency: 'USD' as const,
    inputPricePer1M: 1, outputPricePer1M: 3, isAvailable: true };
  const row = { provider_id: 3, model_id: 1, slug: 'a', currency: 'USD', variant_key: 'standard' };
  const result = existingChannel({
    source: 'test', success: true, prices: [price, { ...price, modelSlug: 'b' }, { ...price, currency: 'CNY' }],
    variants: ['standard', 'campaign'].map(key => ({ ...price, variantKey: key, variantName: key })),
  }, [row]);
  assert.deepEqual(result.prices, [price]);
  assert.deepEqual(result.variants?.map(v => v.variantKey), ['standard']);
});
