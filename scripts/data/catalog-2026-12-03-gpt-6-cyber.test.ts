import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  SEED_ID, MODEL_SLUG, VERIFIED_DATE, VERIFIED_AT, OPENAI_PRICING, MODEL_DOCS,
  CONTEXT_THRESHOLD, STANDARD_TIERS, SEED_TABLES, cyberVariants,
  seedOptions, seedCyber1203, offlineFixture1203, seedStepCounts,
} from './catalog-2026-12-03-gpt-6-cyber';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';
import { assertCacheWriteHeadlines } from '../utils/variant-headlines';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const fixture = () => fakeSeedTx(offlineFixture1203());
const expectedCounts = {
  api_channel_prices: { insert: 0, update: 1, skip: 0 },
  api_channel_price_variants: { insert: 4, update: 0, skip: 0 },
};

test('official Standard matrix, threshold, both TTLs and source date are exact; no other service tiers', async () => {
  assert.equal(MODEL_SLUG, 'gpt-6-cyber');
  assert.equal(VERIFIED_DATE, '2026-12-03');
  assert.equal(CONTEXT_THRESHOLD, 272000);
  assert.equal(OPENAI_PRICING, 'https://developers.openai.com/api/docs/pricing');
  assert.equal(MODEL_DOCS, 'https://developers.openai.com/api/docs/models/gpt-6-cyber');
  assert.deepEqual(STANDARD_TIERS, [
    { key: 'standard', tier: 'Standard', context: 'short', input: 20, output: 100, cache: 2, write30m: 25, write12h: 50 },
    { key: 'long-context', tier: 'Standard', context: 'long', input: 40, output: 150, cache: 4, write30m: 50, write12h: 100 },
  ]);
  const f = fixture();
  assert.deepEqual(seedStepCounts(await seedCyber1203(f.tx, true)), expectedCounts);
  const base = f.data.api_channel_prices[0];
  assert.deepEqual([base.input_price_per_1m, base.output_price_per_1m, base.cached_input_price_per_1m], [20, 100, 2]);
  assert.equal('cache_create_price_per_1m' in base, false);
  assert.equal(base.last_verified instanceof Date && base.last_verified.toISOString(), VERIFIED_AT.toISOString());
  assert.equal(f.data.api_channel_price_variants.length, 4);
  for (const tier of STANDARD_TIERS) for (const ttl of ['30m', '12h']) {
    const row = f.data.api_channel_price_variants.find(v => v.variant_key === tier.key + (ttl === '30m' ? '' : '-cache-write-12h'))!;
    assert.deepEqual([row.model_id, row.provider_id, row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m, row.cache_create_price_per_1m],
      [10, 1, tier.input, tier.output, tier.cache, ttl === '30m' ? tier.write30m : tier.write12h]);
    assert.equal(row.is_headline, tier.key === 'standard' && ttl === '30m');
    assert.equal(row.is_available, true);
    assert.equal(row.is_public, true);
    assert.equal(row.is_self_service, false); // Daybreak Red approval required.
    assert.equal(row.source_url, OPENAI_PRICING);
    assert.equal(row.currency, 'USD');
    assert.equal(row.price_unit, 'per_1m_tokens');
    assert.deepEqual(row.last_verified, VERIFIED_AT);
    assert.deepEqual(row.constraints_json, {
      service_tier: 'Standard', cache_ttl_seconds: ttl === '30m' ? 1800 : 43200,
      ...(tier.context === 'short' ? { max_input_tokens: 272000 } : { min_input_tokens_exclusive: 272000 }),
    });
    assert.match(String(row.variant_name), /^Standard /);
    assert.doesNotMatch(JSON.stringify(row), /Flex|Priority|Azure|Vertex/);
    assert.notEqual((row.constraints_json as Record<string, unknown>).service_tier, 'Batch');
  }
  assertCacheWriteHeadlines(f.data.api_channel_price_variants, [base]);
  for (const row of [base, ...f.data.api_channel_price_variants]) {
    for (const label of ['Input', 'Output', 'Cached input (cache read)', '30m write', '12h write', 'Standard']) assert.ok(String(row.notes).includes(label));
    assert.match(String(row.notes), /Short context ≤272K input tokens.*Input \$20.*Output \$100.*cache read\) \$2.*30m write \$25.*12h write \$50/);
    assert.match(String(row.notes), /Long context >272K input tokens.*Input \$40.*Output \$150.*cache read\) \$4.*30m write \$50.*12h write \$100/);
    assert.match(String(row.notes), /短上下文（输入 ≤272K token）.*Input \$20.*12h write \$50/);
    assert.match(String(row.notes), /长上下文（输入 >272K token）.*Input \$40.*12h write \$100/);
    assert.match(String(row.notes), /Batch \(v1\/batch\): Not supported/);
    assert.ok(String(row.notes).includes(MODEL_DOCS));
  }
  assert.deepEqual(SEED_TABLES, ['api_channel_prices', 'api_channel_price_variants']);
  assert.deepEqual(f.data.models, offlineFixture1203().models);
  assert.deepEqual(f.data.providers, offlineFixture1203().providers);
  assert.deepEqual(f.data.usage_prices, []);
});

