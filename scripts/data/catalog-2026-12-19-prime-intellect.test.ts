import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import {
  INTELLECT_4_FREE_SLUG,
  INTELLECT_4_PAID_SLUG,
  OPENROUTER_API,
  PRIME_INFERENCE_API,
  PRIME_INTELLECT_BLOG,
  PRIME_INTELLECT_DOCS,
  PRIME_INTELLECT_HF,
  PRIME_INTELLECT_INTELLECT_4,
  PRIME_INTELLECT_INTELLECT_4_FREE,
  PRIME_INTELLECT_PROVIDER_SLUG,
  PRIME_INTELLECT_WEBSITE,
} from '../../src/lib/prime-intellect-intellect-4-2026-12-19';
import { localizedModelDescription } from '../../src/lib/model-description-locale';
import { generateOpenRouterSlug, openRouterProducerSlug } from '../scrapers/openrouter';
import {
  CHANNEL_NOTES,
  FREE_SLUG,
  OPENROUTER_PLACEHOLDER_NOTE,
  OPENROUTER_PROVIDER_SLUG,
  PAID_SLUG,
  primeIntellectSeedOptions,
  PROVIDER_NOTE,
  PROVIDER_SLUG,
  RELEASED_AT,
  seedPrimeIntellectIntellect4,
  VERIFIED_AT,
} from './catalog-2026-12-19-prime-intellect';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';

function baseFixture(overrides: Partial<Record<string, FakeRow[]>> = {}) {
  return fakeSeedTx({
    providers: [
      { id: 1, slug: OPENROUTER_PROVIDER_SLUG, name: 'OpenRouter', type: 'aggregator' },
      { id: 2, slug: 'deepseek', name: 'DeepSeek', type: 'official' },
    ],
    models: [
      { id: 90, slug: 'deepseek-v4', name: 'DeepSeek V4', provider_ids: [2] },
    ],
    model_offical: [
      { id: 91, model_id: 90, producer_id: 2 },
    ],
    api_channel_prices: [
      {
        id: 92,
        model_id: 90,
        provider_id: 1,
        input_price_per_1m: 0.2,
        output_price_per_1m: 0.8,
        currency: 'USD',
        price_unit: 'per_1m_tokens',
      },
    ],
    ...overrides,
  });
}

test('OpenRouter scraper maps Prime Intellect paid and :free ids to canonical slugs and producer', () => {
  assert.equal(openRouterProducerSlug('prime-intellect/intellect-4'), 'prime-intellect');
  assert.equal(openRouterProducerSlug('prime-intellect/intellect-4:free'), 'prime-intellect');
  assert.equal(generateOpenRouterSlug('prime-intellect/intellect-4'), PAID_SLUG);
  assert.equal(generateOpenRouterSlug('prime-intellect/intellect-4:free'), FREE_SLUG);
});

test('bilingual model descriptions wire EN and ZH for paid and free slugs', () => {
  assert.equal(PRIME_INTELLECT_INTELLECT_4.slug, INTELLECT_4_PAID_SLUG);
  assert.equal(PRIME_INTELLECT_INTELLECT_4_FREE.slug, INTELLECT_4_FREE_SLUG);
  assert.equal(PRIME_INTELLECT_INTELLECT_4.providerSlug, PRIME_INTELLECT_PROVIDER_SLUG);
  for (const spec of [PRIME_INTELLECT_INTELLECT_4, PRIME_INTELLECT_INTELLECT_4_FREE]) {
    assert.equal(
      localizedModelDescription(spec.slug, spec.description, 'en'),
      spec.description,
    );
    assert.equal(
      localizedModelDescription(spec.slug, spec.description, 'zh'),
      spec.descriptionZh,
    );
    for (const copy of [spec.description, spec.descriptionZh]) {
      assert.ok(copy.includes('284B'));
      assert.ok(copy.includes('13B'));
      assert.ok(copy.includes('MIT'));
      assert.ok(copy.includes('1,048,576'));
      assert.ok(copy.includes('131,072'));
      assert.ok(copy.includes(PRIME_INTELLECT_BLOG));
      assert.ok(copy.includes(PRIME_INTELLECT_HF));
      assert.ok(copy.includes('2026-12-19'));
    }
  }
  assert.equal(
    localizedModelDescription('unrelated-model', 'Original English copy', 'zh'),
    'Original English copy',
  );
});

