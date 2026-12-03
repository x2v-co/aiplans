import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  FIRST_PURCHASE_SOURCE, RENEWAL_SOURCE, PREVIOUS_EVENT_SOURCE, VERIFIED, VERIFIED_AT,
  QODER_PLANS, PRODUCTION_SHAPED_DRY_RUN, keepFresher, qoderNotes, qoderSeedOptions,
  seedQoderDecemberOffers, seedStepCounts,
} from './catalog-2026-12-01-qoder-december-offers';
import { QODER_PLANS as NOVEMBER_PLANS } from './catalog-2026-11-04';
import { fakeSeedTx } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const provider = { id: 8, slug: 'qoder', name: 'Qoder', type: 'official' };
const productionShapedFixture = () => ({
  providers: [provider],
  plans: NOVEMBER_PLANS.map((plan, index) => ({
    id: 20 + index, slug: plan.slug, name: plan.name, provider_id: 8, product_id: 8,
    price: String(plan.price), included_credits: String(plan.credits),
    currency: 'USD', price_unit: 'per_month', pricing_model: 'subscription',
    notes: plan.note, last_verified: '2026-11-04',
  })),
});
const cliPath = 'scripts/seed-catalog-2026-12-01-qoder-december-offers.ts';
const runCli = (args: string[], databaseUrl?: string) => {
  // Never pass through database credentials from the test runner's environment.
  const env = { ...process.env };
  delete env.DATABASE_URL;
  if (databaseUrl) env.DATABASE_URL = databaseUrl;
  return spawnSync(process.execPath, ['--import', 'tsx', cliPath, ...args], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', env,
  });
};

