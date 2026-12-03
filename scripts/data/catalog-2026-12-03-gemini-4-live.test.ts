import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_VERTICAL_CATALOG, catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { NON_LLM_CATALOG } from '../../src/lib/non-llm-catalog';
import { GEMINI_LIVE_CATALOG_1203 as items, GEMINI_LIVE_SEED_1203, GEMINI_LIVE_SOURCES_1203 } from '../../src/lib/catalog-2026-12-03-gemini-4-live';
import { catalogPriceLabelKeys, labelNonLlmPriceKey } from '../../src/lib/non-llm-price-labels';
import { localizedCatalogNotes } from '../../src/lib/model-description-locale';
import { NonLlmFacts, NonLlmCatalog } from '../../src/components/non-llm-catalog';
import { loadQueryModule } from '../../src/lib/test-helpers/query-module';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import { geminiLiveSeedOptions, seedGeminiLive1203, seedStepCounts, PRODUCTION_SHAPED_DRY_RUN } from './catalog-2026-12-03-gemini-4-live';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const google = { id: 42, slug: 'google', name: 'Google', type: 'producer' };
const fixture = (initial: Partial<Record<string, FakeRow[]>> = {}) => fakeSeedTx({ providers: [google], ...initial });
const [live, translate] = items;

test('only two new Google voice identities, official sources, release, verification and deferred manual seed', () => {
  assert.deepEqual(items.map(item => item.slug), ['gemini-4-live', 'gemini-4-live-translate']);
  for (const item of items) {
    assert.equal(AI_VERTICAL_CATALOG.filter(row => row.slug === item.slug).length, 1);
    assert.ok(catalogForKind('voice-model').includes(item));
    assert.ok(!NON_LLM_CATALOG.includes(item));
    assert.equal(item.kind, 'voice-model');
    assert.equal(item.modelCategory, 'speech');
    assert.equal(item.provider, 'Google');
    assert.equal(item.providerSlug, 'google');
    assert.equal(item.status, 'available');
    assert.equal(item.releasedAt, '2026-12-02');
    assert.equal(item.verifiedAt, '2026-12-03');
    assert.equal(item.lastVerified, '2026-12-03');
    assert.equal(item.currency, 'USD');
    assert.equal(item.deferredDbSeed, true);
    assert.equal(item.deferredDbSeedScript, GEMINI_LIVE_SEED_1203);
    assert.equal(item.url, `https://aistudio.google.com/docs/models/${item.slug}`);
    assert.deepEqual(item.sourceUrls!.map(source => source.url), [GEMINI_LIVE_SOURCES_1203.pricing, item.url, GEMINI_LIVE_SOURCES_1203.changelog, GEMINI_LIVE_SOURCES_1203.rateLimits]);
    assert.ok(item.notes!.includes(`Stable version: ${item.slug}; latest update December 2026`));
    assert.match(item.notes!, /Free tier input and output: Free of charge/);
    assert.match(item.notes!, /Context caching, Batch, Flex/);
    assert.doesNotMatch(`${item.notes} ${item.descriptionZh} ${item.pricing}`, /Vertex|Model Garden|cloud\.google|paid tiers (?:have|are)|gemini-3\.5-live-translate(?!-preview)/i);
    assert.ok(item.descriptionZh!.includes(item.slug!));
    assert.equal(item.usageRates!.some(rate => rate.price === 0.0368), false);
  }
});