test('dry-run is SELECT-only and plans fresh inserts for provider, models, official links, and channels', async () => {
  const f = baseFixture();
  const before = structuredClone(f.data);
  const steps = await seedPrimeIntellectIntellect4(f.tx);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.deepEqual(
    steps.map(s => [s.table, s.action, s.target]),
    [
      ['providers', 'insert', 'prime-intellect'],
      ['models', 'insert', 'prime-intellect-intellect-4'],
      ['model_offical', 'insert', 'prime-intellect-intellect-4'],
      ['models', 'insert', 'prime-intellect-intellect-4-free'],
      ['model_offical', 'insert', 'prime-intellect-intellect-4-free'],
      ['api_channel_prices', 'insert', 'prime-intellect-intellect-4/prime-intellect'],
      ['api_channel_prices', 'insert', 'prime-intellect-intellect-4/openrouter'],
      ['api_channel_prices', 'insert', 'prime-intellect-intellect-4-free/prime-intellect'],
      ['api_channel_prices', 'insert', 'prime-intellect-intellect-4-free/openrouter'],
    ],
  );
});

test('fresh insert creates provider, paid and free models, official links, and 4 channels, then replays as idempotent no-op', async () => {
  const f = baseFixture();
  const before = structuredClone(f.data);
  const now = new Date('2026-12-19T12:00:00Z');
  const applied = await seedPrimeIntellectIntellect4(f.tx, true, now);
  assert.equal(applied.length, 9);
  assert.equal(f.writes(), 9);

  // Unrelated pre-existing rows stay untouched.
  assert.deepEqual(f.data.providers.slice(0, 2), before.providers);
  assert.deepEqual(f.data.models[0], before.models[0]);
  assert.deepEqual(f.data.model_offical[0], before.model_offical[0]);
  assert.deepEqual(f.data.api_channel_prices[0], before.api_channel_prices[0]);

  const provider = f.data.providers.find(p => p.slug === PROVIDER_SLUG)!;
  assert.ok(provider);
  assert.equal(provider.name, 'Prime Intellect');
  assert.equal(provider.type, 'official');
  assert.equal(provider.website, PRIME_INTELLECT_WEBSITE);
  assert.equal(provider.api_docs_url, PRIME_INTELLECT_DOCS);
  assert.equal(provider.currency, 'USD');
  assert.equal(provider.logo, null);
  assert.equal(provider.notes, PROVIDER_NOTE);
  assert.equal(provider.updated_at, now);

  const paid = f.data.models.find(m => m.slug === PAID_SLUG)!;
  const free = f.data.models.find(m => m.slug === FREE_SLUG)!;
  assert.ok(paid && free);
  assert.equal(paid.name, 'INTELLECT-4');
  assert.equal(free.name, 'INTELLECT-4 (free)');
  for (const model of [paid, free]) {
    assert.equal(model.type, 'llm');
    assert.equal(model.model_category, 'text');
    assert.deepEqual(model.provider_ids, [provider.id]);
    assert.equal(model.parameters, '284B');
    assert.equal(model['active parameters'], '13B');
    assert.equal(model.context_window, 1_048_576);
    assert.equal(model.max_output_tokens, 131_072);
    assert.equal(model.open_source, true);
    assert.equal(model.license, 'MIT');
    assert.equal(model.license_url, PRIME_INTELLECT_HF);
    assert.equal(model.released_at, RELEASED_AT);
    assert.deepEqual(model.input_type, ['text']);
    assert.deepEqual(model.output_type, ['text']);
    assert.deepEqual(model.input_modalities, ['text']);
    assert.deepEqual(model.output_modalities, ['text']);
    assert.deepEqual(model.capabilities, ['reasoning', 'tool-calling', 'structured-outputs']);
    assert.equal(model.pricing_unit, 'per_1m_tokens');
    assert.equal(model.offical_link, PRIME_INTELLECT_BLOG);
    assert.equal(model.updated_at, now);
  }

  const paidOfficial = f.data.model_offical.find(o => o.model_id === paid.id)!;
  const freeOfficial = f.data.model_offical.find(o => o.model_id === free.id)!;
  assert.equal(paidOfficial.producer_id, provider.id);
  assert.equal(freeOfficial.producer_id, provider.id);
  assert.equal('updated_at' in paidOfficial, false);

  const findChannel = (modelId: number, providerId: number) =>
    f.data.api_channel_prices.find(c => c.model_id === modelId && c.provider_id === providerId)!;

  const paidPrime = findChannel(paid.id, provider.id);
  assert.deepEqual(
    [paidPrime.input_price_per_1m, paidPrime.output_price_per_1m, paidPrime.cached_input_price_per_1m],
    [0.1, 0.4, 0.01],
  );
  assert.equal(paidPrime.currency, 'USD');
  assert.equal(paidPrime.price_unit, 'per_1m_tokens');
  assert.equal(paidPrime.is_available, true);
  assert.equal(paidPrime.last_verified, VERIFIED_AT);
  assert.equal(paidPrime.notes, CHANNEL_NOTES.paidPrime);
  assert.match(String(paidPrime.notes), /cache write \$0\.10/);
  assert.match(String(paidPrime.notes), /Verified 2026-12-19/);
  assert.ok(String(paidPrime.notes).includes(PRIME_INFERENCE_API));

  const paidOr = findChannel(paid.id, 1);
  assert.deepEqual(
    [paidOr.input_price_per_1m, paidOr.output_price_per_1m, paidOr.cached_input_price_per_1m],
    [0.1, 0.4, 0.01],
  );
  assert.equal(paidOr.notes, CHANNEL_NOTES.paidOpenRouter);
  assert.ok(String(paidOr.notes).includes(OPENROUTER_API));

  const freePrime = findChannel(free.id, provider.id);
  assert.deepEqual(
    [freePrime.input_price_per_1m, freePrime.output_price_per_1m, freePrime.cached_input_price_per_1m],
    [0, 0, null],
  );
  assert.equal(freePrime.notes, CHANNEL_NOTES.freePrime);
  assert.match(String(freePrime.notes), /free, non ZDR/);

  const freeOr = findChannel(free.id, 1);
  assert.deepEqual(
    [freeOr.input_price_per_1m, freeOr.output_price_per_1m, freeOr.cached_input_price_per_1m],
    [0, 0, null],
  );
  assert.equal(freeOr.notes, CHANNEL_NOTES.freeOpenRouter);

  // Replay is a strict no-op, even when Postgres returns numeric/bigint/date columns as strings.
  paid.max_output_tokens = '131072';
  paid.released_at = '2026-12-18T00:00:00.000Z';
  paidPrime.input_price_per_1m = '0.10';
  paidPrime.output_price_per_1m = '0.40';
  paidPrime.cached_input_price_per_1m = '0.01';
  paidPrime.last_verified = '2026-12-19T00:00:00Z';

  assert.deepEqual(await seedPrimeIntellectIntellect4(f.tx, true, now), []);
  assert.equal(f.writes(), 9);
});

