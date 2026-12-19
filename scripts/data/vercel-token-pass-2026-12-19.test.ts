import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Sql } from 'postgres';
import { gatewaySubscriptionEconomics } from '../../src/lib/gateway-subscription';
import { normalizePlanKind } from '../../src/lib/plan-kinds';
import { fakeSeedTx } from './fake-seed-tx';
import {
  HOLIDAY_BUNDLE_ENDS_PST,
  HOLIDAY_BUNDLE_ENDS_UTC,
  HOLIDAY_BUNDLE_ENDS_UTC8,
  offlineFixture,
  seedVercelTokenPass20261219,
  TOKEN_PASS_CHANGELOG,
  TOKEN_PASS_DOCS,
  TOKEN_PASS_HOLIDAY_BUNDLE,
  TOKEN_PASS_PLUS_SLUG,
  TOKEN_PASS_SLUG,
  tokenPass20261219SeedOptions,
  VERIFIED_AT,
} from './vercel-token-pass-2026-12-19';

test('offline dry-run issues SELECTs only and previews update + plus insert without creating missing models', async () => {
  const f = fakeSeedTx(offlineFixture());
  const before = structuredClone(f.data);
  const result = await seedVercelTokenPass20261219(f.tx, false);

  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.deepEqual(result.missingModels, ['Amazon Ergo 1.0']);
  assert.deepEqual(result.counts, {
    plans: { insert: 1, update: 1, skip: 0 },
    model_plan_mapping: { insert: 5, update: 0, skip: 1 },
  });

  const baseStep = result.steps.find(step => step.table === 'plans' && step.target === TOKEN_PASS_SLUG)!;
  assert.equal(baseStep.action, 'update');
  assert.deepEqual(baseStep.changes.price, { from: 30, to: 5 });
  assert.deepEqual(baseStep.changes.monthly_api_credit_usd, { from: 150, to: 100 });

  const plusStep = result.steps.find(step => step.table === 'plans' && step.target === TOKEN_PASS_PLUS_SLUG)!;
  assert.equal(plusStep.action, 'insert');
  assert.equal(plusStep.changes.price.to, 20);
  assert.equal(plusStep.changes.monthly_api_credit_usd.to, 200);
});

