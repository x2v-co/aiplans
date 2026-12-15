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
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_VERTICAL_CATALOG, catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { LIQUID_D1_3_CATALOG, LIQUID_D1_3_SPECS, LIQUID_D1_DOCS, LIQUID_D1_SEED } from '../../src/lib/liquid-d1-3-2026-12-15';
import { localizedCatalogNotes, localizedModelDescription } from '../../src/lib/model-description-locale';
import { DecisionModelCatalog } from '../../src/components/audited-catalog';
import { loadQueryModule } from '../../src/lib/test-helpers/query-module';
import { seedLiquidD13 } from './catalog-2026-12-15-liquid';
import { fakeSeedTx } from './fake-seed-tx';
import { isVerifiedFreeOutput } from '../utils/audit-price-policy';

function fixture() {
  return fakeSeedTx({
    providers: [{ id: 1, slug: 'liquid', name: 'Liquid AI', type: 'official' }], model_offical: [],
    models: [{ id: 90, slug: 'liquid-d1', context_window: 65_536 }, { id: 91, slug: 'liquid-d1-ultra', context_window: 32_768 }],
    api_channel_prices: [{ id: 92, model_id: 90, provider_id: 9, input_price_per_1m: 0.02, notes: 'Legacy Vercel tariff' }],
  });
}

test('new Liquid pages use exact official prices, input limits, bilingual copy and deferred seeds', () => {
  assert.deepEqual(LIQUID_D1_3_CATALOG.map(item => item.slug), ['liquid-d1-3', 'liquid-d1-3-ultra']);
  for (const [index, item] of LIQUID_D1_3_CATALOG.entries()) {
    assert.equal(catalogForKind('decision-model').find(row => row.slug === item.slug), item);
    assert.equal(AI_VERTICAL_CATALOG.filter(row => row.slug === item.slug).length, 1);
    assert.equal(item.inputPricePer1M, index === 0 ? 0.02 : 0.042);
    assert.equal(item.outputPricePer1M, 0);
    assert.equal(item.pricePer1MTasks, null);
    assert.equal(item.currency, 'USD');
    assert.equal(item.pricingUnit, 'per_1m_tokens');
    assert.equal(item.pricingProviderSlug, 'liquid');
    assert.equal(item.pricingChannel, 'Liquid API');
    assert.deepEqual(item.inputModalities, ['text', 'image', 'audio']);
    assert.equal(item.contextWindow, 65_536);
    assert.match(item.contextWindowLabel!, /per question/);
    assert.equal(item.lastVerified, '2026-12-15');
    assert.equal(item.verifiedAt, '2026-12-15');
    assert.equal(item.releasedAt, undefined); // Verification date is not a release date.
    assert.equal(item.deferredDbSeed, true);
    assert.equal(item.deferredDbSeedScript, `${LIQUID_D1_SEED} -- --apply`);
    assert.equal(item.sourceUrls![0].url, LIQUID_D1_DOCS);
    assert.match(item.notes!, /docs\.liquid\.ai/);
    assert.match(localizedCatalogNotes(item, 'zh')!, /每个问题.*65,536/);
    assert.match(localizedModelDescription(item.slug!, '', 'zh'), /来源.*docs\.liquid\.ai/);
    assert.equal(localizedCatalogNotes(item, 'en'), item.notes);
    for (const locale of ['en', 'zh']) {
      const html = renderToStaticMarkup(createElement(DecisionModelCatalog, { items: [item], locale }));
      assert.ok(html.includes(`/${locale}/decision-models/${item.slug}`));
      assert.ok(html.includes(`$${item.inputPricePer1M}`));
    }
  }
  assert.match(LIQUID_D1_3_CATALOG[0].bestFor, /Faster, lower-cost/);
  assert.match(LIQUID_D1_3_CATALOG[1].bestFor, /latest, most capable/);
  for (const slug of ['liquid-d1', 'liquid-d1-ultra']) {
    const old = catalogForKind('decision-model').find(item => item.slug === slug)!;
    assert.equal(old.pricingProviderSlug, 'vercel-ai-gateway');
    assert.deepEqual(old.inputModalities, ['text', 'image']);
    assert.equal(old.lastVerified, '2026-11-03');
  }
});

test('decision detail resolver finds both canonical slugs without database access', async () => {
  const { getVerticalModelDetail } = loadQueryModule(new URL('../../src/lib/vertical-model-detail.ts', import.meta.url), {
    '@/lib/vertical-models': { getVerticalModelCatalog: async () => catalogForKind('decision-model') },
    '@/lib/model-usage-prices-query': { getModelUsagePrices: () => { throw new Error('Unexpected usage query'); } },
  }) as { getVerticalModelDetail: (kind: string, slug: string, locale: string) => Promise<{ item: { slug: string }; source: string }> };
  for (const locale of ['en', 'zh']) for (const spec of LIQUID_D1_3_SPECS) {
    const detail = await getVerticalModelDetail('decision-model', spec.slug, locale);
    assert.equal(detail.item.slug, spec.slug);
    assert.equal(detail.source, 'catalog');
  }
});