test('upgrades pre-existing auto-created OpenRouter provider row in place without creating duplicates', async () => {
  const f = baseFixture({
    providers: [
      { id: 1, slug: OPENROUTER_PROVIDER_SLUG, name: 'OpenRouter', type: 'aggregator' },
      {
        id: 5,
        slug: PROVIDER_SLUG,
        name: 'prime-intellect',
        type: 'producer',
        region: null,
        access_from_china: null,
        logo: null,
        notes: OPENROUTER_PLACEHOLDER_NOTE,
      },
    ],
    models: [
      {
        id: 50,
        slug: PAID_SLUG,
        name: 'INTELLECT-4',
        provider_ids: [5, 1],
        capabilities: ['reasoning', 'agentic'],
      },
    ],
    model_offical: [],
    api_channel_prices: [],
  });

  const steps = await seedPrimeIntellectIntellect4(f.tx, true);
  const providerStep = steps.find(s => s.table === 'providers')!;
  assert.equal(providerStep.action, 'update');
  assert.equal(providerStep.target, PROVIDER_SLUG);

  const primeRows = f.data.providers.filter(p => p.slug === PROVIDER_SLUG);
  assert.equal(primeRows.length, 1);
  assert.equal(primeRows[0].id, 5);
  assert.equal(primeRows[0].name, 'Prime Intellect');
  assert.equal(primeRows[0].type, 'official');
  assert.equal(primeRows[0].website, PRIME_INTELLECT_WEBSITE);
  assert.equal(primeRows[0].api_docs_url, PRIME_INTELLECT_DOCS);
  assert.equal(primeRows[0].currency, 'USD');
  assert.equal(primeRows[0].logo, null);
  assert.equal(primeRows[0].notes, PROVIDER_NOTE);

  // Existing model preserves other provider IDs and pre-existing capabilities.
  const paid = f.data.models.find(m => m.slug === PAID_SLUG)!;
  assert.equal(paid.id, 50);
  assert.deepEqual(paid.provider_ids, [5, 1]);
  assert.deepEqual(paid.capabilities, ['reasoning', 'agentic', 'tool-calling', 'structured-outputs']);

  // Second run is idempotent.
  const writes = f.writes();
  assert.deepEqual(await seedPrimeIntellectIntellect4(f.tx, true), []);
  assert.equal(f.writes(), writes);
});

