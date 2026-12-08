import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_VERTICAL_CATALOG, catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { MAGI_2_CATALOG_1208 as items, MAGI_2_SEED_1208, MAGI_2_SOURCES_1208 as sources } from '../../src/lib/catalog-2026-12-08-magi-2';
import { catalogPriceLabelKeys, labelNonLlmPriceKey } from '../../src/lib/non-llm-price-labels';
import { localizedCatalogNotes } from '../../src/lib/model-description-locale';
import { NonLlmFacts, NonLlmCatalog } from '../../src/components/non-llm-catalog';
import { auditedPrice, AuditedPricingFacts } from '../../src/components/audited-catalog';
import { loadQueryModule } from '../../src/lib/test-helpers/query-module';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import { magi2SeedOptions, seedMagi21208, seedStepCounts, PRODUCTION_SHAPED_DRY_RUN, SEED_TABLES, SAND_PROVIDER_SLUGS } from './catalog-2026-12-08-magi-2';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const sand = { id: 42, slug: 'sand-ai', name: 'Sand.ai', type: 'producer', website: sources.international };
const fixture = (initial: Partial<Record<string, FakeRow[]>> = {}) => fakeSeedTx({ providers: [sand], ...initial });
const [item] = items;
const [domestic, international] = item.usageRates!;
const existingModel = { id: 1, slug: 'magi-2', model_category: 'video', provider_ids: [sand.id] };
const existingRate = { id: 2, model_id: 1, provider_id: sand.id, price_kind: domestic.priceKind, unit: 'second', currency: 'CNY' };

test('one Sand.ai video identity, official sources and verification date; no invented release date', () => {
  assert.deepEqual(items.map(row => row.slug), ['magi-2']);
  assert.equal(AI_VERTICAL_CATALOG.filter(row => row.slug === 'magi-2').length, 1);
  assert.ok(catalogForKind('video-model').includes(item));
  assert.equal(item.name, 'Sand.ai MAGI-2');
  assert.equal(item.provider, 'Sand.ai');
  assert.equal(item.providerSlug, 'sand-ai');
  assert.equal(item.kind, 'video-model');
  assert.equal(item.modelCategory, 'video');
  assert.equal(item.releasedAt, undefined);
  assert.equal(item.lastVerified, '2026-12-08');
  assert.equal(item.verifiedAt, '2026-12-08');
  assert.equal(item.deferredDbSeed, true);
  assert.equal(item.deferredDbSeedScript, MAGI_2_SEED_1208);
  assert.deepEqual(item.sourceUrls!.map(source => source.url), Object.values(sources));
  assert.ok(item.sourceUrls!.every(source => source.publisher === 'Sand.ai'));
});

