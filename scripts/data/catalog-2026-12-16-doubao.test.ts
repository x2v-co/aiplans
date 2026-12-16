import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as seo from '../../src/lib/seo';
import * as policy from '../../src/lib/seo-index-policy';
import * as modelNames from '../../src/lib/model-names';
import * as modelPricing from '../../src/lib/model-pricing-seo';
import * as modelUsage from '../../src/lib/model-usage-prices';
import * as routeParams from '../../src/lib/route-params';
import * as legacy from '../../src/lib/legacy-slug-redirects';
import * as glued from '../../src/lib/glued-model-slug';
import { DOUBAO_SEED_2_2_TURBO, DOUBAO_SOURCE } from '../../src/lib/doubao-seed-2.2-turbo-2026-12-16';
import { localizedModelDescription } from '../../src/lib/model-description-locale';
import { loadQueryModule } from '../../src/lib/test-helpers/query-module';
import { seedDoubaoSeed22Turbo } from './catalog-2026-12-16-doubao';
import { fakeSeedTx } from './fake-seed-tx';

function fixture() {
  return fakeSeedTx({
    providers: [{ id: 1, slug: 'seed', name: 'Seed (字节)', type: 'producer' },
      { id: 2, slug: 'openrouter', name: 'OpenRouter', type: 'aggregator' }],
    models: [{ id: 90, slug: 'doubao-seed-1.6', name: 'Doubao Seed 1.6', provider_ids: [1] }],
    model_offical: [{ id: 91, model_id: 90, producer_id: 1 }],
    api_channel_prices: [{ id: 92, model_id: 90, provider_id: 2,
      input_price_per_1m: 2, output_price_per_1m: 6, cached_input_price_per_1m: 0.25,
      currency: 'USD', price_unit: 'per_1m_tokens' }],
  });
}

test('preview scopes three operations to Doubao 2.2 Turbo and leaves all fixture data untouched', async () => {
  const f = fixture();
  const before = structuredClone(f.data);
  const ops = await seedDoubaoSeed22Turbo(f.tx);
  assert.deepEqual(ops.map(op => [op.table, op.target]), [
    ['models', 'doubao-seed-2.2-turbo'], ['model_offical', 'doubao-seed-2.2-turbo'],
    ['api_channel_prices', 'doubao-seed-2.2-turbo/seed'],
  ]);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
});

test('in-memory replay creates the official channel, preserves 1.6 and is idempotent', async () => {
  const f = fixture();
  const before = structuredClone(f.data);
  await seedDoubaoSeed22Turbo(f.tx, true); // In-memory adapter only, with no database client.
  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.models[0], before.models[0]);
  assert.deepEqual(f.data.model_offical[0], before.model_offical[0]);
  assert.deepEqual(f.data.api_channel_prices[0], before.api_channel_prices[0]);
  const model = f.data.models[1];
  assert.equal(model.slug, 'doubao-seed-2.2-turbo');
  assert.equal(model.name, 'Doubao Seed 2.2 Turbo');
  assert.equal(model.type, 'llm');
  assert.equal(model.model_category, 'text');
  assert.deepEqual(model.provider_ids, [1]);
  assert.equal(model.offical_link, DOUBAO_SOURCE);
  assert.equal(model.context_window, undefined);
  assert.equal(model.released_at, undefined);
  assert.equal(model.open_source, undefined);
  assert.equal(model.max_output_tokens, undefined);
  assert.deepEqual(f.data.model_offical[1], { id: f.data.model_offical[1].id, model_id: model.id, producer_id: 1 });
  const rates = f.data.api_channel_prices.filter(row => row.model_id === model.id);
  assert.equal(rates.length, 1);
  const rate = rates[0];
  assert.equal(rate.provider_id, 1);
  assert.equal(rate.input_price_per_1m, 3);
  assert.equal(rate.output_price_per_1m, 15);
  assert.equal(rate.cached_input_price_per_1m, 0.15);
  assert.equal(rate.currency, 'CNY');
  assert.equal(rate.price_unit, 'per_1m_tokens');
  assert.equal(rate.is_available, true);
  assert.equal((rate.last_verified as Date).toISOString(), '2026-12-16T00:00:00.000Z');
  assert.equal(rate.notes, DOUBAO_SEED_2_2_TURBO.description);
  assert.deepEqual(f.data.usage_prices, []);
  const writes = f.writes();
  assert.deepEqual(await seedDoubaoSeed22Turbo(f.tx, true), []);
  assert.equal(f.writes(), writes);
});

test('bilingual descriptions state exact regular official CNY prices and billing scope', () => {
  assert.equal(DOUBAO_SEED_2_2_TURBO.slug, 'doubao-seed-2.2-turbo');
  assert.equal(DOUBAO_SEED_2_2_TURBO.providerSlug, 'seed');
  assert.equal(DOUBAO_SEED_2_2_TURBO.deferredDbSeed, true);
  assert.equal(DOUBAO_SEED_2_2_TURBO.deferredDbSeedScript, 'seed:catalog-2026-12-16-doubao -- --apply');
  for (const locale of ['en', 'zh']) {
    const copy = localizedModelDescription(DOUBAO_SEED_2_2_TURBO.slug, DOUBAO_SEED_2_2_TURBO.description, locale);
    assert.equal(copy, locale === 'zh' ? DOUBAO_SEED_2_2_TURBO.descriptionZh : DOUBAO_SEED_2_2_TURBO.description);
    for (const value of ['CNY', '¥3', '¥15', '¥0.15', DOUBAO_SOURCE, '2026-12-16']) {
      assert.ok(copy.includes(value), value);
    }
    assert.match(copy, locale === 'zh' ? /常规价格.*每百万 tokens/ : /regular online inference pricing.*per 1M tokens/);
    assert.match(copy, locale === 'zh' ? /非音频输入 ¥3、输出 ¥15、非音频缓存命中 ¥0\.15/ : /non-audio input ¥3, output ¥15, non-audio cached input ¥0\.15/);
    assert.match(copy, locale === 'zh' ? /缓存存储单独计费/ : /cache storage are billed separately/);
    assert.equal(localizedModelDescription('doubao-seed-1.6', 'Existing 1.6 description', locale), 'Existing 1.6 description');
  }
});