test('Live exact token prices, modalities, output label, alternative minute quotes, grounding and TPM', () => {
  assert.deepEqual(live.usageRates!.map(rate => [rate.priceKind, rate.price, rate.unit]), [
    ['text input', 0.75, 'per_1m_tokens'], ['audio input', 3, 'per_1m_tokens'],
    ['image input', 1, 'per_1m_tokens'], ['video input', 1, 'per_1m_tokens'],
    ['text output', 4.5, 'per_1m_tokens'], ['audio output', 12, 'per_1m_tokens'],
  ]);
  assert.deepEqual(live.inputModalities, ['text', 'image', 'audio', 'video']);
  assert.deepEqual(live.outputModalities, ['text', 'audio']);
  assert.equal(live.contextWindow, 131072);
  assert.equal(live.contextWindowLabel, '131,072 input / 65,536 output tokens');
  for (const phrase of ['Output price (including thinking tokens)', '$0.005/min', '$0.002/min', '$0.018/min',
    'Token pricing matches Gemini 3.8 Live; paid-tier TPM limits increase',
    'Free 65,000; Tier 1 250,000; Tier 2 600,000; Tier 3 15,000,000', 'RPM/RPD: Not set',
    '5,000 free search requests/month shared across Gemini 3 and newer', '$14 per 1,000 requests', 'daily cap 1,500/day', 'each query is billed']) {
    assert.ok(live.notes!.includes(phrase), phrase);
  }
  assert.match(live.descriptionZh!, /付费档 TPM 限额提高/);
  for (const value of ['65,000', '250,000', '600,000', '15,000,000', '$0.005', '$0.002', '$0.018']) assert.ok(live.descriptionZh!.includes(value));
});

test('Translate exact prices, billing footnote, output label and only Tier 2/3 TPM increases', () => {
  assert.deepEqual(translate.usageRates, [
    { priceKind: 'audio input', price: 3.5, unit: 'per_1m_tokens' },
    { priceKind: 'audio output', price: 21, unit: 'per_1m_tokens' },
  ]);
  assert.deepEqual(translate.inputModalities, ['audio']);
  assert.deepEqual(translate.outputModalities, ['audio', 'text']);
  assert.equal(translate.contextWindow, 16384);
  assert.equal(translate.contextWindowLabel, '16,384 input / 32,768 output tokens');
  for (const phrase of ['Output price: $21.00 or $0.0315/min', '$3.50 or $0.0053/min', '25 tokens/second',
    'total input + output audio tokens', 'approximately $0.0368/min', 'not a third billable rate',
    'gemini-3.5-live-translate-preview; Tier 2 and Tier 3 TPM limits increase',
    'Free 20,000; Tier 1 100,000; Tier 2 1,000,000; Tier 3 5,000,000', 'RPM/RPD: Not set',
    'Priority, thinking and grounding: not supported']) assert.ok(translate.notes!.includes(phrase), phrase);
  assert.doesNotMatch(`${translate.notes} ${translate.descriptionZh}`, /including thinking tokens|paid-tier TPM limits increase|付费档 TPM 限额提高/);
  assert.match(translate.descriptionZh!, /仅 Tier 2 和 Tier 3/);
  for (const value of ['$0.0053', '$0.0315', '$0.0368', '20,000', '100,000', '1,000,000', '5,000,000']) assert.ok(translate.descriptionZh!.includes(value));
});

test('real detail loader resolves both catalog rows and en/zh cards use voice-models primary paths', async () => {
  const detail = loadQueryModule(new URL('../../src/lib/vertical-model-detail.ts', import.meta.url), {
    '@/lib/vertical-models': { getVerticalModelCatalog: async (kind: string) => { assert.equal(kind, 'voice-model'); return catalogForKind('voice-model'); } },
    '@/lib/model-usage-prices-query': { getModelUsagePrices: () => { throw new Error('Voice detail must not query video prices'); } },
  });
  const path = detail.verticalKindPath as (kind: string) => string;
  const getDetail = detail.getVerticalModelDetail as (kind: string, slug: string, locale: string) => Promise<{ item: unknown }>;
  assert.equal(path('voice-model'), 'voice-models');
  assert.match(read('src/app/[locale]/voice-models/[slug]/page.tsx'), /NonLlmPage kind="voice-model"/);
  for (const locale of ['en', 'zh']) {
    const cards = renderToStaticMarkup(createElement(NonLlmCatalog, { items, locale }));
    for (const item of items) {
      assert.equal((await getDetail('voice-model', item.slug!, locale)).item, item);
      assert.ok(cards.includes(`/${locale}/${path(item.kind)}/${item.slug}`));
      assert.equal(localizedCatalogNotes(item, locale), locale === 'zh' ? item.descriptionZh : item.notes);
      const facts = renderToStaticMarkup(createElement(NonLlmFacts, { item, locale }));
      for (const rate of item.usageRates!) assert.ok(facts.includes(labelNonLlmPriceKey(rate.priceKind, locale)));
    }
  }
});