test('offline preview has six operations and no writes; in-memory replay preserves old models and channels', async () => {
  const f = fixture();
  const before = structuredClone(f.data);
  assert.equal((await seedLiquidD13(f.tx)).length, 6);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  await seedLiquidD13(f.tx, true); // In-memory adapter only; never a database connection.
  assert.deepEqual(f.data.models.slice(0, 2), before.models);
  assert.deepEqual(f.data.api_channel_prices[0], before.api_channel_prices[0]);
  for (const spec of LIQUID_D1_3_SPECS) {
    const model = f.data.models.find(row => row.slug === spec.slug)!;
    assert.ok(model.id > 0);
    assert.equal(model.model_category, 'decision');
    assert.deepEqual(model.provider_ids, [1]);
    assert.equal(model.context_window, 65_536);
    assert.deepEqual(model.input_modalities, ['text', 'image', 'audio']);
    assert.ok(f.data.model_offical.some(row => row.model_id === model.id && row.producer_id === 1));
    const rate = f.data.api_channel_prices.find(row => row.model_id === model.id)!;
    assert.equal(rate.provider_id, 1);
    assert.equal(rate.input_price_per_1m, spec.input);
    assert.equal(rate.output_price_per_1m, 0);
    assert.equal(rate.currency, 'USD');
    assert.equal(rate.price_unit, 'per_1m_tokens');
    assert.match(String(rate.notes), /docs\.liquid\.ai/);
    assert.equal((rate.last_verified as Date).toISOString(), '2026-12-15T00:00:00.000Z');
    assert.equal(rate.cached_input_price_per_1m, undefined);
  }
  const writes = f.writes();
  assert.deepEqual(await seedLiquidD13(f.tx, true), []);
  assert.equal(f.writes(), writes);
});

test('seeded models pass the actual /models metadata lookup in both locales with official prices', async () => {
  const f = fixture(); await seedLiquidD13(f.tx, true);
  const url = new URL('../../src/app/[locale]/models/[slug]/page.tsx', import.meta.url);
  const source = ts.createSourceFile(url.pathname, readFileSync(url, 'utf8'), ts.ScriptTarget.Latest);
  const mocks: Record<string, unknown> = {};
  for (const statement of source.statements) if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) mocks[statement.moduleSpecifier.text] = {};
  const mod = loadQueryModule(url, {
    ...mocks,
    '@/lib/db': { sql: async (parts: TemplateStringsArray, id: unknown) => parts.join('').includes('SELECT id, name')
      ? f.data.models.filter(row => row.slug === id)
      : f.data.api_channel_prices.filter(row => row.model_id === id).map(row => ({ ...row, providers: { name: 'Liquid AI', type: 'official' } })) },
    '@/lib/route-params': routeParams, '@/lib/legacy-slug-redirects': legacy, '@/lib/glued-model-slug': glued,
    '@/lib/seo': seo, '@/lib/seo-index-policy': policy,
    '@/lib/seo-index-data': { getSeoIndexCatalog: async () => [] },
    '@/lib/model-names': modelNames, '@/lib/model-pricing-seo': modelPricing,
    '@/lib/model-usage-prices': modelUsage, '@/lib/model-usage-prices-query': { getModelUsagePrices: async () => [] },
  }) as { generateMetadata: (props: { params: Promise<{ locale: string; slug: string }> }) => Promise<ReturnType<typeof seo.buildMetadata>> };
  for (const locale of ['en', 'zh']) for (const spec of LIQUID_D1_3_SPECS) {
    const metadata = await mod.generateMetadata({ params: Promise.resolve({ locale, slug: spec.slug }) });
    assert.equal(metadata.alternates?.canonical, `${seo.SITE_URL}/${locale}/models/${spec.slug}`);
    assert.ok(String(metadata.title).includes(spec.model === 'd1.3' ? 'Liquid d1.3 ' : 'Liquid d1.3 Ultra '));
    assert.doesNotMatch(String(metadata.description), /No input price|暂无可用输入报价/);
  }
});

