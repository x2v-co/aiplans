import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { effectivePrice, type ScheduledChannelPrice } from '../../src/lib/effective-price';
import { limitedTimeOffer } from '../../src/lib/limited-time-offer';
import {
  OPENROUTER_API, OPENROUTER_NOTE, OPENROUTER_SOURCE, PRODUCTION_SHAPED_DRY_RUN,
  ARGON_DEPRECATION_NOTE, GOOGLE_SOURCE, SEED_ID, TARGETS, VERIFIED_AT, VERTEX_VERIFIED_AT, VERTEX_SOURCE, productionShapedFixture,
  seedStepCounts, seedVertexCacheOrBatch, vertexCacheOrBatchSeedOptions,
} from './catalog-2026-12-01-vertex-cache-or-batch';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const cliPath = `scripts/seed-${SEED_ID}.ts`;
const prices = (row: FakeRow) => [row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m];
const channelRow = (row: FakeRow) => row as FakeRow & ScheduledChannelPrice;
const now = new Date('2026-12-01T12:41:00Z');

function assertArgonDeprecation(value: unknown) {
  const text = String(value);
  assert.match(text, /Verified 2026-12-03: Gemini 4 Argon .* is deprecated/);
  assert.match(text, /Effective December 15, 2026, it will no longer be available to select in Google AI Studio/);
  assert.match(text, /API requests to `gemini-4-argon` will automatically route to Gemini 4 Carbon \(`gemini-4-carbon`\) at Gemini 4 Carbon rates/);
  assert.match(text, /December 15, 2026 as the earliest possible shutdown date/);
  assert.match(text, /communicate the exact shutdown date to users with advance notice/);
  assert.match(text, /faster responses and lower per-turn token spend, consider Gemini 4 Neon \(`gemini-4-neon`\)/);
  assert.match(text, /input \$3.00 \/ output \$15.00 \(including thinking tokens\) \/ cache \$0.15 per 1M tokens, implicit caching only/);
  assert.match(text, /Contributor Tier eligibility is managed separately and does not transfer automatically through the redirect/);
  assert.match(text, /invite-only private preview/);
  assert.match(text, /supported-models table currently lists only Gemini 4 Argon and Gemini 4 Hydrogen, not Carbon or Neon/);
  for (const source of ['pricing#gemini-4-argon', 'pricing#gemini-4-neon', 'deprecations', 'logs-policy#contributor-tier']) {
    assert.ok(text.includes(`https://aistudio.google.com/docs/${source}`), source);
  }
  assert.equal(text.split(ARGON_DEPRECATION_NOTE).length - 1, 1, 'exactly one appended verification paragraph');
}

