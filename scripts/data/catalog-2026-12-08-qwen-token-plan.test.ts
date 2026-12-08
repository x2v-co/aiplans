import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { QWEN_TOKEN_PLAN_CLASSIFICATIONS } from '../config/plan-classifications';
import { runRehearsable } from '../db/rehearsal';
import { fakeSeedTx } from './fake-seed-tx';
import {
  catalogSeedOptions, IDENTICAL_EXPECTED_COUNTS, OFFLINE_EXPECTED_COUNTS,
  OLD_NOTES_EXPECTED_COUNTS, offlineFixture, PRODUCTION_SHAPED_DRY_RUN,
  seedCatalog, seedStepCounts, VERIFIED_AT,
} from './catalog-2026-12-08-qwen-token-plan';

const cli = 'scripts/seed-catalog-2026-12-08-qwen-token-plan.ts';
const cnSource = 'https://help.aliyun.com/zh/model-studio/token-plan-personal-overview';
const intlSource = 'https://www.alibabacloud.com/help/en/model-studio/token-plan-personal-overview';
const expectedTiers = [
  ['lite', 'Lite', 20_000, '1-2', 39, 6, 19.5, 3],
  ['essential', 'Essential', 45_000, '2-3', 79, 10, 39.5, 5],
  ['standard', 'Standard', 80_000, '3-4', 139, 18, null, null],
  ['pro', 'Pro', 200_000, '6-8', 312, 43, null, null],
] as const;

test('eight classified plans have exact standard prices, monthly Credits and current evidence', async () => {
  const f = fakeSeedTx(offlineFixture());
  const steps = await seedCatalog(f.tx, true);
  assert.deepEqual(seedStepCounts(steps), OFFLINE_EXPECTED_COUNTS);
  assert.deepEqual(seedStepCounts(steps), PRODUCTION_SHAPED_DRY_RUN);
  assert.deepEqual(steps.map(s => s.target), QWEN_TOKEN_PLAN_CLASSIFICATIONS.map(c => c.planSlug));
  assert.equal(f.data.plans.length, 8);
  for (const intl of [false, true]) for (const [rank, [slug, name, credits, concurrent, cny, usd, newCny, newUsd]] of expectedTiers.entries()) {
    const plan = f.data.plans.find(p => p.slug === `qwen-token-plan-${slug}${intl ? '-intl' : ''}`)!;
    const region = intl ? 'Singapore' : 'Beijing';
    const currency = intl ? 'USD' : 'CNY';
    assert.equal(plan.name, `Qwen Token Plan ${name} (${region})`);
    assert.equal(plan.price, intl ? usd : cny);
    assert.equal(plan.currency, currency);
    assert.equal(plan.region, region);
    assert.equal(plan.provider_id, 1);
    assert.equal(plan.product_id, 1);
    assert.equal(plan.pricing_model, 'subscription');
    assert.equal(plan.price_unit, 'per_month');
    assert.equal(plan.tier, 'individual');
    assert.equal(plan.plan_kind, 'agent');
    assert.equal(plan.plan_category, 'agent');
    assert.equal(plan.plan_line, intl ? 'qwen-token-plan-intl' : 'qwen-token-plan');
    assert.equal(plan.tier_rank, rank + 1);
    assert.equal(plan.billing_granularity, 'flat_monthly');
    assert.equal(plan.quota_unit, 'credits');
    assert.equal(plan.included_credits, credits);
    assert.equal(plan.included_usage_amount, credits);
    assert.equal(plan.included_usage_unit, 'credit');
    assert.deepEqual(plan.quotas, [{ amount: credits, unit: 'credit', period: 'month' }]);
    assert.deepEqual(plan.model_selector, { only_extra: true, extra: [] });
    assert.equal(plan.is_official, true);
    assert.equal(plan.source, 'manual');
    assert.deepEqual(plan.last_verified, VERIFIED_AT);
    assert.ok(!('promo_ends_at' in plan));
    const notes = String(plan.notes);
    for (const text of [cnSource, intlSource, 'Verified 2026-12-08', `${region} region only`, `concurrent agents ${concurrent}`,
      'Credits billed', 'Unused monthly Credits do not roll over', 'Interactive use in coding/agent tools only, not batch/backends',
      'Quota uplift effective 2026-11-09T20:00:00+08:00', `${intl ? 'USD 15' : 'CNY 100'} per pack / 20,000 Credits, max 5; active subscription required`]) {
      assert.ok(notes.includes(text), `${plan.slug}: ${text}`);
    }
    if (newCny != null) {
      assert.ok(notes.includes(`New-user half price ${currency} ${intl ? newUsd : newCny} until 2027-01-01 00:00:00 UTC+8`));
      assert.match(notes, /all accounts under the same user have never bought Token Plan Personal/);
      assert.match(notes, /No Harness benefits/);
    } else {
      assert.match(notes, /No new-user half-price discount for Standard or Pro/);
      assert.match(notes, /Includes Harness benefits/);
    }
    if (slug === 'pro') assert.match(notes, /Existing Pro subscribers keep their old price for the current cycle/);
    assert.doesNotMatch(notes, /2026-11-30|qwen4-max-preview/);
  }
});

