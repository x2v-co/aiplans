import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_VERTICAL_CATALOG, catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { NON_LLM_CATALOG } from '../../src/lib/non-llm-catalog';
import { HAPPYWAN_CATALOG_1208 as items, HAPPYWAN_SEED_1208, HAPPYWAN_PRICING } from '../../src/lib/catalog-2026-12-08-happywan';
import { catalogPriceLabelKeys, labelNonLlmPriceKey } from '../../src/lib/non-llm-price-labels';
import { localizedCatalogNotes } from '../../src/lib/model-description-locale';
import { AuditedPricingFacts, auditedPrice } from '../../src/components/audited-catalog';
import { NonLlmCatalog } from '../../src/components/non-llm-catalog';
import { loadQueryModule } from '../../src/lib/test-helpers/query-module';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import { happywanSeedOptions, seedHappywan1208, seedStepCounts, SEED_TABLES, PRODUCTION_SHAPED_DRY_RUN } from './catalog-2026-12-08-happywan';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const qwen = { id: 42, slug: 'qwen', name: 'Qwen', type: 'official' };
const fixture = (initial: Partial<Record<string, FakeRow[]>> = {}) => fakeSeedTx({ providers: [qwen], ...initial });
const [item] = items;
const model = { id: 1, slug: 'happywan', model_category: 'video', provider_ids: [42] };
// Independent oracle transcribed from the verified official CNY price table.
const expected = [
  ['beijing/global happywan 480P', 0.3, 0.3],
  ['beijing/global happywan 720P', 0.6, 0.6],
  ['beijing/global happywan 1080P', 1.2, 1.2],
  ['beijing/global happywan-prime 480P', 0.27, 0.45],
  ['beijing/global happywan-prime 720P', 0.54, 0.9],
  ['beijing/global happywan-prime 1080P', 1.08, 1.8],
  ['singapore international happywan 480P', 0.37471, 0.37471],
  ['singapore international happywan 720P', 0.74942, 0.74942],
  ['singapore international happywan 1080P', 1.49884, 1.49884],
  ['singapore international happywan-prime 480P', 0.297503, 0.495838],
  ['singapore international happywan-prime 720P', 0.612506, 1.020844],
  ['singapore international happywan-prime 1080P', 1.225012, 2.041687],
] as const;

test('one standalone Alibaba/qwen video page with both model IDs, official sources and deferred manual seed', () => {
  assert.equal(items.length, 1);
  assert.equal(item.slug, 'happywan');
  assert.equal(AI_VERTICAL_CATALOG.filter(row => row.slug === 'happywan').length, 1);
  assert.ok(catalogForKind('video-model').includes(item));
  assert.ok(!NON_LLM_CATALOG.includes(item));
  assert.equal(item.kind, 'video-model');
  assert.equal(item.modelCategory, 'video');
  assert.equal(item.provider, 'Alibaba');
  assert.equal(item.providerSlug, 'qwen');
  assert.equal(item.status, 'available');
  assert.equal(item.releasedAt, '2026-12-07');
  assert.equal(item.verifiedAt, '2026-12-08');
  assert.equal(item.lastVerified, '2026-12-08');
  assert.equal(item.currency, 'CNY');
  assert.equal(item.deferredDbSeed, true);
  assert.equal(item.deferredDbSeedScript, HAPPYWAN_SEED_1208);
  assert.equal(item.billingUnit, 'per_second');
  assert.equal(item.pricingUnit, 'per_second');
  assert.equal(item.unit, 'second');
  assert.deepEqual(item.sourceUrls!.map(source => source.url), [HAPPYWAN_PRICING,
    'https://help.aliyun.com/zh/model-studio/happywan',
    'https://help.aliyun.com/zh/model-studio/happywan-prime',
    'https://www.alibabacloud.com/help/zh/model-studio/newly-released-models']);
  assert.doesNotMatch(`${item.pricing} ${JSON.stringify(item.usageRates)}`, /USD|\$/);
  assert.equal(item.pricePerUnit, 0.27);
  assert.equal(item.pricePerUnitHigh, 1.8);
  for (const phrase of ['Listed 2026-12-07', 'up to 45 seconds', 'output resolution',
    'Cost = input video duration × input unit price + output video duration × output unit price',
    'Without input video, only output duration', 'Failed requests incur no charge', 'no free quota',
    'Singapore international', 'official CNY list prices', 'Promotions are excluded',
    'Tokyo, Frankfurt, Virginia and Hong Kong', 'headline CNY 0.27–1.8/second covers only Beijing/global',
    'faster task completion, capabilities aligned with standard']) assert.ok(item.notes!.includes(phrase), phrase);
  for (const phrase of ['happywan', 'happywan-prime', '2026-12-07 上架', '最长 45 秒', '输出分辨率',
    '费用 = 输入视频时长 × 输入单价 + 输出视频时长 × 输出单价', '无输入视频时仅按输出时长计费',
    '请求失败不产生费用', '所有地域均无免费额度', '新加坡国际价格也为 CNY', '官方人民币原价',
    '活动以百炼控制台为准', '输入单价 = 输出单价，仍分列', '优速版输入单价低于其输出单价',
    '优速版任务完成更快，能力对齐标准版']) assert.ok(item.descriptionZh!.includes(phrase), phrase);
});