test('manual seed has the verified repair and copy identities and official evidence', () => {
  assert.equal(SEED_ID, 'catalog-2026-12-01-vertex-cache-or-batch');
  assert.equal(VERIFIED_AT.toISOString(), '2026-12-02T00:00:00.000Z');
  assert.equal(VERTEX_VERIFIED_AT.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.deepEqual(TARGETS, [
    { provider: 'vertex-ai', model: 'gemini-4-argon' },
    { provider: 'vertex-ai', model: 'gemini-4-carbon' },
    { provider: 'openrouter', model: 'gemini-4-carbon-batch' },
    { provider: 'google', model: 'gemini-4-carbon' },
    { provider: 'google', model: 'gemini-4-argon' },
  ]);
  assert.equal(VERTEX_SOURCE, 'https://cloud.google.com/model-garden/pricing');
  assert.equal(OPENROUTER_SOURCE, 'https://openrouter.ai/google/gemini-4-carbon%3Abatch');
  assert.equal(OPENROUTER_API, 'https://openrouter.ai/api/v1/models');
  assert.match(OPENROUTER_NOTE, /Verified 2026-12-02.*\$2.*\$10.*\$0.10/);
  assert.match(OPENROUTER_NOTE, /no published cutoff/);
  assert.match(OPENROUTER_NOTE, /Google official Batch agrees/);
  assert.ok(OPENROUTER_NOTE.includes(GOOGLE_SOURCE));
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
    assert.match(result.stdout, /"models":\s*\{\s*"insert": 0,\s*"update": 2/);
    assert.match(result.stdout, /five existing channel updates and two model description updates/);
    assert.ok(result.stdout.includes(OPENROUTER_NOTE));
    assert.ok(result.stdout.includes(ARGON_DEPRECATION_NOTE));
    assert.match(result.stdout, /"api_channel_prices":\s*\{\s*"insert": 0,\s*"update": 5/);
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
  assert.equal(f.writes(), 7);
  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.models[2], before.models[2]);
  assert.equal(f.data.models[0].description, `${before.models[0].description}\n\n${ARGON_DEPRECATION_NOTE}`);
  assertArgonDeprecation(f.data.models[0].description);
  assert.equal(f.data.api_channel_prices.length, 5);
  for (const index of [0, 1]) {
    const row = f.data.api_channel_prices[index];
    assert.deepEqual(prices(row), [4, 20, 0.2]);
    assert.equal(row.regular_cached_input_price_per_1m, 0.2);
    assert.deepEqual(Object.keys(preview[index].changes).sort(), [
      'cached_input_price_per_1m', 'last_verified', 'regular_cached_input_price_per_1m',
    ]);
  }
  const batch = f.data.api_channel_prices[2];
  assert.deepEqual(prices(batch), [2, 10, 0.1]);
  for (const key of ['promo_ends_at', 'regular_input_price_per_1m', 'regular_output_price_per_1m', 'regular_cached_input_price_per_1m']) {
    assert.equal(batch[key], null, key);
  }
  assert.equal(batch.notes, `${before.api_channel_prices[2].notes}\n${OPENROUTER_NOTE}`);
  const description = String(f.data.models[1].description);
  assert.match(description, /The introductory period has ended/);
  assert.match(description, /Official Google currently lists only the Standard price of input \$4 \/ output \$20 \/ cache \$0.20/);
  assert.doesNotMatch(description, /Introductory Standard|through 2026-11-30|promo_ends_at|Pacific midnight|no timezone/);
  for (const line of String(before.models[1].description).split('\n').filter(line =>
    !line.includes('Introductory Standard') && !line.startsWith('Standard per 1M tokens:'))) {
    assert.ok(description.includes(line), `retains ${line}`);
  }
  assert.match(description, /Fairwind remains the cyber-access program and is not the only access path/);
  assert.match(description, /Verified 2026-12-02.*https:\/\/ai.google.dev\/gemini-api\/docs\/pricing/);
  assert.match(description, /OpenRouter standard \(non-batch\).*\$4.*\$20.*\$0.20/);
  for (const index of [3, 4]) {
    const row = f.data.api_channel_prices[index];
    const old = before.api_channel_prices[index];
    const step = preview.find(step => step.target === `google/${index === 3 ? 'gemini-4-carbon' : 'gemini-4-argon'}`)!;
    assert.deepEqual(Object.keys(step.changes), ['notes'], 'official Google price fields are never written');
    for (const key of Object.keys(old).filter(key => key !== 'notes')) assert.deepEqual(row[key], old[key], key);
    const notes = String(row.notes);
    assert.match(notes, /The introductory period has ended/);
    assert.match(notes, /Standard price of input \$4 \/ output \$20 \/ cache \$0.20/);
    assert.match(notes, /Batch and Flex currently \$2\s*\/\s*\$10\s*\/\s*(?:cache )?\$0.10/);
    assert.match(notes, /Priority currently \$7.20\s*\/\s*\$36\s*\/\s*(?:cache )?\$0.36/);
    assert.doesNotMatch(notes, /Introductory Standard|through 2026-11-30|then \$2|->|promo_ends_at|Pacific midnight|no timezone/);
    assert.match(notes, /Verified 2026-12-02/);
    assert.match(notes, /(?:Implicit caching only|Cache is implicit only)/);
  }
  assert.ok(String(f.data.api_channel_prices[4].notes).includes(String(before.models[0].description)), 'keeps Argon AI Pro note');
  assertArgonDeprecation(f.data.api_channel_prices[4].notes);
  assert.doesNotMatch(String(f.data.api_channel_prices[3].notes), /deprecated|Verified 2026-12-03/);
  assert.doesNotMatch(description, /deprecated|Verified 2026-12-03/);
  for (const locale of ['en', 'zh']) for (const date of [new Date('2026-11-30T12:00:00Z'), now, new Date('2030-01-01T00:00:00Z')]) {
    assert.deepEqual(prices(effectivePrice(channelRow(batch), date)), [2, 10, 0.1]);
    assert.equal(limitedTimeOffer(channelRow(batch), date, locale), null, `${locale} has no invented limited-time offer`);
  }
  const after = structuredClone(f.data);
  assert.deepEqual(await seedVertexCacheOrBatch(f.tx, true), []);
  assert.deepEqual(f.data, after, 'idempotent rerun preserves notes and timestamps');
  assert.equal(f.writes(), 7, 'idempotent rerun does not refresh timestamps or append notes');
});

test('replaces the prior #405 OpenRouter note cleanly, including already-cleared schedules', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  const batch = f.data.api_channel_prices[2];
  Object.assign(batch, {
    promo_ends_at: null, regular_input_price_per_1m: null, regular_output_price_per_1m: null,
    regular_cached_input_price_per_1m: null,
    notes: 'Keep original source.\nVerified 2026-12-01: OpenRouter google/gemini-4-carbon:batch currently lists input $1 / output $5 / cache-read $0.05 per 1M tokens. Sources: evening capture\nKeep other facts.',
  });
  await seedVertexCacheOrBatch(f.tx, true);
  assert.deepEqual(prices(batch), [2, 10, 0.1]);
  assert.equal(batch.notes, `Keep original source.\nKeep other facts.\n${OPENROUTER_NOTE}`);
  assert.doesNotMatch(String(batch.notes), /Verified 2026-12-01|\$1 \/ output \$5/);
  assert.deepEqual(await seedVertexCacheOrBatch(f.tx, true), []);
});

test('Argon deprecation append follows introductory repair and preserves existing description facts', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  const argon = f.data.models[0];
  const original = String(argon.description);
  argon.description = `${original}\n${f.data.models[1].description}`;
  const steps = await seedVertexCacheOrBatch(f.tx, true);
  assert.equal(steps.filter(step => step.table === 'models').length, 2);
  assert.ok(String(argon.description).includes(original));
  assert.match(String(argon.description), /The introductory period has ended/);
  assert.match(String(argon.description), /OpenRouter standard \(non-batch\) google\/gemini-4-argon/);
  assert.doesNotMatch(String(argon.description), /through 2026-11-30|promo_ends_at/);
  assertArgonDeprecation(argon.description);
  assert.deepEqual(await seedVertexCacheOrBatch(f.tx, true), []);
});

