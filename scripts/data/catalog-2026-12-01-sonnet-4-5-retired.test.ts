import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { SONNET_45_NOTE } from './catalog-p1-2026-10-19';
import { sonnet45RetiredFixture } from './catalog-2026-12-01-sonnet-4-5-retired-fixture';
import { PRODUCTION_SHAPED_DRY_RUN, VERIFIED_AT, seedSonnet45Retired, seedStepCounts, sonnet45RetiredSeedOptions } from './catalog-2026-12-01-sonnet-4-5-retired';
import { fakeSeedTx } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

test('production-shaped preview replaces stale copy and dates without repricing; rerun is quiet', async () => {
  const f = fakeSeedTx(sonnet45RetiredFixture());
  const before = structuredClone(f.data);
  const preview = await seedSonnet45Retired(f.tx);
  assert.deepEqual(seedStepCounts(preview), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.deepEqual(await seedSonnet45Retired(f.tx, true), preview);
  assert.equal(f.writes(), 4);
  for (const [i, model] of f.data.models.entries()) {
    assert.deepEqual(model, { ...before.models[i], description: `Existing model description.\n${SONNET_45_NOTE}` });
    assert.equal(String(model.description).split('[shutdown]').length, 2);
    assert.doesNotMatch(String(model.description), /retires 2026-11-30|were not verified|verified 2026-10-19/);
  }
  for (const [i, channel] of f.data.api_channel_prices.entries()) {
    assert.deepEqual(channel, { ...before.api_channel_prices[i], notes: `Existing channel note.\n${SONNET_45_NOTE}`, last_verified: VERIFIED_AT });
  }
  assert.deepEqual(await seedSonnet45Retired(f.tx, true), []);
  assert.equal(f.writes(), 4);
});

test('Bedrock, other partners, other models, variants and all availability/price columns remain unchanged', async () => {
  const f = fakeSeedTx(sonnet45RetiredFixture());
  f.data.models.push({ id: 3, slug: 'claude-opus-4.1', description: 'Unrelated lifecycle', shutdown_date: null });
  f.data.api_channel_prices.push(
    { ...f.data.api_channel_prices[0], id: 200, provider_id: 11, notes: 'Deprecated on Bedrock (bedrock-runtime)', is_available: true, availability_locked: false },
    { ...f.data.api_channel_prices[0], id: 201, provider_id: 12, notes: 'Google partner status not researched' },
    { ...f.data.api_channel_prices[0], id: 202, model_id: 3, notes: 'Unrelated official model' },
  );
  f.data.api_channel_price_variants.push({ id: 300, model_id: 1, provider_id: 11, is_available: true, notes: 'Keep Bedrock variant', input_price_per_1m: 3 });
  const before = structuredClone(f.data);
  await seedSonnet45Retired(f.tx, true);
  assert.deepEqual(f.data.providers, before.providers);
  assert.deepEqual(f.data.models[2], before.models[2]);
  assert.deepEqual(f.data.api_channel_prices.slice(2), before.api_channel_prices.slice(2));
  assert.deepEqual(f.data.api_channel_price_variants, before.api_channel_price_variants);
});

test('existing date representations are idempotent; missing dates are restored; newer verification stays', async () => {
  const f = fakeSeedTx(sonnet45RetiredFixture());
  f.data.models[0].shutdown_date = new Date('2026-11-30T00:00:00Z');
  f.data.models[0].deprecated_at = new Date('2026-09-30T00:00:00Z');
  f.data.models[1].shutdown_date = null;
  f.data.models[1].deprecated_at = null;
  f.data.models[1].replacement_model = null;
  f.data.models[1].deprecation_source_url = null;
  f.data.api_channel_prices[0].last_verified = new Date('2026-12-02T00:00:00Z');
  const steps = await seedSonnet45Retired(f.tx, true);
  assert.deepEqual(Object.keys(steps[0].changes), ['description']);
  assert.equal(f.data.models[1].shutdown_date, '2026-11-30');
  assert.equal(f.data.models[1].deprecated_at, '2026-09-30');
  assert.equal(f.data.models[1].replacement_model, 'claude-sonnet-5-5');
  assert.equal(f.data.models[1].deprecation_source_url, 'https://platform.claude.com/docs/en/about-claude/model-deprecations');
  assert.deepEqual(f.data.api_channel_prices[0].last_verified, new Date('2026-12-02T00:00:00Z'));
  // DB drivers return timestamp strings as well as Date objects.
  f.data.api_channel_prices[1].last_verified = '2026-12-01T00:00:00.000Z';
  assert.deepEqual(await seedSonnet45Retired(f.tx, true), []);
});

test('missing alias or official channel is skipped without inserts; ambiguous identities fail before writes', async () => {
  const f = fakeSeedTx(sonnet45RetiredFixture());
  f.data.models.pop();
  f.data.api_channel_prices = [];
  assert.deepEqual(seedStepCounts(await seedSonnet45Retired(f.tx, true)), {
    models: { insert: 0, update: 1 }, api_channel_prices: { insert: 0, update: 0 },
  });
  for (const mutate of [
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.providers = []; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.providers.push({ ...f.data.providers[0], id: 30 }); },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.providers[0].type = 'reseller'; },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.models.shift(); },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.models.push({ ...f.data.models[1], id: 30 }); },
    (f: ReturnType<typeof fakeSeedTx>) => { f.data.api_channel_prices.push({ ...f.data.api_channel_prices[1], id: 30 }); },
  ]) {
    const f = fakeSeedTx(sonnet45RetiredFixture());
    mutate(f);
    const before = structuredClone(f.data);
    await assert.rejects(seedSonnet45Retired(f.tx, true), /Ambiguous/);
    assert.equal(f.writes(), 0);
    assert.deepEqual(f.data, before);
  }
});

