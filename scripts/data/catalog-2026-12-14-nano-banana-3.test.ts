import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { seedNanoBanana3 } from './non-llm-seed';
import { fakeSeedTx } from './fake-seed-tx';

test('image routes, 8K rate, corrected existing model identity and replay', async () => {
  const item = catalogForKind('image-model').find(row => row.slug === 'gemini-nano-banana-3')!;
  assert.ok(item);
  assert.deepEqual(item.usageRates!.map(rate => rate.price), [1.5, 7.5, 30, 0.0336, 0.0504, 0.113, 0.3402]);
  assert.equal(item.usageRates!.at(-1)!.approximate, true);
  assert.equal(item.currency, 'USD');
  assert.match(item.notes!, /Batch 50% off.*No free tier/);
  const fixture = fakeSeedTx({ models: [{ id: 3, slug: item.slug!, type: 'llm', description: 'Generic LLM' }, { id: 4, slug: 'unrelated' }] });
  const original = structuredClone(fixture.data);
  await seedNanoBanana3(fixture.tx);
  assert.equal(fixture.writes(), 0);
  assert.deepEqual(fixture.data, original);
  await seedNanoBanana3(fixture.tx, true);
  const model = fixture.data.models.find(row => row.id === 3)!;
  assert.equal(model.type, 'llm');
  assert.equal(model.model_category, 'image');
  assert.match(String(model.description), /Image generation and conversational editing/);
  assert.equal(fixture.data.usage_prices.length, 7);
  assert.ok(fixture.data.usage_prices.every(row => row.model_id === 3 && row.currency === 'USD'));
  assert.deepEqual(fixture.data.models.find(row => row.id === 4), original.models[1]);
  assert.deepEqual(await seedNanoBanana3(fixture.tx, true), []);
  const rate = fixture.data.usage_prices[0];
  Object.assign(rate, { is_available: false, availability_locked: true, plan_id: null });
  await seedNanoBanana3(fixture.tx, true);
  assert.equal(rate.is_available, false);
  assert.equal(rate.plan_id, null);
  rate.last_verified = '2026-12-15';
  await assert.rejects(seedNanoBanana3(fixture.tx), /Newer evidence/);
});

test('default manual CLI stays offline even with unusable DB credentials', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-14-nano-banana-3.ts'], {
    env: { ...process.env, DATABASE_URL: 'postgres://invalid:invalid@127.0.0.1:1/no' }, encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /OFFLINE synthetic preview/);
});