test('already-repaired intro notes receive the append independently of an existing description paragraph', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  await seedVertexCacheOrBatch(f.tx, true);
  const argon = f.data.api_channel_prices[4];
  const repairedIntro = String(argon.notes).replace(`\n\n${ARGON_DEPRECATION_NOTE}`, '');
  argon.notes = repairedIntro;
  const before = structuredClone(f.data);
  const steps = await seedVertexCacheOrBatch(f.tx, true);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].target, 'google/gemini-4-argon');
  assert.deepEqual(Object.keys(steps[0].changes), ['notes']);
  assert.equal(argon.notes, `${repairedIntro}\n\n${ARGON_DEPRECATION_NOTE}`);
  assert.match(String(argon.notes), /The introductory period has ended/);
  assert.match(String(argon.notes), /OpenRouter standard \(non-batch\) google\/gemini-4-argon/);
  assertArgonDeprecation(argon.notes);
  for (const key of Object.keys(argon).filter(key => !['notes', 'updated_at'].includes(key))) {
    assert.deepEqual(argon[key], before.api_channel_prices[4][key], key);
  }
  assert.deepEqual(f.data.models, before.models);
  const after = structuredClone(f.data);
  assert.deepEqual(await seedVertexCacheOrBatch(f.tx, true), []);
  assert.deepEqual(f.data, after);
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
  assert.deepEqual(prices(effectivePrice(channelRow(f.data.api_channel_prices[2]), now)), [2, 10, 0.1]);
  for (const row of f.data.api_channel_prices) {
    for (const key of Object.keys(row).filter(key => /price_per_1m$/.test(key))) {
      if (typeof row[key] === 'number') row[key] = String(row[key]);
    }
    if ([100, 101].includes(row.id)) row.last_verified = VERTEX_VERIFIED_AT.toISOString();
    if (row.id === 102) row.last_verified = VERIFIED_AT.toISOString();
  }
  assert.deepEqual(await seedVertexCacheOrBatch(f.tx, true), [], 'postgres numeric strings remain idempotent');
  assert.equal(f.writes(), 7);
  assertArgonDeprecation(f.data.api_channel_prices[4].notes);
  assertArgonDeprecation(f.data.models[0].description);
});

test('Argon append preserves Google prices, other providers, variants, unrelated descriptions and availability', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  f.data.providers.push({ id: 4, slug: 'vercel', type: 'aggregator' });
  f.data.api_channel_prices = f.data.api_channel_prices.slice(0, 3);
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
  assert.deepEqual(seedStepCounts(steps), { api_channel_prices: { insert: 0, update: 4 }, models: { insert: 0, update: 1 } });
  for (const table of Object.keys(f.data).filter(table => !['api_channel_prices', 'models'].includes(table))) assert.deepEqual(f.data[table], before[table], table);
  assert.deepEqual(f.data.models.slice(1), before.models.slice(1));
  assert.equal(f.data.models[0].description, `Existing description\n\n${ARGON_DEPRECATION_NOTE}`);
  assert.deepEqual(f.data.api_channel_prices.slice(4), neighbors.slice(1));
  assert.equal(f.data.api_channel_prices[3].notes, `Unrelated notes\n\n${ARGON_DEPRECATION_NOTE}`);
  for (const index of [0, 1, 2, 3]) {
    const step = steps.filter(step => step.table === 'api_channel_prices')[index];
    const old = before.api_channel_prices[index];
    const row = f.data.api_channel_prices[index];
    for (const key of Object.keys(old).filter(key => !(key in step.changes))) assert.deepEqual(row[key], old[key], key);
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
    assert.equal(steps.length, table === 'api_channel_prices' ? 6 : table === 'providers' ? 5 : 4, table);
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

test('serializable offline rehearsal runs all seven writes and rolls them back', async () => {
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
  assert.equal(f.writes(), 7);
  assert.deepEqual(f.data, before);
});