test('second apply is zero; old November notes update eight rows without changing IDs or unrelated tables', async () => {
  const f = fakeSeedTx({ ...offlineFixture(), models: [{ id: 10, slug: 'unrelated' }],
    usage_prices: [{ id: 20, price: 12 }], model_plan_mapping: [{ id: 30, model_id: 10, plan_id: 40 }] });
  const unrelated = structuredClone(f.data);
  await seedCatalog(f.tx, true);
  const before = structuredClone(f.data);
  const writes = f.writes();
  assert.deepEqual(await seedCatalog(f.tx, true), []);
  assert.deepEqual(seedStepCounts([]), IDENTICAL_EXPECTED_COUNTS);
  assert.equal(f.writes(), writes);
  assert.deepEqual(f.data, before);
  for (const plan of f.data.plans) {
    plan.notes = String(plan.notes).replace('2027-01-01 00:00:00 UTC+8', '2026-11-30 23:59:59 UTC+8') + ' Old November evidence.';
    plan.last_verified = new Date('2026-11-11T00:00:00Z');
    plan.model_selector = { only_extra: true, extra: ['qwen4-max-preview'] };
  }
  const updates = await seedCatalog(f.tx, true);
  assert.deepEqual(seedStepCounts(updates), OLD_NOTES_EXPECTED_COUNTS);
  for (const [index, plan] of f.data.plans.entries()) {
    assert.deepEqual({ ...plan, updated_at: before.plans[index].updated_at }, before.plans[index]);
  }
  for (const table of Object.keys(unrelated).filter(table => table !== 'plans')) assert.deepEqual(f.data[table], unrelated[table]);
  assert.deepEqual(await seedCatalog(f.tx, true), []);
});

test('Postgres numeric strings and date-only verification rerun as a no-op', async () => {
  const f = fakeSeedTx(offlineFixture());
  await seedCatalog(f.tx, true);
  for (const plan of f.data.plans) {
    for (const field of ['price', 'included_credits', 'included_usage_amount']) plan[field] = String(plan[field]);
    plan.last_verified = '2026-12-08';
  }
  const writes = f.writes();
  assert.deepEqual(await seedCatalog(f.tx, true), []);
  assert.equal(f.writes(), writes);
});

test('fresher last_verified preserves the complete row while other rows update', async () => {
  const f = fakeSeedTx(offlineFixture());
  await seedCatalog(f.tx, true);
  const plan = f.data.plans[0];
  Object.assign(plan, { price: 999, notes: 'Later evidence', last_verified: new Date('2026-12-09T00:00:00Z'), model_selector: { extra: ['future-model'] } });
  f.data.plans[1].notes = 'stale';
  const before = structuredClone(plan);
  const steps = await seedCatalog(f.tx, true);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].target, f.data.plans[1].slug);
  assert.deepEqual(plan, before);
});