test('apply updates vercel-token-pass in place, inserts vercel-token-pass-plus, and is idempotent', async () => {
  const f = fakeSeedTx(offlineFixture());
  const modelCountBefore = f.data.models.length;
  const applied = await seedVercelTokenPass20261219(f.tx, true);

  assert.deepEqual(applied.missingModels, ['Amazon Ergo 1.0']);
  assert.equal(f.data.models.length, modelCountBefore, 'must never create missing models');
  assert.equal(f.data.plans.length, 2);

  const basePlan = f.data.plans.find(p => p.slug === TOKEN_PASS_SLUG)!;
  assert.equal(basePlan.id, 201, 'must preserve existing plan id and foreign keys');
  assert.equal(normalizePlanKind(String(basePlan.plan_kind)), 'gateway_subscription');
  assert.equal(basePlan.price, 5);
  assert.equal(basePlan.monthly_api_credit_usd, 100);
  assert.equal(basePlan.tier_rank, 1);
  assert.equal(basePlan.quota_unit, 'usd');
  assert.equal(basePlan.has_overage_pricing, false);
  assert.deepEqual(basePlan.quotas, []);
  assert.equal(basePlan.last_verified, VERIFIED_AT);
  assert.deepEqual((basePlan.model_selector as { only_extra: boolean; extra: string[] }), {
    only_extra: true,
    extra: ['kimi-k3', 'moonshotai-kimi-k3-1-pro', 'glm-5.3', 'glm-5.3-flash', 'deepseek-v4.1-flash'],
  });
  const baseEcon = gatewaySubscriptionEconomics(basePlan as never)!;
  assert.equal(baseEcon.creditMultiple, 20);
  assert.equal(baseEcon.costFactor, 0.05);
  assert.equal(baseEcon.hardStop, true);

  const baseNotes = String(basePlan.notes);
  assert.match(baseNotes, /20% limit per 5-hour rolling window/);
  assert.match(baseNotes, /Hobby and Pro teams/);
  assert.match(baseNotes, /Legacy \$30\/month \(\$80 credit\) tier is no longer offered to new customers/);
  assert.match(baseNotes, /\$10 for the first month.*\$25\/month \(\$20 Pro \+ \$5 Token Pass\)/);
  assert.ok(baseNotes.includes(HOLIDAY_BUNDLE_ENDS_PST));
  assert.ok(baseNotes.includes(HOLIDAY_BUNDLE_ENDS_UTC));
  assert.ok(baseNotes.includes(HOLIDAY_BUNDLE_ENDS_UTC8));
  assert.ok(baseNotes.includes(TOKEN_PASS_CHANGELOG));
  assert.ok(baseNotes.includes(TOKEN_PASS_DOCS));
  assert.ok(baseNotes.includes(TOKEN_PASS_HOLIDAY_BUNDLE));

  const plusPlan = f.data.plans.find(p => p.slug === TOKEN_PASS_PLUS_SLUG)!;
  assert.ok(plusPlan.id > 0);
  assert.equal(plusPlan.name, 'Token Pass Plus');
  assert.equal(plusPlan.price, 20);
  assert.equal(plusPlan.monthly_api_credit_usd, 200);
  assert.equal(plusPlan.tier_rank, 2);
  assert.equal(plusPlan.plan_line, 'vercel-token-pass');
  assert.equal(plusPlan.last_verified, VERIFIED_AT);
  const plusEcon = gatewaySubscriptionEconomics(plusPlan as never)!;
  assert.equal(plusEcon.creditMultiple, 10);
  assert.equal(plusEcon.costFactor, 0.1);
  assert.equal(plusEcon.hardStop, true);
  assert.match(String(plusPlan.notes), /no 5-hour rolling window limit/i);

  const baseMappings = f.data.model_plan_mapping.filter(m => m.plan_id === basePlan.id);
  const plusMappings = f.data.model_plan_mapping.filter(m => m.plan_id === plusPlan.id);
  assert.equal(baseMappings.length, 5);
  assert.equal(plusMappings.length, 5);
  assert.ok(plusMappings.every(m => m.source === 'manual'));

  const writesAfterFirst = f.writes();
  assert.equal(writesAfterFirst, 7); // 1 plan update + 1 plan insert + 5 plus mappings

  const repeat = await seedVercelTokenPass20261219(f.tx, true);
  assert.deepEqual(repeat.counts, {
    plans: { insert: 0, update: 0, skip: 0 },
    model_plan_mapping: { insert: 0, update: 0, skip: 1 },
  });
  assert.equal(f.writes(), writesAfterFirst, 'second apply must perform zero writes');
});