test('serializable rehearsal executes simulated writes then rolls back; only explicit apply commits', async () => {
  for (const apply of [false, true]) {
    const f = fakeSeedTx(sonnet45RetiredFixture());
    const before = structuredClone(f.data);
    const events: string[] = [];
    const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
      assert.equal(isolation, 'isolation level serializable');
      events.push('BEGIN');
      try { const result = await work(f.tx); events.push('COMMIT'); return result; }
      catch (error) { Object.assign(f.data, structuredClone(before)); events.push('ROLLBACK'); throw error; }
    } };
    const steps = await runRehearsable(sql, apply, tx => seedSonnet45Retired(tx, true));
    assert.deepEqual(seedStepCounts(steps), PRODUCTION_SHAPED_DRY_RUN);
    assert.equal(f.writes(), 4);
    assert.deepEqual(events, ['BEGIN', apply ? 'COMMIT' : 'ROLLBACK']);
    if (!apply) assert.deepEqual(f.data, before);
    await assert.rejects(runRehearsable(sql, false, async () => { throw new Error('constraint failure'); }), /constraint failure/);
  }
});

test('manual CLI defaults offline, rejects bad flags, requires explicit DB URL and stays off deploy path', () => {
  assert.deepEqual(sonnet45RetiredSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(sonnet45RetiredSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(sonnet45RetiredSeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--bogus'], ['--apply', '--dry-run']]) assert.throws(() => sonnet45RetiredSeedOptions(args), /Usage:/);
  const script = 'scripts/seed-catalog-2026-12-01-sonnet-4-5-retired.ts';
  const env = { ...process.env, DATABASE_URL: '' };
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', script, ...args], { encoding: 'utf8', env });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE fakeSeedTx rehearsal: simulated writes rolled back/);
    assert.match(result.stdout, /shape expectation, not a measured production dry-run/);
    assert.match(result.stdout, /"update": 2/);
  }
  const missingDb = spawnSync(process.execPath, ['--import', 'tsx', script, '--db'], { encoding: 'utf8', env });
  assert.equal(missingDb.status, 1);
  assert.match(missingDb.stderr, /requires an explicit DATABASE_URL/);
  const source = (path: string) => readFileSync(path, 'utf8');
  const scripts = JSON.parse(source('package.json')).scripts;
  assert.equal(scripts['seed:catalog-2026-12-01-sonnet-4-5-retired'], `tsx ${script}`);
  assert.equal(scripts['seed:catalog-2026-12-01-sonnet-4-5-retired:apply'], `tsx ${script} --apply`);
  assert.doesNotMatch(source('deploy/production/seed-catalog.sh'), /2026-12-01-sonnet-4-5-retired/);
  assert.doesNotMatch(source(script), /import.*dotenv|\.env\.local|postgres-admin/);
  assert.doesNotMatch(source('scripts/data/catalog-2026-12-01-sonnet-4-5-retired.ts'), /\bDELETE\b|\bINSERT INTO\b|is_available\s*:/);
});
