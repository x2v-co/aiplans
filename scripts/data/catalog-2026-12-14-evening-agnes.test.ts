import assert from 'node:assert/strict';
import test from 'node:test';
import { seedEvening } from './catalog-2026-12-14-evening-agnes';
import { SEED_MODELS, SEED_PROVIDERS, EVENING_CATALOG } from '../../src/lib/evening-agnes-2026-12-14';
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
  const dup = fixture(); dup.data.providers.push({ id: 98, slug: 'agnes', type: 'official' }, { id: 99, slug: 'agnes', type: 'official' });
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

test('Agnes has its own producer and 1080P per-second preview, without unsupported audio claims', () => {
  const i = EVENING_CATALOG[0];
  assert.equal(i.slug, 'agnes-video-3.0-preview'); assert.equal(i.providerSlug, 'agnes');
  assert.equal(i.status, 'preview'); assert.equal(i.resolutionTier, '1080P');
  assert.equal(i.billingUnit, 'per_second'); assert.equal(i.pricePerUnit, 0.08);
  assert.deepEqual(i.inputModalities, ['text']); assert.deepEqual(i.outputModalities, ['video']);
  assert.doesNotMatch(i.notes! + i.descriptionZh!, /带声音|with (?:sound|audio)/i);
  assert.equal(SEED_PROVIDERS[0].create, true);
});
