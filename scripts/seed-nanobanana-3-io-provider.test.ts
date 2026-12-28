import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Sql } from 'postgres';
import { insertListing, PLANS, PROVIDER } from './seed-nanobanana-3-io-provider';

test('provider and all new slugs belong exclusively to the third-party reseller', () => {
  assert.equal(PROVIDER.slug, 'nanobanana-3-io');
  assert.equal(PROVIDER.type, 'reseller');
  assert.equal(PROVIDER.website, 'https://nanobanana-3.io/');
  assert.equal(PROVIDER.pricing_url, PROVIDER.website);
  assert.equal(PROVIDER.currency, 'USD');
  assert.equal(PROVIDER.region, 'global');
  assert.match(PROVIDER.description, /非 Google 官方渠道/);
  assert.match(PROVIDER.description, /未声明与 Google 的授权关系/);
  assert.equal(new Set(PLANS.map(plan => plan.slug)).size, 9);
  for (const record of [PROVIDER, ...PLANS]) {
    assert.ok(record.slug.startsWith('nanobanana-3-io'));
    assert.notEqual(record.slug, 'google');
  }
  for (const plan of PLANS) {
    assert.equal(plan.provider_slug, PROVIDER.slug);
    assert.notEqual(plan.provider_slug, 'google');
    assert.equal(plan.is_official, false);
    assert.equal(plan.source, 'manual');
    assert.equal(plan.currency, 'USD');
    assert.equal(plan.plan_kind, 'creative');
    assert.equal(plan.plan_category, 'creative');
    assert.equal(plan.last_verified, '2026-12-28');
    assert.match(plan.notes, /第三方站点 nanobanana-3.io 自有积分价格，不是 Google 官方 API 价格/);
    assert.match(plan.notes, /2026-12-28 核对首页 https:\/\/nanobanana-3.io\/ 价格区；未购买/);
    assert.match(plan.notes, /1K = 5 积分，2K = 6，4K = 12，8K = 35，每张参考图 \+1 积分/);
    assert.match(plan.notes, /失败或被内容检查拦截的生成自动退还积分/);
    assert.match(plan.notes, /Google 登录送 15 积分（约 3 张 1K）/);
  }
});

test('all nine prices, annual totals and credit allowances match the supplied snapshot', () => {
  assert.deepEqual(PLANS.map(plan => [
    plan.slug, plan.price, plan.annual_price, plan.price_yearly_monthly, plan.included_usage_amount,
    plan.pricing_model, plan.price_unit, plan.quotas[0].period,
  ]), [
    ['nanobanana-3-io-trial-pack', 9.90, null, null, 100, 'token_pack', 'one_time', 'total'],
    ['nanobanana-3-io-creator-pack', 199.90, null, null, 4900, 'token_pack', 'one_time', 'total'],
    ['nanobanana-3-io-studio-pack', 499.90, null, null, 19900, 'token_pack', 'one_time', 'total'],
    ['nanobanana-3-io-starter-monthly', 29.90, null, null, 800, 'subscription', 'per_month', 'month'],
    ['nanobanana-3-io-standard-monthly', 49.90, null, null, 1800, 'subscription', 'per_month', 'month'],
    ['nanobanana-3-io-premium-monthly', 99.90, null, null, 4000, 'subscription', 'per_month', 'month'],
    ['nanobanana-3-io-starter-yearly', 100, 100, 8.33, 200, 'subscription', 'per_year', 'month'],
    ['nanobanana-3-io-standard-yearly', 360, 360, 30, 1800, 'subscription', 'per_year', 'month'],
    ['nanobanana-3-io-premium-yearly', 599, 599, 49.92, 4000, 'subscription', 'per_year', 'month'],
  ]);
  for (const plan of PLANS) {
    assert.equal(plan.included_usage_unit, 'credit');
    assert.equal(plan.quotas[0].amount, plan.included_usage_amount);
    assert.equal(plan.quotas[0].unit, 'credit');
    if (plan.pricing_model === 'token_pack') assert.match(plan.notes, /不过期/);
    if (plan.annual_price !== null) {
      assert.equal(plan.price, plan.annual_price);
      assert.equal(plan.price_unit, 'per_year');
      assert.ok(plan.notes.includes(`页面显示 $${plan.price_yearly_monthly}/mo`));
      assert.match(plan.notes, /每年一次性支付/);
    } else {
      assert.equal(plan.price_yearly_monthly, null);
    }
  }
  const yearlyStarter = PLANS.find(plan => plan.slug === 'nanobanana-3-io-starter-yearly')!;
  assert.equal(yearlyStarter.quotas[0].amount, 200);
  assert.equal(yearlyStarter.quotas[0].period, 'month');
  assert.match(yearlyStarter.notes, /与月付 Starter 的每月 800 积分不同，不应当作月付 Starter 的折扣/);
});

