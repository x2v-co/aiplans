import assert from 'node:assert/strict';
import test from 'node:test';
import { AI_VERTICAL_CATALOG } from '../../src/lib/ai-vertical-catalog';
import { seedCatalogAudit } from './catalog-audit-seed';
import { fakeSeedTx } from './fake-seed-tx';
import { isVerifiedFreeOutput } from '../utils/audit-price-policy';

const selected = new Set(['subq-snap']);
test('Snap 1.3 preserves its page slug and 384K context with separate image token pricing', () => {
  const item = AI_VERTICAL_CATALOG.find(row => row.slug === 'subq-snap')!;
  assert.deepEqual(item.inputModalities, ['text', 'image']);
  assert.equal(item.contextWindow, 384000);
  assert.equal(item.status, 'available');
  assert.match(item.notes!, /2026-12-07.*subq-snap-1.3/);
  assert.equal(item.lastVerified, '2026-12-14');
  assert.deepEqual(item.usageRates!.map(rate => rate.price), [0.04, 0.08, 0]);
  assert.equal(isVerifiedFreeOutput('subq-snap', 'subq', 0.04), true);
  assert.equal(isVerifiedFreeOutput('subq-snap', 'subq', 0.05), false);
  assert.equal(isVerifiedFreeOutput('subq-snap', 'openrouter', 0.04), false);
});

test('scoped offline repair updates old channel and itemized rates; replay, lock and newer evidence', async () => {
  const fixture = fakeSeedTx({
    providers: [{ id: 1, slug: 'subq', name: 'SubQ', type: 'official' }],
    models: [{ id: 10, slug: 'subq-snap', name: 'SubQ Snap', type: 'llm', model_category: 'decision', provider_ids: [1] }, { id: 11, slug: 'unrelated' }],
    api_channel_prices: [{ id: 20, model_id: 10, provider_id: 1, input_price_per_1m: 0.05, output_price_per_1m: 0, is_available: false, availability_locked: true }],
  });
  const before = structuredClone(fixture.data);
  await seedCatalogAudit(fixture.tx, false, selected);
  assert.equal(fixture.writes(), 0);
  assert.deepEqual(fixture.data, before);
  await seedCatalogAudit(fixture.tx, true, selected);
  assert.deepEqual(fixture.data.models[1], before.models[1]);
  assert.equal(fixture.data.models[0].id, 10);
  assert.deepEqual(fixture.data.models[0].input_modalities, ['text', 'image']);
  const channel = fixture.data.api_channel_prices[0];
  assert.equal(channel.input_price_per_1m, 0.04);
  assert.equal(channel.output_price_per_1m, 0);
  assert.equal(channel.is_available, false);
  assert.equal((channel.last_verified as Date).toISOString(), '2026-12-14T00:00:00.000Z');
  assert.equal(fixture.data.usage_prices.find(row => row.price_kind === 'image_input_tokens')!.price, 0.08);
  assert.deepEqual(await seedCatalogAudit(fixture.tx, true, selected), []);
  channel.last_verified = new Date('2026-12-15');
  await assert.rejects(seedCatalogAudit(fixture.tx, false, selected), /Newer SubQ evidence/);
});