test('exactly two official Standard rates in original currencies; top-up and unpublished Batch notes in en/zh', () => {
  assert.deepEqual(item.usageRates, [
    { priceKind: 'magi_2_standard_domestic_cny_1080p', price: 0.5, currency: 'CNY', unit: 'second' },
    { priceKind: 'magi_2_standard_international_usd_1080p', price: 0.08, currency: 'USD', unit: 'second' },
  ]);
  assert.equal(item.unit, 'second');
  assert.equal(item.pricingUnit, 'per_second');
  assert.equal(item.resolutionTier, '1080p');
  assert.equal(item.currency, undefined);
  assert.equal(item.pricePerUnit, undefined);
  assert.match(item.pricing, /domestic CNY 0\.5\/s; international USD 0\.08\/s.*1080p.*original currencies, no FX conversion/);
  assert.match(item.notes!, /2026-12-08.*top-up is unsupported/);
  assert.match(item.notes!, /Official offline batch docs do not publish a unit price \(billed at the organization's batch rate\)/);
  assert.match(item.notes!, /original currencies, without FX conversion/);
  assert.match(item.descriptionZh!, /0\.5 元\/秒（1080p）.*0\.08 USD\/s（1080p）/);
  assert.match(item.descriptionZh!, /2026-12-08.*暂不支持充值/);
  assert.match(item.descriptionZh!, /官方离线批量文档未公布单价（按组织批量单价计费）/);
  assert.match(item.descriptionZh!, /原币.*不作汇率换算/);
  assert.doesNotMatch(JSON.stringify(item), /0\.3|Priority|Flex|2026-12-10|ithome/);
  assert.ok(item.usageRates!.every(rate => !/batch/i.test(rate.priceKind)));
});

test('real detail loader and both locale cards resolve /video-models/magi-2 with correctly rendered currencies', async () => {
  const detail = loadQueryModule(new URL('../../src/lib/vertical-model-detail.ts', import.meta.url), {
    '@/lib/vertical-models': { getVerticalModelCatalog: async (kind: string) => { assert.equal(kind, 'video-model'); return catalogForKind('video-model'); } },
    '@/lib/model-usage-prices-query': { getModelUsagePrices: async () => [] },
  });
  const path = detail.verticalKindPath as (kind: string) => string;
  const getDetail = detail.getVerticalModelDetail as (kind: string, slug: string, locale: string) => Promise<{ item: unknown }>;
  assert.equal(path('video-model'), 'video-models');
  assert.match(read('src/app/[locale]/video-models/[slug]/page.tsx'), /getVerticalModelDetail\('video-model'/);
  for (const locale of ['en', 'zh']) {
    assert.equal((await getDetail('video-model', 'magi-2', locale)).item, item);
    assert.equal(localizedCatalogNotes(item, locale), locale === 'zh' ? item.descriptionZh : item.notes);
    assert.equal(auditedPrice(item, locale), item.pricing);
    const cards = renderToStaticMarkup(createElement(NonLlmCatalog, { items, locale }));
    assert.ok(cards.includes(`/${locale}/video-models/magi-2`));
    assert.ok(!cards.includes(`/${locale}/models/magi-2`));
    for (const html of [cards,
      renderToStaticMarkup(createElement(NonLlmFacts, { item, locale })),
      renderToStaticMarkup(createElement(AuditedPricingFacts, { item, locale })),
    ]) {
      assert.match(html, /¥0\.5/);
      assert.match(html, /\$0\.08/);
      assert.doesNotMatch(html, /\$0\.5|¥0\.08/);
      for (const rate of item.usageRates!) assert.ok(html.includes(labelNonLlmPriceKey(rate.priceKind, locale)));
    }
  }
});

test('all price kinds, units and pricing units have non-empty zh/en labels', () => {
  for (const key of [item.pricingUnit!, ...item.usageRates!.flatMap(rate => [rate.priceKind, rate.unit])]) {
    assert.ok(catalogPriceLabelKeys().includes(key));
    for (const messages of [en, zh]) assert.ok((messages.nonLlmModels as Record<string, string>)[key]?.trim(), key);
  }
});

test('CLI defaults offline; --db rolls back; only --apply commits; npm wiring and deploy exclusion', () => {
  for (const args of [[], ['--dry-run']]) assert.deepEqual(magi2SeedOptions(args), { apply: false, db: false });
  for (const args of [['--db'], ['--dry-run', '--db']]) assert.deepEqual(magi2SeedOptions(args), { apply: false, db: true });
  assert.deepEqual(magi2SeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--dry-run', '--apply'], ['--force'], ['--apply=true']]) assert.throws(() => magi2SeedOptions(args), /Usage/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['seed:catalog-2026-12-08-magi-2'], 'tsx scripts/seed-catalog-2026-12-08-magi-2.ts');
  assert.equal(pkg.scripts[MAGI_2_SEED_1208], 'tsx scripts/seed-catalog-2026-12-08-magi-2.ts --apply');
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /magi-2/);
  const cli = read('scripts/seed-catalog-2026-12-08-magi-2.ts');
  assert.match(cli, /批准 apply seed/);
  assert.match(cli, /runRehearsable\(sql, apply, tx => seedMagi21208\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(cli, /dotenv|postgres-admin|\.env\.local/);
  const run = (args: string[], env: NodeJS.ProcessEnv) => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-08-magi-2.ts', ...args], { encoding: 'utf8', env });
  const offline = run([], { ...process.env, DATABASE_URL: 'invalid-do-not-connect' });
  assert.equal(offline.status, 0, offline.stderr);
  assert.match(offline.stdout, /OFFLINE fakeSeedTx rehearsal/);
  assert.match(offline.stdout, /NOT a production dry-run/);
  assert.match(offline.stdout, /"usage_prices":\s*\{\s*"insert": 2/);
  const noDb = { ...process.env }; delete noDb.DATABASE_URL;
  const db = run(['--db'], noDb);
  assert.equal(db.status, 1);
  assert.match(db.stderr, /requires an explicit DATABASE_URL/);
});

test('missing provider previews then creates one official producer, one video model and two Standard rates', async () => {
  const f = fakeSeedTx();
  assert.deepEqual(SEED_TABLES, ['providers', 'models', 'usage_prices']);
  assert.deepEqual(seedStepCounts(await seedMagi21208(f.tx)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 0);
  assert.deepEqual(seedStepCounts(await seedMagi21208(f.tx, true)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 4);
  const provider = f.data.providers[0];
  assert.equal(provider.slug, 'sand-ai');
  assert.equal(provider.type, 'official');
  assert.equal(provider.website, sources.international);
  assert.equal(provider.currency, null);
  const model = f.data.models[0];
  assert.deepEqual(model.provider_ids, [provider.id]);
  assert.equal(model.model_category, 'video');
  assert.equal(model.released_at, undefined);
  assert.match(String(model.description), /Sources:/);
  assert.equal(f.data.usage_prices.length, 2);
  for (const [index, row] of f.data.usage_prices.entries()) {
    assert.equal(row.model_id, model.id);
    assert.equal(row.provider_id, provider.id);
    assert.equal(row.plan_id, null);
    assert.equal(row.price, item.usageRates![index].price);
    assert.equal(row.currency, item.usageRates![index].currency);
    assert.equal(row.unit, 'second');
    assert.equal(row.source_url, index === 0 ? sources.domestic : sources.international);
    assert.deepEqual(row.last_verified, new Date('2026-12-08T00:00:00Z'));
    const constraints = row.constraints_json as Record<string, unknown>;
    assert.equal(constraints.resolution, '1080p');
    assert.equal(constraints.tier, 'Standard');
    assert.equal(constraints.fxConverted, false);
    assert.match(String(constraints.topUp), /Unsupported.*2026-12-08/);
    assert.match(String(constraints.batch), /do not publish a unit price/);
    assert.doesNotMatch(JSON.stringify(row), /0\.3/);
  }
  for (const table of ['plans', 'model_plan_mapping', 'api_channel_prices', 'api_channel_price_variants']) assert.deepEqual(f.data[table], []);
  assert.deepEqual(await seedMagi21208(f.tx, true), []);
  assert.equal(f.writes(), 4);
});

test('known official/producer aliases reuse the provider without rewriting it; no extra channels', async () => {
  for (const slug of SAND_PROVIDER_SLUGS) for (const type of ['official', 'producer']) {
    const provider = { ...sand, slug, type };
    const f = fixture({ providers: [provider] });
    const steps = await seedMagi21208(f.tx, true);
    assert.equal(steps.length, 3);
    assert.deepEqual(f.data.providers, [provider]);
    assert.deepEqual(f.data.models[0].provider_ids, [sand.id]);
    assert.deepEqual(await seedMagi21208(f.tx, true), []);
  }
});

test('caller-owned serializable rehearsal simulates all writes then rollback; apply flag alone allows commit', async () => {
  for (const apply of [false, true]) {
    const f = fakeSeedTx(); const before = structuredClone(f.data); const log: string[] = [];
    const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
      assert.equal(isolation, 'isolation level serializable'); log.push('BEGIN');
      try { const result = await work(f.tx); log.push('COMMIT'); return result; }
      catch (error) { Object.assign(f.data, structuredClone(before)); log.push('ROLLBACK'); throw error; }
    } };
    assert.deepEqual(seedStepCounts(await runRehearsable(sql, apply, tx => seedMagi21208(tx, true))), PRODUCTION_SHAPED_DRY_RUN);
    assert.equal(f.writes(), 4);
    assert.deepEqual(log, ['BEGIN', apply ? 'COMMIT' : 'ROLLBACK']);
    if (!apply) assert.deepEqual(f.data, before);
    await assert.rejects(runRehearsable(sql, false, async () => { throw new Error('constraint failure'); }), /constraint failure/);
  }
});

test('all ambiguous or foreign provider/model/rate/plan identities fail before the first write', async () => {
  for (const initial of [
    { providers: [sand, { ...sand, id: 43, slug: 'sandai' }] },
    ...['aggregator', 'reseller', 'cloud', null].map(type => ({ providers: [{ ...sand, type }] })),
    { providers: [{ ...sand, name: 'Unrelated Sand company' }] },
    { providers: [], models: [existingModel] },
    { models: [existingModel, { ...existingModel, id: 3 }] },
    ...[[99], [42, 99], [], null, undefined].map(provider_ids => ({ models: [{ ...existingModel, provider_ids }] })),
    ...['text', null, undefined].map(model_category => ({ models: [{ ...existingModel, model_category }] })),
    { models: [existingModel], usage_prices: [existingRate, { ...existingRate, id: 3 }] },
    { models: [existingModel], usage_prices: [{ ...existingRate, currency: 'USD' }] },
    { models: [existingModel], usage_prices: [{ ...existingRate, unit: 'minute' }] },
    { models: [existingModel], usage_prices: [{ ...existingRate, price_kind: international.priceKind, currency: 'CNY' }] },
    { models: [existingModel], usage_prices: [{ ...existingRate, plan_id: 7 }] },
    ...[{ id: 7, provider_id: 99 }, { id: 7, provider_id: 42, product_id: 99 }].map(plan => ({
      models: [existingModel], usage_prices: [{ ...existingRate, plan_id: 7 }], plans: [plan],
    })),
  ]) {
    const f = fixture(initial);
    await assert.rejects(seedMagi21208(f.tx, true), /Ambiguous|Unexpected|Wrong/);
    assert.equal(f.writes(), 0);
  }
});

test('locked unavailability, existing official plan and model fields, and unrelated data are preserved', async () => {
  const unrelated = { id: 900, slug: 'unrelated', description: 'untouched' };
  const otherPrice = { id: 901, model_id: 900, provider_id: 99, price: 7 };
  const foreignPrice = { id: 902, model_id: 1, provider_id: 99, price_kind: domestic.priceKind, unit: 'second', price: 8 };
  const f = fixture({ models: [unrelated, { ...existingModel, type: 'multimodal', capabilities: ['existing'], description: 'Existing note', offical_link: 'https://platform.sandai.cn/' }],
    usage_prices: [otherPrice, { ...existingRate, plan_id: 7, price: 99, is_available: false, availability_locked: true }, foreignPrice],
    plans: [{ id: 7, provider_id: 42, product_id: 42 }],
  });
  await seedMagi21208(f.tx, true);
  assert.deepEqual(f.data.providers, [sand]);
  assert.deepEqual(f.data.models[0], unrelated);
  assert.deepEqual(f.data.usage_prices[0], otherPrice);
  assert.deepEqual(f.data.usage_prices[2], foreignPrice);
  assert.equal(f.data.models[1].offical_link, 'https://platform.sandai.cn/');
  assert.ok((f.data.models[1].capabilities as string[]).includes('existing'));
  assert.match(String(f.data.models[1].description), /^Existing note\n/);
  const locked = f.data.usage_prices[1];
  assert.equal(locked.price, 0.5);
  assert.equal(locked.is_available, false);
  assert.equal(locked.availability_locked, true);
  assert.equal(locked.plan_id, 7);
  assert.deepEqual(await seedMagi21208(f.tx, true), []);
  locked.price = '0.500000';
  assert.deepEqual(await seedMagi21208(f.tx, true), []);
});