test('seeded Doubao 2.2 Turbo resolves the existing /models metadata route in both locales', async () => {
  const f = fixture(); await seedDoubaoSeed22Turbo(f.tx, true);
  const url = new URL('../../src/app/[locale]/models/[slug]/page.tsx', import.meta.url);
  const source = ts.createSourceFile(url.pathname, readFileSync(url, 'utf8'), ts.ScriptTarget.Latest);
  const mocks: Record<string, unknown> = {};
  for (const statement of source.statements) if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) mocks[statement.moduleSpecifier.text] = {};
  const mod = loadQueryModule(url, {
    ...mocks,
    '@/lib/db': { sql: async (parts: TemplateStringsArray, id: unknown) => parts.join('').includes('SELECT id, name')
      ? f.data.models.filter(row => row.slug === id)
      : f.data.api_channel_prices.filter(row => row.model_id === id).map(row => ({ ...row, providers: { name: 'Seed (字节)', type: 'official' } })) },
    '@/lib/route-params': routeParams, '@/lib/legacy-slug-redirects': legacy, '@/lib/glued-model-slug': glued,
    '@/lib/seo': seo, '@/lib/seo-index-policy': policy,
    '@/lib/seo-index-data': { getSeoIndexCatalog: async () => [] },
    '@/lib/model-names': modelNames, '@/lib/model-pricing-seo': modelPricing,
    '@/lib/model-usage-prices': modelUsage, '@/lib/model-usage-prices-query': { getModelUsagePrices: async () => [] },
  }) as { generateMetadata: (props: { params: Promise<{ locale: string; slug: string }> }) => Promise<ReturnType<typeof seo.buildMetadata>> };
  for (const locale of ['en', 'zh']) for (const spec of [DOUBAO_SEED_2_2_TURBO]) {
    const metadata = await mod.generateMetadata({ params: Promise.resolve({ locale, slug: spec.slug }) });
    assert.equal(metadata.alternates?.canonical, `${seo.SITE_URL}/${locale}/models/${spec.slug}`);
    assert.ok(String(metadata.title).includes('Doubao Seed 2.2 Turbo'));
    assert.doesNotMatch(String(metadata.description), /No input price|暂无可用输入报价/);
  }
});

test('seed rejects ambiguous ownership, newer evidence and mismatched prices before any writes', async () => {
  const mutations: Array<(f: ReturnType<typeof fixture>) => void> = [
    f => { f.data.providers = []; },
    f => { f.data.providers.push({ ...f.data.providers[0], id: 3 }); },
    f => { f.data.providers[0].type = 'aggregator'; },
    f => { f.data.models[1].provider_ids = [2]; },
    f => { f.data.models.push({ ...f.data.models[1], id: 99 }); },
    f => { f.data.model_offical[1].producer_id = 2; },
    f => { f.data.model_offical.push({ ...f.data.model_offical[1], id: 99 }); },
    f => { f.data.api_channel_prices.push({ ...f.data.api_channel_prices[1], id: 99 }); },
    f => { f.data.api_channel_prices[1].currency = 'USD'; },
    f => { f.data.api_channel_prices[1].price_unit = 'per_token'; },
    f => { f.data.api_channel_prices[1].last_verified = '2026-12-17'; },
  ];
  for (const mutate of mutations) {
    const f = fixture();
    await seedDoubaoSeed22Turbo(f.tx, true);
    f.data.models[1].description = 'Old description';
    mutate(f);
    const before = structuredClone(f.data), writes = f.writes();
    await assert.rejects(seedDoubaoSeed22Turbo(f.tx, true), /Missing or ambiguous|Wrong|Newer evidence/);
    assert.equal(f.writes(), writes);
    assert.deepEqual(f.data, before);
  }
});

test('seed retains locked channel unavailability', async () => {
  const f = fixture();
  await seedDoubaoSeed22Turbo(f.tx, true);
  Object.assign(f.data.api_channel_prices[1], { is_available: false, availability_locked: true, input_price_per_1m: 9 });
  await seedDoubaoSeed22Turbo(f.tx, true);
  assert.equal(f.data.api_channel_prices[1].is_available, false);
  assert.equal(f.data.api_channel_prices[1].input_price_per_1m, 3);
});

test('manual command defaults to offline preview even with an unusable database URL', () => {
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-16-doubao.ts', ...args], {
      encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'invalid-offline-only' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE synthetic preview; no database connection or writes/);
    const operations = JSON.parse(result.stdout.slice(0, result.stdout.lastIndexOf('\nOFFLINE')));
    assert.equal(operations.length, 3);
    assert.deepEqual(operations.map((op: { table: string }) => op.table), ['models', 'model_offical', 'api_channel_prices']);
  }
});
