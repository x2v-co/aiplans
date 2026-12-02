import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';
import { buildModelPricingSeo, type PricingChannel } from '../../src/lib/model-pricing-seo';
import ModelPricingSummary from '../../src/components/model-pricing-summary';
import { buildApiPricingPayload, expandApiPricingPayload } from '../../src/lib/api-pricing-payload';
import type { GroupedProduct } from '../../src/lib/grouped-products';
import {
  SEED_ID, VERIFIED_AT, EVENING_VERIFIED_AT, BAILIAN_PROVIDER_SLUG, BAILIAN_MODEL_ID, BAILIAN_SOURCE,
  OPENROUTER_MODEL_ID, OPENROUTER_SOURCE, OPENROUTER_CREATED_AT, MODEL_SLUG, MODEL_LOOKUP_SLUGS, MODEL_SOURCE,
  GLOBAL_SOURCE, CHINA_SOURCE, ENDPOINT_SOURCE, GATEWAY_MODEL_ID, GATEWAY_NOTE,
  OFFLINE_FIXTURE, EXPECTED_NEW_MODEL_COUNTS, INPUT_MODALITIES, OUTPUT_MODALITIES,
  glm54SeedOptions, seedGlm54, seedStepCounts,
} from './catalog-2026-12-02-glm-5-4';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const fixture = (initial: Partial<Record<string, FakeRow[]>> = {}) => fakeSeedTx({ ...OFFLINE_FIXTURE, ...initial });
const oldModel = { id: 99, slug: MODEL_SLUG, name: 'GLM-5.4' };
const rates = (row: FakeRow) => [row.currency, row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m];

