import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AI_VERTICAL_CATALOG, catalogForKind } from '../../src/lib/ai-vertical-catalog';
import { NON_LLM_CATALOG } from '../../src/lib/non-llm-catalog';
import { MAI_TRANSCRIBE_CATALOG_1208 as items, MAI_TRANSCRIBE_SEED_1208, MAI_TRANSCRIBE_SOURCES_1208 } from '../../src/lib/catalog-2026-12-08-mai-transcribe-2.5';
import { catalogPriceLabelKeys, labelNonLlmPriceKey } from '../../src/lib/non-llm-price-labels';
import { localizedCatalogNotes } from '../../src/lib/model-description-locale';
import { NonLlmFacts, NonLlmCatalog } from '../../src/components/non-llm-catalog';
import { loadQueryModule } from '../../src/lib/test-helpers/query-module';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import { maiTranscribeSeedOptions, seedMaiTranscribe1208, seedStepCounts, PRODUCTION_SHAPED_DRY_RUN } from './catalog-2026-12-08-mai-transcribe-2.5';
import { fakeSeedTx, type FakeRow } from './fake-seed-tx';
import { runRehearsable } from '../db/rehearsal';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const microsoft = { id: 42, slug: 'microsoft', name: 'Microsoft', type: 'producer' };
const fixture = (initial: Partial<Record<string, FakeRow[]>> = {}) => fakeSeedTx({ providers: [microsoft], ...initial });
const [item] = items;

test('one Microsoft voice identity with preview status, official sources and a deferred manual seed', () => {
  assert.deepEqual(items.map(row => row.slug), ['microsoft-mai-transcribe-2.5']);
  assert.equal(AI_VERTICAL_CATALOG.filter(row => row.slug === item.slug).length, 1);
  assert.ok(catalogForKind('voice-model').includes(item));
  assert.ok(!NON_LLM_CATALOG.includes(item));
  assert.equal(item.name, 'MAI Transcribe 2.5');
  assert.equal(item.kind, 'voice-model');
  assert.equal(item.modelCategory, 'speech');
  assert.equal(item.provider, 'Microsoft');
  assert.equal(item.providerSlug, 'microsoft');
  assert.equal(item.status, 'preview');
  assert.equal(item.releasedAt, '2026-12-03');
  assert.equal(item.verifiedAt, '2026-12-08');
  assert.equal(item.lastVerified, '2026-12-08');
  assert.equal(item.currency, 'USD');
  assert.equal(item.deferredDbSeed, true);
  assert.equal(item.deferredDbSeedScript, MAI_TRANSCRIBE_SEED_1208);
  assert.equal(item.url, MAI_TRANSCRIBE_SOURCES_1208.model);
  assert.deepEqual(item.sourceUrls!.map(source => source.url), Object.values(MAI_TRANSCRIBE_SOURCES_1208));
  assert.deepEqual(item.inputModalities, ['audio']);
  assert.deepEqual(item.outputModalities, ['text']);
  assert.equal(item.pricingChannel, 'Azure Speech in Microsoft Foundry');
});

test('only the official limited-time audio-hour promo is priced; future list and 2.5 streaming are unpublished', () => {
  assert.equal(item.unit, 'hour');
  assert.equal(item.pricingUnit, 'per_hour');
  assert.deepEqual(item.usageRates, [{ priceKind: 'transcription_promo', price: 0.10, unit: 'hour', validThrough: '2026-12-31' }]);
  assert.equal(item.pricePerUnit, undefined, 'no unqualified standing scalar list price');
  assert.match(item.pricing, /Limited-time promo \$0\.10\/hour of audio through 12\/31\/2026; post-promo list price unpublished/);
  assert.match(item.notes!, /Promo price until end of year/);
  assert.match(item.notes!, /Pricing \(limited time\)/);
  assert.match(item.notes!, /Limited-time promotional offer till 12\/31\/2026/);
  assert.match(item.notes!, /Post-promo list price is unpublished/);
  assert.match(item.notes!, /No separate MAI Transcribe 2\.5 streaming price is published/);
  assert.match(item.notes!, /65 languages/);
  assert.deepEqual(item.capabilities, ['speech-to-text', '65 languages']);
  assert.match(item.notes!, /60 languages and is stale/);
  assert.match(item.notes!, /Public preview.*Generally available \(GA\)/);
  assert.match(item.notes!, /OpenRouter microsoft\/mai-transcribe-2\.5 through Azure at \$0\.10\/hour with no markup/);
  assert.match(item.notes!, /Vercel AI Gateway at \$0\.10\/hr/);
  assert.match(item.notes!, /MAI Labs.*personal, non-commercial use only, not a commercial API substitute/);
  assert.match(item.notes!, /2026-12-03T17:02:08Z \(2026-12-04 01:02:08 Asia\/Singapore\)/);
  assert.match(item.descriptionZh!, /65 种语言/);
  assert.match(item.descriptionZh!, /公开预览/);
  assert.match(item.descriptionZh!, /每小时音频 \$0\.10/);
  assert.match(item.descriptionZh!, /2026-12-31/);
  assert.match(item.descriptionZh!, /促销结束后的刊例价尚未公布/);
  assert.match(item.descriptionZh!, /60 种语言，属于过时信息/);
  assert.match(item.descriptionZh!, /个人、非商业用途/);
  assert.doesNotMatch(JSON.stringify(item), /0\.54|Priority|Flex/);
  assert.ok(!item.usageRates!.some(rate => /streaming|list/.test(rate.priceKind)));
});

