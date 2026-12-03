import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fakeSeedTx } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';
import {
  OMNI_11, OMNI_11_SLUG, CURRENT_BILLING_SOURCE, VERIFIED_AT, SEED_HELP,
  omni11Fixture, omni11SeedOptions, seedOmni11Deprecation, seedStepCounts,
} from './catalog-2026-12-03-omni-1-1-deprecation';

const cli = 'scripts/seed-catalog-2026-12-03-omni-1-1-deprecation.ts';
const source = (path: string) => readFileSync(path, 'utf8');
const expectedCounts = { models: { insert: 0, update: 1 }, usage_prices: { insert: 0, update: 6 } };

test('UPDATE-only plan repairs all official dimensions and the merged #334 description; idempotent', async () => {
  const f = fakeSeedTx(omni11Fixture());
  const before = structuredClone(f.data);
  const preview = await seedOmni11Deprecation(f.tx);
  assert.deepEqual(seedStepCounts(preview), expectedCounts);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.deepEqual(await seedOmni11Deprecation(f.tx, true), preview);
  assert.equal(f.writes(), 7);
  assert.deepEqual(f.data.usage_prices.slice(0, 6).map(row => row.price), [1.5, 9, 12, 1.5, 9, 12]);
  const model = f.data.models[0];
  assert.equal(model.slug, 'gemini-omni-1-1-flash');
  assert.equal(model.shutdown_date, '2026-12-03');
  assert.equal(model.replacement_model, 'gemini-omni-1.2-flash');
  assert.equal(model.deprecation_source_url, 'https://ai.google.dev/gemini-api/docs/deprecations');
  assert.match(String(model.description), /Status: deprecated.*Last verified: 2026-12-03/);
  assert.ok(String(model.description).includes(OMNI_11.notes!));
  for (const row of f.data.usage_prices.filter(row => row.model_id === 10 && row.provider_id === 3)) {
    const rate = OMNI_11.usageRates!.find(rate => rate.priceKind === row.price_kind)!;
    assert.equal(row.price, rate.price);
    assert.equal(row.source_url, CURRENT_BILLING_SOURCE);
    assert.deepEqual(row.last_verified, VERIFIED_AT);
    const constraints = row.constraints_json as Record<string, unknown>;
    assert.equal(constraints.note, OMNI_11.notes);
    assert.equal(constraints.notes, OMNI_11.notes);
    assert.equal(constraints.publishedPricingText, OMNI_11.pricing);
    assert.equal(constraints.custom, 'preserve');
    assert.doesNotMatch(String(constraints.note), /unchanged until that date|在此之前仍按/);
  }
  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.plans, before.plans);
  assert.deepEqual(f.data.models[1], before.models[1]);
  assert.deepEqual(f.data.usage_prices.slice(6), before.usage_prices.slice(6));
  assert.equal(f.data.models.length, before.models.length);
  assert.equal(f.data.usage_prices.length, before.usage_prices.length);
  assert.deepEqual(await seedOmni11Deprecation(f.tx, true), []);
  assert.equal(f.writes(), 7);
  assert.doesNotMatch(source('scripts/data/catalog-2026-12-03-omni-1-1-deprecation.ts'), /\bINSERT INTO\b|\bDELETE FROM\b/);
});

test('updates every existing duplicate official usage row without changing its plan or inserting rows', async () => {
  const f = fakeSeedTx(omni11Fixture());
  f.data.usage_prices.push({ ...structuredClone(f.data.usage_prices[5]), id: 999 });
  const steps = await seedOmni11Deprecation(f.tx, true);
  assert.equal(steps.filter(step => step.table === 'usage_prices').length, 7);
  assert.ok(steps.some(step => step.target.endsWith('/id-999')));
  assert.equal(f.data.usage_prices.at(-1)!.price, 12);
  assert.equal(f.data.usage_prices.at(-1)!.plan_id, 20);
  assert.equal(f.data.usage_prices.length, 9);
  assert.deepEqual(await seedOmni11Deprecation(f.tx, true), []);
});

test('official rows retain unavailable flags/locks and unknown JSON keys, including on rerun', async () => {
  const f = fakeSeedTx(omni11Fixture());
  f.data.usage_prices[2].is_available = false;
  f.data.usage_prices[2].availability_locked = true;
  f.data.usage_prices[5].is_available = false;
  await seedOmni11Deprecation(f.tx, true);
  for (const i of [2, 5]) {
    assert.equal(f.data.usage_prices[i].price, 12);
    assert.equal(f.data.usage_prices[i].is_available, false);
  }
  assert.equal(f.data.usage_prices[2].availability_locked, true);
  assert.deepEqual(await seedOmni11Deprecation(f.tx, true), []);
});