test('all 24 exact CNY rates: two region groups, standard input=output but separate, prime input<output', () => {
  assert.equal(item.usageRates!.length, 24);
  assert.equal(new Set(item.usageRates!.map(rate => rate.priceKind)).size, 24);
  assert.deepEqual(item.usageRates, expected.flatMap(([prefix, input, output]) => [
    { priceKind: `${prefix} input`, unit: 'second', price: input },
    { priceKind: `${prefix} output`, unit: 'second', price: output },
  ]));
  for (const [prefix, input, output] of expected) {
    if (prefix.includes('happywan-prime')) assert.ok(input < output);
    else assert.equal(input, output);
  }
});

test('real detail loader and bilingual cards resolve /en|zh/video-models/happywan and render exact native prices', async () => {
  const detail = loadQueryModule(new URL('../../src/lib/vertical-model-detail.ts', import.meta.url), {
    '@/lib/vertical-models': { getVerticalModelCatalog: async (kind: string) => { assert.equal(kind, 'video-model'); return catalogForKind('video-model'); } },
    '@/lib/model-usage-prices-query': { getModelUsagePrices: async (slug: string) => { assert.equal(slug, 'happywan'); return []; } },
  });
  const path = detail.verticalKindPath as (kind: string) => string;
  const getDetail = detail.getVerticalModelDetail as (kind: string, slug: string, locale: string) => Promise<{ item: unknown }>;
  assert.equal(path('video-model'), 'video-models');
  assert.match(read('src/app/[locale]/video-models/[slug]/page.tsx'), /kind="video-model"/);
  for (const locale of ['en', 'zh']) {
    assert.equal((await getDetail('video-model', 'happywan', locale)).item, item);
    const cards = renderToStaticMarkup(createElement(NonLlmCatalog, { items, locale }));
    assert.ok(cards.includes(`/${locale}/video-models/happywan`));
    assert.ok(!cards.includes(`/${locale}/models/happywan`));
    assert.equal(localizedCatalogNotes(item, locale), locale === 'zh' ? item.descriptionZh : item.notes);
    const facts = renderToStaticMarkup(createElement(AuditedPricingFacts, { item, locale }));
    for (const rate of item.usageRates!) {
      assert.ok(facts.includes(labelNonLlmPriceKey(rate.priceKind, locale)));
      assert.ok(facts.includes(`¥${rate.price} /`), `${rate.price} must retain exact precision`);
    }
    assert.ok(facts.includes(locale === 'zh' ? '所有地域均无免费额度' : 'All regions have no free quota'));
    assert.ok(auditedPrice(item, locale).startsWith('¥0.27–¥1.80 /'));
  }
});

test('every usage price kind, unit and pricing unit has explicit non-empty en and zh translations', () => {
  for (const key of [item.pricingUnit!, ...item.usageRates!.flatMap(rate => [rate.priceKind, rate.unit])]) {
    assert.ok(catalogPriceLabelKeys().includes(key));
    for (const messages of [en, zh]) assert.ok((messages.nonLlmModels as Record<string, string>)[key]?.trim(), key);
  }
});

