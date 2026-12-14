import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { NonLlmCatalog } from '../../src/components/non-llm-catalog';
import { QWEN_AUDIO_SLUG, QWEN_AUDIO_CATALOG } from '../../src/lib/qwen-audio-2026-12-14';
import { seedQwenAudio } from './catalog-2026-12-14-qwen-audio';
import { fakeSeedTx } from './fake-seed-tx';

test('audio understanding routes and international/domestic prices retain currency and unit', () => {
  const item = catalogForKind('voice-model').find(row => row.slug === QWEN_AUDIO_SLUG)!;
  assert.deepEqual(item.inputModalities, ['text', 'audio']);
  assert.deepEqual(item.outputModalities, ['text']);
  assert.equal(item.pricingUnit, 'per_1m_tokens');
  assert.equal(item.lastVerified, '2026-12-14');
  for (const locale of ['zh', 'en']) {
    const html = renderToStaticMarkup(createElement(NonLlmCatalog, { items: [item], locale }));
    assert.ok(html.includes(`/${locale}/voice-models/${QWEN_AUDIO_SLUG}`));
  }
  assert.match(item.notes!, /Singapore input \$0.9 \/ output \$0.41/);
  assert.match(item.notes!, /Beijing.*\$0.848 \/ \$0.382/);
  assert.match(item.notes!, /CNY\/1M tokens: input ¥6 \/ output ¥2.7/);
  assert.doesNotMatch(JSON.stringify(item), /6\.563|2\.99/);
});

test('offline preview, three regional plans, six exact rates, replay and unrelated identities', async () => {
  const fixture = fakeSeedTx({ providers: [{ id: 1, slug: 'qwen', type: 'official' }], model_offical: [], models: [{ id: 7, slug: 'unrelated' }] });
  const before = structuredClone(fixture.data);
  await seedQwenAudio(fixture.tx);
  assert.equal(fixture.writes(), 0);
  assert.deepEqual(fixture.data, before);
  await seedQwenAudio(fixture.tx, true);
  assert.deepEqual(fixture.data.models[0], before.models[0]);
  assert.equal(fixture.data.plans.length, 3);
  assert.deepEqual(fixture.data.usage_prices.map(row => [row.currency, row.price]), [['USD', 0.9], ['USD', 0.41], ['USD', 0.848], ['USD', 0.382], ['CNY', 6], ['CNY', 2.7]]);
  assert.ok(fixture.data.usage_prices.every(row => row.unit === 'per_1m_tokens'));
  assert.deepEqual(await seedQwenAudio(fixture.tx, true), []);
  const rate = fixture.data.usage_prices[0];
  Object.assign(rate, { is_available: false, availability_locked: true, plan_id: null });
  await seedQwenAudio(fixture.tx, true);
  assert.equal(rate.is_available, false);
  assert.equal(rate.plan_id, null);
  rate.last_verified = '2026-12-15';
  await assert.rejects(seedQwenAudio(fixture.tx), /Newer evidence/);
  fixture.data.models.push({ id: 8, slug: QWEN_AUDIO_SLUG });
  await assert.rejects(seedQwenAudio(fixture.tx), /ambiguous models/);
  assert.equal(QWEN_AUDIO_CATALOG.deferredDbSeed, true);
});
