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
import { FUGU_MAX_V2, FUGU_SOURCE } from '../../src/lib/fugu-max-v2-2026-12-15';
import { localizedModelDescription } from '../../src/lib/model-description-locale';
import { loadQueryModule } from '../../src/lib/test-helpers/query-module';
import { seedFuguMaxV2 } from './catalog-2026-12-15-fugu';
import { fakeSeedTx } from './fake-seed-tx';

function fixture() {
  return fakeSeedTx({
    providers: [{ id: 1, slug: 'sakana', name: 'Sakana', type: 'producer' },
      { id: 2, slug: 'openrouter', name: 'OpenRouter', type: 'aggregator' }],
    models: [{ id: 90, slug: 'sakana-fugu-max', name: 'Fugu Max', provider_ids: [1] }],
    model_offical: [{ id: 91, model_id: 90, producer_id: 1 }],
    api_channel_prices: [{ id: 92, model_id: 90, provider_id: 2,
      input_price_per_1m: 2, output_price_per_1m: 6, cached_input_price_per_1m: 0.25,
      currency: 'USD', price_unit: 'per_1m_tokens' }],
  });
}

test('preview scopes three operations to Fugu v2 and leaves all fixture data untouched', async () => {
  const f = fixture();
  const before = structuredClone(f.data);
  const ops = await seedFuguMaxV2(f.tx);
  assert.deepEqual(ops.map(op => [op.table, op.target]), [
    ['models', 'sakana-fugu-max-v2'], ['model_offical', 'sakana-fugu-max-v2'],
    ['api_channel_prices', 'sakana-fugu-max-v2/sakana'],
  ]);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
});

test('in-memory replay creates the official channel, preserves v1 and is idempotent', async () => {
  const f = fixture();
  const before = structuredClone(f.data);
  await seedFuguMaxV2(f.tx, true); // In-memory adapter only, with no database client.
  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.models[0], before.models[0]);
  assert.deepEqual(f.data.model_offical[0], before.model_offical[0]);
  assert.deepEqual(f.data.api_channel_prices[0], before.api_channel_prices[0]);
  const model = f.data.models[1];
  assert.equal(model.slug, 'sakana-fugu-max-v2');
  assert.equal(model.name, 'Fugu Max v2');
  assert.equal(model.type, 'llm');
  assert.equal(model.model_category, 'text');
  assert.deepEqual(model.provider_ids, [1]);
  assert.equal(model.offical_link, FUGU_SOURCE);
  assert.equal(model.context_window, undefined);
  assert.equal(model.released_at, undefined);
  assert.deepEqual(f.data.model_offical[1], { id: f.data.model_offical[1].id, model_id: model.id, producer_id: 1 });
  const rates = f.data.api_channel_prices.filter(row => row.model_id === model.id);
  assert.equal(rates.length, 1);
  const rate = rates[0];
  assert.equal(rate.provider_id, 1);
  assert.equal(rate.input_price_per_1m, 1);
  assert.equal(rate.output_price_per_1m, 4.5);
  assert.equal(rate.cached_input_price_per_1m, 0.1);
  assert.equal(rate.currency, 'USD');
  assert.equal(rate.price_unit, 'per_1m_tokens');
  assert.equal(rate.is_available, true);
  assert.equal((rate.last_verified as Date).toISOString(), '2026-12-15T00:00:00.000Z');
  assert.equal(rate.notes, FUGU_MAX_V2.description);
  assert.deepEqual(f.data.usage_prices, []);
  const writes = f.writes();
  assert.deepEqual(await seedFuguMaxV2(f.tx, true), []);
  assert.equal(f.writes(), writes);
});

test('bilingual descriptions state exact official prices, context independence and per-call tools', () => {
  assert.equal(FUGU_MAX_V2.modelId, 'fugu-max-v2.0');
  assert.equal(FUGU_MAX_V2.deferredDbSeed, true);
  assert.equal(FUGU_MAX_V2.deferredDbSeedScript, 'seed:catalog-2026-12-15-fugu -- --apply');
  for (const locale of ['en', 'zh']) {
    const copy = localizedModelDescription(FUGU_MAX_V2.slug, FUGU_MAX_V2.description, locale);
    for (const value of ['fugu-max-v2.0', '$1', '$4.50', '$0.10', '$0.007', 'web_search', 'web_fetch', FUGU_SOURCE, '2026-12-15']) {
      assert.ok(copy.includes(value), value);
    }
    assert.match(copy, locale === 'zh' ? /与上下文长度无关/ : /regardless of context length/);
    assert.match(copy, locale === 'zh' ? /每次调用 \$0\.007/ : /\$0\.007 per call/);
    assert.match(copy, locale === 'zh' ? /缓存输入 \$0\.10/ : /cached input \$0\.10/);
    assert.equal(localizedModelDescription('sakana-fugu-max', 'Existing v1 description', locale), 'Existing v1 description');
  }
});