test('CLI safety, npm wiring and deployment exclusion; offline default never uses even a supplied database URL', () => {
  assert.equal(SEED_ID, 'catalog-2026-12-03-gpt-6-cyber');
  for (const args of [[], ['--dry-run']]) assert.deepEqual(seedOptions(args), { apply: false, db: false });
  for (const args of [['--db'], ['--db', '--dry-run']]) assert.deepEqual(seedOptions(args), { apply: false, db: true });
  for (const args of [['--apply'], ['--apply', '--db']]) assert.deepEqual(seedOptions(args), { apply: true, db: true });
  for (const args of [['--apply', '--dry-run'], ['--db', '--apply', '--dry-run'], ['--force'], ['--apply=true'], ['--help']]) assert.throws(() => seedOptions(args), /Usage:/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts[`seed:${SEED_ID}`], `tsx scripts/seed-${SEED_ID}.ts`);
  assert.equal(pkg.scripts[`seed:${SEED_ID}:apply`], `tsx scripts/seed-${SEED_ID}.ts --apply`);
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /2026-12-03-gpt-6-cyber/);
  const cli = read(`scripts/seed-${SEED_ID}.ts`);
  assert.match(cli, /批准 apply seed/);
  assert.match(cli, /--db rehearses real writes then ROLLBACK/);
  assert.match(cli, /Only --apply .* commits\. No \.env files are loaded/);
  assert.match(cli, /runRehearsable\(sql, apply, tx => seedCyber1203\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(cli, /dotenv|postgres-admin|\.env\.local/);
  const run = (args: string[], env: NodeJS.ProcessEnv) => spawnSync(process.execPath, ['--import', 'tsx', `scripts/seed-${SEED_ID}.ts`, ...args], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', env,
  });
  const child = run([], { ...process.env, DATABASE_URL: 'invalid-must-not-connect' });
  assert.equal(child.status, 0, child.stderr);
  assert.match(child.stdout, /OFFLINE fakeSeedTx rehearsal.*simulated writes rolled back.*no database connection/);
  assert.match(child.stdout, /NOT a production dry-run/);
  const counts = JSON.parse(child.stdout.slice(child.stdout.indexOf('{')));
  assert.deepEqual(counts, expectedCounts);
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const noUrl = run(['--db'], env);
  assert.equal(noUrl.status, 1);
  assert.match(noUrl.stderr, /requires an explicit DATABASE_URL; no \.env files are loaded/);
  const invalid = run(['--force'], env);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Usage:/);
});