test('real detail loader resolves the voice catalog row and en/zh cards use voice-models primary paths', async () => {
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
      for (const rate of item.usageRates!) {
        assert.ok(facts.includes(labelNonLlmPriceKey(rate.priceKind, locale)));
        assert.ok(cards.includes(labelNonLlmPriceKey(rate.priceKind, locale)));
      }
      assert.ok(!cards.includes(`/${locale}/models/${item.slug}`));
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
  assert.deepEqual(maiTranscribeSeedOptions([]), { apply: false, db: false });
  assert.deepEqual(maiTranscribeSeedOptions(['--dry-run']), { apply: false, db: false });
  assert.deepEqual(maiTranscribeSeedOptions(['--db']), { apply: false, db: true });
  assert.deepEqual(maiTranscribeSeedOptions(['--dry-run', '--db']), { apply: false, db: true });
  assert.deepEqual(maiTranscribeSeedOptions(['--apply']), { apply: true, db: true });
  for (const args of [['--dry-run', '--apply'], ['--force'], ['--apply=true']]) assert.throws(() => maiTranscribeSeedOptions(args), /Usage/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['seed:catalog-2026-12-08-mai-transcribe-2.5'], 'tsx scripts/seed-catalog-2026-12-08-mai-transcribe-2.5.ts');
  assert.equal(pkg.scripts[MAI_TRANSCRIBE_SEED_1208], 'tsx scripts/seed-catalog-2026-12-08-mai-transcribe-2.5.ts --apply');
  assert.doesNotMatch(read('deploy/production/seed-catalog.sh'), /mai-transcribe/);
  const cli = read('scripts/seed-catalog-2026-12-08-mai-transcribe-2.5.ts');
  assert.match(cli, /批准 apply seed/);
  assert.match(cli, /runRehearsable\(sql, apply, tx => seedMaiTranscribe1208\(tx as unknown as typeof sql, true\)\)/);
  assert.doesNotMatch(cli, /dotenv|postgres-admin|\.env\.local/);
  const run = (args: string[], env: NodeJS.ProcessEnv) => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/seed-catalog-2026-12-08-mai-transcribe-2.5.ts', ...args], { encoding: 'utf8', env });
  const offline = run([], { ...process.env, DATABASE_URL: 'invalid-do-not-connect' });
  assert.equal(offline.status, 0, offline.stderr);
  assert.match(offline.stdout, /OFFLINE fakeSeedTx rehearsal/);
  assert.match(offline.stdout, /NOT a production dry-run/);
  assert.match(offline.stdout, /"usage_prices":\s*\{\s*"insert": 1/);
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
  assert.deepEqual(seedStepCounts(await seedMaiTranscribe1208(f.tx)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 0);
  assert.deepEqual(seedStepCounts(await seedMaiTranscribe1208(f.tx, true)), PRODUCTION_SHAPED_DRY_RUN);
  assert.equal(f.writes(), 2);
  assert.deepEqual(f.data.providers, [microsoft]);
  for (const table of ['plans', 'model_plan_mapping', 'api_channel_prices', 'api_channel_price_variants']) assert.deepEqual(f.data[table], []);
  for (const item of items) {
    const model = f.data.models.find(row => row.slug === item.slug)!;
    assert.deepEqual(model.provider_ids, [microsoft.id]);
    assert.equal(model.model_category, 'speech');
    assert.deepEqual(model.input_modalities, item.inputModalities);
    assert.deepEqual(model.output_modalities, item.outputModalities);
    assert.deepEqual(model.released_at, new Date('2026-12-03T00:00:00Z'));
    assert.match(String(model.description), /Sources:/);
    const rates = f.data.usage_prices.filter(row => row.model_id === model.id);
    assert.equal(rates.length, item.usageRates!.length);
    for (const [index, row] of rates.entries()) {
      assert.equal(row.provider_id, microsoft.id);
      assert.equal(row.plan_id, null);
      assert.equal(row.price, item.usageRates![index].price);
      assert.equal(row.unit, 'hour');
      assert.equal(row.currency, 'USD');
      assert.equal(row.source_url, MAI_TRANSCRIBE_SOURCES_1208.model);
      assert.deepEqual(row.last_verified, new Date('2026-12-08T00:00:00Z'));
      assert.deepEqual(row.constraints_json, { publishedPricingText: item.pricing, note: item.notes, pricePhase: 'limited-time promotional offer', validThrough: '2026-12-31', postPromoListPrice: 'unpublished' });
    }
  }
  assert.deepEqual(await seedMaiTranscribe1208(f.tx, true), []);
  assert.equal(f.writes(), 2);
});

test('rehearsal exercises real writes with serializable isolation then rollback; apply commits; errors propagate', async () => {
  for (const apply of [false, true]) {
    const f = fixture(); const before = structuredClone(f.data); const log: string[] = [];
    const sql = { async begin(isolation: string, work: (tx: typeof f.tx) => Promise<unknown>) {
      assert.equal(isolation, 'isolation level serializable'); log.push('BEGIN');
      try { const result = await work(f.tx); log.push('COMMIT'); return result; }
      catch (error) { Object.assign(f.data, structuredClone(before)); log.push('ROLLBACK'); throw error; }
    } };
    assert.deepEqual(seedStepCounts(await runRehearsable(sql, apply, tx => seedMaiTranscribe1208(tx, true))), PRODUCTION_SHAPED_DRY_RUN);
    assert.equal(f.writes(), 2);
    assert.deepEqual(log, ['BEGIN', apply ? 'COMMIT' : 'ROLLBACK']);
    if (!apply) assert.deepEqual(f.data, before);
    await assert.rejects(runRehearsable(sql, false, async () => { throw new Error('constraint failure'); }), /constraint failure/);
  }
});

test('missing, ambiguous, foreign or unknown provider/model/rate/plan identities abort before every write', async () => {
  const model = { id: 1, slug: item.slug, model_category: 'speech', provider_ids: [microsoft.id] };
  const rate = { id: 2, model_id: 1, provider_id: microsoft.id, price_kind: 'transcription_promo', unit: 'hour' };
  for (const initial of [
    { providers: [] }, { providers: [microsoft, { ...microsoft, id: 43 }] },
    { providers: [{ ...microsoft, slug: 'azure' }] },
    { providers: [{ ...microsoft, type: 'aggregator' }] },
    { models: [model, { ...model, id: 2 }] },
    ...[[99], [microsoft.id, 99], [], null, undefined].map(provider_ids => ({ models: [{ ...model, provider_ids }] })),
    ...['text', null, undefined].map(model_category => ({ models: [{ ...model, model_category }] })),
    { models: [model], usage_prices: [rate, { ...rate, id: 3 }] },
    { models: [model], usage_prices: [{ ...rate, plan_id: 7 }] },
    ...[{ id: 7, provider_id: 99 }, { id: 7, provider_id: microsoft.id, product_id: 99 }].map(plan => ({
      models: [model], usage_prices: [{ ...rate, plan_id: 7 }], plans: [plan],
    })),
    { models: [model], usage_prices: [{ ...rate, plan_id: 7 }], plans: [
      { id: 7, provider_id: microsoft.id }, { id: 7, provider_id: microsoft.id },
    ] },
  ]) {
    const f = fixture(initial);
    await assert.rejects(seedMaiTranscribe1208(f.tx, true), /Ambiguous|Unexpected|Wrong/);
    assert.equal(f.writes(), 0, 'the complete diff must be validated before any write');
  }
});

test('existing locked rates, official plan, legacy model fields and unrelated data are preserved', async () => {
  const unrelated = { id: 900, slug: 'unrelated', description: 'untouched' };
  const otherPrice = { id: 901, model_id: 900, provider_id: 99, price: 7 };
  const foreignPrice = { id: 902, model_id: 1, provider_id: 99, price_kind: 'transcription_promo', unit: 'hour', price: 8 };
  const f = fixture({ models: [unrelated, { id: 1, slug: item.slug, model_category: 'speech', type: 'multimodal', provider_ids: [42], capabilities: ['existing'], description: 'Existing note', offical_link: 'https://microsoft.ai/' }],
    usage_prices: [otherPrice, { id: 2, model_id: 1, provider_id: 42, plan_id: 7, price_kind: 'transcription_promo', unit: 'hour', price: 99, is_available: false, availability_locked: true }, foreignPrice],
    plans: [{ id: 7, provider_id: 42, product_id: 42 }],
  });
  await seedMaiTranscribe1208(f.tx, true);
  assert.deepEqual(f.data.models[0], unrelated);
  assert.deepEqual(f.data.usage_prices[0], otherPrice);
  assert.deepEqual(f.data.usage_prices[2], foreignPrice);
  assert.equal(f.data.models[1].type, 'multimodal');
  assert.equal(f.data.models[1].offical_link, 'https://microsoft.ai/');
  assert.ok((f.data.models[1].capabilities as string[]).includes('existing'));
  assert.match(String(f.data.models[1].description), /^Existing note\n/);
  const locked = f.data.usage_prices[1];
  assert.equal(locked.price, 0.10);
  assert.equal(locked.is_available, false);
  assert.equal(locked.availability_locked, true);
  assert.equal(locked.plan_id, 7);
  assert.deepEqual(await seedMaiTranscribe1208(f.tx, true), []);
  locked.price = '0.100000';
  assert.deepEqual(await seedMaiTranscribe1208(f.tx, true), [], 'numeric strings remain idempotent');
});