test('every new usage price kind, unit and pricing unit has non-empty en and zh translations', () => {
  for (const item of items) for (const key of [item.pricingUnit!, ...item.usageRates!.flatMap(rate => [rate.priceKind, rate.unit])]) {
    assert.ok(catalogPriceLabelKeys().includes(key));
    for (const messages of [en, zh]) assert.ok((messages.nonLlmModels as Record<string, string>)[key]?.trim(), key);
  }
});

test('CLI defaults offline; --db rehearses rollback; only --apply commits; wiring and deployment exclusion', () => {
  assert.deepEqual(geminiLiveSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(geminiLiveSeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(geminiLiveSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(geminiLiveSeedOptions(['--dry-run', '--db']), { apply: false, db: true });
  assert.deepEqual(geminiLiveSeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--dry-run', '--apply'], ['--force'], ['--apply=true']]) assert.throws(() => geminiLiveSeedOptions(args), /Usage/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['seed:catalog-2026-12-03-gemini-4-live'], 'tsx scripts/seed-catalog-2026-12-03-gemini-4-live.ts');
  assert.equal(pkg.scripts[GEMINI_LIVE_SEED_1203], 'tsx scripts/seed-catalog-2026-12-03-gemini-4-live.ts --apply');
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /2026-12-03-gemini-4-live/);
  const cli = read('scripts/seed-catalog-2026-12-03-gemini-4-live.ts');
  assert.match(cli, /批准 apply seed/);
  assert.match(cli, /runRehearsable\(sql, apply, tx => seedGeminiLive1203\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(cli, /dotenv|postgres-admin|\.env\.local/);
  const run = (args: string[], env: NodeJS.ProcessEnv) => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-03-gemini-4-live.ts', ...args], { encoding: 'utf8', env });
  const offline = run([], { ...process.env, DATABASE_URL: 'invalid-do-not-connect' });
  assert.equal(offline.status, 0, offline.stderr);
  assert.match(offline.stdout, /OFFLINE fakeSeedTx rehearsal/);
  assert.match(offline.stdout, /NOT a production dry-run/);
  assert.match(offline.stdout, /"usage_prices":\s*\{\s*"insert": 8/);
  const noDb = { ...process.env }; delete noDb.DATABASE_URL;
  const db = run(['--db'], noDb);
  assert.equal(db.status, 1);
  assert.match(db.stderr, /requires an explicit DATABASE_URL/);
  const badArgs = run(['--force'], noDb);
  assert.equal(badArgs.status, 1);
  assert.match(badArgs.stderr, /Usage/);
});

test('new model seed plans the entire diff, writes only models and official rates, and is idempotent', async () => {
  const f = fixture();
  assert.deepEqual(seedStepCounts(await seedGeminiLive1203(f.tx)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 0);
  assert.deepEqual(seedStepCounts(await seedGeminiLive1203(f.tx, true)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 10);
  assert.deepEqual(f.data.providers, [google]);
  for (const table of ['plans', 'model_plan_mapping', 'api_channel_prices', 'api_channel_price_variants']) assert.deepEqual(f.data[table], []);
  for (const item of items) {
    const model = f.data.models.find(row => row.slug === item.slug)!;
    assert.deepEqual(model.provider_ids, [google.id]);
    assert.equal(model.model_category, 'speech');
    assert.equal(model.context_window, item.contextWindow);
    assert.deepEqual(model.input_modalities, item.inputModalities);
    assert.deepEqual(model.output_modalities, item.outputModalities);
    assert.deepEqual(model.released_at, new Date('2026-12-02T00:00:00Z'));
    assert.match(String(model.description), /Sources:/);
    const rates = f.data.usage_prices.filter(row => row.model_id === model.id);
    assert.equal(rates.length, item.usageRates!.length);
    for (const [index, row] of rates.entries()) {
      assert.equal(row.provider_id, google.id);
      assert.equal(row.plan_id, null);
      assert.equal(row.price, item.usageRates![index].price);
      assert.equal(row.unit, 'per_1m_tokens');
      assert.equal(row.currency, 'USD');
      assert.equal(row.source_url, GEMINI_LIVE_SOURCES_1203.pricing);
      assert.deepEqual(row.last_verified, new Date('2026-12-03T00:00:00Z'));
      assert.deepEqual(row.constraints_json, { publishedPricingText: item.pricing, note: item.notes });
    }
  }
  assert.deepEqual(await seedGeminiLive1203(f.tx, true), []);
  assert.equal(f.writes(), 10);
});

test('rehearsal exercises real writes with serializable isolation then rollback; apply commits; errors propagate', async () => {
  for (const apply of [false, true]) {
    const f = fixture(); const before = structuredClone(f.data); const log: string[] = [];
    const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
      assert.equal(isolation, 'isolation level serializable'); log.push('BEGIN');
      try { const result = await work(f.tx); log.push('COMMIT'); return result; }
      catch (error) { Object.assign(f.data, structuredClone(before)); log.push('ROLLBACK'); throw error; }
    } };
    assert.deepEqual(seedStepCounts(await runRehearsable(sql, apply, tx => seedGeminiLive1203(tx, true))), PRODUCTION_SHAPED_DRY_RUN);
    assert.equal(f.writes(), 10);
    assert.deepEqual(log, ['BEGIN', apply ? 'COMMIT' : 'ROLLBACK']);
    if (!apply) assert.deepEqual(f.data, before);
    await assert.rejects(runRehearsable(sql, false, async () => { throw new Error('constraint failure'); }), /constraint failure/);
  }
});

test('missing or ambiguous Google/model/rate identities and foreign ownership abort before any write', async () => {
  for (const initial of [
    { providers: [] }, { providers: [google, { ...google, id: 43 }] },
    { providers: [{ ...google, type: 'aggregator' }] },
    { models: [{ id: 1, slug: translate.slug }, { id: 2, slug: translate.slug }] },
    { models: [{ id: 1, slug: translate.slug, provider_ids: [99] }] },
    { models: [{ id: 1, slug: translate.slug, model_category: 'text' }] },
    { models: [{ id: 1, slug: translate.slug }], usage_prices: [1, 2].map(id => ({ id, model_id: 1, provider_id: google.id, price_kind: 'audio input', unit: 'per_1m_tokens' })) },
    { models: [{ id: 1, slug: translate.slug }], usage_prices: [{ id: 1, model_id: 1, provider_id: google.id, plan_id: 7, price_kind: 'audio input', unit: 'per_1m_tokens' }], plans: [{ id: 7, provider_id: 99 }] },
  ]) {
    const f = fixture(initial);
    await assert.rejects(seedGeminiLive1203(f.tx, true), /Ambiguous|Unexpected|Wrong/);
    assert.equal(f.writes(), 0, 'even errors in the second model must precede every write');
  }
});

test('existing locked rates, official plan, legacy model fields and unrelated data are preserved', async () => {
  const unrelated = { id: 900, slug: 'unrelated', description: 'untouched' };
  const otherPrice = { id: 901, model_id: 900, provider_id: 99, price: 7 };
  const f = fixture({ models: [unrelated, { id: 1, slug: live.slug, type: 'multimodal', provider_ids: [42], capabilities: ['existing'], description: 'Existing note', offical_link: 'https://aistudio.google.com/live' }],
    usage_prices: [otherPrice, { id: 2, model_id: 1, provider_id: 42, plan_id: 7, price_kind: 'audio input', unit: 'per_1m_tokens', price: 99, is_available: false, availability_locked: true }],
    plans: [{ id: 7, provider_id: 42, product_id: 42 }],
  });
  await seedGeminiLive1203(f.tx, true);
  assert.deepEqual(f.data.models[0], unrelated);
  assert.deepEqual(f.data.usage_prices[0], otherPrice);
  assert.equal(f.data.models[1].type, 'multimodal');
  assert.equal(f.data.models[1].offical_link, 'https://aistudio.google.com/live');
  assert.ok((f.data.models[1].capabilities as string[]).includes('existing'));
  assert.match(String(f.data.models[1].description), /^Existing note\n/);
  const locked = f.data.usage_prices[1];
  assert.equal(locked.price, 3);
  assert.equal(locked.is_available, false);
  assert.equal(locked.availability_locked, true);
  assert.equal(locked.plan_id, 7);
  assert.deepEqual(await seedGeminiLive1203(f.tx, true), []);
});
