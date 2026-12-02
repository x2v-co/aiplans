import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  amazonErgoOfflineRows, amazonErgoSeedOptions, MODEL_SLUG, OFFICIAL_NOTES, OFFICIAL_QUOTES,
  PRODUCTION_SHAPED_DRY_RUN, REGION_NOTE, SAME_RATE_NOTE, SEED_ID, SEED_TABLES,
  seedAmazonErgoBedrock, seedStepCounts, SOURCE_URL, VERIFIED_AT,
} from './catalog-2026-12-02-amazon-ergo-bedrock';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const officialRows = (rows: FakeRow[], providerId = 40) => rows.filter(row => row.provider_id === providerId);

test('dated manual seed identity, npm wiring, safe CLI comments and deploy exclusion', () => {
  assert.equal(SEED_ID, 'catalog-2026-12-02-amazon-ergo-bedrock');
  assert.equal(MODEL_SLUG, 'amazon-ergo-1-0');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts[`seed:${SEED_ID}`], `tsx scripts/seed-${SEED_ID}.ts`);
  assert.equal(pkg.scripts[`seed:${SEED_ID}:apply`], `tsx scripts/seed-${SEED_ID}.ts --apply`);
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /2026-12-02-amazon-ergo-bedrock/);
  const cli = read(`scripts/seed-${SEED_ID}.ts`);
  for (const phrase of ['Manual only', 'Open-only: do not apply until approved', 'OFFLINE fakeSeedTx rehearsal',
    '--db rehearses real writes then ROLLBACK', 'explicitly supplied DATABASE_URL', 'Only --apply', 'No .env files are loaded']) {
    assert.ok(cli.includes(phrase), phrase);
  }
  assert.match(cli, /runRehearsable\(sql, apply, tx => seedAmazonErgoBedrock\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(cli, /postgres-admin|dotenv|\.env\.local/);
  assert.deepEqual(amazonErgoSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(amazonErgoSeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(amazonErgoSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(amazonErgoSeedOptions(['--dry-run', '--db']), { apply: false, db: true });
  assert.deepEqual(amazonErgoSeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--dry-run', '--apply'], ['--force'], ['--apply=true']]) assert.throws(() => amazonErgoSeedOptions(args), /Usage/);
});

test('default CLI stays offline even with an invalid database URL; --db requires explicit URL', () => {
  const env = { ...process.env, DATABASE_URL: 'invalid-do-not-connect' };
  const result = spawnSync(process.execPath, ['--import', 'tsx', `scripts/seed-${SEED_ID}.ts`], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', env,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /OFFLINE fakeSeedTx rehearsal/);
  assert.match(result.stdout, /NOT a production dry-run/);
  assert.match(result.stdout, /"api_channel_price_variants":\s*\{\s*"insert": 2,\s*"update": 0/);
  const noDbEnv: NodeJS.ProcessEnv = { ...process.env };
  delete noDbEnv.DATABASE_URL;
  const db = spawnSync(process.execPath, ['--import', 'tsx', `scripts/seed-${SEED_ID}.ts`, '--db'], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', env: noDbEnv,
  });
  assert.equal(db.status, 1);
  assert.match(db.stderr, /requires an explicit DATABASE_URL; no .env files are loaded/);
});

test('official evidence includes exact same-rate sentence, careful regional observation and both cache-write rates', () => {
  assert.equal(SOURCE_URL, 'https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-ergo-1-0.html');
  assert.equal(VERIFIED_AT.toISOString(), '2026-12-02T00:23:35.000Z');
  assert.equal(SAME_RATE_NOTE, 'Amazon Ergo-1.0 supports Standard (on-demand), Flex, and Batch service tiers at the same rate. They are available through the same US Geo and Global cross-Region inference profiles and source Regions as Standard tier.');
  assert.equal(REGION_NOTE, 'The official regional availability table does not list China regions (cn-north-1 / cn-northwest-1).');
  for (const text of [SOURCE_URL, SAME_RATE_NOTE, REGION_NOTE, 'Verified 2026-12-02', 'TTL 30 mins', '$1.25', '$1.375']) assert.ok(OFFICIAL_NOTES.includes(text));
  assert.doesNotMatch(OFFICIAL_NOTES, /中国区不可用|not available in China|discount|50%/i);
  assert.deepEqual(OFFICIAL_QUOTES.map(q => [q.input, q.output, q.read, q.write]), [[1, 3, 0.03, 1.25], [1.1, 3.3, 0.033, 1.375]]);
});

test('production-shaped missing official channel/link inserts exact quotes and preserves all OpenRouter rows', async () => {
  const initial = amazonErgoOfflineRows();
  const f = fakeSeedTx(initial);
  const before = structuredClone(f.data);
  const preview = await seedAmazonErgoBedrock(f.tx);
  assert.equal(preview.status, 'ready');
  assert.equal(preview.providerSlug, 'amazon');
  assert.deepEqual(seedStepCounts(preview.steps), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  const result = await seedAmazonErgoBedrock(f.tx, true);
  assert.deepEqual(seedStepCounts(result.steps), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 4);
  assert.deepEqual(f.data.providers, initial.providers);
  assert.deepEqual(f.data.models, initial.models);
  assert.deepEqual(f.data.api_channel_prices.filter(row => row.provider_id === 42), initial.api_channel_prices);
  assert.deepEqual(f.data.api_channel_price_variants.filter(row => row.provider_id === 42), initial.api_channel_price_variants);
  assert.equal(f.data.model_offical.length, 1);
  assert.equal(f.data.model_offical[0].model_id, 100);
  assert.equal(f.data.model_offical[0].producer_id, 40);
  assert.equal('updated_at' in f.data.model_offical[0], false, 'real model_offical has no updated_at');
  const [channel] = officialRows(f.data.api_channel_prices);
  assert.deepEqual([channel.input_price_per_1m, channel.output_price_per_1m, channel.cached_input_price_per_1m], [1, 3, 0.03]);
  assert.equal('cache_create_price_per_1m' in channel, false, 'cache write lives on variants, not an invented channel column');
  assert.equal('source_url' in channel, false, 'channel has no source_url column; source is in notes');
  const variants = officialRows(f.data.api_channel_price_variants);
  assert.equal(variants.length, 2, 'no invented cheaper Flex or Batch rows');
  for (const [index, quote] of OFFICIAL_QUOTES.entries()) {
    const row = variants.find(row => row.variant_key === quote.key)!;
    assert.equal(row.variant_name, quote.name);
    assert.deepEqual([row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m, row.cache_create_price_per_1m], [quote.input, quote.output, quote.read, quote.write]);
    assert.equal(row.is_headline, index === 0);
    assert.equal(row.source_url, SOURCE_URL);
    assert.deepEqual(row.constraints_json, { inference_profile: quote.profile, service_tier: 'standard', cache_write_ttl_minutes: 30, flex_batch_same_rate: true });
  }
  for (const row of [channel, ...variants]) {
    assert.equal(row.model_id, 100);
    assert.equal(row.currency, 'USD');
    assert.equal(row.price_unit, 'per_1m_tokens');
    assert.equal(row.is_available, true);
    assert.equal(row.notes, OFFICIAL_NOTES);
    assert.deepEqual(row.last_verified, VERIFIED_AT);
  }
  assert.equal(variants.filter(row => row.is_headline).length, 1);
  assert.deepEqual((await seedAmazonErgoBedrock(f.tx, true)).steps, []);
  assert.equal(f.writes(), 4, 'repeat is a no-op');
});

test('reuse existing Amazon official/producer slugs and official Bedrock; do not insert duplicate providers', async () => {
  for (const [slug, name, type] of [
    ['amazon', 'Amazon', 'producer'], ['amazon-bedrock', 'Amazon Bedrock', 'official'],
    ['aws-bedrock', 'AWS Bedrock', 'official'], ['amazon-nova', 'Amazon Nova', 'official'],
  ]) {
    const initial = amazonErgoOfflineRows();
    const providers = [{ id: 40, slug, name, type }, initial.providers[2]];
    const f = fakeSeedTx({ ...initial, providers, model_offical: [{ id: 400, model_id: 100, producer_id: 40 }] });
    const result = await seedAmazonErgoBedrock(f.tx, true);
    assert.equal(result.providerSlug, slug);
    assert.deepEqual(f.data.providers, providers);
    assert.equal(result.steps.filter(step => step.table === 'providers' || step.table === 'model_offical').length, 0);
    assert.equal(officialRows(f.data.api_channel_prices).length, 1);
  }
});

test('if only cloud Bedrock exists, create Amazon official producer and resolve inserted foreign keys', async () => {
  const initial = amazonErgoOfflineRows();
  const f = fakeSeedTx({ ...initial, providers: initial.providers.filter(row => row.id !== 40) });
  const result = await seedAmazonErgoBedrock(f.tx, true);
  assert.deepEqual(seedStepCounts(result.steps), { ...PRODUCTION_SHAPED_DRY_RUN, providers: { insert: 1, update: 0 } });
  const producer = f.data.providers.find(row => row.slug === 'amazon')!;
  assert.equal(producer.type, 'official');
  assert.equal(producer.access_from_china, null);
  assert.equal('supported_regions' in producer, false);
  assert.deepEqual(f.data.providers.find(row => row.slug === 'aws-bedrock'), initial.providers[1]);
  assert.equal(f.data.model_offical[0].producer_id, producer.id);
  assert.equal(officialRows(f.data.api_channel_prices, producer.id).length, 1);
  assert.equal(officialRows(f.data.api_channel_price_variants, producer.id).length, 2);
  assert.deepEqual((await seedAmazonErgoBedrock(f.tx, true)).steps, []);
});

test('missing model skips even with ambiguous providers and never invents model inventory', async () => {
  const f = fakeSeedTx({ providers: [{ id: 1, slug: 'amazon' }, { id: 2, slug: 'amazon' }] });
  assert.deepEqual(await seedAmazonErgoBedrock(f.tx, true), { status: 'skipped-model-missing', providerSlug: null, steps: [] });
  assert.equal(f.writes(), 0);
});

test('existing official rows update in place, preserving prior notes, locks and unrelated models/variants', async () => {
  const f = fakeSeedTx(amazonErgoOfflineRows());
  await seedAmazonErgoBedrock(f.tx, true);
  const [channel] = officialRows(f.data.api_channel_prices);
  channel.input_price_per_1m = 9;
  channel.cached_input_price_per_1m = null;
  channel.promo_ends_at = new Date('2027-01-01T00:00:00Z');
  channel.regular_input_price_per_1m = 9;
  channel.notes = 'Keep existing provenance.';
  channel.is_available = false;
  channel.availability_locked = true;
  for (const row of officialRows(f.data.api_channel_price_variants)) {
    row.input_price_per_1m = 9;
    row.cache_create_price_per_1m = null;
    row.notes = 'Keep existing variant note.';
    row.constraints_json = { other_fact: 'keep' };
    row.is_available = false;
    row.availability_locked = true;
  }
  f.data.model_offical[0].producer_id = null;
  f.data.models.push({ id: 101, slug: 'amazon-nova-pro', context_window: 123 });
  f.data.api_channel_prices.push({ id: 201, model_id: 101, provider_id: 40, input_price_per_1m: 99 });
  f.data.api_channel_price_variants.push({ id: 302, model_id: 100, provider_id: 40, variant_key: 'other-official-variant', is_headline: false, input_price_per_1m: 99 });
  const before = structuredClone(f.data);
  const result = await seedAmazonErgoBedrock(f.tx, true);
  assert.deepEqual(seedStepCounts(result.steps), {
    providers: { insert: 0, update: 0 }, model_offical: { insert: 0, update: 1 },
    api_channel_prices: { insert: 0, update: 1 }, api_channel_price_variants: { insert: 0, update: 2 },
  });
  assert.equal(channel.input_price_per_1m, 1);
  assert.equal(channel.cached_input_price_per_1m, 0.03);
  assert.equal(channel.promo_ends_at, null);
  assert.equal(channel.regular_input_price_per_1m, null);
  assert.equal(channel.notes, `Keep existing provenance.\n${OFFICIAL_NOTES}`);
  assert.equal(channel.is_available, false);
  for (const quote of OFFICIAL_QUOTES) {
    const row = f.data.api_channel_price_variants.find(row => row.variant_key === quote.key)!;
    assert.equal(row.cache_create_price_per_1m, quote.write);
    assert.equal(row.is_available, false);
    assert.equal(row.notes, `Keep existing variant note.\n${OFFICIAL_NOTES}`);
    assert.equal((row.constraints_json as Record<string, unknown>).other_fact, 'keep');
  }
  assert.deepEqual(f.data.models, before.models);
  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.api_channel_prices.find(row => row.id === 201), before.api_channel_prices.find(row => row.id === 201));
  assert.deepEqual(f.data.api_channel_price_variants.find(row => row.id === 302), before.api_channel_price_variants.find(row => row.id === 302));
  assert.deepEqual((await seedAmazonErgoBedrock(f.tx, true)).steps, []);
});

test('all ambiguous identities, conflicting links and unexpected headlines abort before writes', async () => {
  const initial = amazonErgoOfflineRows();
  const channel = { id: 500, model_id: 100, provider_id: 40 };
  const variant = { ...channel, variant_key: OFFICIAL_QUOTES[0].key };
  for (const overrides of [
    { models: [initial.models[0], { ...initial.models[0], id: 101 }] },
    { providers: [...initial.providers, { id: 50, slug: 'amazon-bedrock', name: 'Amazon Bedrock', type: 'official' }] },
    { providers: initial.providers.map(row => row.id === 40 ? { ...row, type: 'aggregator' } : row) },
    { model_offical: [{ id: 400, model_id: 100, producer_id: 42 }] },
    { model_offical: [{ id: 400, model_id: 100, producer_id: 40 }, { id: 401, model_id: 100, producer_id: 40 }] },
    { api_channel_prices: [channel, { ...channel, id: 501 }] },
    { api_channel_price_variants: [variant, { ...variant, id: 501 }] },
    { api_channel_price_variants: [{ ...variant, variant_key: 'standard', is_headline: true }] },
    { api_channel_price_variants: [{ ...variant, variant_key: OFFICIAL_QUOTES[1].key, is_headline: true }] },
  ]) {
    const f = fakeSeedTx({ ...initial, ...overrides });
    const before = structuredClone(f.data);
    await assert.rejects(seedAmazonErgoBedrock(f.tx, true), /Ambiguous|Unexpected/);
    assert.equal(f.writes(), 0);
    assert.deepEqual(f.data, before);
  }
});

test('offline rehearsal exercises writes then rolls back, including failure propagation', async () => {
  const f = fakeSeedTx(amazonErgoOfflineRows());
  const before = structuredClone(f.data);
  const log: string[] = [];
  const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
    assert.equal(isolation, 'isolation level serializable');
    log.push('BEGIN');
    try { await work(f.tx); log.push('COMMIT'); }
    catch (error) { Object.assign(f.data, structuredClone(before)); log.push('ROLLBACK'); throw error; }
  } };
  const result = await runRehearsable(sql, false, tx => seedAmazonErgoBedrock(tx, true));
  assert.deepEqual(seedStepCounts(result.steps), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 4);
  assert.deepEqual(f.data, before);
  assert.deepEqual(log, ['BEGIN', 'ROLLBACK']);
  await assert.rejects(runRehearsable(sql, false, async () => {
    await seedAmazonErgoBedrock(f.tx, true);
    throw new Error('constraint failure');
  }), /constraint failure/);
  assert.deepEqual(f.data, before);
  assert.deepEqual(SEED_TABLES, ['providers', 'model_offical', 'api_channel_prices', 'api_channel_price_variants']);
});
