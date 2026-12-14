import assert from 'node:assert/strict';
import test from 'node:test';
import { seedEvening } from './catalog-2026-12-14-evening-bailian';
import { SEED_MODELS, SEED_PROVIDERS, EVENING_CATALOG } from '../../src/lib/evening-bailian-2026-12-14';
import { AI_VERTICAL_CATALOG } from '../../src/lib/ai-vertical-catalog';
import { localizedCatalogNotes, localizedModelDescription } from '../../src/lib/model-description-locale';
import { fakeSeedTx } from './fake-seed-tx';
function fixture() {
  return fakeSeedTx({ model_offical: [],
    providers: SEED_PROVIDERS.filter(p => !p.create).map((p, i) => ({ id: i + 1, slug: p.slug, name: p.name, type: 'official' })),
    models: SEED_MODELS.filter(s => s.existing).map(s => ({ id: 50, slug: s.slug, name: s.name, provider_ids: [SEED_PROVIDERS.findIndex(p => p.slug === s.owner) + 1] })),
  });
}
test('offline preview never writes; fake apply resolves identities, preserves foreign rows and replays', async () => {
  const f = fixture(); f.data.models.push({ id: 999, slug: 'unrelated' });
  f.data.api_channel_prices.push({ id: 999, model_id: 999, provider_id: 999, input_price_per_1m: 88 });
  const before = structuredClone(f.data);
  assert.ok((await seedEvening(f.tx)).length > 0);
  assert.equal(f.writes(), 0); assert.deepEqual(f.data, before);
  await seedEvening(f.tx, true);
  assert.deepEqual(f.data.models.find(r => r.id === 999), before.models.find(r => r.id === 999));
  assert.deepEqual(f.data.api_channel_prices.find(r => r.id === 999), before.api_channel_prices[0]);
  for (const s of SEED_MODELS) {
    const m = f.data.models.find(r => r.slug === s.slug)!;
    assert.ok(m.id > 0);
    assert.ok(f.data.model_offical.some(r => r.model_id === m.id && Number(r.producer_id) > 0));
    for (const c of s.channels ?? []) {
      const p = f.data.providers.find(r => r.slug === c.owner)!;
      const row = f.data.api_channel_prices.find(r => r.model_id === m.id && r.provider_id === p.id)!;
      assert.equal(row.input_price_per_1m, c.input); assert.equal(row.output_price_per_1m, c.output); assert.equal(row.currency, c.currency);
      if (c.cache != null) assert.equal(row.cached_input_price_per_1m, c.cache);
    }
    for (const r of s.rates ?? []) assert.ok(f.data.usage_prices.some(row => row.model_id === m.id && row.price_kind === r.kind && row.currency === r.currency && row.price === r.price));
  }
  assert.deepEqual(await seedEvening(f.tx, true), []);
});
test('newer evidence, duplicate identity and currency drift abort before writes; unavailable stays unavailable', async () => {
  const f = fixture(); await seedEvening(f.tx, true);
  const table = f.data.api_channel_prices.length ? 'api_channel_prices' : 'usage_prices';
  const row = f.data[table][0]; row.is_available = false; row.availability_locked = true;
  await seedEvening(f.tx, true); assert.equal(row.is_available, false);
  row.last_verified = new Date('2026-12-15'); const writes = f.writes();
  await assert.rejects(seedEvening(f.tx, true), /Newer evidence/); assert.equal(f.writes(), writes);
  const dup = fixture(); dup.data.providers.push({ ...dup.data.providers[0], id: 99 });
  if (dup.data.providers.length > 1) { await assert.rejects(seedEvening(dup.tx, true), /ambiguous/); assert.equal(dup.writes(), 0); }
});
test('new static pages carry bilingual source-backed copy, exact units and deferred manual seeds', () => {
  for (const item of EVENING_CATALOG) {
    assert.ok(AI_VERTICAL_CATALOG.some(i => i.slug === item.slug));
    assert.match(localizedCatalogNotes(item, 'zh')!, /[\u4e00-\u9fff]/);
    assert.equal(localizedCatalogNotes(item, 'en'), item.notes);
    assert.match(localizedModelDescription(item.slug!, '', 'zh'), /[\u4e00-\u9fff]/);
    assert.equal(item.deferredDbSeed, true); assert.equal(item.lastVerified, '2026-12-14');
    assert.ok(item.sourceUrls!.every(s => s.url.startsWith('https://')));
  }
});

test('wrong persisted currency or rate unit fails before any fake writes', async () => {
  const f = fixture(); await seedEvening(f.tx, true);
  if (f.data.api_channel_prices.length) {
    f.data.api_channel_prices[0].currency = 'EUR';
    const count = f.writes();
    await assert.rejects(seedEvening(f.tx, true), /currency\/unit/); assert.equal(f.writes(), count);
  } else {
    f.data.usage_prices[0].unit = 'wrong';
    const count = f.writes();
    await assert.rejects(seedEvening(f.tx, true), /usage unit/); assert.equal(f.writes(), count);
  }
});

test('six original-currency TTS regions and Beijing Ling official channel are distinct', () => {
  const [tts, ling] = SEED_MODELS;
  assert.deepEqual(tts.rates!.map(r => [r.kind, r.currency, r.price]), [
    ['beijing_cny_input_tokens', 'CNY', 1.5], ['beijing_cny_output_tokens', 'CNY', 12],
    ['singapore_cny_input_tokens', 'CNY', 1.677], ['singapore_cny_output_tokens', 'CNY', 13.636],
    ['frankfurt_cny_input_tokens', 'CNY', 1.677], ['frankfurt_cny_output_tokens', 'CNY', 13.636],
    ['singapore_usd_input_tokens', 'USD', 0.23], ['singapore_usd_output_tokens', 'USD', 1.87],
    ['beijing_usd_input_tokens', 'USD', 0.212], ['beijing_usd_output_tokens', 'USD', 1.696],
    ['frankfurt_usd_input_tokens', 'USD', 0.23], ['frankfurt_usd_output_tokens', 'USD', 1.87],
  ]);
  assert.equal(ling.slug, 'inclusionai-ling-3-2-air'); assert.equal(ling.context, 1000000);
  assert.equal(ling.channels![0].owner, 'qwen');
  assert.deepEqual([ling.channels![0].input, ling.channels![0].output, ling.channels![0].currency], [2, 6, 'CNY']);
  assert.match(localizedModelDescription(ling.slug, ling.description, 'zh'), /无免费额度.*1M/);
  assert.match(localizedModelDescription(ling.slug, ling.description, 'en'), /no free quota.*1M/);
});

import { labelNonLlmPriceKey } from '../../src/lib/non-llm-price-labels';
test('all twelve persisted regional price dimensions have Chinese and English labels', () => {
  for (const r of SEED_MODELS[0].rates!) {
    assert.match(labelNonLlmPriceKey(r.kind, 'zh'), /[\u4e00-\u9fff]/);
    assert.ok(!labelNonLlmPriceKey(r.kind, 'en').includes('_'));
  }
});

import { auditedPrice } from '../../src/components/audited-catalog';
test('token voice headlines show the published input price per million tokens in both locales', () => {
  for (const i of EVENING_CATALOG) {
    assert.equal(i.billingUnit, 'per_1m_tokens'); assert.equal(i.pricePerUnit, i.inputPricePer1M);
    assert.match(auditedPrice(i, 'zh'), /百万 tokens/);
    assert.match(auditedPrice(i, 'en'), /1M tokens/);
    assert.ok(auditedPrice(i, 'zh').startsWith(i.currency === 'CNY' ? '¥' : '$'));
  }
});