test('bad or ambiguous identities abort before any writes; no insertion fallback', async () => {
  for (const mutate of [
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.providers = []; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.providers.push({ ...f.data.providers[0], id: 99 }); },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.providers[0].type = 'cloud'; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.models.shift(); },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.models[0].slug = 'gemini-omni-1.1-flash'; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.models.push({ ...f.data.models[0], id: 99 }); },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.models[0].provider_ids = [4]; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.models[0].model_category = 'text'; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.usage_prices = f.data.usage_prices.filter(row => row.price_kind !== 'video_output_tokens'); },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.usage_prices[5].unit = 'per_second'; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.usage_prices[5].currency = 'CNY'; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.plans[0].provider_id = 4; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.usage_prices[5].constraints_json = 'malformed'; },
  ]) {
    const f = fakeSeedTx(omni11Fixture());
    mutate(f);
    const before = structuredClone(f.data);
    await assert.rejects(seedOmni11Deprecation(f.tx, true), /Ambiguous|Unexpected|Missing/);
    assert.equal(f.writes(), 0);
    assert.deepEqual(f.data, before);
  }
});

test('caller-owned serializable rehearsal executes writes then rolls back; explicit apply alone commits', async () => {
  for (const apply of [false, true]) {
    const f = fakeSeedTx(omni11Fixture());
    const before = structuredClone(f.data);
    const events: string[] = [];
    const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
      assert.equal(isolation, 'isolation level serializable');
      events.push('BEGIN');
      try { const result = await work(f.tx); events.push('COMMIT'); return result; }
      catch (error) { Object.assign(f.data, structuredClone(before)); events.push('ROLLBACK'); throw error; }
    } };
    const steps = await runRehearsable(sql, apply, tx => seedOmni11Deprecation(tx, true));
    assert.deepEqual(seedStepCounts(steps), expectedCounts);
    assert.equal(f.writes(), 7);
    assert.deepEqual(events, ['BEGIN', apply ? 'COMMIT' : 'ROLLBACK']);
    if (!apply) assert.deepEqual(f.data, before);
    await assert.rejects(runRehearsable(sql, false, async () => { throw new Error('constraint failure'); }), /constraint failure/);
  }
});

test('CLI is offline by default, DB rehearsal requires URL; help and npm wiring are manual only', () => {
  assert.deepEqual(omni11SeedOptions([]), { apply: false, db: false });
  assert.deepEqual(omni11SeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(omni11SeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(omni11SeedOptions(['--db', '--dry-run']), { apply: false, db: true });
  assert.deepEqual(omni11SeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--bogus'], ['--apply', '--dry-run']]) assert.throws(() => omni11SeedOptions(args), /Usage:/);
  assert.match(SEED_HELP, /批准 apply seed/);
  const env = { ...process.env, DATABASE_URL: '' };
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', cli, ...args], { encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE.*rolled back/);
    assert.match(result.stdout, /NOT a production dry-run/);
    assert.match(result.stdout, /"update": 6/);
  }
  // Never invoke --apply, even with an unset URL. Check its binding to the
  // tested transaction flag instead; only --db is executed to test the guard.
  const result = spawnSync(process.execPath, ['--import', 'tsx', cli, '--db'], { encoding: 'utf8', env });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires an explicit DATABASE_URL/);
  const help = spawnSync(process.execPath, ['--import', 'tsx', cli, '--help'], { encoding: 'utf8', env });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /批准 apply seed/);
  assert.match(source(cli), /runRehearsable\(sql, apply, tx => seedOmni11Deprecation\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(source(cli), /import.*dotenv|\.env\.local|postgres-admin/);
  const scripts = JSON.parse(source('package.json')).scripts;
  const key = 'seed:catalog-2026-12-03-omni-1-1-deprecation';
  assert.equal(scripts[key], `tsx ${cli}`);
  assert.equal(scripts[`${key}:apply`], `tsx ${cli} --apply`);
  assert.doesNotMatch(source('deploy/production/seed-catalog.sh'), /omni-1-1-deprecation/);
  assert.equal(OMNI_11_SLUG, 'gemini-omni-1-1-flash');
});