test('maps all 6 models including Amazon Ergo 1.0 when present in catalog and handles fresh inserts', async () => {
  const f = fakeSeedTx({
    providers: [{ id: 1, slug: 'vercel', name: 'Vercel', type: 'aggregator' }],
    models: [
      { id: 101, slug: 'kimi-k3', name: 'Kimi K3' },
      { id: 102, slug: 'kimi-k3.1-pro', name: 'Kimi K3.1 Pro' },
      { id: 103, slug: 'glm-5.3', name: 'GLM 5.3' },
      { id: 104, slug: 'glm-5.3-flash', name: 'GLM 5.3 Flash' },
      { id: 105, slug: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash' },
      { id: 106, slug: 'amazon-ergo-1.0', name: 'Amazon Ergo 1.0' },
    ],
  });

  const first = await seedVercelTokenPass20261219(f.tx, true);
  assert.deepEqual(first.missingModels, []);
  assert.deepEqual(first.counts, {
    plans: { insert: 2, update: 0, skip: 0 },
    model_plan_mapping: { insert: 12, update: 0, skip: 0 },
  });
  assert.equal(f.data.model_plan_mapping.length, 12);

  const second = await seedVercelTokenPass20261219(f.tx, true);
  assert.deepEqual(second.steps, []);
});

test('wraps JSONB plan columns with tx.json on insert and update', async () => {
  const f = fakeSeedTx(offlineFixture());
  const jsonWrapped: unknown[] = [];
  const wrappedTx = Object.assign(
    ((parts: TemplateStringsArray | unknown, ...values: unknown[]) =>
      (f.tx as unknown as (...args: unknown[]) => unknown)(parts, ...values)) as unknown as Sql,
    {
      json: (value: unknown) => {
        jsonWrapped.push(value);
        return (f.tx as unknown as { json: (v: unknown) => unknown }).json(value);
      },
    },
  );

  await seedVercelTokenPass20261219(wrappedTx, true);
  // 3 JSONB columns (features, quotas, model_selector) * 2 plans = 6 tx.json calls
  assert.equal(jsonWrapped.length, 6);
});

test('newer last_verified protects existing plan and its mappings without blocking the other tier', async () => {
  const initial = offlineFixture();
  initial.plans[0].last_verified = '2026-12-20T00:00:00Z';
  initial.plans[0].price = 7;
  // Also mark one existing mapping as derived so we prove newer plan verification does not rewrite mappings either
  initial.model_plan_mapping[0].source = 'derived';

  const f = fakeSeedTx(initial);
  const result = await seedVercelTokenPass20261219(f.tx, true);

  assert.deepEqual(result.counts, {
    plans: { insert: 1, update: 0, skip: 1 },
    model_plan_mapping: { insert: 5, update: 0, skip: 1 },
  });
  const basePlan = f.data.plans.find(p => p.slug === TOKEN_PASS_SLUG)!;
  assert.equal(basePlan.price, 7, 'fresher Token Pass row must remain untouched');
  assert.equal(f.data.model_plan_mapping[0].source, 'derived', 'mappings of fresher plan must remain untouched');
  const plusPlan = f.data.plans.find(p => p.slug === TOKEN_PASS_PLUS_SLUG)!;
  assert.equal(plusPlan.price, 20, 'Token Pass Plus is still inserted');

  // When both plans have newer last_verified, zero writes occur
  const bothFresher = fakeSeedTx({
    ...offlineFixture(),
    plans: [
      { ...offlineFixture().plans[0], last_verified: '2026-12-20T00:00:00Z' },
      { ...offlineFixture().plans[0], id: 202, slug: TOKEN_PASS_PLUS_SLUG, name: 'Token Pass Plus', price: 25, last_verified: '2026-12-21T00:00:00Z' },
    ],
  });
  const skipped = await seedVercelTokenPass20261219(bothFresher.tx, true);
  assert.equal(bothFresher.writes(), 0);
  assert.equal(skipped.counts.plans.skip, 2);
});

test('missing/ambiguous provider, wrong owner, or duplicate model fails before any write', async () => {
  const cases: Array<(f: ReturnType<typeof fakeSeedTx>) => void> = [
    f => { f.data.providers = []; },
    f => { f.data.providers.push({ id: 2, slug: 'vercel', name: 'Vercel', type: 'aggregator' }); },
    f => { f.data.plans[0].provider_id = 999; },
    f => { f.data.models.push({ id: 199, slug: 'glm-5-3', name: 'GLM 5.3 dup' }); },
  ];
  for (const mutate of cases) {
    const f = fakeSeedTx(offlineFixture());
    mutate(f);
    await assert.rejects(
      seedVercelTokenPass20261219(f.tx, true),
      /Ambiguous or missing|Wrong plan owner/,
    );
    assert.equal(f.writes(), 0);
  }
});

test('CLI option parsing and package.json registration default to offline dry-run', () => {
  assert.deepEqual(tokenPass20261219SeedOptions([]), { apply: false, db: false });
  assert.deepEqual(tokenPass20261219SeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(tokenPass20261219SeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(tokenPass20261219SeedOptions(['--dry-run', '--db']), { apply: false, db: true });
  assert.deepEqual(tokenPass20261219SeedOptions(['--apply']), { apply: true, db: true });
  assert.throws(() => tokenPass20261219SeedOptions(['--apply', '--dry-run']));
  assert.throws(() => tokenPass20261219SeedOptions(['--unknown']));

  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(
    pkg.scripts['seed:vercel-token-pass-2026-12-19'],
    'tsx scripts/seed-vercel-token-pass-2026-12-19.ts',
  );
});

test('runner defaults to offline synthetic preview even when DATABASE_URL is set, and --db requires explicit DATABASE_URL', () => {
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/seed-vercel-token-pass-2026-12-19.ts', ...args],
      {
        encoding: 'utf8',
        env: { ...process.env, DATABASE_URL: 'invalid://offline-preview-must-not-connect' },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE synthetic preview; no database connection or writes/);
    assert.match(result.stdout, /vercel-token-pass-plus/);
    assert.match(result.stdout, /"to": 5/);
    assert.match(result.stdout, /"to": 100/);
    assert.match(result.stdout, /"to": 200/);
  }

  const envWithoutDb = { ...process.env };
  delete envWithoutDb.DATABASE_URL;
  const missingDb = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'scripts/seed-vercel-token-pass-2026-12-19.ts', '--db'],
    { encoding: 'utf8', env: envWithoutDb },
  );
  assert.notEqual(missingDb.status, 0);
  assert.match(missingDb.stderr, /Explicit DATABASE_URL required/);
});