test('preview is read-only; caller-owned serializable rehearsal writes then rolls back; only apply commits', async () => {
  const f = fixture();
  const before = structuredClone(f.data);
  const preview = await seedCyber1203(f.tx);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.deepEqual(seedStepCounts(preview), expectedCounts);
  const log: string[] = [];
  const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
    assert.equal(isolation, 'isolation level serializable');
    const snapshot = structuredClone(f.data);
    log.push('BEGIN');
    try { await work(f.tx); log.push('COMMIT'); }
    catch (error) { Object.assign(f.data, snapshot); log.push('ROLLBACK'); throw error; }
  } };
  assert.deepEqual(await runRehearsable(sql, false, tx => seedCyber1203(tx, true)), preview);
  assert.equal(f.writes(), 5);
  assert.deepEqual(f.data, before);
  assert.deepEqual(log, ['BEGIN', 'ROLLBACK']);
  await assert.rejects(runRehearsable(sql, false, async () => { throw new Error('constraint failure'); }), /constraint failure/);
  assert.deepEqual(await runRehearsable(sql, true, tx => seedCyber1203(tx, true)), preview);
  assert.equal(log.at(-1), 'COMMIT'); // In-memory only; never invokes the --apply CLI.
  assert.equal(f.data.api_channel_price_variants.length, 4);
});

test('second run is idempotent, including PostgreSQL numeric/date/JSON decoding; existing variants update by identity', async () => {
  const f = fixture();
  f.data.api_channel_price_variants.push({ id: 30, model_id: 10, provider_id: 1, variant_key: 'long-context', notes: 'Keep access note.' });
  // bigserial IDs are strings from postgres.js, including IDs beyond JS precision.
  Object.assign(f.data.api_channel_price_variants[0], { id: '9007199254740993' });
  const steps = await seedCyber1203(f.tx, true);
  assert.equal(steps.find(step => step.target.endsWith('/long-context'))?.action, 'update');
  assert.equal(f.data.api_channel_price_variants.length, 4);
  assert.equal(String(f.data.api_channel_price_variants[0].id), '9007199254740993');
  assert.match(String(f.data.api_channel_price_variants[0].notes), /^Keep access note\./);
  assert.match(String(f.data.api_channel_prices[0].notes), /^Existing official short-context prices\./);
  const writes = f.writes();
  assert.deepEqual(await seedCyber1203(f.tx, true), []);
  for (const table of SEED_TABLES) for (const row of f.data[table]) {
    for (const key of ['input_price_per_1m', 'output_price_per_1m', 'cached_input_price_per_1m', 'cache_create_price_per_1m']) if (row[key] != null) row[key] = String(row[key]);
    row.last_verified = VERIFIED_AT.toISOString();
    if (row.constraints_json) row.constraints_json = Object.fromEntries(Object.entries(row.constraints_json as Record<string, unknown>).reverse());
  }
  assert.deepEqual(await seedCyber1203(f.tx, true), []);
  assert.equal(f.writes(), writes);
});

test('unrelated models, all other channels, official producer mappings and usage prices stay untouched', async () => {
  const f = fixture();
  f.data.providers.push({ id: 2, slug: 'azure-openai', type: 'official' }, { id: 3, slug: 'openrouter', type: 'aggregator' });
  f.data.models.push({ id: 11, slug: 'unrelated', description: 'Preserve.' });
  f.data.model_offical = [{ id: 90, model_id: 10, producer_id: 1 }];
  const others = [
    { id: 50, model_id: 11, provider_id: 1 },
    { id: 51, model_id: 10, provider_id: 2 },
    { id: 52, model_id: 10, provider_id: 3 },
  ];
  f.data.api_channel_prices.push(...others);
  f.data.api_channel_price_variants.push(...others.map(row => ({ ...row, variant_key: 'standard', is_headline: true })));
  f.data.usage_prices.push({ id: 91, model_id: 11, provider_id: 1, price_kind: 'speech_to_speech', price: 1 });
  const before = structuredClone(f.data);
  await seedCyber1203(f.tx, true);
  for (const table of ['providers', 'models', 'model_offical', 'usage_prices']) assert.deepEqual(f.data[table], before[table]);
  for (const table of SEED_TABLES) assert.deepEqual(f.data[table].filter(row => row.model_id !== 10 || row.provider_id !== 1), before[table].filter(row => row.model_id !== 10 || row.provider_id !== 1));
  assert.doesNotMatch(JSON.stringify(cyberVariants(1, 10)), /gpt-5\.6|gpt-5\.5|gpt-live|gpt-realtime|Flex|Priority/);
});