test('adopts an existing canonical model row whose provider_ids is empty', async () => {
  const f = baseFixture({
    models: [{ id: 60, slug: PAID_SLUG, name: 'INTELLECT-4', provider_ids: [] }],
    model_offical: [],
    api_channel_prices: [],
  });
  await seedPrimeIntellectIntellect4(f.tx, true);
  const prime = f.data.providers.find(p => p.slug === PROVIDER_SLUG)!;
  const paid = f.data.models.find(m => m.slug === PAID_SLUG)!;
  assert.equal(paid.id, 60);
  assert.deepEqual(paid.provider_ids, [prime.id]);
});

test('protects channels with newer last_verified (#347) without rolling back prices or evidence', async () => {
  const f = baseFixture();
  await seedPrimeIntellectIntellect4(f.tx, true);

  const paid = f.data.models.find(m => m.slug === PAID_SLUG)!;
  const orChannel = f.data.api_channel_prices.find(c => c.model_id === paid.id && c.provider_id === 1)!;
  orChannel.input_price_per_1m = 0.08;
  orChannel.output_price_per_1m = 0.32;
  orChannel.cached_input_price_per_1m = 0.008;
  orChannel.last_verified = '2026-12-20T00:00:00Z';
  orChannel.notes = 'Newer live scrape 2026-12-20';

  const writesBefore = f.writes();
  const replay = await seedPrimeIntellectIntellect4(f.tx, true);
  assert.deepEqual(replay, []);
  assert.equal(f.writes(), writesBefore);
  assert.equal(orChannel.input_price_per_1m, 0.08);
  assert.equal(orChannel.output_price_per_1m, 0.32);
  assert.equal(orChannel.cached_input_price_per_1m, 0.008);
  assert.equal(orChannel.notes, 'Newer live scrape 2026-12-20');
  assert.equal(orChannel.last_verified, '2026-12-20T00:00:00Z');
});

test('retains availability_locked=true when updating channel prices', async () => {
  const f = baseFixture();
  await seedPrimeIntellectIntellect4(f.tx, true);

  const paid = f.data.models.find(m => m.slug === PAID_SLUG)!;
  const prime = f.data.providers.find(p => p.slug === PROVIDER_SLUG)!;
  const channel = f.data.api_channel_prices.find(c => c.model_id === paid.id && c.provider_id === prime.id)!;
  Object.assign(channel, {
    is_available: false,
    availability_locked: true,
    input_price_per_1m: 0.99,
    last_verified: '2026-12-18T00:00:00Z',
  });

  const steps = await seedPrimeIntellectIntellect4(f.tx, true);
  assert.equal(steps.length, 1);
  assert.equal(channel.is_available, false);
  assert.equal(channel.availability_locked, true);
  assert.equal(channel.input_price_per_1m, 0.1);
});

