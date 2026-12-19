import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fakeSeedTx } from './fake-seed-tx';
import {
  geminiHeliumOfficialSeedOptions,
  NOTE,
  NOTE_ZH,
  officialChannel,
  PROVIDER_SLUG,
  seedGeminiHeliumOfficial,
  SLUG,
  SOURCE,
  VERIFIED_AT,
} from './catalog-2026-12-19-gemini-helium-official';

function fixture(options: { providerType?: string; existingGoogleChannel?: Record<string, unknown> } = {}) {
  const channels: Array<Record<string, unknown> & { id: number }> = [
    { id: 21, model_id: 10, provider_id: 2, input_price_per_1m: 1.5, output_price_per_1m: 7.5, notes: 'Keep OpenRouter' },
    { id: 22, model_id: 10, provider_id: 3, input_price_per_1m: 1.5, output_price_per_1m: 7.5, notes: 'Keep Vertex AI' },
    { id: 23, model_id: 11, provider_id: 1, input_price_per_1m: 4, output_price_per_1m: 20, notes: 'Keep other model' },
  ];
  if (options.existingGoogleChannel) {
    channels.unshift({ id: 20, model_id: 10, provider_id: 1, ...options.existingGoogleChannel });
  }
  return fakeSeedTx({
    providers: [
      { id: 1, slug: PROVIDER_SLUG, type: options.providerType ?? 'official' },
      { id: 2, slug: 'openrouter', type: 'aggregator' },
      { id: 3, slug: 'vertex-ai', type: 'cloud' },
    ],
    models: [
      { id: 10, slug: SLUG, name: 'Gemini Helium', description: 'Keep description', provider_ids: [2, 3] },
      { id: 11, slug: 'gemini-4-carbon' },
    ],
    api_channel_prices: channels,
  });
}

test('officialChannel encodes verified Standard rates and bilingual tier/context notes', () => {
  const row = officialChannel(10, 1);
  assert.equal(row.model_id, 10);
  assert.equal(row.provider_id, 1);
  assert.deepEqual(
    [row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m],
    [1.5, 7.5, 0.075],
  );
  assert.equal(row.currency, 'USD');
  assert.equal(row.price_unit, 'per_1m_tokens');
  assert.equal(row.is_available, true);
  assert.equal(row.last_verified.toISOString(), '2026-12-19T00:00:00.000Z');
  assert.equal(row.notes, `${NOTE_ZH}\n${NOTE}`);
  assert.match(row.notes, /1M/);
  assert.match(row.notes, /隐式缓存/);
  assert.match(row.notes, /implicit caching only/);
  assert.match(row.notes, /Batch & Flex.*\$0\.75\/\$3\.75\/\$0\.0375/);
  assert.match(row.notes, /Priority.*\$2\.70\/\$13\.50\/\$0\.135/);
  assert.ok(row.notes.includes(SOURCE));
});

test('inserts Google official channel when missing, preserves other channels, and re-runs as idempotent no-op', async () => {
  const f = fixture({ providerType: 'producer' });
  const before = structuredClone(f.data);
  const preview = await seedGeminiHeliumOfficial(f.tx);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.equal(preview.length, 1);
  assert.equal(preview[0].table, 'api_channel_prices');
  assert.equal(preview[0].action, 'insert');
  assert.equal(preview[0].target, `${SLUG}/${PROVIDER_SLUG}`);
  assert.deepEqual(preview[0].changes.input_price_per_1m, { from: null, to: 1.5 });
  assert.deepEqual(preview[0].changes.output_price_per_1m, { from: null, to: 7.5 });
  assert.deepEqual(preview[0].changes.cached_input_price_per_1m, { from: null, to: 0.075 });

  const now = new Date('2026-12-19T12:00:00Z');
  const applied = await seedGeminiHeliumOfficial(f.tx, true, now);
  assert.deepEqual(applied, preview);
  assert.equal(f.writes(), 1);
  assert.equal(f.data.api_channel_prices.length, before.api_channel_prices.length + 1);
  const inserted = f.data.api_channel_prices.find(r => r.model_id === 10 && r.provider_id === 1)!;
  assert.equal(inserted.input_price_per_1m, 1.5);
  assert.equal(inserted.output_price_per_1m, 7.5);
  assert.equal(inserted.cached_input_price_per_1m, 0.075);
  assert.equal(inserted.currency, 'USD');
  assert.equal(inserted.price_unit, 'per_1m_tokens');
  assert.equal(inserted.is_available, true);
  assert.equal(inserted.last_verified, VERIFIED_AT);
  assert.equal(inserted.updated_at, now);

  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.models, before.models);
  assert.deepEqual(f.data.api_channel_prices.slice(0, 3), before.api_channel_prices);

  assert.deepEqual(await seedGeminiHeliumOfficial(f.tx, true, now), []);
  assert.equal(f.writes(), 1);
});

