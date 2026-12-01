import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { effectivePrice, type ScheduledChannelPrice } from '../../src/lib/effective-price';
import { limitedTimeOffer } from '../../src/lib/limited-time-offer';
import {
  OPENROUTER_API, OPENROUTER_NOTE, OPENROUTER_SOURCE, PRODUCTION_SHAPED_DRY_RUN,
  SEED_ID, TARGETS, VERIFIED_AT, VERTEX_SOURCE, productionShapedFixture,
  seedStepCounts, seedVertexCacheOrBatch, vertexCacheOrBatchSeedOptions,
} from './catalog-2026-12-01-vertex-cache-or-batch';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const cliPath = `scripts/seed-${SEED_ID}.ts`;
const prices = (row: FakeRow) => [row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m];
const channelRow = (row: FakeRow) => row as FakeRow & ScheduledChannelPrice;
const now = new Date('2026-12-01T12:41:00Z');

test('dated manual seed has exactly the three verified identities and official evidence', () => {
  assert.equal(SEED_ID, 'catalog-2026-12-01-vertex-cache-or-batch');
  assert.equal(VERIFIED_AT.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.deepEqual(TARGETS, [
    { provider: 'vertex-ai', model: 'gemini-4-argon' },
    { provider: 'vertex-ai', model: 'gemini-4-carbon' },
    { provider: 'openrouter', model: 'gemini-4-carbon-batch' },
  ]);
  assert.equal(VERTEX_SOURCE, 'https://cloud.google.com/model-garden/pricing');
  assert.equal(OPENROUTER_SOURCE, 'https://openrouter.ai/google/gemini-4-carbon%3Abatch');
  assert.equal(OPENROUTER_API, 'https://openrouter.ai/api/v1/models');
  assert.match(OPENROUTER_NOTE, /Verified 2026-12-01.*\$1.*\$5.*\$0.05/);
  assert.match(OPENROUTER_NOTE, /no cutoff/);
});

test('npm wiring and CLI preserve offline default, explicit rollback rehearsal, and opt-in commit', () => {
  assert.deepEqual(vertexCacheOrBatchSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(vertexCacheOrBatchSeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(vertexCacheOrBatchSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(vertexCacheOrBatchSeedOptions(['--dry-run', '--db']), { apply: false, db: true });
  assert.deepEqual(vertexCacheOrBatchSeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--apply', '--dry-run'], ['--force'], ['--apply=true'], ['--unknown']]) {
    assert.throws(() => vertexCacheOrBatchSeedOptions(args), /Usage/);
  }
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts[`seed:${SEED_ID}`], `tsx ${cliPath}`);
  assert.equal(pkg.scripts[`seed:${SEED_ID}:apply`], `tsx ${cliPath} --apply`);
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /2026-12-01-vertex-cache-or-batch/);
  const cli = read(cliPath);
  for (const phrase of ['Manual only', 'OFFLINE fakeSeedTx rehearsal', 'ROLLBACK', 'explicitly supplied DATABASE_URL',
    'Only --apply', 'No .env files are loaded', '批准 apply seed']) assert.ok(cli.includes(phrase), phrase);
  assert.doesNotMatch(cli, /postgres-admin|dotenv|\.env\.local/);
  assert.match(cli, /runRehearsable\(sql, apply, tx => seedVertexCacheOrBatch\(tx as unknown as typeof sql, true\)\)/);
  assert.match(cli, /runRehearsable\(offlineSql, false/);

  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', cliPath, ...args], {
      cwd: new URL('../../', import.meta.url), encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: 'invalid-do-not-connect' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE fakeSeedTx rehearsal/);
    assert.match(result.stdout, /NOT a production dry-run/);
    assert.match(result.stdout, /"api_channel_prices":\s*\{\s*"insert": 0,\s*"update": 3/);
  }
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const result = spawnSync(process.execPath, ['--import', 'tsx', cliPath, '--db'], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', env,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires an explicit DATABASE_URL; no .env files are loaded/);
});

test('preview is read-only; production-shaped writes repair cache and remove the inferred OpenRouter schedule', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  const before = structuredClone(f.data);
  assert.deepEqual(prices(effectivePrice(channelRow(f.data.api_channel_prices[2]), now)), [2, 10, 0.1], 'reproduces expired English quote');
  const preview = await seedVertexCacheOrBatch(f.tx);
  assert.deepEqual(seedStepCounts(preview), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.deepEqual(await seedVertexCacheOrBatch(f.tx, true), preview);
  assert.equal(f.writes(), 3);
  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.models, before.models);
  assert.equal(f.data.api_channel_prices.length, 3);
  for (const index of [0, 1]) {
    const row = f.data.api_channel_prices[index];
    assert.deepEqual(prices(row), [4, 20, 0.2]);
    assert.equal(row.regular_cached_input_price_per_1m, 0.2);
    assert.deepEqual(Object.keys(preview[index].changes).sort(), [
      'cached_input_price_per_1m', 'last_verified', 'regular_cached_input_price_per_1m',
    ]);
  }
  const batch = f.data.api_channel_prices[2];
  assert.deepEqual(prices(batch), [1, 5, 0.05]);
  for (const key of ['promo_ends_at', 'regular_input_price_per_1m', 'regular_output_price_per_1m', 'regular_cached_input_price_per_1m']) {
    assert.equal(batch[key], null, key);
  }
  assert.equal(batch.notes, `${before.api_channel_prices[2].notes}\n${OPENROUTER_NOTE}`);
  for (const locale of ['en', 'zh']) for (const date of [now, new Date('2030-01-01T00:00:00Z')]) {
    assert.deepEqual(prices(effectivePrice(channelRow(batch), date)), [1, 5, 0.05]);
    assert.equal(limitedTimeOffer(channelRow(batch), date, locale), null, `${locale} has no invented limited-time offer`);
  }
  assert.deepEqual(await seedVertexCacheOrBatch(f.tx, true), []);
  assert.equal(f.writes(), 3, 'idempotent rerun does not refresh timestamps or append notes');
});

test('materialized regular OpenRouter prices and existing Vertex cache schedules are also repaired', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  Object.assign(f.data.api_channel_prices[0], { promo_ends_at: '2026-12-01T08:00:00Z',
    regular_input_price_per_1m: 4, regular_output_price_per_1m: 20 });
  Object.assign(f.data.api_channel_prices[1], { regular_cached_input_price_per_1m: 0.1 });
  Object.assign(f.data.api_channel_prices[2], { input_price_per_1m: 2, output_price_per_1m: 10, cached_input_price_per_1m: 0.1 });
  await seedVertexCacheOrBatch(f.tx, true);
  assert.deepEqual(prices(effectivePrice(channelRow(f.data.api_channel_prices[0]), now)), [4, 20, 0.2]);
  assert.deepEqual(prices(effectivePrice(channelRow(f.data.api_channel_prices[1]), now)), [4, 20, 0.2]);
  assert.deepEqual(prices(effectivePrice(channelRow(f.data.api_channel_prices[2]), now)), [1, 5, 0.05]);
  for (const row of f.data.api_channel_prices) {
    for (const key of Object.keys(row).filter(key => /price_per_1m$/.test(key))) {
      if (typeof row[key] === 'number') row[key] = String(row[key]);
    }
    row.last_verified = VERIFIED_AT.toISOString();
  }
  assert.deepEqual(await seedVertexCacheOrBatch(f.tx, true), [], 'postgres numeric strings remain idempotent');
  assert.equal(f.writes(), 3);
});

test('Google-direct, OpenRouter Standard/Argon Batch, other providers, variants, descriptions and availability survive intact', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  f.data.providers.push({ id: 3, slug: 'google', type: 'official' }, { id: 4, slug: 'vercel', type: 'aggregator' });
  f.data.models.push({ id: 13, slug: 'gemini-4-argon-batch' });
  for (const model of f.data.models) model.description = 'Existing description';
  const base = { currency: 'USD', price_unit: 'per_1m_tokens', input_price_per_1m: 4, output_price_per_1m: 20,
    cached_input_price_per_1m: 0.2, notes: 'Unrelated notes', is_available: true };
  const neighbors = [
    { ...base, id: 200, provider_id: 3, model_id: 10 },
    { ...base, id: 201, provider_id: 3, model_id: 11 },
    { ...base, id: 202, provider_id: 2, model_id: 10 },
    { ...base, id: 203, provider_id: 2, model_id: 11 },
    { ...base, id: 204, provider_id: 2, model_id: 13, input_price_per_1m: 1, output_price_per_1m: 5, cached_input_price_per_1m: 0.05 },
    { ...base, id: 205, provider_id: 4, model_id: 11 },
    { ...base, id: 206, provider_id: 1, model_id: 12 },
  ];
  f.data.api_channel_prices.push(...structuredClone(neighbors));
  f.data.api_channel_price_variants.push({ ...base, id: 300, provider_id: 1, model_id: 11, variant_kind: 'non_global' });
  for (const row of f.data.api_channel_prices.slice(0, 3)) {
    Object.assign(row, { is_available: false, availability_locked: true, data_for_discount: true });
  }
  const before = structuredClone(f.data);
  const steps = await seedVertexCacheOrBatch(f.tx, true);
  assert.deepEqual(seedStepCounts(steps), PRODUCTION_SHAPED_DRY_RUN);
  for (const table of Object.keys(f.data).filter(table => table !== 'api_channel_prices')) assert.deepEqual(f.data[table], before[table], table);
  assert.deepEqual(f.data.api_channel_prices.slice(3), neighbors);
  for (const [index, step] of steps.entries()) {
    const old = before.api_channel_prices[index];
    const row = f.data.api_channel_prices[index];
    for (const key of Object.keys(old).filter(key => !(key in step.changes))) assert.deepEqual(row[key], old[key], key);
    assert.equal(row.is_available, false);
    assert.equal(row.availability_locked, true);
  }
});