test('aborts with zero writes on missing openrouter, wrong provider types, foreign ownership, or non-canonical aliases', async () => {
  const cases: Array<{ name: string; mutate: (f: ReturnType<typeof baseFixture>) => void; error: RegExp }> = [
    {
      name: 'missing openrouter',
      mutate: f => { f.data.providers = f.data.providers.filter(p => p.slug !== OPENROUTER_PROVIDER_SLUG); },
      error: /Missing or ambiguous providers\/openrouter/,
    },
    {
      name: 'duplicate openrouter',
      mutate: f => { f.data.providers.push({ id: 99, slug: OPENROUTER_PROVIDER_SLUG, type: 'aggregator' }); },
      error: /Missing or ambiguous providers\/openrouter/,
    },
    {
      name: 'wrong openrouter type',
      mutate: f => { f.data.providers[0].type = 'official'; },
      error: /Wrong provider type\/openrouter/,
    },
    {
      name: 'wrong prime-intellect type',
      mutate: f => { f.data.providers.push({ id: 5, slug: PROVIDER_SLUG, type: 'aggregator' }); },
      error: /Wrong provider type\/prime-intellect/,
    },
    {
      name: 'duplicate prime-intellect provider',
      mutate: f => {
        f.data.providers.push(
          { id: 5, slug: PROVIDER_SLUG, type: 'official' },
          { id: 6, slug: PROVIDER_SLUG, type: 'producer' },
        );
      },
      error: /Missing or ambiguous providers\/prime-intellect/,
    },
    {
      name: 'model owned by different producer (prime-intellect exists)',
      mutate: f => {
        f.data.providers.push({ id: 5, slug: PROVIDER_SLUG, type: 'official' });
        f.data.models.push({ id: 70, slug: PAID_SLUG, provider_ids: [2] });
      },
      error: /Wrong model ownership\/prime-intellect-intellect-4/,
    },
    {
      name: 'model owned by different producer (prime-intellect missing)',
      mutate: f => {
        f.data.models.push({ id: 70, slug: FREE_SLUG, provider_ids: [2] });
      },
      error: /Wrong model ownership\/prime-intellect-intellect-4-free/,
    },
    {
      name: 'model_offical owned by different producer',
      mutate: f => {
        f.data.providers.push({ id: 5, slug: PROVIDER_SLUG, type: 'official' });
        f.data.models.push({ id: 70, slug: PAID_SLUG, provider_ids: [5] });
        f.data.model_offical.push({ id: 71, model_id: 70, producer_id: 2 });
      },
      error: /Wrong official producer\/prime-intellect-intellect-4/,
    },
    {
      name: 'non-canonical alias prime-intellect-intellect-4:free',
      mutate: f => { f.data.models.push({ id: 80, slug: 'prime-intellect-intellect-4:free' }); },
      error: /Non-canonical model alias exists/,
    },
    {
      name: 'non-canonical alias primeintellect-intellect-4',
      mutate: f => { f.data.models.push({ id: 81, slug: 'primeintellect-intellect-4' }); },
      error: /Non-canonical model alias exists/,
    },
    {
      name: 'non-canonical alias intellect-4',
      mutate: f => { f.data.models.push({ id: 82, slug: 'intellect-4' }); },
      error: /Non-canonical model alias exists/,
    },
  ];

  for (const { name, mutate, error } of cases) {
    const f = baseFixture();
    mutate(f);
    const before = structuredClone(f.data);
    await assert.rejects(seedPrimeIntellectIntellect4(f.tx, true), error, name);
    assert.equal(f.writes(), 0, name);
    assert.deepEqual(f.data, before, name);
  }
});

test('CLI option parsing validates dry-run, db, apply, and rejects invalid combinations', () => {
  assert.deepEqual(primeIntellectSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(primeIntellectSeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(primeIntellectSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(primeIntellectSeedOptions(['--dry-run', '--db']), { apply: false, db: true });
  assert.deepEqual(primeIntellectSeedOptions(['--apply']), { apply: true, db: true });
  assert.deepEqual(primeIntellectSeedOptions(['--apply', '--db']), { apply: true, db: true });
  for (const invalid of [
    ['--apply', '--dry-run'],
    ['--apply', '--dry-run', '--db'],
    ['--unknown'],
    ['--apply=true'],
    ['extra'],
  ]) {
    assert.throws(() => primeIntellectSeedOptions(invalid), /Usage:/);
  }
});

test('CLI defaults to offline preview even with unusable DATABASE_URL and requires explicit DATABASE_URL for --db/--apply', () => {
  const script = 'scripts/seed-catalog-2026-12-19-prime-intellect.ts';
  for (const args of [[], ['--dry-run']]) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', script, ...args], {
      encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: 'invalid://offline-preview-must-not-connect' },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OFFLINE synthetic preview; no database connection or writes/);
    const jsonPart = result.stdout.slice(0, result.stdout.lastIndexOf('\nOFFLINE'));
    const steps = JSON.parse(jsonPart) as Array<{ table: string; action: string; target: string }>;
    assert.equal(steps.length, 9);
    assert.equal(steps[0].target, PROVIDER_SLUG);
  }

  const badFlag = spawnSync(process.execPath, ['--import', 'tsx', script, '--apply', '--dry-run'], {
    encoding: 'utf8',
  });
  assert.notEqual(badFlag.status, 0);
  assert.match(badFlag.stderr, /Usage:/);

  const envWithoutDb = { ...process.env };
  delete envWithoutDb.DATABASE_URL;
  for (const args of [['--db'], ['--apply']]) {
    const missingDb = spawnSync(process.execPath, ['--import', 'tsx', script, ...args], {
      encoding: 'utf8',
      env: envWithoutDb,
    });
    assert.notEqual(missingDb.status, 0);
    assert.match(missingDb.stderr, /Explicit DATABASE_URL required; no \.env loaded\./);
  }
});