test('seed validates the entire scope before writes and preserves locked availability', async () => {
  const f = fixture();
  await seedLiquidD13(f.tx, true);
  const rate = f.data.api_channel_prices[2];
  Object.assign(rate, { is_available: false, availability_locked: true });
  await seedLiquidD13(f.tx, true);
  assert.equal(rate.is_available, false);
  for (const [change, pattern] of [
    [{ last_verified: '2026-12-16' }, /Newer evidence/],
    [{ currency: 'EUR' }, /currency\/unit/],
    [{ price_unit: 'per_token' }, /currency\/unit/],
  ] as const) {
    const g = fixture(); await seedLiquidD13(g.tx, true);
    Object.assign(g.data.api_channel_prices[2], change);
    // Also stage a change to the first model, proving the second model's failure aborts all writes.
    g.data.models[2].description = 'stale description';
    const count = g.writes();
    await assert.rejects(seedLiquidD13(g.tx, true), pattern);
    assert.equal(g.writes(), count);
  }
  for (const mutate of [
    (g: ReturnType<typeof fixture>) => { g.data.providers = []; },
    (g: ReturnType<typeof fixture>) => { g.data.providers.push({ ...g.data.providers[0], id: 2 }); },
    (g: ReturnType<typeof fixture>) => { g.data.providers[0].type = 'aggregator'; },
    (g: ReturnType<typeof fixture>) => { g.data.models.push({ id: 99, slug: 'liquid-d1-3-ultra', provider_ids: [99] }); },
    (g: ReturnType<typeof fixture>) => { g.data.models.push({ id: 99, slug: 'liquid-d1-3' }, { id: 98, slug: 'liquid-d1-3' }); },
  ]) {
    const g = fixture(); mutate(g);
    await assert.rejects(seedLiquidD13(g.tx, true), /Missing or ambiguous|Wrong/);
    assert.equal(g.writes(), 0);
  }
});

test('actual sitemap emits all eight bilingual model and decision URLs after the in-memory seed', async () => {
  const f = fixture(); await seedLiquidD13(f.tx, true);
  const catalog = f.data.models.filter(row => LIQUID_D1_3_SPECS.some(spec => spec.slug === row.slug)).map(row => ({
    slug: row.slug, description: row.description, active: true, is_llm: String(row.type).includes('llm'),
    available_api_count: 1, api_price_count: 1, priced_plan_count: 0, usage_price_count: 0,
    plan_count: 0, priced_subscription_count: 0, priced_subscription_provider_count: 0, updated_at: row.updated_at,
  }));
  const mod = loadQueryModule(new URL('../../src/lib/build-sitemap.ts', import.meta.url), {
    './plan-lifecycle-query': { currentPlanCondition: () => true },
    '@/lib/ai-vertical-catalog': { AI_VERTICAL_CATALOG: LIQUID_D1_3_CATALOG },
    '@/lib/db': { sql: async () => [] },
    '@/lib/seo-index-data': { getSeoIndexCatalog: async () => catalog },
    '@/lib/sitemap-static-paths': { STATIC_PATHS: [] },
    '@/lib/quota/data': { getVerifiedQuotaEstimates: async () => [] },
    '@/lib/quota/estimates': { quotaChanges: () => [] },
    '@/lib/grouped-products': { getGroupedProducts: async () => [] },
    '@/lib/compare-model-pairs': { generateWhitelistModelPairs: () => [] },
    '@/lib/compare-provider-pairs': { generateWhitelistProviderPairs: () => [] },
    '@/lib/plans': { getPlans: async () => [] },
    '@/lib/compare-plan-pairs': { generateWhitelistPlanPairs: () => [] },
  }) as { buildSitemap: () => Promise<Array<{ url: string }>> };
  const urls = (await mod.buildSitemap()).map(row => row.url);
  for (const locale of ['en', 'zh']) for (const spec of LIQUID_D1_3_SPECS) for (const path of ['models', 'decision-models']) {
    assert.ok(urls.includes(`${seo.SITE_URL}/${locale}/${path}/${spec.slug}`));
  }
});

test('free-output audit exception is limited to the two exact Liquid official tariffs', () => {
  for (const spec of LIQUID_D1_3_SPECS) {
    assert.equal(isVerifiedFreeOutput(spec.slug, 'liquid', spec.input), true);
    for (const provider of ['vercel-ai-gateway', 'openrouter', undefined]) assert.equal(isVerifiedFreeOutput(spec.slug, provider, spec.input), false);
    for (const input of [null, 0, 1]) assert.equal(isVerifiedFreeOutput(spec.slug, 'liquid', input), false);
  }
});

test('manual command defaults to offline preview even with an unusable database URL', () => {
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-15-liquid.ts', ...args], {
      encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'invalid-offline-only' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE synthetic preview; no database connection or writes/);
    const operations = JSON.parse(result.stdout.slice(0, result.stdout.lastIndexOf('\nOFFLINE')));
    assert.equal(operations.length, 6);
    assert.deepEqual([...new Set(operations.map((op: { table: string }) => op.table))], ['models', 'model_offical', 'api_channel_prices']);
  }
});