test('CLI is offline by default, only explicit apply commits, and deployment excludes the seed', () => {
  assert.deepEqual(qoderSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(qoderSeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(qoderSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(qoderSeedOptions(['--db', '--dry-run']), { apply: false, db: true });
  assert.deepEqual(qoderSeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--apply', '--dry-run'], ['--force'], ['--apply=true']]) assert.throws(() => qoderSeedOptions(args), /Usage/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['seed:catalog-2026-12-01-qoder-december-offers'], `tsx ${cliPath}`);
  assert.equal(pkg.scripts['seed:catalog-2026-12-01-qoder-december-offers:apply'], `tsx ${cliPath} --apply`);
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /2026-12-01-qoder-december-offers/);
  assert.match(read(cliPath), /runRehearsable\(sql, apply, tx => seedQoderDecemberOffers\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(read(cliPath), /postgres-admin|dotenv|\.env\.local/);
  for (const databaseUrl of [undefined, 'invalid-do-not-connect']) {
    const result = runCli([], databaseUrl);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE fakeSeedTx rehearsal/);
    assert.match(result.stdout, /NOT a production dry-run/);
    assert.match(result.stdout, /Production-shaped expectation only/);
    assert.match(result.stdout, /Not measured against production/);
  }
  const missingDb = runCli(['--db']);
  assert.equal(missingDb.status, 1);
  assert.match(missingDb.stderr, /requires an explicit DATABASE_URL/);
});

test('official monthly list prices and included Credits stay distinct from conditional first-month offers', () => {
  assert.equal(VERIFIED, '2026-12-01');
  assert.deepEqual(QODER_PLANS.map(plan => [plan.slug, plan.price, plan.credits, plan.renewal]), [
    ['qoder-lite', 10, 1000, 500], ['qoder-pro', 20, 2000, 1000],
    ['qoder-pro-plus', 60, 6000, 2000], ['qoder-ultra', 200, 20000, 3000],
  ]);
  const notes = QODER_PLANS.map(qoderNotes);
  assert.match(notes[0], /first month USD 4\.9, 1,000 included Credits, no bonus/);
  assert.match(notes[1], /first month USD 9\.9, 2,000 included Credits, no bonus/);
  assert.match(notes[2], /first month USD 60, 6,000 included \+ 6,000 bonus = 12,000/);
  assert.match(notes[2], /only to the first month of the first monthly subscription/);
  assert.match(notes[3], /ineligible for the first-purchase discount or bonus/);
  for (const [index, price] of [10, 20, 60, 200].entries()) {
    assert.ok(notes[index].includes(`regular list price USD ${price}/month`));
  }
  for (const note of notes) {
    for (const phrase of [
      'International qoder.com only', 'Stored price is the regular monthly list price',
      'Previous newbogo (double Credits on first subscription) ended 2026-12-01 09:59 UTC+8',
      'have started at 2026-12-01 10:00 UTC+8', 'End time: TBA', 'announced on each official page in advance',
      'Orders paid before 2026-12-01 10:00 UTC+8 follow the previous event rules',
      'never made a successful payment', 'regardless of registration date', 'once per account',
      'A refunded order counts as a previous payment', 'limited, first-come first-served',
      'price shown on the pricing page and actual payment', 'Discounted prices apply only to the first month',
      'Ultra Personal, Teams, Enterprise Standard, Enterprise Dedicated and membership cards are ineligible',
      'Lite 500 / Pro 1,000 / Pro+ 2,000 / Ultra 3,000', 'based on the plan upgraded TO, regardless of previous plan',
      'Pro 1,000 / Pro+ 2,000 / Ultra 3,000', 'after expiry is a renewal, not a first-purchase',
      'covers monthly Personal Lite, Pro, Pro+ and Ultra renewals, upgrades and resubscriptions after expiration',
      'Teams and Enterprise are ineligible', 'automatically after successful payment',
      '30 calendar days from issuance (UTC+8)', 'do not roll over',
      `Verified ${VERIFIED}`, FIRST_PURCHASE_SOURCE, RENEWAL_SOURCE, PREVIOUS_EVENT_SOURCE,
    ]) assert.ok(note.includes(phrase), phrase);
    assert.doesNotMatch(note, /qoder\.cn|2026-12-31|First Lite purchase double credits/);
  }
});

test('every Personal plan records the automatic Step 5 model discount with its own timing, coverage and billing', () => {
  for (const plan of QODER_PLANS) {
    const note = qoderNotes(plan);
    for (const phrase of [
      'Provider-wide model billing offer; Personal plan list prices are unchanged',
      'Step 5 limited-time discount starts at 00:00 on December 1, 2026, Singapore Time (UTC+8)',
      'The end date has yet to be determined (TBA); it will be announced in advance through official channels',
      'The Step 5 billing multiplier drops from 0.3× to 0.18× during the promotion (40% off)',
      'The discount applies automatically. No registration or redemption is required',
      'Step 5 discount eligibility: all Qoder International users, including individual users (Free, Pro Trial, Lite, Pro, Pro+, and Ultra), Teams users, and Enterprise users',
      'Eligible model: Step 5, provided by StepFun and listed as Step 5 in the model picker',
      'The discount applies only to calls handled by Step 5',
      'Calls to other models follow those models’ billing rules and do not receive this discount',
      'Step 5 calls are billed in Credits and require an available Credits balance',
      'After the promotion, the standard 0.3× billing multiplier will apply. Source: https://docs.qoder.com/events/step-5-discount',
    ]) assert.ok(note.includes(phrase), `${plan.slug}: ${phrase}`);
  }
});

test('every Personal plan sources HungerG offline status to Step 5 and distinguishes the ended title from the retained body', () => {
  for (const plan of QODER_PLANS) {
    const note = qoderNotes(plan);
    for (const phrase of [
      'HungerG was an early version of Step 5. It was taken offline at 24:00 on November 30, 2026, Singapore Time (UTC+8). Select Step 5 in the model picker. Source: https://docs.qoder.com/events/step-5-discount',
      'The HungerG event page title is marked [Ended]: "[Ended] HungerG: Try the Stealth Model Free for a Limited Time"',
      'Its body still describes the free promotion from November 23, 2026 at 24:00 to November 30, 2026 at 24:00, Singapore Time (UTC+8)',
      'still says HungerG is a stealth model whose identity has yet to be disclosed. Source: https://docs.qoder.com/events/hungerg-free',
    ]) assert.ok(note.includes(phrase), `${plan.slug}: ${phrase}`);
  }
});

test('production-shaped rehearsal updates two existing plans and inserts Pro+/Ultra, then is idempotent', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  const before = structuredClone(f.data);
  assert.deepEqual(seedStepCounts(await seedQoderDecemberOffers(f.tx)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.deepEqual(seedStepCounts(await seedQoderDecemberOffers(f.tx, true)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 4);
  assert.deepEqual(f.data.providers, before.providers);
  for (const spec of QODER_PLANS) {
    const plan = f.data.plans.find(row => row.slug === spec.slug)!;
    assert.equal(plan.price, spec.price);
    assert.equal(plan.included_credits, spec.credits);
    assert.equal(plan.included_usage_amount, spec.credits);
    assert.equal(plan.price_unit, 'per_month');
    assert.equal(plan.currency, 'USD');
    assert.equal(plan.provider_id, 8);
    assert.equal(plan.product_id, 8);
    assert.deepEqual(plan.last_verified, VERIFIED_AT);
    assert.equal(plan.notes, qoderNotes(spec));
    assert.equal(plan.promo_ends_at, undefined);
  }
  // Real PostgreSQL can return numeric quotas as strings; those must remain idempotent.
  for (const plan of f.data.plans) plan.included_credits = String(plan.included_credits);
  assert.deepEqual(await seedQoderDecemberOffers(f.tx, true), []);
  assert.equal(f.writes(), 4);
});

test('an empty offline fixture creates one provider and resolves both ownership references', async () => {
  const f = fakeSeedTx();
  assert.deepEqual(seedStepCounts(await seedQoderDecemberOffers(f.tx, true)), {
    providers: { insert: 1, update: 0 }, plans: { insert: 4, update: 0 },
  });
  for (const plan of f.data.plans) {
    assert.equal(plan.provider_id, f.data.providers[0].id);
    assert.equal(plan.product_id, f.data.providers[0].id);
  }
  assert.deepEqual(await seedQoderDecemberOffers(f.tx, true), []);
});

test('freshness preserves entire later-verified rows, including newer prices and notes', async () => {
  for (const last_verified of ['2026-12-02', '2026-12-01T03:00:00Z', new Date('2026-12-02')]) {
    const initial = productionShapedFixture();
    const f = fakeSeedTx(initial);
    Object.assign(f.data.plans[0], { last_verified, price: 12, included_credits: 1500, notes: 'newer evidence' });
    const before = structuredClone(f.data.plans[0]);
    assert.deepEqual(keepFresher(before, { price: 10, notes: 'old' }), {});
    const steps = await seedQoderDecemberOffers(f.tx, true);
    assert.equal(steps.some(step => step.target === 'qoder-lite'), false);
    assert.deepEqual(f.data.plans[0], before);
  }
  assert.deepEqual(keepFresher({ id: 1, last_verified: VERIFIED_AT }, { price: 10 }), { price: 10 });
  assert.deepEqual(keepFresher({ id: 1, last_verified: 'invalid' }, { price: 10 }), { price: 10 });
});

test('preflight rejects ambiguous identities, wrong ownership and non-monthly/non-USD billing before any write', async () => {
  const scenarios = [
    { providers: [provider, { ...provider, id: 9 }] },
    { providers: [{ ...provider, type: 'reseller' }] },
    { providers: [provider], plans: [{ id: 1, slug: 'qoder-lite' }, { id: 2, slug: 'qoder-lite' }] },
    ...[{ provider_id: 99 }, { product_id: 99 }, { price_unit: 'per_year' }, { pricing_model: 'token_pack' }, { currency: 'CNY' }]
      .map(change => ({ providers: [provider], plans: [{ id: 1, slug: 'qoder-ultra', provider_id: 8, ...change }] })),
    { plans: [{ id: 1, slug: 'qoder-lite', provider_id: 8 }] },
  ];
  for (const initial of scenarios) {
    const f = fakeSeedTx(initial);
    await assert.rejects(seedQoderDecemberOffers(f.tx, true), /nothing written/);
    assert.equal(f.writes(), 0);
  }
});

test('an unrelated plan is untouched and DB rehearsal path executes simulated writes then rolls back', async () => {
  const f = fakeSeedTx(productionShapedFixture());
  const unrelated = { id: 99, slug: 'unrelated', provider_id: 9, price: 7, notes: 'keep' };
  f.data.plans.push(unrelated);
  const before = structuredClone(f.data);
  let isolationSeen = '';
  const db = {
    async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
      isolationSeen = isolation;
      try { return await work(f.tx); }
      catch (error) { Object.assign(f.data, structuredClone(before)); throw error; }
    },
  };
  const steps = await runRehearsable(db, false, tx => seedQoderDecemberOffers(tx, true));
  assert.equal(isolationSeen, 'isolation level serializable');
  assert.equal(f.writes(), 4);
  assert.deepEqual(seedStepCounts(steps), PRODUCTION_SHAPED_DRY_RUN);
  assert.deepEqual(f.data, before);
  await seedQoderDecemberOffers(f.tx, true);
  assert.deepEqual(f.data.plans.find(plan => plan.id === 99), unrelated);
});