test('CLI defaults offline, --db requests rollback, only --apply commits; wiring and deployment exclusion', () => {
  assert.deepEqual(happywanSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(happywanSeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(happywanSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(happywanSeedOptions(['--dry-run', '--db']), { apply: false, db: true });
  assert.deepEqual(happywanSeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--dry-run', '--apply'], ['--force'], ['--apply=true']]) assert.throws(() => happywanSeedOptions(args), /Usage/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['seed:catalog-2026-12-08-happywan'], 'tsx scripts/seed-catalog-2026-12-08-happywan.ts');
  assert.equal(pkg.scripts[HAPPYWAN_SEED_1208], 'tsx scripts/seed-catalog-2026-12-08-happywan.ts --apply');
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /2026-12-08-happywan/);
  const cli = read('scripts/seed-catalog-2026-12-08-happywan.ts');
  assert.match(cli, /批准 apply seed/);
  assert.match(cli, /runRehearsable\(sql, apply, tx => seedHappywan1208\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(cli, /dotenv|postgres-admin|\.env\.local/);
  const run = (args: string[], env: NodeJS.ProcessEnv) => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-08-happywan.ts', ...args], { encoding: 'utf8', env });
  const noDb = { ...process.env }; delete noDb.DATABASE_URL;
  for (const env of [noDb, { ...noDb, DATABASE_URL: 'invalid-do-not-connect' }]) {
    const offline = run([], env);
    assert.equal(offline.status, 0, offline.stderr);
    assert.match(offline.stdout, /OFFLINE fakeSeedTx rehearsal/);
    assert.match(offline.stdout, /NOT a production dry-run/);
    assert.match(offline.stdout, /"usage_prices":\s*\{\s*"insert": 24/);
  }
  const db = run(['--db'], noDb);
  assert.equal(db.status, 1);
  assert.match(db.stderr, /requires an explicit DATABASE_URL/);
  const badArgs = run(['--force'], noDb);
  assert.equal(badArgs.status, 1);
  assert.match(badArgs.stderr, /Usage/);
});

test('complete diff precedes writes; one video model plus 24 official CNY rates; idempotent and minimal tables', async () => {
  const f = fixture();
  assert.deepEqual(SEED_TABLES, ['models', 'usage_prices']);
  assert.deepEqual(seedStepCounts(await seedHappywan1208(f.tx)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 0);
  assert.deepEqual(seedStepCounts(await seedHappywan1208(f.tx, true)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 25);
  assert.deepEqual(f.data.providers, [qwen]);
  for (const table of ['plans', 'model_plan_mapping', 'api_channel_prices', 'api_channel_price_variants']) assert.deepEqual(f.data[table], []);
  const saved = f.data.models[0];
  assert.equal(saved.slug, 'happywan');
  assert.deepEqual(saved.provider_ids, [42]);
  assert.equal(saved.model_category, 'video');
  assert.equal(saved.pricing_unit, 'per_second');
  assert.deepEqual(saved.released_at, new Date('2026-12-07T00:00:00Z'));
  assert.match(String(saved.description), /Sources:/);
  assert.equal(f.data.usage_prices.length, 24);
  for (const [index, row] of f.data.usage_prices.entries()) {
    assert.equal(row.provider_id, 42);
    assert.equal(row.model_id, saved.id);
    assert.equal(row.plan_id, null);
    assert.equal(row.price_kind, item.usageRates![index].priceKind);
    assert.equal(row.price, item.usageRates![index].price);
    assert.equal(row.unit, 'second');
    assert.equal(row.currency, 'CNY');
    assert.equal(row.source_url, HAPPYWAN_PRICING);
    assert.deepEqual(row.last_verified, new Date('2026-12-08T00:00:00Z'));
    const constraints = row.constraints_json as Record<string, unknown>;
    assert.equal(constraints.priceBy, 'output resolution');
    assert.equal(constraints.freeQuota, 'none in all regions');
    assert.equal(constraints.pricePhase, 'official list price');
    assert.equal(constraints.billingFormula, 'input video duration × input unit price + output video duration × output unit price');
    assert.equal(constraints.noInputVideo, 'output duration only');
    assert.equal(constraints.failedRequests, 'no charge');
  }
  assert.deepEqual(await seedHappywan1208(f.tx, true), []);
  assert.equal(f.writes(), 25);
});

test('caller-owned serializable rehearsal executes writes and rolls back; commit mode and error propagation', async () => {
  for (const apply of [false, true]) {
    const f = fixture(); const before = structuredClone(f.data); const log: string[] = [];
    const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
      assert.equal(isolation, 'isolation level serializable'); log.push('BEGIN');
      try { const result = await work(f.tx); log.push('COMMIT'); return result; }
      catch (error) { Object.assign(f.data, structuredClone(before)); log.push('ROLLBACK'); throw error; }
    } };
    assert.deepEqual(seedStepCounts(await runRehearsable(sql, apply, tx => seedHappywan1208(tx, true))), PRODUCTION_SHAPED_DRY_RUN);
    assert.equal(f.writes(), 25);
    assert.deepEqual(log, ['BEGIN', apply ? 'COMMIT' : 'ROLLBACK']);
    if (!apply) assert.deepEqual(f.data, before);
    await assert.rejects(runRehearsable(sql, false, async () => { throw new Error('constraint failure'); }), /constraint failure/);
  }
});

test('missing/ambiguous providers, wrong model ownership/category, duplicate final rate or foreign plan abort before first write', async () => {
  const last = item.usageRates!.at(-1)!;
  const rate = { id: 2, model_id: 1, provider_id: 42, price_kind: last.priceKind, unit: 'second' };
  for (const initial of [
    { providers: [] }, { providers: [qwen, { ...qwen, id: 43 }] },
    { providers: [{ ...qwen, type: 'aggregator' }] },
    { models: [model, { ...model, id: 2 }] },
    { models: [{ ...model, provider_ids: [99] }] },
    { models: [{ ...model, provider_ids: [42, 99] }] },
    { models: [{ ...model, model_category: 'text' }] },
    { models: [model], usage_prices: [rate, { ...rate, id: 3 }] },
    { models: [model], usage_prices: [{ ...rate, plan_id: 7 }], plans: [] },
    { models: [model], usage_prices: [{ ...rate, plan_id: 7 }], plans: [{ id: 7, provider_id: 99 }] },
    { models: [model], usage_prices: [{ ...rate, plan_id: 7 }], plans: [{ id: 7, provider_id: 42, product_id: 99 }] },
  ]) {
    const f = fixture(initial); const before = structuredClone(f.data);
    await assert.rejects(seedHappywan1208(f.tx, true), /Ambiguous|Unexpected|Wrong/);
    assert.equal(f.writes(), 0, 'even errors on the final rate must precede every write');
    assert.deepEqual(f.data, before);
  }
});

test('locked rates, official plan, legacy fields and unrelated data remain intact', async () => {
  const unrelated = { id: 900, slug: 'wan-video', description: 'untouched' };
  const otherPrice = { id: 901, model_id: 900, provider_id: 42, price: 7 };
  const foreignPrice = { id: 902, model_id: 1, provider_id: 99, price: 5 };
  const f = fixture({ models: [unrelated, { ...model, type: 'multimodal', capabilities: ['existing'], description: 'Existing note', offical_link: item.url }],
    usage_prices: [otherPrice, foreignPrice, { id: 2, model_id: 1, provider_id: 42, plan_id: 7, price_kind: item.usageRates![0].priceKind, unit: 'second', price: 99, is_available: false, availability_locked: true }],
    plans: [{ id: 7, provider_id: 42, product_id: 42 }],
  });
  await seedHappywan1208(f.tx, true);
  assert.deepEqual(f.data.models[0], unrelated);
  assert.deepEqual(f.data.usage_prices.slice(0, 2), [otherPrice, foreignPrice]);
  assert.equal(f.data.models[1].offical_link, item.url);
  assert.ok((f.data.models[1].capabilities as string[]).includes('existing'));
  assert.match(String(f.data.models[1].description), /^Existing note\n/);
  const locked = f.data.usage_prices[2];
  assert.equal(locked.price, 0.3);
  assert.equal(locked.is_available, false);
  assert.equal(locked.availability_locked, true);
  assert.equal(locked.plan_id, 7);
  assert.deepEqual(await seedHappywan1208(f.tx, true), []);
});