test('CLI is offline by default, accepts explicit rollback/apply modes and rejects unsafe options', () => {
  assert.equal(SEED_ID, 'catalog-2026-12-02-glm-5-4');
  assert.deepEqual(glm54SeedOptions([]), { apply: false, db: false });
  assert.deepEqual(glm54SeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(glm54SeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(glm54SeedOptions(['--db', '--dry-run']), { apply: false, db: true });
  assert.deepEqual(glm54SeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--apply', '--dry-run'], ['--force'], ['--apply=true'], ['--db=false']]) assert.throws(() => glm54SeedOptions(args), /Usage/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts[`seed:${SEED_ID}`], `tsx scripts/seed-${SEED_ID}.ts`);
  assert.equal(pkg.scripts[`seed:${SEED_ID}:apply`], `tsx scripts/seed-${SEED_ID}.ts --apply`);
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /2026-12-02-glm-5-4/);
  assert.doesNotMatch(read(`scripts/seed-${SEED_ID}.ts`), /dotenv|postgres-admin|\.env\.local/);
});

test('actual default CLI ignores DATABASE_URL and rehearses fifteen simulated writes offline', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', `scripts/seed-${SEED_ID}.ts`], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: 'invalid-do-not-connect' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /OFFLINE fakeSeedTx rehearsal: simulated writes rolled back/);
  assert.match(result.stdout, /NOT a production dry-run/);
  assert.match(result.stdout, /"api_channel_prices":\s*\{\s*"insert": 5,\s*"update": 0/);
  assert.match(result.stdout, /"api_channel_price_variants":\s*\{\s*"insert": 9,\s*"update": 0/);
  assert.match(result.stdout, /five existing providers.*1 model \/ 5 channels \/ 9 upstream variants/);
  assert.match(result.stdout, /批准 apply seed/);
});

test('DB rehearsal refuses a missing explicit DATABASE_URL before opening a connection', () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const result = spawnSync(process.execPath, ['--import', 'tsx', `scripts/seed-${SEED_ID}.ts`, '--db'], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', env,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires an explicit DATABASE_URL; no .env files are loaded/);
});

test('CLI DB branch exercises rollback and closes its client, including on transaction failure (mock DB only)', async () => {
  const source = ts.transpileModule(read(`scripts/seed-${SEED_ID}.ts`), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const fail of [false, true]) {
    const f = fixture(); const before = structuredClone(f.data); const log: string[] = [];
    let closed = false;
    const sql = {
      async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
        assert.equal(isolation, 'isolation level serializable'); log.push('BEGIN');
        try {
          if (fail) throw new Error('simulated DB failure');
          const result = await work(f.tx); log.push('COMMIT'); return result;
        } catch (error) { Object.assign(f.data, structuredClone(before)); log.push('ROLLBACK'); throw error; }
      },
      async end() { closed = true; },
    };
    const process = { argv: ['node', `seed-${SEED_ID}`, '--db'], env: { DATABASE_URL: 'mock-only-no-connection' }, exitCode: 0 };
    const messages: string[] = [];
    const dependencies: Record<string, unknown> = {
      [`./data/${SEED_ID}`]: { EXPECTED_NEW_MODEL_COUNTS, OFFLINE_FIXTURE, seedStepCounts, seedGlm54, glm54SeedOptions },
      './data/fake-seed-tx': { fakeSeedTx }, './db/rehearsal': { runRehearsable },
      postgres: { default: () => sql },
    };
    await runInNewContext(source, {
      exports: {}, process, structuredClone,
      require(id: string) { assert.ok(Object.hasOwn(dependencies, id), id); return dependencies[id]; },
      console: { log: (...args: unknown[]) => messages.push(args.join(' ')), error: (...args: unknown[]) => messages.push(args.join(' ')) },
    });
    assert.equal(closed, true); assert.equal(process.exitCode, fail ? 1 : 0);
    assert.deepEqual(log, ['BEGIN', 'ROLLBACK']); assert.deepEqual(f.data, before);
    assert.equal(f.writes(), fail ? 0 : 15);
    assert.match(messages.join('\n'), fail ? /simulated DB failure/ : /writes executed then ROLLBACK; nothing committed/);
  }
});

test('missing GLM-5.4 inserts exactly one model, five channels and nine upstream variants; preview is read-only', async () => {
  const f = fixture();
  assert.deepEqual(seedStepCounts(await seedGlm54(f.tx)), EXPECTED_NEW_MODEL_COUNTS);
  assert.equal(f.writes(), 0);
  assert.deepEqual(seedStepCounts(await seedGlm54(f.tx, true)), EXPECTED_NEW_MODEL_COUNTS);
  assert.equal(f.writes(), 15);
  assert.deepEqual(f.data.providers, OFFLINE_FIXTURE.providers);
  assert.equal(f.data.models.length, 1);
  for (const row of [...f.data.api_channel_prices, ...f.data.api_channel_price_variants]) assert.equal(row.model_id, f.data.models[0].id);
  for (const table of ['plans', 'model_plan_mapping', 'usage_prices']) assert.deepEqual(f.data[table], []);
  assert.deepEqual(await seedGlm54(f.tx, true), []);
  assert.equal(f.writes(), 15, 'second run performs zero further writes');
});

test('amending the existing noon seed adds only Bailian/OpenRouter rows and preserves noon rows byte for byte', async () => {
  const prior = fixture(); await seedGlm54(prior.tx, true);
  const original = {
    models: structuredClone(prior.data.models),
    api_channel_prices: structuredClone(prior.data.api_channel_prices.filter(row => [1, 2, 3].includes(Number(row.provider_id)))),
    api_channel_price_variants: structuredClone(prior.data.api_channel_price_variants.filter(row => row.provider_id === 3)),
  };
  const f = fixture(original);
  assert.deepEqual(seedStepCounts(await seedGlm54(f.tx, true)), {
    models: { insert: 0, update: 0 }, api_channel_prices: { insert: 2, update: 0 },
    api_channel_price_variants: { insert: 7, update: 0 },
  });
  assert.deepEqual(f.data.models, original.models);
  assert.deepEqual(f.data.api_channel_prices.filter(row => [1, 2, 3].includes(Number(row.provider_id))), original.api_channel_prices);
  assert.deepEqual(f.data.api_channel_price_variants.filter(row => row.provider_id === 3), original.api_channel_price_variants);
  assert.equal(f.writes(), 9);
});

test('official model uses 1M / 128K and all four input modalities; Coding Plan quota is description only', async () => {
  const f = fixture(); await seedGlm54(f.tx, true);
  const model = f.data.models[0];
  assert.equal(model.slug, 'glm-5.4'); assert.equal(model.name, 'GLM-5.4');
  assert.equal(model.context_window, 1_000_000); assert.equal(model.max_output_tokens, 128_000);
  assert.deepEqual(model.input_type, ['video', 'image', 'text', 'file']);
  assert.deepEqual(model.input_modalities, INPUT_MODALITIES);
  assert.deepEqual(model.output_type, ['text']); assert.deepEqual(model.output_modalities, OUTPUT_MODALITIES);
  assert.deepEqual(model.provider_ids, [2, 1]); assert.equal(model.offical_link, MODEL_SOURCE);
  assert.match(String(model.description), /all GLM Coding Plan users/);
  assert.match(String(model.description), /weekly-quota users receive 1\.5× the GLM-5\.3 quota/);
  assert.doesNotMatch(String(model.description), /262,?144|1,?048,?576|\$\d+\/month/);
});

test('international USD and domestic CNY retain the official GLM-5.3 price scope and cite official evidence', async () => {
  const f = fixture(); await seedGlm54(f.tx, true);
  const global = f.data.api_channel_prices.find(row => row.provider_id === 1)!;
  const china = f.data.api_channel_prices.find(row => row.provider_id === 2)!;
  assert.deepEqual(rates(global), ['USD', 1.4, 4.4, 0.26]);
  assert.deepEqual(rates(china), ['CNY', 8, 28, 2]);
  assert.ok(String(global.notes).includes(GLOBAL_SOURCE)); assert.ok(String(global.notes).includes(MODEL_SOURCE));
  assert.ok(String(china.notes).includes(CHINA_SOURCE));
  assert.match(String(global.notes), /storage is limited-time free, recorded only as a note/);
  assert.match(String(china.notes), /缓存存储限时免费，仅作说明，不存储金额/);
  for (const row of [global, china]) {
    assert.equal(row.price_unit, 'per_1m_tokens'); assert.deepEqual(row.last_verified, VERIFIED_AT);
    assert.equal(row.promo_ends_at, null); assert.equal(row.regular_input_price_per_1m, null);
    assert.equal(row.regular_output_price_per_1m, null); assert.equal(row.regular_cached_input_price_per_1m, null);
    assert.equal(Object.keys(row).some(key => /storage|cache_create/.test(key)), false);
  }
});

test('Bailian has a separate official CNY column with no invented cache and evening evidence', async () => {
  const f = fixture(); await seedGlm54(f.tx, true);
  const provider = f.data.providers.find(row => row.slug === BAILIAN_PROVIDER_SLUG)!;
  assert.equal(provider.slug, 'qwen'); assert.equal(provider.type, 'official');
  const channel = f.data.api_channel_prices.find(row => row.provider_id === provider.id)!;
  assert.deepEqual(rates(channel), ['CNY', 8, 28, null]);
  assert.deepEqual(channel.last_verified, EVENING_VERIFIED_AT);
  assert.equal(channel.price_unit, 'per_1m_tokens');
  for (const value of [BAILIAN_MODEL_ID, BAILIAN_SOURCE, '仅思考模式', '华北 2（北京）', '无免费额度', '未公布缓存命中价格', '17:56–18:00 Asia/Singapore']) assert.ok(String(channel.notes).includes(value), value);
  for (const id of [1, 2]) {
    const official = f.data.api_channel_prices.find(row => row.provider_id === id)!;
    assert.doesNotMatch(String(official.notes), /ZHIPU\/GLM-5\.4|仅思考模式|华北 2/);
    assert.match(String(official.notes), /12:50–12:52 Asia\/Singapore/);
  }
});

test('OpenRouter stores seven distinct upstream rates and a Z.ai list-price headline without invented limits', async () => {
  const f = fixture(); await seedGlm54(f.tx, true);
  assert.equal(OPENROUTER_MODEL_ID, 'z-ai/glm-5.4');
  assert.equal(OPENROUTER_CREATED_AT, '2026-12-02T12:47:16+08:00');
  const channel = f.data.api_channel_prices.find(row => row.provider_id === 5)!;
  assert.deepEqual(rates(channel), ['USD', 1.4, 4.4, 0.26]);
  assert.deepEqual(channel.last_verified, EVENING_VERIFIED_AT);
  for (const text of [OPENROUTER_SOURCE, OPENROUTER_MODEL_ID, OPENROUTER_CREATED_AT, 'varies_by_provider=true', '17:56–18:00 Asia/Singapore']) assert.ok(String(channel.notes).includes(text), text);
  const variants = f.data.api_channel_price_variants.filter(row => row.provider_id === 5);
  const expected = [
    ['modal', 'Modal', 1.4, 4.4, 0.26], ['crusoe', 'Crusoe', 1.4, 4.4, 0.26],
    ['inferact', 'Inferact', 1.4, 4.4, 0.26], ['friendli', 'Friendli', 1.4, 4.4, 0.26],
    ['zai', 'Z.ai', 1.4, 4.4, 0.26], ['prime-intellect', 'Prime Intellect', 0.4, 2.464, 0.0744],
    ['baseten', 'Baseten', 1.4, 4.4, 0.14],
  ];
  assert.equal(variants.length, expected.length);
  for (const [provider, name, input, output, cache] of expected) {
    const row = variants.find(row => row.variant_key === `upstream-${provider}`)!;
    assert.deepEqual(rates(row), ['USD', input, output, cache]);
    assert.equal(row.source_group_name, name); assert.equal(row.source_group_key, provider);
    assert.equal(row.variant_kind, 'upstream_provider'); assert.equal(row.source_url, OPENROUTER_SOURCE);
    assert.equal(row.is_headline, provider === 'zai'); assert.deepEqual(row.last_verified, EVENING_VERIFIED_AT);
    assert.deepEqual(row.constraints_json, { openrouter_model_id: OPENROUTER_MODEL_ID, upstream_provider: provider,
      varies_by_provider: true, listed_created_at: OPENROUTER_CREATED_AT });
    assert.ok(String(row.variant_name).includes(`cache read $${cache}/1M`));
    assert.ok(String(row.notes).includes('17:56–18:00 Asia/Singapore'));
  }
  const product = { ...f.data.models[0], versions: [{ ...channel,
    providers: { ...f.data.providers[4], name: 'OpenRouter' }, price_variants: variants,
  }] } as unknown as GroupedProduct;
  const displayed = expandApiPricingPayload(buildApiPricingPayload([product]))[0].versions[0].price_variants!;
  assert.deepEqual(displayed.map(row => [row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m]), expected.map(row => row.slice(2)));
});

test('both locales render three official columns and keep aggregator channels outside official pricing', async () => {
  const f = fixture(); await seedGlm54(f.tx, true);
  const rows = f.data.api_channel_prices.map(row => ({ ...row,
    providers: { ...f.data.providers.find(p => p.id === row.provider_id), name: `Provider ${row.provider_id}` },
  })) as unknown as PricingChannel[];
  for (const locale of ['en', 'zh'] as const) {
    const pricing = buildModelPricingSeo({ name: 'GLM-5.4', slug: MODEL_SLUG }, rows, locale, VERIFIED_AT);
    assert.deepEqual(pricing.official.map(row => row.currency), ['USD', 'CNY', 'CNY']);
    const html = renderToStaticMarkup(createElement(ModelPricingSummary, { pricing, locale, now: VERIFIED_AT }));
    for (const value of ['USD 1.4', 'USD 4.4', 'USD 0.26', 'CNY 8', 'CNY 28', 'CNY 2']) assert.ok(html.includes(value), value);
  }
});

test('Vercel stores both upstream cache rates and endpoint limits, with explicit selected Z.AI headline', async () => {
  const f = fixture(); await seedGlm54(f.tx, true);
  const channel = f.data.api_channel_prices.find(row => row.provider_id === 3)!;
  assert.deepEqual(rates(channel), ['USD', 1.4, 4.4, 0.26]);
  assert.match(String(channel.notes), /channel prices, not official list prices/);
  assert.match(String(channel.notes), /varies_by_provider=true.*Z.AI \(zai\) \$0.26; Baseten \(baseten\) \$0.14/);
  assert.match(String(channel.notes), /not a claim about default routing/);
  assert.match(String(channel.notes), /12:50–12:52 Asia\/Singapore/);
  assert.deepEqual(channel.last_verified, VERIFIED_AT);
  const variants = f.data.api_channel_price_variants.filter(row => row.provider_id === 3);
  assert.deepEqual(variants.map(rates), [['USD', 1.4, 4.4, 0.26], ['USD', 1.4, 4.4, 0.14]]);
  assert.deepEqual(variants.map(row => row.is_headline), [true, false]);
  for (const [i, variant] of variants.entries()) {
    assert.equal(variant.variant_kind, 'upstream_provider'); assert.equal(variant.source_url, ENDPOINT_SOURCE);
    assert.deepEqual(variant.constraints_json, {
      gateway_model_id: GATEWAY_MODEL_ID, upstream_provider: i === 0 ? 'zai' : 'baseten', varies_by_provider: true,
      context_window: i === 0 ? 1_000_000 : 1_048_576, max_completion_tokens: i === 0 ? 128_000 : 262_144,
    });
    // Existing provider/model/API variant views render variant_name. Keep cache rates visible there too.
    assert.match(String(variant.variant_name), i === 0 ? /Z.AI.*channel; cache read \$0.26\/1M/ : /Baseten.*channel; cache read \$0.14\/1M/);
  }
  const product = { ...f.data.models[0], versions: [{ ...channel,
    providers: { ...f.data.providers[2], name: 'Vercel AI Gateway' }, price_variants: variants,
  }] } as unknown as GroupedProduct;
  const expanded = expandApiPricingPayload(buildApiPricingPayload([product]));
  const displayed = expanded[0].versions[0].price_variants!;
  assert.deepEqual(displayed.map(row => row.cached_input_price_per_1m), [0.26, 0.14]);
  assert.deepEqual(displayed.map(row => row.variant_name), variants.map(row => row.variant_name));
  assert.equal(f.data.providers.filter(row => row.slug === 'openrouter').length, 1);
  assert.equal(f.data.providers.some(row => row.slug === 'baseten'), false);
});

test('an exact existing model updates in place, preserving unrelated facts, provider IDs, notes and rows', async () => {
  const unrelated = { id: 88, slug: 'glm-5.3', name: 'GLM 5.3', max_output_tokens: 128000 };
  const f = fixture({ models: [{ ...oldModel, name: 'old', max_output_tokens: 262144, provider_ids: [42], description: 'Keep description', license: 'keep' }, unrelated],
    api_channel_prices: [{ id: 55, model_id: 99, provider_id: 1, notes: 'Keep channel evidence', input_price_per_1m: 7 }] });
  const steps = await seedGlm54(f.tx, true);
  assert.equal(steps.filter(s => s.table === 'models' && s.action === 'insert').length, 0);
  assert.equal(f.data.models[0].id, oldModel.id); assert.equal(f.data.models[0].license, 'keep');
  assert.deepEqual(f.data.models[0].provider_ids, [42, 2, 1]);
  assert.match(String(f.data.models[0].description), /^Keep description\n/);
  assert.match(String(f.data.api_channel_prices[0].notes), /^Keep channel evidence\n/);
  assert.deepEqual(f.data.models[1], unrelated);
  assert.deepEqual(await seedGlm54(f.tx, true), []);
});

test('missing or unexpected provider identities abort before writes; existing legacy Vercel slug is reused', async () => {
  for (const provider of OFFLINE_FIXTURE.providers) {
    for (const providers of [OFFLINE_FIXTURE.providers.filter(row => row.id !== provider.id),
      OFFLINE_FIXTURE.providers.map(row => row.id === provider.id ? { ...row, type: 'reseller' } : row)]) {
      const f = fixture({ providers }); await assert.rejects(seedGlm54(f.tx, true), /missing|Unexpected/); assert.equal(f.writes(), 0);
    }
  }
  for (const slug of ['aliyun', 'aliyun-bailian', 'dashscope']) {
    const f = fixture({ providers: OFFLINE_FIXTURE.providers.map(row => row.id === 4 ? { ...row, slug } : row) });
    await assert.rejects(seedGlm54(f.tx, true), /Unexpected Bailian identity/); assert.equal(f.writes(), 0);
  }
  const f = fixture({ providers: OFFLINE_FIXTURE.providers.map(row => row.id === 3 ? { ...row, slug: 'vercel' } : row) });
  await seedGlm54(f.tx, true); assert.equal(f.data.providers[2].slug, 'vercel'); assert.equal(f.data.providers.length, 5);
});

test('duplicate providers/models/channels/variant keys abort before any writes, including late preflight failures', async () => {
  const cases: Partial<Record<string, FakeRow[]>>[] = [
    ...OFFLINE_FIXTURE.providers.map(provider => ({ providers: [...OFFLINE_FIXTURE.providers, { ...provider, id: 9 }] })),
    { providers: [...OFFLINE_FIXTURE.providers, { id: 9, slug: 'vercel', type: 'aggregator' }] },
    { models: [oldModel, { ...oldModel, id: 100 }] },
    ...[1, 2, 3, 4, 5].map(provider_id => ({ models: [oldModel], api_channel_prices: [
      { id: 1, model_id: 99, provider_id }, { id: 2, model_id: 99, provider_id },
    ] })),
    ...[3, 5].flatMap(provider_id => ['upstream-zai', 'upstream-baseten', 'upstream-prime-intellect', 'unrelated-stale'].map(variant_key => ({ models: [oldModel], api_channel_price_variants: [
      { id: 1, model_id: 99, provider_id, variant_key }, { id: 2, model_id: 99, provider_id, variant_key },
    ] }))),
    ...['aliyun', 'aliyun-bailian', 'dashscope'].map(slug => ({ providers: [...OFFLINE_FIXTURE.providers, { id: 9, slug, type: 'official' }] })),
  ];
  for (const initial of cases) {
    const f = fixture(initial); await assert.rejects(seedGlm54(f.tx, true), /Ambiguous/); assert.equal(f.writes(), 0);
  }
  for (const slug of MODEL_LOOKUP_SLUGS.filter(slug => slug !== MODEL_SLUG)) {
    const f = fixture({ models: [{ ...oldModel, slug }] });
    await assert.rejects(seedGlm54(f.tx, true), /Unexpected model alias/); assert.equal(f.writes(), 0);
    f.data.models.push(oldModel);
    await assert.rejects(seedGlm54(f.tx, true), /Ambiguous/); assert.equal(f.writes(), 0);
  }
});

test('availability locks and unrelated variants survive with one headline per aggregator', async () => {
  for (const provider_id of [3, 5]) {
    const channel = { id: 50, model_id: 99, provider_id, is_available: false, availability_locked: true };
    const locked = { id: 60, model_id: 99, provider_id, variant_key: 'upstream-baseten', is_available: false, availability_locked: true };
    const other = { id: 61, model_id: 99, provider_id, variant_key: 'other', is_headline: true, notes: 'Keep', cached_input_price_per_1m: 7 };
    const f = fixture({ models: [oldModel], api_channel_prices: [channel], api_channel_price_variants: [locked, other] });
    await seedGlm54(f.tx, true);
    assert.equal(f.data.api_channel_prices[0].is_available, false);
    for (const variant of f.data.api_channel_price_variants.filter(row => row.provider_id === provider_id && row.variant_key !== 'other')) assert.equal(variant.is_available, false);
    assert.deepEqual(f.data.api_channel_price_variants.find(row => row.id === 61), { ...other, is_headline: false, updated_at: f.data.api_channel_price_variants.find(row => row.id === 61)!.updated_at });
    for (const id of [3, 5]) assert.equal(f.data.api_channel_price_variants.filter(row => row.provider_id === id && row.is_headline).length, 1);
    assert.deepEqual(await seedGlm54(f.tx, true), []);
  }
});

test('postgres numeric strings, bigint output limits and timestamp strings rerun with zero writes', async () => {
  const f = fixture(); await seedGlm54(f.tx, true);
  for (const table of ['models', 'api_channel_prices', 'api_channel_price_variants']) for (const row of f.data[table]) {
    for (const key of ['context_window', 'input_price_per_1m', 'output_price_per_1m', 'cached_input_price_per_1m']) if (typeof row[key] === 'number') row[key] = String(row[key]);
    if (typeof row.max_output_tokens === 'number') row.max_output_tokens = BigInt(row.max_output_tokens);
    if (row.last_verified instanceof Date) row.last_verified = row.last_verified.toISOString();
  }
  assert.deepEqual(await seedGlm54(f.tx, true), []); assert.equal(f.writes(), 15);
});

test('runRehearsable executes the seed writes in a serializable transaction and rolls them back', async () => {
  const f = fixture(); const before = structuredClone(f.data); const log: string[] = [];
  const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
    assert.equal(isolation, 'isolation level serializable'); log.push('BEGIN');
    try { const result = await work(f.tx); log.push('COMMIT'); return result; }
    catch (error) { Object.assign(f.data, structuredClone(before)); log.push('ROLLBACK'); throw error; }
  } };
  assert.deepEqual(seedStepCounts(await runRehearsable(sql, false, tx => seedGlm54(tx, true))), EXPECTED_NEW_MODEL_COUNTS);
  assert.equal(f.writes(), 15); assert.deepEqual(f.data, before); assert.deepEqual(log, ['BEGIN', 'ROLLBACK']);
  await assert.rejects(runRehearsable(sql, false, async tx => {
    await seedGlm54(tx, true); throw new Error('simulated constraint failure');
  }), /simulated constraint failure/);
  assert.deepEqual(f.data, before); assert.deepEqual(log, ['BEGIN', 'ROLLBACK', 'BEGIN', 'ROLLBACK']);
  assert.ok(GATEWAY_NOTE.includes(ENDPOINT_SOURCE));
});