test('missing official provider or existing model skips with a reason and never inserts inventory', async () => {
  for (const data of [{}, { providers: offlineFixture1203().providers }]) {
    const f = fakeSeedTx(data);
    const before = structuredClone(f.data);
    const steps = await seedCyber1203(f.tx, true);
    assert.equal(steps.length, 1);
    assert.equal(steps[0].action, 'skip');
    assert.match(steps[0].reason!, /Missing.*provider|Missing existing.*not inserted/);
    assert.equal(f.writes(), 0);
    assert.deepEqual(f.data, before);
  }
  const f = fixture();
  f.data.api_channel_prices = [];
  await seedCyber1203(f.tx, true);
  assert.equal(f.data.api_channel_prices.length, 1);
  assert.deepEqual(f.data.models, offlineFixture1203().models);
});

test('ambiguous identities, invalid IDs/types, and conflicting headlines fail before the first write', async () => {
  for (const mutate of [
    (f: ReturnType<typeof fixture>) => f.data.providers.push({ ...f.data.providers[0], id: 2 }),
    (f: ReturnType<typeof fixture>) => { f.data.providers[0].type = 'aggregator'; },
    (f: ReturnType<typeof fixture>) => { f.data.providers[0].id = -1; },
    (f: ReturnType<typeof fixture>) => f.data.models.push({ ...f.data.models[0], id: 11 }),
    (f: ReturnType<typeof fixture>) => { f.data.models[0].id = 0; },
    (f: ReturnType<typeof fixture>) => f.data.api_channel_prices.push({ ...f.data.api_channel_prices[0], id: 21 }),
    (f: ReturnType<typeof fixture>) => f.data.api_channel_price_variants.push(...[30, 31].map(id => ({ id, model_id: 10, provider_id: 1, variant_key: 'standard' }))),
    (f: ReturnType<typeof fixture>) => f.data.api_channel_price_variants.push(...[30, 31].map(id => ({ id, model_id: 10, provider_id: 1, variant_key: 'unrelated' }))),
    (f: ReturnType<typeof fixture>) => f.data.api_channel_price_variants.push({ id: 30, model_id: 10, provider_id: 1, variant_key: 'other', is_headline: true }),
  ]) {
    const f = fixture(); mutate(f);
    const before = structuredClone(f.data);
    await assert.rejects(seedCyber1203(f.tx, true), /Ambiguous|Unexpected/);
    assert.equal(f.writes(), 0);
    assert.deepEqual(f.data, before);
  }
});

test('locked channel and variant availability stay locked; an unavailable headline aborts the active group before writes', async () => {
  const f = fixture();
  Object.assign(f.data.api_channel_prices[0], { is_available: false, availability_locked: true });
  await seedCyber1203(f.tx, true);
  assert.equal(f.data.api_channel_prices[0].is_available, false);
  assert.equal(f.data.api_channel_prices[0].availability_locked, true);
  assert.ok(f.data.api_channel_price_variants.every(row => row.is_available === false));
  const variant: FakeRow = { id: 30, ...cyberVariants(1, 10)[3], is_available: false, availability_locked: true };
  const g = fixture();
  g.data.api_channel_price_variants.push(variant);
  await seedCyber1203(g.tx, true);
  assert.equal(g.data.api_channel_price_variants.find(row => row.id === 30)!.is_available, false);
  assert.equal(g.data.api_channel_price_variants.find(row => row.id === 30)!.availability_locked, true);
  const h = fixture();
  h.data.api_channel_price_variants.push({ ...variant, variant_key: 'standard', is_headline: true });
  await assert.rejects(seedCyber1203(h.tx, true), /requires exactly one active headline/);
  assert.equal(h.writes(), 0);
});
