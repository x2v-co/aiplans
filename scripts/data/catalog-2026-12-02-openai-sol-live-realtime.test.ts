import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  SEED_ID, MODEL_SLUGS, seedOptions, seedOpenAI1202, offlineFixture1202,
  correctedVoiceDescription, seedStepCounts,
} from './catalog-2026-12-02-openai-sol-live-realtime';
import {
  GPT_LIVE_1_1202, GPT_LIVE_11_1202, GPT_REALTIME_2_1202, OPENAI_PRICING_1202,
  OPENAI_DEPRECATIONS_1202, OPENAI_SEED_1202, SOL_TIERS_1202,
} from '../../src/lib/catalog-2026-12-02-openai-sol-live-realtime';
import { NON_LLM_CATALOG } from '../../src/lib/non-llm-catalog';
import { OPENAI_VOICE_1105 } from '../../src/lib/catalog-2026-11-05';
import { catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { planOpenAIShutdowns } from './openai-shutdowns';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';
import { assertCacheWriteHeadlines } from '../utils/variant-headlines';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const fixture = () => fakeSeedTx(offlineFixture1202());
const lifecycle = (row: FakeRow, replacement: string) => {
  assert.equal(row.deprecated_at, '2026-12-01');
  assert.equal(row.shutdown_date, '2027-06-01');
  assert.equal(row.replacement_model, replacement);
  assert.equal(row.deprecation_source_url, OPENAI_DEPRECATIONS_1202);
  assert.match(String(row.description), /Upcoming deprecations.*notice 2026-12-01.*Deprecated.*2027-06-01/);
};

test('dated identity, npm wiring and CLI safety: offline default, --db rollback, only --apply commits', () => {
  assert.equal(SEED_ID, 'catalog-2026-12-02-openai-sol-live-realtime');
  assert.equal(OPENAI_SEED_1202, `seed:${SEED_ID}:apply`);
  assert.deepEqual(seedOptions([]), { apply: false, db: false });
  assert.deepEqual(seedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(seedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(seedOptions(['--apply']), { apply: true, db: true });
  assert.deepEqual(seedOptions(['--db', '--dry-run']), { apply: false, db: true });
  for (const args of [['--apply', '--dry-run'], ['--force'], ['--apply=true']]) assert.throws(() => seedOptions(args), /Usage/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts[`seed:${SEED_ID}`], `tsx scripts/seed-${SEED_ID}.ts`);
  assert.equal(pkg.scripts[`seed:${SEED_ID}:apply`], `tsx scripts/seed-${SEED_ID}.ts --apply`);
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /2026-12-02-openai-sol-live-realtime/);
  const cli = read(`scripts/seed-${SEED_ID}.ts`);
  assert.match(cli, /Default is an OFFLINE fakeSeedTx rehearsal \(no env\/database required\)/);
  assert.match(cli, /--db rehearses real writes then ROLLBACK/);
  assert.match(cli, /Only --apply .* commits\. No \.env files are loaded/);
  assert.match(cli, /批准 apply seed/);
  assert.match(cli, /runRehearsable\(sql, apply, tx => seedOpenAI1202\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(cli, /dotenv|postgres-admin|\.env\.local/);
  const child = spawnSync(process.execPath, ['--import', 'tsx', `scripts/seed-${SEED_ID}.ts`], {
    cwd: new URL('../../', import.meta.url), encoding: 'utf8', env: { ...process.env, DATABASE_URL: 'invalid-must-not-connect' },
  });
  assert.equal(child.status, 0, child.stderr);
  assert.match(child.stdout, /OFFLINE fakeSeedTx rehearsal.*simulated writes rolled back/);
  assert.match(child.stdout, /NOT a production dry-run/);
  assert.match(child.stdout, /"models":\s*\{\s*"insert": 1,\s*"update": 2/);
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const noUrl = spawnSync(process.execPath, ['--import', 'tsx', `scripts/seed-${SEED_ID}.ts`, '--db'], { encoding: 'utf8', env });
  assert.notEqual(noUrl.status, 0);
  assert.match(noUrl.stderr, /requires an explicit DATABASE_URL; no \.env files are loaded/);
});

test('Sol official Standard/Batch/Flex/Fast short and long prices and both write TTLs are exact', async () => {
  const f = fixture();
  await seedOpenAI1202(f.tx, true);
  assert.deepEqual(SOL_TIERS_1202.map(t => [t.key, t.input, t.output, t.cache, t.write30m, t.write12h]), [
    ['standard', 5, 30, 0.5, 6.25, 12.5], ['long-context', 10, 45, 1, 12.5, 25],
    ['batch', 2.5, 15, 0.25, 3.125, 6.25], ['batch-long-context', 5, 22.5, 0.5, 6.25, 12.5],
    ['flex', 2.5, 15, 0.25, 3.125, 6.25], ['flex-long-context', 5, 22.5, 0.5, 6.25, 12.5],
    ['fast', 10, 60, 1, 12.5, 25], ['fast-long-context', 20, 90, 2, 25, 50],
  ]);
  const standard = f.data.api_channel_prices.find(row => row.model_id === 10)!;
  assert.deepEqual([standard.provider_id, standard.input_price_per_1m, standard.output_price_per_1m, standard.cached_input_price_per_1m], [1, 5, 30, 0.5]);
  assert.equal(f.data.api_channel_price_variants.length, 16);
  for (const tier of SOL_TIERS_1202) for (const ttl of ['30m', '12h']) {
    const row = f.data.api_channel_price_variants.find(v => v.variant_key === tier.key + (ttl === '30m' ? '' : '-cache-write-12h'))!;
    assert.deepEqual([row.model_id, row.provider_id, row.input_price_per_1m, row.output_price_per_1m, row.cached_input_price_per_1m, row.cache_create_price_per_1m], [10, 1, tier.input, tier.output, tier.cache, ttl === '30m' ? tier.write30m : tier.write12h]);
    assert.equal(row.source_url, OPENAI_PRICING_1202);
    assert.equal(row.is_headline, tier.key === 'standard' && ttl === '30m');
    assert.equal(row.price_unit, 'per_1m_tokens');
    assert.equal(row.currency, 'USD');
    assert.deepEqual(row.constraints_json, {
      service_tier: tier.tier, cache_ttl_seconds: ttl === '30m' ? 1800 : 43200,
      ...(tier.context === 'short' ? { max_input_tokens: 272000 } : { min_input_tokens_exclusive: 272000 }),
    });
  }
  assertCacheWriteHeadlines(f.data.api_channel_price_variants, [standard]);
  assert.deepEqual(f.data.models.find(row => row.id === 10), offlineFixture1202().models[0]);
  assert.doesNotMatch(JSON.stringify(f.data), /price restored|已恢复原价|until November 30/);
});

test('existing official Sol row is updated; Azure and every other channel/variant stay byte-for-byte unchanged', async () => {
  const f = fixture();
  f.data.providers.push({ id: 2, slug: 'azure-openai', type: 'official' }, { id: 3, slug: 'openrouter', type: 'aggregator' });
  f.data.api_channel_prices.push(
    { id: 50, model_id: 10, provider_id: 1, input_price_per_1m: null, notes: 'Updated on 2026-11-30' },
    ...[2, 3, 4, 5].map((id) => ({ id: 50 + id, model_id: 10, provider_id: id, input_price_per_1m: 4, output_price_per_1m: 20, cached_input_price_per_1m: 0.4 })),
  );
  f.data.api_channel_price_variants.push({ id: 60, model_id: 10, provider_id: 2, variant_key: 'standard', is_headline: true, input_price_per_1m: 4 });
  const channels = structuredClone(f.data.api_channel_prices.slice(1));
  const variants = structuredClone(f.data.api_channel_price_variants);
  const steps = await seedOpenAI1202(f.tx, true);
  assert.equal(steps.find(step => step.target === 'openai/gpt-5.6-sol')?.action, 'update');
  assert.deepEqual(f.data.api_channel_prices.filter(row => row.provider_id !== 1), channels);
  assert.deepEqual(f.data.api_channel_price_variants.filter(row => row.provider_id !== 1), variants);
  assert.match(String(f.data.api_channel_prices[0].notes), /^Updated on 2026-11-30/);
  for (const step of steps.filter(step => step.table !== 'models')) {
    assert.match(step.target, /^openai\//);
    if (step.changes.provider_id) assert.equal(step.changes.provider_id.to, 1);
  }
});

test('Live-1 keeps Active and adds Standby; Live-1.1 existing row becomes an API model with duration rates', async () => {
  const f = fixture();
  // A bad pre-existing unit is corrected by UPDATE, not a duplicate price insert.
  f.data.usage_prices.push({ id: 21, model_id: 12, provider_id: 1, price_kind: 'speech_to_speech', unit: 'per_1m_tokens', price: null });
  const steps = await seedOpenAI1202(f.tx, true);
  lifecycle(f.data.models.find(row => row.id === 11)!, 'gpt-live-1.1');
  for (const id of [11, 12]) {
    const model = f.data.models.find(row => row.id === id)!;
    assert.equal(model.pricing_unit, 'per_minute');
    assert.match(String(model.offical_link), /developers.openai.com\/api\/docs\/models\/gpt-live-/);
    assert.doesNotMatch(String(model.description), /ChatGPT-only|ChatGPT Voice|No API|subscription_only|not-commercial/);
    assert.match(String(model.description), /OpenAI API/);
    const rates = f.data.usage_prices.filter(row => row.model_id === id);
    assert.deepEqual(rates.map(row => [row.price_kind, row.price, row.unit]), [['speech_to_speech', 0.05, 'minute'], ['speech_to_speech_standby', 0.02, 'minute']]);
    assert.ok(rates.every(row => row.source_url === OPENAI_PRICING_1202 && row.is_available === true));
    assert.ok(rates.every(row => (row.constraints_json as Record<string, unknown>).endpoint === 'v1/live/sessions'));
    assert.equal(steps.find(step => step.table === 'models' && step.target === model.slug)?.action, 'update');
  }
  assert.equal(f.data.usage_prices.find(row => row.id === 20)!.price, 0.05);
  assert.equal(f.data.usage_prices.find(row => row.id === 21)!.unit, 'minute');
  assert.equal(f.data.models.find(row => row.id === 12)!.shutdown_date, undefined);
});

test('Realtime-2 is inserted with audio/text/image rates, specs, June shutdown and existing 2.1 replacement only', async () => {
  const f = fixture();
  const successor = { id: 15, slug: 'gpt-realtime-2.1', description: 'Keep production successor.' };
  f.data.models.push(successor);
  const steps = await seedOpenAI1202(f.tx, true);
  assert.deepEqual(steps.filter(step => step.table === 'models' && step.action === 'insert').map(step => step.target), ['gpt-realtime-2']);
  const model = f.data.models.find(row => row.slug === 'gpt-realtime-2')!;
  lifecycle(model, 'gpt-realtime-2.1');
  assert.equal(model.context_window, 128000);
  assert.equal(model.max_output_tokens, 32000);
  assert.deepEqual(model.input_modalities, ['text', 'audio', 'image']);
  assert.deepEqual(model.output_modalities, ['text', 'audio']);
  assert.deepEqual(f.data.usage_prices.filter(row => row.model_id === model.id).map(row => [row.price_kind, row.price, row.unit]), [
    ['audio_input', 32, 'per_1m_tokens'], ['audio_output', 64, 'per_1m_tokens'], ['cached_audio_input_tokens', 0.4, 'per_1m_tokens'],
    ['text_input_tokens', 4, 'per_1m_tokens'], ['text_output_tokens', 24, 'per_1m_tokens'], ['cached_text_input_tokens', 0.4, 'per_1m_tokens'],
    ['image_input_tokens', 5, 'per_1m_tokens'], ['cached_image_input_tokens', 0.5, 'per_1m_tokens'],
  ]);
  assert.equal(f.data.usage_prices.some(row => row.price_kind === 'image_output_tokens'), false);
  const audio = f.data.api_channel_prices.find(row => row.model_id === model.id)!;
  assert.deepEqual([audio.input_price_per_1m, audio.output_price_per_1m, audio.cached_input_price_per_1m], [32, 64, 0.4]);
  assert.deepEqual(f.data.models.find(row => row.id === 15), successor);
  assert.equal(steps.some(step => step.target.includes('gpt-realtime-2.1')), false);
  assert.equal(MODEL_SLUGS.includes('gpt-realtime-2.1'), false);
});

test('static catalogs and shutdown planner agree; Quip retains its old unpriced consumer classification', () => {
  assert.equal(OPENAI_VOICE_1105.find(row => row.slug === 'gpt-live-1'), GPT_LIVE_1_1202);
  assert.equal(NON_LLM_CATALOG.find(row => row.slug === 'gpt-live-1.1'), GPT_LIVE_11_1202);
  for (const item of [GPT_LIVE_1_1202, GPT_LIVE_11_1202, GPT_REALTIME_2_1202]) {
    assert.equal(catalogForKind('voice-model').filter(row => row.slug === item.slug).length, 1);
    assert.deepEqual(item.access, ['api']);
    assert.equal(item.priceStatus, 'priced');
    assert.equal(item.pricingConfidence, 'verified');
    assert.equal(item.deferredDbSeedScript, OPENAI_SEED_1202);
    assert.ok(item.sourceUrls!.every(source => source.url.startsWith('https://developers.openai.com/api/docs/')));
    assert.doesNotMatch(JSON.stringify(item), /No API|ChatGPT Voice|subscription_only|ChatGPT-only/);
    for (const locale of [en, zh]) for (const rate of item.usageRates!) assert.ok((locale.nonLlmModels as Record<string, string>)[rate.priceKind], rate.priceKind);
  }
  const quip = NON_LLM_CATALOG.find(row => row.slug === 'gpt-live-1.1-quip')!;
  assert.deepEqual(quip.access, ['consumer-app']);
  assert.equal(quip.pricingUnit, 'subscription_only');
  assert.equal(quip.usageRates, undefined);
  const plan = planOpenAIShutdowns(['gpt-live-1', 'gpt-realtime-2'].map((slug, id) => ({ id, slug, shutdown_date: null, replacement_model: null, deprecation_source_url: null })));
  for (const item of [GPT_LIVE_1_1202, GPT_REALTIME_2_1202]) {
    const update = plan.updates.find(row => row.slug === item.slug)!.to;
    assert.deepEqual([item.status, update.deprecated_at, update.shutdown_date, update.replacement_model, update.deprecation_source_url], ['deprecated', '2026-12-01', '2027-06-01', item.replacementModel, OPENAI_DEPRECATIONS_1202]);
  }
});

test('preview is read-only, write rehearsal rolls back, repeated runs are no-ops, and errors propagate', async () => {
  const f = fixture();
  const before = structuredClone(f.data);
  const preview = await seedOpenAI1202(f.tx);
  assert.equal(f.writes(), 0);
  assert.deepEqual(f.data, before);
  assert.deepEqual(seedStepCounts(preview), {
    models: { insert: 1, update: 2, skip: 0 }, api_channel_prices: { insert: 2, update: 0, skip: 0 },
    api_channel_price_variants: { insert: 16, update: 0, skip: 0 }, usage_prices: { insert: 11, update: 1, skip: 0 },
  });
  const log: string[] = [];
  const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
    assert.equal(isolation, 'isolation level serializable');
    log.push('BEGIN');
    try { await work(f.tx); log.push('COMMIT'); }
    catch (error) { Object.assign(f.data, structuredClone(before)); log.push('ROLLBACK'); throw error; }
  } };
  assert.deepEqual(await runRehearsable(sql, false, tx => seedOpenAI1202(tx, true)), preview);
  assert.deepEqual(f.data, before);
  assert.ok(f.writes() > 0);
  assert.deepEqual(log, ['BEGIN', 'ROLLBACK']);
  await assert.rejects(runRehearsable(sql, false, async () => { throw new Error('constraint failure'); }), /constraint failure/);
  await seedOpenAI1202(f.tx, true);
  const writes = f.writes();
  // PostgreSQL numeric decoding must also compare idempotently.
  for (const table of ['api_channel_prices', 'api_channel_price_variants', 'usage_prices']) for (const row of f.data[table]) {
    for (const key of ['price', 'input_price_per_1m', 'output_price_per_1m', 'cached_input_price_per_1m', 'cache_create_price_per_1m']) if (row[key] != null) row[key] = String(row[key]);
  }
  assert.deepEqual(await seedOpenAI1202(f.tx, true), []);
  assert.equal(f.writes(), writes);
});

test('missing unexpected rows are skipped; no provider, Live, Quip, successor or sibling model is invented', async () => {
  const empty = fakeSeedTx();
  const skipped = await seedOpenAI1202(empty.tx, true);
  assert.equal(skipped.length, 4);
  assert.ok(skipped.every(step => step.action === 'skip'));
  assert.equal(empty.writes(), 0);
  const missing = fakeSeedTx({ providers: offlineFixture1202().providers });
  const steps = await seedOpenAI1202(missing.tx, true);
  assert.deepEqual(steps.filter(step => step.action === 'skip').map(step => step.target), ['gpt-5.6-sol', 'gpt-live-1', 'gpt-live-1.1']);
  assert.deepEqual(missing.data.models.map(row => row.slug), ['gpt-realtime-2']);
  assert.deepEqual(missing.data.providers, offlineFixture1202().providers);
});

test('ambiguous identities, wrong provider types, and conflicting headlines abort before any writes', async () => {
  for (const mutate of [
    (f: ReturnType<typeof fixture>) => f.data.providers.push({ ...f.data.providers[0], id: 2 }),
    (f: ReturnType<typeof fixture>) => { f.data.providers[0].type = 'aggregator'; },
    (f: ReturnType<typeof fixture>) => f.data.models.push({ ...f.data.models[1], id: 2 }),
    (f: ReturnType<typeof fixture>) => f.data.api_channel_prices.push(...[50, 51].map(id => ({ id, model_id: 10, provider_id: 1 }))),
    (f: ReturnType<typeof fixture>) => f.data.api_channel_price_variants.push({ id: 50, model_id: 10, provider_id: 1, variant_key: 'other', is_headline: true }),
    (f: ReturnType<typeof fixture>) => f.data.usage_prices.push({ ...f.data.usage_prices[0], id: 30 }),
    (f: ReturnType<typeof fixture>) => f.data.api_channel_price_variants.push(...[50, 51].map(id => ({ id, model_id: 10, provider_id: 1, variant_key: 'standard' }))),
  ]) {
    const f = fixture(); mutate(f);
    await assert.rejects(seedOpenAI1202(f.tx, true), /Ambiguous|Unexpected/);
    assert.equal(f.writes(), 0);
  }
});

test('locked official channel stays unavailable, and voice copy correction preserves unrelated notes', async () => {
  const f = fixture();
  f.data.api_channel_prices.push({ id: 50, model_id: 10, provider_id: 1, is_available: false, availability_locked: true });
  await seedOpenAI1202(f.tx, true);
  assert.equal(f.data.api_channel_prices[0].is_available, false);
  assert.ok(f.data.api_channel_price_variants.every(row => row.is_available === false));
  const old = 'Keep this unrelated note.\nOpenAI API realtime voice model (distinct from the ChatGPT-only GPT-Live-1.1).\n无 API，仅限 ChatGPT Voice。';
  const corrected = correctedVoiceDescription(old, 'Current API model.');
  assert.equal(corrected, 'Keep this unrelated note.\nCurrent API model.');
  assert.equal(correctedVoiceDescription(corrected, 'Current API model.'), corrected);
});