test('missing providers, models or channel rows are skipped without creating inventory', async () => {
  const empty = fakeSeedTx();
  assert.deepEqual(await seedVertexCacheOrBatch(empty.tx, true), []);
  assert.equal(empty.writes(), 0);
  for (const table of ['providers', 'models', 'api_channel_prices']) {
    const f = fakeSeedTx(productionShapedFixture());
    f.data[table].shift();
    const lengths = Object.fromEntries(Object.entries(f.data).map(([key, rows]) => [key, rows.length]));
    const steps = await seedVertexCacheOrBatch(f.tx, true);
    assert.equal(steps.length, table === 'providers' ? 1 : 2, table);
    assert.ok(steps.every(step => step.action === 'update'));
    assert.deepEqual(Object.fromEntries(Object.entries(f.data).map(([key, rows]) => [key, rows.length])), lengths);
  }
});

test('ambiguous identities and unexpected currency/unit fail before any writes', async () => {
  for (const table of ['providers', 'models', 'api_channel_prices']) {
    const f = fakeSeedTx(productionShapedFixture());
    f.data[table].push({ ...f.data[table].at(-1)!, id: 999 });
    await assert.rejects(seedVertexCacheOrBatch(f.tx, true), /Ambiguous/);
    assert.equal(f.writes(), 0, table);
  }
  for (const invalid of [{ currency: 'CNY' }, { price_unit: 'per_1k_tokens' }]) {
    const f = fakeSeedTx(productionShapedFixture());
    Object.assign(f.data.api_channel_prices[2], invalid);
    await assert.rejects(seedVertexCacheOrBatch(f.tx, true), /Unexpected currency\/unit/);
    assert.equal(f.writes(), 0, 'even the earlier valid Vertex updates were not written');
  }
});

test('serializable offline rehearsal runs the three writes and rolls them back', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  const before = structuredClone(f.data);
  const sql = {
    async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
      assert.equal(isolation, 'isolation level serializable');
      try { return await work(f.tx); }
      catch (error) { Object.assign(f.data, structuredClone(before)); throw error; }
    },
  };
  const steps = await runRehearsable(sql, false, tx => seedVertexCacheOrBatch(tx, true));
  assert.deepEqual(seedStepCounts(steps), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 3);
  assert.deepEqual(f.data, before);
});
