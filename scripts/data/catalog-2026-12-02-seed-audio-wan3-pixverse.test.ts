import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_VERTICAL_CATALOG } from '../../src/lib/ai-vertical-catalog';
import { auditedPrice, AuditedPricingFacts } from '../../src/components/audited-catalog';
import { fakeSeedTx } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';
import {
  CATALOG_ITEMS, catalogSeedOptions, OFFLINE_EXPECTED_COUNTS, offlineFixture,
  seedCatalog, seedStepCounts, VERIFIED_AT,
} from './catalog-2026-12-02-seed-audio-wan3-pixverse';

const [audio, wan, pixverse] = CATALOG_ITEMS;

test('exact CNY headline bands, verified dates, family paths and providers', () => {
  for (const [item, low, high, kind] of [[audio, 0.35, 6, 'music-model'], [wan, 0.3, 1.8, 'video-model'], [pixverse, 0.18, 0.83, 'video-model']] as const) {
    assert.equal(item.currency, 'CNY');
    assert.equal(item.pricePerUnit, low);
    assert.equal(item.pricePerUnitHigh, high);
    assert.equal(item.kind, kind);
    assert.equal(item.priceStatus, 'priced');
    assert.equal(item.pricingConfidence, 'verified');
    assert.equal(item.lastVerified, '2026-12-02');
    assert.equal(item.verifiedAt, '2026-12-02');
    assert.equal(item.status, 'available');
    assert.ok(!item.deferredDbSeed);
    for (const locale of ['en', 'zh']) assert.match(auditedPrice(item, locale), /^¥/);
  }
  assert.equal(audio.slug, 'seed-audio');
  assert.equal(wan.slug, 'wan-video');
  assert.equal(pixverse.slug, 'pixverse-v6-max');
  assert.equal(pixverse.providerSlug, 'pixverse');
  assert.equal(pixverse.pricingProviderSlug, 'qwen');
  assert.equal(AI_VERTICAL_CATALOG.find(item => item.slug === 'pixverse-r2')!.kind, 'world-model');
});

test('public pricing facts render every tier and exact CNY Singapore decimals in both locales', () => {
  for (const locale of ['en', 'zh']) {
    assert.equal(auditedPrice(audio, locale), `¥0.35–¥6.00 / ${locale === 'zh' ? '分钟' : 'minute'}`);
    assert.equal(auditedPrice(wan, locale), `¥0.30–¥1.80 / ${locale === 'zh' ? '秒' : 'second'}`);
    assert.equal(auditedPrice(pixverse, locale), `¥0.18–¥0.83 / ${locale === 'zh' ? '秒' : 'second'}`);
    for (const item of CATALOG_ITEMS) {
      const html = renderToStaticMarkup(createElement(AuditedPricingFacts, { item, locale }));
      for (const rate of item.usageRates!) assert.ok(html.includes(`¥${rate.price} /`), `${item.slug}/${rate.priceKind}`);
      assert.doesNotMatch(html, /\$/);
      assert.match(html, /2026-12-02/);
    }
  }
});

test('Seed Audio five tiers, invocation ID and billing rules replace undisclosed copy', () => {
  assert.deepEqual(audio.usageRates!.map(rate => [rate.priceKind, rate.unit, rate.price]), [
    ['文生音频', 'minute', 1], ['多模态参考生音频（输入不含视频）', 'minute', 1],
    ['多模态参考生音频（输入包含视频）', 'minute', 6], ['视频翻配', 'minute', 4], ['音频分轨', 'minute', 0.35],
  ]);
  for (const copy of [audio.pricing, audio.notes!]) {
    assert.match(copy, /doubao-seed-audio-1-5/);
    assert.match(copy, /doubao-seed-audio-1-5-261128/);
    assert.doesNotMatch(copy, /undisclosed|未公开|Reference only|1\.0 is/i);
  }
  for (const rule of ['usage.duration_ms', '倍速不影响计费时长', '每条实际输出音轨', '审核失败']) assert.ok(audio.notes!.includes(rule));
  assert.ok(audio.inputModalities!.includes('video'));
  assert.equal(audio.billingUnit, 'per_minute');
  assert.deepEqual(audio.sourceUrls!.map(source => source.url), [
    'https://www.volcengine.com/docs/82379/1544106',
    'https://ark.volcengine.com/region:cn-beijing/docs/seed-audio-1-5',
  ]);
});

