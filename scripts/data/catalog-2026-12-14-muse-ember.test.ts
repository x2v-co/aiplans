import assert from 'node:assert/strict';
import test from 'node:test';
import { fakeSeedTx } from './fake-seed-tx';
import { officialChannel, seedMuseEmber, SLUG, PROMO_ENDS_AT } from './catalog-2026-12-14-muse-ember';
import { effectivePrice } from '../../src/lib/effective-price';

test('official promotion restores all three Standard rates after the last Pacific minute', () => {
  const row = officialChannel(10, 1, new Date('2026-12-14T00:00:00Z'));
  const rates = (r: typeof row) => [r.input_price_per_1m, r.output_price_per_1m, r.cached_input_price_per_1m];
  assert.deepEqual(rates(row), [0, 0, 0]);
  assert.deepEqual(rates(effectivePrice(row, new Date('2026-12-16T07:59:59.999Z'))), [0, 0, 0]);
  assert.deepEqual(rates(effectivePrice(row, new Date(PROMO_ENDS_AT))), [0.07, 0.35, 0.002]);
  assert.deepEqual(rates(officialChannel(10, 1, new Date('2026-12-17'))), [0.07, 0.35, 0.002]);
});

test('offline dry-run; existing slug and OpenRouter kept; idempotence, locks, ambiguity and newer evidence', async () => {
  const fixture = fakeSeedTx({
    providers: [{ id: 1, slug: 'meta', type: 'producer' }, { id: 2, slug: 'openrouter', type: 'aggregator' }],
    models: [{ id: 10, slug: SLUG, name: 'Muse Ember', provider_ids: [2], description: 'Original description' }],
    api_channel_prices: [{ id: 20, model_id: 10, provider_id: 2, input_price_per_1m: 0, output_price_per_1m: 0 }],
  });
  const before = structuredClone(fixture.data);
  const now = new Date('2026-12-14');
  await seedMuseEmber(fixture.tx, false, now);
  assert.equal(fixture.writes(), 0);
  assert.deepEqual(fixture.data, before);
  await seedMuseEmber(fixture.tx, true, now);
  assert.equal(fixture.data.models[0].slug, SLUG);
  assert.deepEqual(fixture.data.api_channel_prices[0], before.api_channel_prices[0]);
  assert.deepEqual(fixture.data.models[0].provider_ids, [2, 1]);
  assert.deepEqual(await seedMuseEmber(fixture.tx, true, now), []);
  const meta = fixture.data.api_channel_prices.find(row => row.provider_id === 1)!;
  assert.match(String(meta.notes), /150 RPM.*3,000,000 TPM/);
  Object.assign(meta, { is_available: false, availability_locked: true });
  await seedMuseEmber(fixture.tx, true, now);
  assert.equal(meta.is_available, false);
  meta.last_verified = '2026-12-15';
  await assert.rejects(seedMuseEmber(fixture.tx, false, now), /Newer Meta channel/);
  fixture.data.models.push({ id: 11, slug: SLUG });
  await assert.rejects(seedMuseEmber(fixture.tx), /ambiguous models/);
});