for (const scenario of ['missing provider', 'duplicate provider', 'wrong provider type', 'duplicate plan', 'wrong provider owner', 'missing provider owner', 'wrong product owner']) {
  test(`${scenario} fails closed before writes`, async () => {
    const f = fakeSeedTx(offlineFixture());
    await seedCatalog(f.tx, true);
    f.data.plans[0].notes = 'stale';
    const last = f.data.plans.at(-1)!;
    if (scenario === 'missing provider') f.data.providers = [];
    if (scenario === 'duplicate provider') f.data.providers.push({ ...f.data.providers[0], id: 99 });
    if (scenario === 'wrong provider type') f.data.providers[0].type = 'reseller';
    if (scenario === 'duplicate plan') f.data.plans.push({ ...last, id: 99 });
    if (scenario === 'wrong provider owner') last.provider_id = 99;
    if (scenario === 'missing provider owner') last.provider_id = null;
    if (scenario === 'wrong product owner') last.product_id = 99;
    const before = structuredClone(f.data);
    const writes = f.writes();
    await assert.rejects(seedCatalog(f.tx, true), /nothing written/);
    assert.equal(f.writes(), writes);
    assert.deepEqual(f.data, before);
  });
}

test('producer owner is supported; preview is read-only; offline rehearsal restores all rows', async () => {
  const fixture = offlineFixture();
  fixture.providers[0].type = 'producer';
  const f = fakeSeedTx(fixture);
  const before = structuredClone(f.data);
  assert.deepEqual(seedStepCounts(await seedCatalog(f.tx)), OFFLINE_EXPECTED_COUNTS);
  assert.equal(f.writes(), 0);
  const sql = { async begin(_isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
    try { return await work(f.tx); } catch (error) { Object.assign(f.data, structuredClone(before)); throw error; }
  } };
  const steps = await runRehearsable(sql, false, tx => seedCatalog(tx, true));
  assert.deepEqual(seedStepCounts(steps), OFFLINE_EXPECTED_COUNTS);
  assert.equal(f.writes(), 8);
  assert.deepEqual(f.data, before);
});

test('CLI defaults offline even with an invalid DB URL; DB options require explicit URL', () => {
  for (const [args, expected] of [
    [[], { apply: false, db: false }], [['--dry-run'], { apply: false, db: false }],
    [['--db'], { apply: false, db: true }], [['--db', '--dry-run'], { apply: false, db: true }],
    [['--apply'], { apply: true, db: true }], [['--apply', '--db'], { apply: true, db: true }],
  ] as const) assert.deepEqual(catalogSeedOptions([...args]), expected);
  for (const args of [['--apply', '--dry-run'], ['--unknown'], ['--db-dry-run']]) assert.throws(() => catalogSeedOptions(args), /Usage/);
  const run = spawnSync(process.execPath, ['--import', 'tsx', cli], {
    encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'invalid://must-not-connect' },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /OFFLINE.*rolled back/);
  assert.match(run.stdout, /NOT a production dry-run/);
  const env = { ...process.env };
  delete env.DATABASE_URL;
  for (const arg of ['--db', '--apply']) {
    const run = spawnSync(process.execPath, ['--import', 'tsx', cli, arg], { encoding: 'utf8', env });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /requires an explicit DATABASE_URL/);
  }
  const source = readFileSync(cli, 'utf8');
  assert.match(source, /Do not apply until the operator says 「批准 apply seed」/);
  assert.doesNotMatch(source, /import.*postgres-admin|dotenv|loadEnv/);
  assert.equal(VERIFIED_AT.toISOString(), '2026-12-08T00:00:00.000Z');
});

test('npm commands are present and seed is absent from deploy scripts and workflows', () => {
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(scripts['seed:catalog-2026-12-08-qwen-token-plan'], `tsx ${cli}`);
  assert.equal(scripts['seed:catalog-2026-12-08-qwen-token-plan:apply'], `tsx ${cli} --apply`);
  function check(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) check(path);
      else if (/\.(sh|ya?ml)$/.test(path)) assert.doesNotMatch(readFileSync(path, 'utf8'), /2026-12-08-qwen-token-plan/, path);
    }
  }
  check('deploy');
  check('.github/workflows');
});