test('Wan six regions have distinct resolution kinds and exact Singapore decimals in numbers and copy', () => {
  assert.equal(wan.usageRates!.length, 36);
  assert.equal(new Set(wan.usageRates!.map(rate => rate.priceKind)).size, 36);
  for (const region of ['华北2（北京）', '日本（东京）全球', '德国（法兰克福）全球', '美国（弗吉尼亚）全球', '中国香港 全球', '新加坡国际']) {
    const rates = wan.usageRates!.filter(rate => rate.priceKind.startsWith(`${region} `));
    assert.deepEqual(rates.map(rate => rate.price), region === '新加坡国际'
      ? [0.37471, 0.74942, 1.49884, 0.495838, 1.020844, 2.041687] : [0.3, 0.6, 1.2, 0.45, 0.9, 1.8]);
    assert.ok(rates.every(rate => rate.unit === 'second'));
  }
  for (const copy of [wan.pricing, wan.notes!]) {
    for (const decimal of ['0.37471', '0.74942', '1.49884', '0.495838', '1.020844', '2.041687']) assert.ok(copy.includes(decimal));
    assert.match(copy, /折扣已结束/);
    assert.match(copy, /无免费额度/);
    assert.match(copy, /wan2\.7-t2v.*0\.6 \/ 1\.0/);
    assert.doesNotMatch(copy, /限时7折|30% off|0\.21\/|≈/);
  }
  assert.match(wan.notes!, /计费时长 = 输入视频时长 \+ 输出视频时长/);
});

test('PixVerse both official IDs share Beijing audio/resolution tiers and no promotion', () => {
  assert.deepEqual(pixverse.usageRates!.map(rate => rate.price), [0.27, 0.33, 0.44, 0.83, 0.18, 0.27, 0.33, 0.65]);
  assert.ok(pixverse.usageRates!.every(rate => rate.unit === 'second' && rate.priceKind.startsWith('华北2（北京）')));
  for (const copy of [pixverse.pricing, pixverse.notes!]) {
    assert.match(copy, /pixverse\/pixverse-v6-max-t2v/);
    assert.match(copy, /pixverse\/pixverse-v6-max-it2v/);
    assert.match(copy, /免费额度：无/);
    assert.doesNotMatch(copy, /5折|USD|新加坡/);
  }
  assert.match(pixverse.notes!, /输入不计费/);
  assert.match(pixverse.notes!, /请求失败不产生费用/);
});

test('offline fixture writes all 49 CNY prices, resolves identities, preserves producers and reruns as a no-op', async () => {
  const f = fakeSeedTx(offlineFixture());
  const steps = await seedCatalog(f.tx, true);
  assert.deepEqual(seedStepCounts(steps), OFFLINE_EXPECTED_COUNTS);
  assert.equal(f.data.usage_prices.length, 49);
  assert.ok(f.data.usage_prices.every(row => row.currency === 'CNY' && row.last_verified instanceof Date));
  for (const item of CATALOG_ITEMS) {
    const model = f.data.models.find(row => row.slug === item.slug)!;
    const owner = f.data.providers.find(row => row.slug === item.providerSlug)!;
    const channel = f.data.providers.find(row => row.slug === item.pricingProviderSlug)!;
    const plan = f.data.plans.find(row => row.slug === `${item.slug}-official-pricing`)!;
    assert.deepEqual(model.provider_ids, [owner.id]);
    assert.equal(f.data.model_offical.find(row => row.model_id === model.id)!.producer_id, owner.id);
    assert.equal(plan.provider_id, channel.id);
    assert.equal(plan.currency, 'CNY');
    assert.equal(plan.price, null);
    assert.equal(plan.annual_price, null);
    assert.ok(f.data.model_plan_mapping.some(row => row.model_id === model.id && row.plan_id === plan.id && row.source === 'manual'));
    const usage = f.data.usage_prices.filter(row => row.model_id === model.id);
    assert.equal(usage.length, item.usageRates!.length);
    for (const rate of item.usageRates!) {
      const row = usage.find(row => row.price_kind === rate.priceKind)!;
      assert.equal(row.provider_id, channel.id);
      assert.equal(row.plan_id, plan.id);
      assert.equal(row.price, rate.price);
      assert.equal(row.source_url, item.sourceUrls![0].url);
    }
  }
  const before = structuredClone(f.data);
  const writes = f.writes();
  assert.deepEqual(await seedCatalog(f.tx, true), []);
  assert.deepEqual(f.data, before);
  assert.equal(f.writes(), writes);
});

test('preview never writes; rehearsal executes writes then restores the offline snapshot', async () => {
  const f = fakeSeedTx(offlineFixture());
  const before = structuredClone(f.data);
  assert.deepEqual(seedStepCounts(await seedCatalog(f.tx)), OFFLINE_EXPECTED_COUNTS);
  assert.equal(f.writes(), 0);
  const sql = { async begin(_isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
    try { return await work(f.tx); } catch (error) { Object.assign(f.data, structuredClone(before)); throw error; }
  } };
  const steps = await runRehearsable(sql, false, tx => seedCatalog(tx, true));
  assert.equal(f.writes(), 61);
  assert.deepEqual(seedStepCounts(steps), OFFLINE_EXPECTED_COUNTS);
  assert.deepEqual(f.data, before);
});

test('repairs exact prices but preserves IDs, planless rows, manual locks and unrelated data', async () => {
  const f = fakeSeedTx(offlineFixture());
  await seedCatalog(f.tx, true);
  const row = f.data.usage_prices.find(row => String(row.price_kind).includes('新加坡国际 wan3.0-video-prime 1080P'))!;
  const id = row.id;
  Object.assign(row, { price: 1.8, currency: 'USD', plan_id: null, is_available: false, availability_locked: true });
  const foreign = { id: 9000, model_id: row.model_id, provider_id: 999, price_kind: row.price_kind, price: 42, unit: 'second', currency: 'USD' };
  f.data.usage_prices.push(foreign);
  await seedCatalog(f.tx, true);
  assert.equal(row.id, id);
  assert.equal(row.price, 2.041687);
  assert.equal(row.currency, 'CNY');
  assert.equal(row.plan_id, null);
  assert.equal(row.is_available, false);
  assert.deepEqual(f.data.usage_prices.find(row => row.id === 9000), foreign);
  assert.deepEqual(await seedCatalog(f.tx, true), []);
});