test('seeded Fugu v2 resolves the existing /models metadata route in both locales', async () => {
  const f = fixture(); await seedFuguMaxV2(f.tx, true);
  const url = new URL('../../src/app/[locale]/models/[slug]/page.tsx', import.meta.url);
  const source = ts.createSourceFile(url.pathname, readFileSync(url, 'utf8'), ts.ScriptTarget.Latest);
  const mocks: Record<string, unknown> = {};
  for (const statement of source.statements) if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) mocks[statement.moduleSpecifier.text] = {};
  const mod = loadQueryModule(url, {
    ...mocks,
    '@/lib/db': { sql: async (parts: TemplateStringsArray, id: unknown) => parts.join('').includes('SELECT id, name')
      ? f.data.models.filter(row => row.slug === id)
      : f.data.api_channel_prices.filter(row => row.model_id === id).map(row => ({ ...row, providers: { name: 'Sakana', type: 'official' } })) },
    '@/lib/route-params': routeParams, '@/lib/legacy-slug-redirects': legacy, '@/lib/glued-model-slug': glued,
    '@/lib/seo': seo, '@/lib/seo-index-policy': policy,
    '@/lib/seo-index-data': { getSeoIndexCatalog: async () => [] },
    '@/lib/model-names': modelNames, '@/lib/model-pricing-seo': modelPricing,
    '@/lib/model-usage-prices': modelUsage, '@/lib/model-usage-prices-query': { getModelUsagePrices: async () => [] },
  }) as { generateMetadata: (props: { params: Promise<{ locale: string; slug: string }> }) => Promise<ReturnType<typeof seo.buildMetadata>> };
  for (const locale of ['en', 'zh']) for (const spec of [FUGU_MAX_V2]) {
    const metadata = await mod.generateMetadata({ params: Promise.resolve({ locale, slug: spec.slug }) });
    assert.equal(metadata.alternates?.canonical, `${seo.SITE_URL}/${locale}/models/${spec.slug}`);
    assert.ok(String(metadata.title).includes('Fugu Max v2'));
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
    f => { f.data.api_channel_prices[1].currency = 'EUR'; },
    f => { f.data.api_channel_prices[1].price_unit = 'per_token'; },
    f => { f.data.api_channel_prices[1].last_verified = '2026-12-16'; },
  ];
  for (const mutate of mutations) {
    const f = fixture();
    await seedFuguMaxV2(f.tx, true);
    f.data.models[1].description = 'Old description';
    mutate(f);
    const before = structuredClone(f.data), writes = f.writes();
    await assert.rejects(seedFuguMaxV2(f.tx, true), /Missing or ambiguous|Wrong|Newer evidence/);
    assert.equal(f.writes(), writes);
    assert.deepEqual(f.data, before);
  }
});

test('seed retains locked channel unavailability', async () => {
  const f = fixture();
  await seedFuguMaxV2(f.tx, true);
  Object.assign(f.data.api_channel_prices[1], { is_available: false, availability_locked: true, input_price_per_1m: 9 });
  await seedFuguMaxV2(f.tx, true);
  assert.equal(f.data.api_channel_prices[1].is_available, false);
  assert.equal(f.data.api_channel_prices[1].input_price_per_1m, 1);
});

test('manual command defaults to offline preview even with an unusable database URL', () => {
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-15-fugu.ts', ...args], {
      encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'invalid-offline-only' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE synthetic preview; no database connection or writes/);
    const operations = JSON.parse(result.stdout.slice(0, result.stdout.lastIndexOf('\nOFFLINE')));
    assert.equal(operations.length, 3);
    assert.deepEqual(operations.map((op: { table: string }) => op.table), ['models', 'model_offical', 'api_channel_prices']);
  }
});