test('idempotent no-op when existing Google channel already matches (including numeric string columns)', async () => {
  const f = fixture({
    existingGoogleChannel: {
      input_price_per_1m: '1.50',
      output_price_per_1m: '7.5',
      cached_input_price_per_1m: '0.075',
      currency: 'USD',
      price_unit: 'per_1m_tokens',
      is_available: true,
      last_verified: '2026-12-19T00:00:00Z',
      notes: `${NOTE_ZH}\n${NOTE}`,
    },
  });
  const before = structuredClone(f.data);
  assert.deepEqual(await seedGeminiHeliumOfficial(f.tx, true), []);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
});

test('updates existing older Google channel in place and preserves manual availability lock', async () => {
  const f = fixture({
    existingGoogleChannel: {
      input_price_per_1m: '2.0',
      output_price_per_1m: '10.0',
      cached_input_price_per_1m: '0.1',
      currency: 'USD',
      price_unit: 'per_1m_tokens',
      is_available: false,
      availability_locked: true,
      last_verified: '2026-12-18T00:00:00Z',
      notes: 'Old notes',
    },
  });
  const before = structuredClone(f.data);
  const preview = await seedGeminiHeliumOfficial(f.tx);
  assert.equal(f.writes(), 0);
  assert.equal(preview.length, 1);
  assert.equal(preview[0].action, 'update');
  assert.deepEqual(preview[0].changes.input_price_per_1m, { from: '2.0', to: 1.5 });
  assert.equal(preview[0].changes.is_available, undefined);

  assert.deepEqual(await seedGeminiHeliumOfficial(f.tx, true), preview);
  assert.equal(f.writes(), 1);
  assert.equal(f.data.api_channel_prices.length, before.api_channel_prices.length);
  const updated = f.data.api_channel_prices[0];
  assert.equal(updated.id, 20);
  assert.equal(updated.input_price_per_1m, 1.5);
  assert.equal(updated.output_price_per_1m, 7.5);
  assert.equal(updated.cached_input_price_per_1m, 0.075);
  assert.equal(updated.is_available, false);
  assert.equal(updated.availability_locked, true);
  assert.equal(updated.last_verified, VERIFIED_AT);
  assert.deepEqual(f.data.api_channel_prices.slice(1), before.api_channel_prices.slice(1));

  assert.deepEqual(await seedGeminiHeliumOfficial(f.tx, true), []);
  assert.equal(f.writes(), 1);
});

test('aborts with zero writes when existing Google channel has newer last_verified', async () => {
  for (const newer of ['2026-12-20', '2026-12-19T00:00:01Z', new Date('2026-12-19T00:00:00.500Z')]) {
    const f = fixture({
      existingGoogleChannel: {
        input_price_per_1m: 1.5,
        output_price_per_1m: 7.5,
        cached_input_price_per_1m: 0.075,
        currency: 'USD',
        price_unit: 'per_1m_tokens',
        is_available: true,
        last_verified: newer,
      },
    });
    await assert.rejects(seedGeminiHeliumOfficial(f.tx, true), /Newer Google channel evidence/);
    assert.equal(f.writes(), 0);
  }
});