test('retires superseded generic rows only in the matching channel and reference plan', async () => {
  const f = fakeSeedTx(offlineFixture());
  f.data.usage_prices.push(
    { id: 70, model_id: 10, provider_id: 1, plan_id: null, price_kind: 'availability', unit: 'availability', price: null, is_available: true },
    { id: 71, model_id: 11, provider_id: 2, plan_id: null, price_kind: 'generation', unit: 'generation', price: 0.21, is_available: true },
    { id: 72, model_id: 11, provider_id: 2, plan_id: 999, price_kind: 'generation', unit: 'generation', price: 0.21, is_available: true },
  );
  await seedCatalog(f.tx, true);
  assert.equal(f.data.usage_prices.find(row => row.id === 70)!.is_available, false);
  assert.equal(f.data.usage_prices.find(row => row.id === 71)!.is_available, false);
  assert.equal(f.data.usage_prices.find(row => row.id === 72)!.is_available, true);
  assert.deepEqual(await seedCatalog(f.tx, true), []);
});

for (const scenario of ['missing provider', 'duplicate provider', 'wrong provider type', 'duplicate model', 'wrong model owner', 'wrong plan owner', 'duplicate rate', 'wrong rate plan', 'wrong rate unit', 'wrong producer', 'duplicate mapping', 'newer evidence']) {
  test(`${scenario} aborts the entire seed before any writes`, async () => {
    const f = fakeSeedTx(offlineFixture());
    await seedCatalog(f.tx, true);
    const model = f.data.models.find(row => row.slug === 'pixverse-v6-max')!;
    const plan = f.data.plans.find(row => row.slug === 'pixverse-v6-max-official-pricing')!;
    const row = f.data.usage_prices.find(row => row.model_id === model.id)!;
    if (scenario === 'missing provider') f.data.providers.pop();
    if (scenario === 'duplicate provider') f.data.providers.push({ ...f.data.providers[0], id: 9000 });
    if (scenario === 'wrong provider type') f.data.providers[0].type = 'reseller';
    if (scenario === 'duplicate model') f.data.models.push({ ...model, id: 9000 });
    if (scenario === 'wrong model owner') model.provider_ids = [999];
    if (scenario === 'wrong plan owner') plan.provider_id = 999;
    if (scenario === 'duplicate rate') f.data.usage_prices.push({ ...row, id: 9000 });
    if (scenario === 'wrong rate plan') row.plan_id = 999;
    if (scenario === 'wrong rate unit') row.unit = 'minute';
    if (scenario === 'wrong producer') f.data.model_offical.find(row => row.model_id === model.id)!.producer_id = 999;
    if (scenario === 'duplicate mapping') f.data.model_plan_mapping.push({ ...f.data.model_plan_mapping.find(row => row.model_id === model.id)!, id: 9000 });
    if (scenario === 'newer evidence') row.last_verified = new Date('2026-12-03T00:00:00Z');
    // Force an earlier pending update, so a late collision must still write zero rows.
    f.data.models[0].description = 'stale';
    const before = structuredClone(f.data);
    const writes = f.writes();
    await assert.rejects(seedCatalog(f.tx, true), /nothing written/);
    assert.equal(f.writes(), writes);
    assert.deepEqual(f.data, before);
  });
}

test('CLI defaults offline, accepts only explicit DB/apply options and rejects conflicting flags', () => {
  assert.deepEqual(catalogSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(catalogSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(catalogSeedOptions(['--apply']), { apply: true, db: true });
  assert.deepEqual(catalogSeedOptions(['--db', '--dry-run']), { apply: false, db: true });
  assert.throws(() => catalogSeedOptions(['--apply', '--dry-run']), /Usage/);
  assert.throws(() => catalogSeedOptions(['--unknown']), /Usage/);
  const cli = 'scripts/seed-catalog-2026-12-02-seed-audio-wan3-pixverse.ts';
  const run = spawnSync(process.execPath, ['--import', 'tsx', cli], {
    encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'invalid://must-not-connect' },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /OFFLINE.*rolled back/);
  assert.match(run.stdout, /NOT a production dry-run/);
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const db = spawnSync(process.execPath, ['--import', 'tsx', cli, '--db'], { encoding: 'utf8', env });
  assert.equal(db.status, 1);
  assert.match(db.stderr, /requires an explicit DATABASE_URL/);
  const source = readFileSync(cli, 'utf8');
  assert.doesNotMatch(source, /import.*postgres-admin|dotenv|loadEnv/);
  assert.equal(VERIFIED_AT.toISOString(), '2026-12-02T00:00:00.000Z');
});
