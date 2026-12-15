import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fakeSeedTx } from './fake-seed-tx';
import { officialChannel, seedAstraStandard, SLUG, SOURCE, VERIFIED_AT } from './catalog-2026-12-15-astra-standard';

function fixture() {
  return fakeSeedTx({
    providers: [{ id: 1, slug: 'openai', type: 'official' }, { id: 2, slug: 'openrouter', type: 'aggregator' }],
    models: [{ id: 10, slug: SLUG, name: 'GPT-6.2 Astra', description: 'Keep description', provider_ids: [1, 2] }, { id: 11, slug: 'gpt-6.2-sol' }],
    api_channel_prices: [
      { id: 20, model_id: 10, provider_id: 1, input_price_per_1m: '24', output_price_per_1m: '120', cached_input_price_per_1m: '1.2',
        currency: 'USD', price_unit: 'per_1m_tokens', last_verified: '2026-12-14T00:00:00Z', is_available: false, availability_locked: true },
      { id: 21, model_id: 10, provider_id: 2, input_price_per_1m: 24, notes: 'Keep reseller' },
      { id: 22, model_id: 11, provider_id: 1, input_price_per_1m: 2, notes: 'Keep other model' },
    ],
    api_channel_price_variants: [{ id: 30, model_id: 10, provider_id: 1, variant_key: 'ultrafast', input_price_per_1m: 24 }],
  });
}

test('Astra official seed has dated Standard short-context prices and explains Ultrafast', () => {
  const row = officialChannel();
  assert.deepEqual([row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m], [8, 40, 0.4]);
  assert.equal(row.last_verified.toISOString(), '2026-12-15T00:00:00.000Z');
  assert.equal(row.currency, 'USD');
  assert.equal(row.price_unit, 'per_1m_tokens');
  assert.match(row.notes, /Standard short-context.*272K/);
  assert.match(row.notes, /Ultrafast is \$24.00\/\$120.00\/\$1.20/);
  assert.ok(row.notes.includes(SOURCE));
});

test('offline preview is read-only; in-memory update is scoped, idempotent and preserves availability locks', async () => {
  const f = fixture();
  const before = structuredClone(f.data);
  const preview = await seedAstraStandard(f.tx);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.equal(preview.length, 1);
  assert.equal(preview[0].target, `${SLUG}/openai`);
  assert.deepEqual(preview[0].changes.input_price_per_1m, { from: '24', to: 8 });
  assert.deepEqual(await seedAstraStandard(f.tx, true), preview);
  assert.equal(f.writes(), 1);
  assert.deepEqual(await seedAstraStandard(f.tx, true), []);
  assert.equal(f.writes(), 1);
  const channel = f.data.api_channel_prices[0];
  assert.equal(channel.is_available, false);
  assert.equal(channel.availability_locked, true);
  assert.equal(channel.last_verified, VERIFIED_AT);
  assert.deepEqual(f.data.models, before.models);
  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.api_channel_prices.slice(1), before.api_channel_prices.slice(1));
  assert.deepEqual(f.data.api_channel_price_variants, before.api_channel_price_variants);
});

test('missing, ambiguous, nonofficial or newer records stop before any write', async () => {
  const cases = [
    (f: ReturnType<typeof fixture>) => { f.data.providers = []; },
    (f: ReturnType<typeof fixture>) => { f.data.providers.push({ ...f.data.providers[0], id: 3 }); },
    (f: ReturnType<typeof fixture>) => { f.data.providers[0].type = 'aggregator'; },
    (f: ReturnType<typeof fixture>) => { f.data.models = []; },
    (f: ReturnType<typeof fixture>) => { f.data.models.push({ ...f.data.models[0], id: 12 }); },
    (f: ReturnType<typeof fixture>) => { f.data.api_channel_prices = []; },
    (f: ReturnType<typeof fixture>) => { f.data.api_channel_prices.push({ ...f.data.api_channel_prices[0], id: 23 }); },
    (f: ReturnType<typeof fixture>) => { f.data.api_channel_prices[0].last_verified = '2026-12-16'; },
  ];
  for (const mutate of cases) {
    const f = fixture();
    mutate(f);
    await assert.rejects(seedAstraStandard(f.tx, true), /Missing or ambiguous|official\/producer|Newer OpenAI channel/);
    assert.equal(f.writes(), 0);
  }
});

test('manual command defaults to offline preview even when DATABASE_URL is set', () => {
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-15-astra-standard.ts', ...args], {
      encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'invalid://offline-preview-must-not-connect' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE synthetic preview; no database connection or writes/);
    assert.match(result.stdout, /gpt-6.2-astra\/openai/);
    assert.match(result.stdout, /"to": 8/);
  }
});