test('missing, ambiguous, or non-official records abort before any write', async () => {
  const cases: Array<{ mutate: (f: ReturnType<typeof fixture>) => void; error: RegExp }> = [
    { mutate: f => { f.data.providers = f.data.providers.filter(p => p.slug !== PROVIDER_SLUG); }, error: /Missing or ambiguous providers\/google/ },
    { mutate: f => { f.data.providers.push({ id: 9, slug: PROVIDER_SLUG, type: 'official' }); }, error: /Missing or ambiguous providers\/google/ },
    { mutate: f => { f.data.providers[0].type = 'aggregator'; }, error: /Google provider must be official\/producer/ },
    { mutate: f => { f.data.models = f.data.models.filter(m => m.slug !== SLUG); }, error: /Missing or ambiguous models\/~google-gemini-helium-latest/ },
    { mutate: f => { f.data.models.push({ id: 12, slug: SLUG }); }, error: /Missing or ambiguous models\/~google-gemini-helium-latest/ },
    {
      mutate: f => {
        f.data.api_channel_prices.push(
          { id: 30, model_id: 10, provider_id: 1 },
          { id: 31, model_id: 10, provider_id: 1 },
        );
      },
      error: /Ambiguous Google channel/,
    },
  ];
  for (const { mutate, error } of cases) {
    const f = fixture();
    mutate(f);
    await assert.rejects(seedGeminiHeliumOfficial(f.tx, true), error);
    assert.equal(f.writes(), 0);
  }
});

test('CLI option parsing validates dry-run, db, apply, and rejects invalid combinations', () => {
  assert.deepEqual(geminiHeliumOfficialSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(geminiHeliumOfficialSeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(geminiHeliumOfficialSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(geminiHeliumOfficialSeedOptions(['--dry-run', '--db']), { apply: false, db: true });
  assert.deepEqual(geminiHeliumOfficialSeedOptions(['--apply']), { apply: true, db: true });
  assert.deepEqual(geminiHeliumOfficialSeedOptions(['--apply', '--db']), { apply: true, db: true });
  for (const invalid of [
    ['--apply', '--dry-run'],
    ['--apply', '--dry-run', '--db'],
    ['--unknown'],
    ['--apply=true'],
    ['foo'],
  ]) {
    assert.throws(() => geminiHeliumOfficialSeedOptions(invalid), /Usage:/);
  }
});

test('manual CLI defaults to offline preview even with unusable DATABASE_URL and enforces explicit DATABASE_URL for --db/--apply', () => {
  const script = 'scripts/seed-catalog-2026-12-19-gemini-helium-official.ts';
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', script, ...args], {
      encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: 'invalid://offline-preview-must-not-connect' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE synthetic preview; no database connection or writes/);
    assert.match(result.stdout, /~google-gemini-helium-latest\/google/);
    assert.match(result.stdout, /"action": "insert"/);
    assert.match(result.stdout, /"to": 1\.5/);
  }

  const badFlag = spawnSync(process.execPath, ['--import', 'tsx', script, '--apply', '--dry-run'], {
    encoding: 'utf8',
  });
  assert.notEqual(badFlag.status, 0);
  assert.match(badFlag.stderr, /Usage:/);

  const envWithoutDb = { ...process.env };
  delete envWithoutDb.DATABASE_URL;
  for (const args of [['--db'], ['--apply']]) {
    const missingDb = spawnSync(process.execPath, ['--import', 'tsx', script, ...args], {
      encoding: 'utf8',
      env: envWithoutDb,
    });
    assert.notEqual(missingDb.status, 0);
    assert.match(missingDb.stderr, /Explicit DATABASE_URL required; no \.env loaded\./);
  }
});