test('default preview and importing constants never load database modules or run an imported main', () => {
  const directory = mkdtempSync(join(tmpdir(), 'nanobanana-3-io-test-'));
  const guard = join(directory, 'offline.cjs');
  const esmGuard = join(directory, 'offline.mjs');
  // Reject resolution before any DB module (including its env loading) can execute.
  const check = String.raw`
    if (/(?:^|\/)(?:db(?:\/|$)|postgres(?:\/|$)|dotenv(?:\/|$))/.test(specifier)) {
      throw new Error('Database module forbidden in offline test: ' + specifier);
    }
  `;
  writeFileSync(esmGuard, `
    export function resolve(specifier, context, nextResolve) {
      ${check}
      return nextResolve(specifier, context);
    }
  `);
  writeFileSync(guard, `
    const Module = require('node:module');
    const original = Module._resolveFilename;
    Module._resolveFilename = function(specifier, ...args) {
      ${check}
      return original.call(this, specifier, ...args);
    };
    Module.register(${JSON.stringify(pathToFileURL(esmGuard).href)});
  `);
  const script = new URL('./seed-nanobanana-3-io-provider.ts', import.meta.url);
  const env = { ...process.env };
  // These children exercise the CLI, rather than becoming nested test workers.
  delete env.NODE_TEST_CONTEXT;
  const run = (args: string[]) => {
    // Files also work in sandboxes that prohibit the socket pairs used for stdio pipes.
    const stdoutPath = join(directory, 'stdout');
    const stderrPath = join(directory, 'stderr');
    const stdout = openSync(stdoutPath, 'w');
    const stderr = openSync(stderrPath, 'w');
    try {
      const result = spawnSync(process.execPath, ['--require', guard, '--import', 'tsx', ...args], {
        stdio: ['ignore', stdout, stderr], timeout: 15000, env,
      });
      assert.ifError(result.error);
      return { status: result.status, stdout: readFileSync(stdoutPath, 'utf8'), stderr: readFileSync(stderrPath, 'utf8') };
    } finally {
      closeSync(stdout);
      closeSync(stderr);
    }
  };
  try {
    const probe = run(['--eval', "require('postgres')"]);
    assert.notEqual(probe.status, 0);
    assert.match(probe.stderr, /Database module forbidden in offline test/);
    const esmProbe = run(['--input-type=module', '--eval', "await import('postgres')"]);
    assert.notEqual(esmProbe.status, 0);
    assert.match(esmProbe.stderr, /Database module forbidden in offline test/);
    const preview = run([fileURLToPath(script)]);
    assert.equal(preview.status, 0, preview.stderr);
    assert.ok(preview.stdout, `Empty preview: ${preview.stderr}; script=${script.href}`);
    assert.deepEqual(JSON.parse(preview.stdout), { mode: 'dry-run', provider: PROVIDER, plans: PLANS });
    const imported = run(['--input-type=module', '--eval', `await import(${JSON.stringify(script.href)})`]);
    assert.equal(imported.status, 0, imported.stderr);
    assert.equal(imported.stdout, '');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

// In-memory tagged SQL client only; no database connection or --apply invocation.
function fakeDatabase(existingProvider: Record<string, unknown> | null = null) {
  const state = {
    provider: existingProvider,
    plans: [] as Record<string, unknown>[],
    queries: [] as string[],
  };
  const execute = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join('?').replace(/\s+/g, ' ').trim();
    state.queries.push(query);
    const insert = query.match(/^INSERT INTO (providers|plans) \(([^)]+)\)/);
    if (insert) {
      assert.match(query, /ON CONFLICT.*DO NOTHING/);
      const row = Object.fromEntries(insert[2].split(',').map((column, index) => [column.trim(), values[index]]));
      if (insert[1] === 'providers') {
        state.provider ??= { id: 42, ...row };
      } else {
        assert.match(query, /WHERE NOT EXISTS \(SELECT 1 FROM plans WHERE provider_id = \? AND slug = \?\)/);
        assert.ok(row.quotas && typeof row.quotas === 'object' && '__json' in row.quotas,
          'quotas must be a sql.json parameter');
        row.quotas = row.quotas.__json;
        assert.ok(Array.isArray(row.quotas), 'quotas must contain an array, not a JSON string');
        if (!state.plans.some(plan => plan.slug === row.slug)) state.plans.push(row);
      }
      return [];
    }
    if (query.startsWith('SELECT id FROM providers')) {
      assert.match(query, /FOR UPDATE$/);
      const row = state.provider;
      return row && row.slug === values[0] && row.type === values[1] && row.website === values[2] ? [row] : [];
    }
    throw new Error(`Unexpected query: ${query}`);
  };
  const sql = Object.assign(execute, {
    // begin passes this same client as tx, so both sql.json and tx.json are available.
    json: (value: unknown) => ({ __json: value }),
    begin: async (work: (tx: Sql) => Promise<unknown>) => {
      const snapshot = structuredClone({ provider: state.provider, plans: state.plans });
      try { return await work(sql as unknown as Sql); }
      catch (error) { Object.assign(state, snapshot); throw error; }
    },
  }) as unknown as Sql;
  return { sql, state };
}

test('insert-only reruns preserve existing provider, prices, notes and verification dates', async () => {
  const { sql, state } = fakeDatabase();
  await insertListing(sql);
  assert.deepEqual(state.provider, { id: 42, ...PROVIDER });
  assert.equal(state.plans.length, 9);
  for (const [index, row] of state.plans.entries()) {
    const { provider_slug: providerSlug, ...expected } = PLANS[index];
    assert.equal(providerSlug, PROVIDER.slug);
    assert.ok(Array.isArray(row.quotas));
    assert.deepEqual(row, { provider_id: 42, ...expected });
  }
  Object.assign(state.provider!, { description: 'Existing description' });
  Object.assign(state.plans[0], { price: 123, notes: 'Existing notes', last_verified: '2026-12-01' });
  const snapshot = structuredClone({ provider: state.provider, plans: state.plans });
  await insertListing(sql);
  assert.deepEqual({ provider: state.provider, plans: state.plans }, snapshot);
  assert.ok(state.queries.every(query => /^(INSERT|SELECT) /.test(query)));
});

test('conflicting provider type or website fails before inserting any plans', async () => {
  for (const conflict of [{ type: 'official' }, { website: 'https://different.example/' }]) {
    const existing = { id: 42, ...PROVIDER, ...conflict };
    const { sql, state } = fakeDatabase(existing);
    await assert.rejects(insertListing(sql), /Provider conflict: nanobanana-3-io/);
    assert.deepEqual(state.provider, existing);
    assert.equal(state.plans.length, 0);
    assert.ok(state.queries.every(query => !query.includes('INSERT INTO plans')));
  }
});
