import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as navigation from 'next/navigation';
import type { ChannelPrice, GroupedProduct } from './grouped-products';
import * as comparePairs from './compare-model-pairs';
import * as currency from './currency';
import * as routeParams from './route-params';
import * as seo from './seo';
import * as policy from './seo-index-policy';
import { loadQueryModule } from './test-helpers/query-module';
import {
  buildModelPairComparison,
  canonicalComparePairSlug,
  generateWhitelistModelPairs,
  getRelatedPairsForModel,
  parseComparePairSlug,
} from './compare-model-pairs';

function makeChannel(overrides: Partial<ChannelPrice> & {
  id: number;
  providerName: string;
  providerSlug: string;
  providerType?: string;
  region?: string;
  supportedRegions?: string[] | null;
  regionsSourceUrl?: string | null;
}): ChannelPrice {
  return {
    id: overrides.id,
    model_id: overrides.model_id ?? 1,
    provider_id: overrides.provider_id ?? overrides.id,
    input_price_per_1m: overrides.input_price_per_1m ?? 2,
    output_price_per_1m: overrides.output_price_per_1m ?? 8,
    cached_input_price_per_1m: overrides.cached_input_price_per_1m ?? null,
    currency: overrides.currency ?? 'USD',
    price_unit: overrides.price_unit ?? 'per_1m_tokens',
    is_available: true,
    providers: {
      id: overrides.provider_id ?? overrides.id,
      name: overrides.providerName,
      slug: overrides.providerSlug,
      type: overrides.providerType ?? 'official',
      region: overrides.region ?? 'global',
      access_from_china: overrides.supportedRegions?.includes('CN') ? true : null,
      supported_regions: overrides.supportedRegions ?? null,
      regions_source_url: overrides.regionsSourceUrl ?? null,
      website: `https://${overrides.providerSlug}.example.com`,
    },
  };
}

function makeProduct(overrides: {
  id: number;
  slug: string;
  name: string;
  providerName: string;
  providerSlug: string;
  elo?: number | null;
  contextWindow?: number;
  releasedAt?: string;
  versions?: ChannelPrice[];
  benchmarks?: GroupedProduct['benchmarks'];
}): GroupedProduct {
  const versions = overrides.versions ?? [
    makeChannel({
      id: overrides.id * 10 + 1,
      model_id: overrides.id,
      providerName: overrides.providerName,
      providerSlug: overrides.providerSlug,
      providerType: 'official',
      input_price_per_1m: 3,
      output_price_per_1m: 15,
    }),
  ];
  return {
    id: overrides.id,
    name: overrides.name,
    slug: overrides.slug,
    provider_ids: [overrides.id],
    context_window: overrides.contextWindow ?? 200_000,
    benchmark_arena_elo: overrides.elo ?? null,
    benchmarks: overrides.benchmarks ?? [],
    released_at: overrides.releasedAt ?? '2026-09-01',
    created_at: '2026-09-01',
    providers: {
      id: overrides.id,
      name: overrides.providerName,
      slug: overrides.providerSlug,
      logo: '',
      region: 'global',
    },
    modelCategory: 'text',
    baseName: overrides.slug,
    versions,
    hasChinaVersion: versions.some((v) => v.providers.region === 'china'),
    hasGlobalVersion: versions.some((v) => v.providers.region === 'global'),
    versionCounts: versions.length,
  };
}

test('canonicalComparePairSlug and parseComparePairSlug enforce deterministic alphabetical order', () => {
  assert.equal(canonicalComparePairSlug('gpt-5', 'claude-opus-4'), 'claude-opus-4-vs-gpt-5');
  assert.equal(canonicalComparePairSlug('claude-opus-4', 'gpt-5'), 'claude-opus-4-vs-gpt-5');

  const canonical = parseComparePairSlug('claude-opus-4-vs-gpt-5');
  assert.deepEqual(canonical, {
    left: 'claude-opus-4',
    right: 'gpt-5',
    ordered: ['claude-opus-4', 'gpt-5'],
    canonicalPair: 'claude-opus-4-vs-gpt-5',
    isCanonicalOrder: true,
  });

  const reversed = parseComparePairSlug('gpt-5-vs-claude-opus-4');
  assert.deepEqual(reversed, {
    left: 'gpt-5',
    right: 'claude-opus-4',
    ordered: ['claude-opus-4', 'gpt-5'],
    canonicalPair: 'claude-opus-4-vs-gpt-5',
    isCanonicalOrder: false,
  });

  assert.equal(parseComparePairSlug('gpt-5-vs-gpt-5'), null);
  assert.equal(parseComparePairSlug('only-one-model'), null);
  assert.equal(parseComparePairSlug('-vs-gpt-5'), null);
  assert.equal(parseComparePairSlug('gpt-5-vs-'), null);
});

test('parseComparePairSlug resolves against knownSlugs when slugs contain dots or hyphens', () => {
  const known = new Set(['deepseek-v3.2', 'gpt-5.2', 'claude-3.7-sonnet']);
  const parsed = parseComparePairSlug('gpt-5.2-vs-deepseek-v3.2', known);
  assert.ok(parsed);
  assert.equal(parsed.isCanonicalOrder, false);
  assert.equal(parsed.canonicalPair, 'deepseek-v3.2-vs-gpt-5.2');
});

test('generateWhitelistModelPairs produces 40-60 canonical high-intent pairs from flagship & peer catalog', () => {
  const catalog: GroupedProduct[] = [
    makeProduct({ id: 1, slug: 'gpt-6-astra', name: 'GPT-6 Astra', providerName: 'OpenAI', providerSlug: 'openai', elo: 92 }),
    makeProduct({ id: 2, slug: 'gpt-5.4', name: 'GPT-5.4', providerName: 'OpenAI', providerSlug: 'openai', elo: 88 }),
    makeProduct({ id: 3, slug: 'claude-opus-5', name: 'Claude Opus 5', providerName: 'Anthropic', providerSlug: 'anthropic', elo: 93 }),
    makeProduct({ id: 4, slug: 'claude-sonnet-5', name: 'Claude Sonnet 5', providerName: 'Anthropic', providerSlug: 'anthropic', elo: 89 }),
    makeProduct({ id: 5, slug: 'gemini-3.5-pro', name: 'Gemini 3.5 Pro', providerName: 'Google', providerSlug: 'google', elo: 91 }),
    makeProduct({ id: 6, slug: 'grok-4', name: 'Grok 4', providerName: 'xAI', providerSlug: 'xai', elo: 87 }),
    makeProduct({ id: 7, slug: 'deepseek-v4', name: 'DeepSeek V4', providerName: 'DeepSeek', providerSlug: 'deepseek', elo: 90 }),
    makeProduct({ id: 8, slug: 'deepseek-r2', name: 'DeepSeek R2', providerName: 'DeepSeek', providerSlug: 'deepseek', elo: 88 }),
    makeProduct({ id: 9, slug: 'glm-5', name: 'GLM-5', providerName: 'Zhipu AI (ChatGLM)', providerSlug: 'zhipu', elo: 85 }),
    makeProduct({ id: 10, slug: 'kimi-k3', name: 'Kimi K3', providerName: 'Moonshot AI', providerSlug: 'moonshot', elo: 86 }),
    makeProduct({ id: 11, slug: 'qwen-3.5-max', name: 'Qwen 3.5 Max', providerName: 'Qwen (Alibaba)', providerSlug: 'qwen', elo: 87 }),
    makeProduct({ id: 12, slug: 'minimax-m3', name: 'MiniMax M3', providerName: 'MiniMax', providerSlug: 'minimax', elo: 84 }),
    // Excluded variants / thin models
    makeProduct({ id: 13, slug: 'gpt-6-astra-batch', name: 'GPT-6 Astra Batch', providerName: 'OpenAI', providerSlug: 'openai', elo: 92 }),
    makeProduct({ id: 14, slug: '~deepseek-latest', name: 'DeepSeek Alias', providerName: 'OpenRouter', providerSlug: 'openrouter', elo: 90 }),
    makeProduct({ id: 15, slug: 'gpt-audio-preview', name: 'GPT Audio', providerName: 'OpenAI', providerSlug: 'openai', elo: 80 }),
  ];

  const pairs = generateWhitelistModelPairs(catalog);
  assert.ok(pairs.length >= 40 && pairs.length <= 60, `Expected 40-60 pairs, got ${pairs.length}`);

  const uniqueSlugs = new Set(pairs.map((p) => p.pairSlug));
  assert.equal(uniqueSlugs.size, pairs.length);

  for (const pair of pairs) {
    assert.ok(pair.slugA < pair.slugB, `Expected alphabetical order: ${pair.pairSlug}`);
    assert.equal(pair.pairSlug, `${pair.slugA}-vs-${pair.slugB}`);
    assert.ok(!pair.pairSlug.includes('-batch'));
    assert.ok(!pair.pairSlug.includes('~'));
    assert.ok(!pair.pairSlug.includes('audio'));
  }

  // Flagship cross-vendor pair should be near the top
  const top10Slugs = pairs.slice(0, 10).map((p) => p.pairSlug);
  assert.ok(top10Slugs.includes('claude-opus-5-vs-gpt-6-astra'));
});

test('buildModelPairComparison computes price diffs, aggregator savings, 3 usage tiers, China access, and 4 bilingual FAQs', () => {
  const modelA = makeProduct({
    id: 1,
    slug: 'claude-opus-5',
    name: 'Claude Opus 5',
    providerName: 'Anthropic',
    providerSlug: 'anthropic',
    elo: 92.5,
    contextWindow: 200_000,
    versions: [
      makeChannel({
        id: 101,
        model_id: 1,
        providerName: 'Anthropic',
        providerSlug: 'anthropic',
        providerType: 'official',
        region: 'global',
        input_price_per_1m: 15,
        output_price_per_1m: 75,
      }),
      makeChannel({
        id: 102,
        model_id: 1,
        providerName: 'OpenRouter',
        providerSlug: 'openrouter',
        providerType: 'aggregator',
        region: 'global',
        input_price_per_1m: 12,
        output_price_per_1m: 60,
      }),
    ],
    benchmarks: [
      {
        benchmark_slug: 'gpqa-diamond',
        benchmark_name: 'GPQA Diamond',
        benchmark_type: 'reasoning',
        official_url: 'https://example.com/gpqa',
        version_label: 'v1',
        task_name: 'default',
        metric_name: 'Accuracy',
        unit: '%',
        higher_better: true,
        value: 78.2,
        release_date: '2026-08-01',
      },
    ],
  });

  const modelB = makeProduct({
    id: 2,
    slug: 'deepseek-v4',
    name: 'DeepSeek V4',
    providerName: 'DeepSeek',
    providerSlug: 'deepseek',
    elo: 89.0,
    contextWindow: 1_000_000,
    versions: [
      makeChannel({
        id: 201,
        model_id: 2,
        providerName: 'DeepSeek',
        providerSlug: 'deepseek',
        providerType: 'official',
        region: 'china',
        currency: 'CNY',
        input_price_per_1m: 6.9, // $1.00 USD at 6.90
        output_price_per_1m: 20.7, // $3.00 USD
        supportedRegions: ['CN', 'US'],
        regionsSourceUrl: 'https://platform.deepseek.com/docs/supported-regions',
      }),
    ],
    benchmarks: [
      {
        benchmark_slug: 'gpqa-diamond',
        benchmark_name: 'GPQA Diamond',
        benchmark_type: 'reasoning',
        official_url: 'https://example.com/gpqa',
        version_label: 'v1',
        task_name: 'default',
        metric_name: 'Accuracy',
        unit: '%',
        higher_better: true,
        value: 74.5,
        release_date: '2026-08-01',
      },
    ],
  });

  const en = buildModelPairComparison(modelA, modelB, 'en');
  assert.equal(en.canonicalPair, 'claude-opus-5-vs-deepseek-v4');
  assert.equal(en.sideA.officialVsCheapestSavingsPct, 20); // $12 vs $15
  assert.equal(en.sideB.officialVsCheapestSavingsPct, 0);
  assert.equal(en.cheapestInputDiff.cheaper, 'b');
  assert.equal(en.arenaDiff.winner, 'a');
  assert.equal(en.arenaDiff.delta, 3.5);
  assert.equal(en.contextDiff.winner, 'b');
  assert.equal(en.sideA.chinaAccess.hasDirectAccess, false);
  assert.equal(en.sideB.chinaAccess.hasDirectAccess, true);
  assert.equal(en.sideB.chinaAccess.supportsCnyBilling, true);

  // 3 usage tiers (1M / 10M / 100M)
  assert.equal(en.usageTiers.length, 3);
  assert.deepEqual(en.usageTiers.map((t) => t.tier.id), ['1m', '10m', '100m']);
  // 1M tier (800K in + 200K out):
  // Model A cheapest ($12/$60): 0.8*12 + 0.2*60 = 9.6 + 12 = $21.60
  // Model B cheapest ($1/$3):   0.8*1  + 0.2*3  = 0.8 + 0.6 = $1.40
  assert.ok(Math.abs((en.usageTiers[0].modelACheapestUsd ?? 0) - 21.6) < 0.01);
  assert.ok(Math.abs((en.usageTiers[0].modelBCheapestUsd ?? 0) - 1.4) < 0.01);
  assert.equal(en.usageTiers[0].cheapestWinner, 'b');

  // Shared benchmarks
  assert.equal(en.sharedBenchmarks.length, 1);
  assert.equal(en.sharedBenchmarks[0].winner, 'a');

  // 4 FAQs in both locales
  assert.equal(en.faqs.length, 4);
  for (const faq of en.faqs) {
    assert.ok(faq.question.length > 10);
    assert.ok(faq.answer.length > 20);
  }

  const zh = buildModelPairComparison(modelA, modelB, 'zh');
  assert.equal(zh.faqs.length, 4);
  assert.match(zh.faqs[0].question, /更便宜/);
  assert.match(zh.faqs[3].question, /中国大陆/);
});

test('getRelatedPairsForModel returns canonical pairs for both whitelisted and long-tail models', () => {
  const catalog = [
    makeProduct({ id: 1, slug: 'claude-opus-5', name: 'Claude Opus 5', providerName: 'Anthropic', providerSlug: 'anthropic', elo: 93 }),
    makeProduct({ id: 2, slug: 'deepseek-v4', name: 'DeepSeek V4', providerName: 'DeepSeek', providerSlug: 'deepseek', elo: 90 }),
    makeProduct({ id: 3, slug: 'gpt-6-astra', name: 'GPT-6 Astra', providerName: 'OpenAI', providerSlug: 'openai', elo: 92 }),
    makeProduct({ id: 4, slug: 'mistral-large-3', name: 'Mistral Large 3', providerName: 'Mistral', providerSlug: 'mistral', elo: 80 }),
  ];

  const related = getRelatedPairsForModel('deepseek-v4', catalog, { limit: 3 });
  assert.equal(related.length, 3);
  for (const pair of related) {
    assert.ok(pair.slugA === 'deepseek-v4' || pair.slugB === 'deepseek-v4');
    assert.ok(pair.slugA < pair.slugB);
  }
});

test('buildSitemap includes whitelisted A vs B comparison pages with priority 0.72 and latest lastmod', async () => {
  const modelA = makeProduct({
    id: 1,
    slug: 'claude-opus-5',
    name: 'Claude Opus 5',
    providerName: 'Anthropic',
    providerSlug: 'anthropic',
    elo: 93,
    releasedAt: '2026-08-01',
  });
  const modelB = makeProduct({
    id: 2,
    slug: 'gpt-6-astra',
    name: 'GPT-6 Astra',
    providerName: 'OpenAI',
    providerSlug: 'openai',
    elo: 92,
    releasedAt: '2026-09-01',
  });

  const catalog = [
    {
      slug: 'claude-opus-5', description: null, active: true, is_llm: true,
      available_api_count: 1, api_price_count: 1, priced_plan_count: 0,
      usage_price_count: 0, plan_count: 0, priced_subscription_count: 0,
      priced_subscription_provider_count: 0, updated_at: '2026-10-12T00:00:00.000Z',
    },
    {
      slug: 'gpt-6-astra', description: null, active: true, is_llm: true,
      available_api_count: 1, api_price_count: 1, priced_plan_count: 0,
      usage_price_count: 0, plan_count: 0, priced_subscription_count: 0,
      priced_subscription_provider_count: 0, updated_at: '2026-11-05T12:00:00.000Z',
    },
  ];

  const mod = loadQueryModule(new URL('./build-sitemap.ts', import.meta.url), {
    './plan-lifecycle-query': { currentPlanCondition: () => true },
    '@/lib/ai-vertical-catalog': { AI_VERTICAL_CATALOG: [] },
    '@/lib/model-shutdown': { modelLifecycleStatus: () => 'active' },
    '@/lib/vertical-model-aliases': { isIndexableVerticalDbSlug: () => false },
    '@/lib/db': { sql: async () => [] },
    '@/lib/seo-index-policy': policy,
    '@/lib/seo-index-data': { getSeoIndexCatalog: async () => catalog },
    '@/lib/sitemap-static-paths': { STATIC_PATHS: [] },
    '@/lib/quota/data': { getVerifiedQuotaEstimates: async () => [] },
    '@/lib/quota/estimates': { quotaChanges: () => [] },
    '@/lib/grouped-products': { getGroupedProducts: async () => [modelA, modelB] },
    '@/lib/compare-model-pairs': comparePairs,
  });

  const entries = await (mod.buildSitemap as () => Promise<Array<{ url: string; priority?: number; lastModified?: Date }>>)();
  for (const locale of ['en', 'zh']) {
    const entry = entries.find((item) => item.url === `${seo.SITE_URL}/${locale}/compare/models/claude-opus-5-vs-gpt-6-astra`);
    assert.ok(entry, `Expected sitemap entry for ${locale}`);
    assert.equal(entry.priority, 0.72);
    assert.equal(entry.lastModified?.toISOString(), '2026-11-05T12:00:00.000Z');
  }
});

test('compare/models/[pair] redirects non-canonical order, 404s invalid pairs, and emits canonical metadata', async () => {
  const pairRouteUrl = new URL('../app/[locale]/compare/models/[pair]/page.tsx', import.meta.url);
  const source = ts.createSourceFile(pairRouteUrl.pathname, readFileSync(pairRouteUrl, 'utf8'), ts.ScriptTarget.Latest);
  const mocks: Record<string, unknown> = {};
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      mocks[statement.moduleSpecifier.text] = {};
    }
  }

  const modelA = makeProduct({ id: 1, slug: 'claude-opus-5', name: 'Claude Opus 5', providerName: 'Anthropic', providerSlug: 'anthropic', elo: 93 });
  const modelB = makeProduct({ id: 2, slug: 'gpt-6-astra', name: 'GPT-6 Astra', providerName: 'OpenAI', providerSlug: 'openai', elo: 92 });

  const mod = loadQueryModule(pairRouteUrl, {
    ...mocks,
    'next/navigation': navigation,
    '@/lib/route-params': routeParams,
    '@/lib/seo': seo,
    '@/lib/currency': currency,
    '@/lib/compare-model-pairs': comparePairs,
    '@/lib/grouped-products': { getGroupedProducts: async () => [modelA, modelB] },
  });

  type MetaFn = (args: { params: Promise<{ locale: string; pair: string }> }) => Promise<ReturnType<typeof seo.buildMetadata>>;
  const generateMetadata = mod.generateMetadata as MetaFn;

  // Non-canonical alphabetical order => permanentRedirect (308)
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'en', pair: 'gpt-6-astra-vs-claude-opus-5' }) }),
    { digest: 'NEXT_REDIRECT;replace;/en/compare/models/claude-opus-5-vs-gpt-6-astra;308;' },
  );

  // Unknown model => 404
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'zh', pair: 'claude-opus-5-vs-nonexistent' }) }),
    { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' },
  );

  // Canonical order => metadata with self-canonical and hreflang
  const meta = await generateMetadata({
    params: Promise.resolve({ locale: 'zh', pair: 'claude-opus-5-vs-gpt-6-astra' }),
  });
  assert.equal(meta.alternates?.canonical, `${seo.SITE_URL}/zh/compare/models/claude-opus-5-vs-gpt-6-astra`);
  assert.equal(meta.alternates?.languages?.['en'], `${seo.SITE_URL}/en/compare/models/claude-opus-5-vs-gpt-6-astra`);
  assert.equal(meta.alternates?.languages?.['zh-CN'], `${seo.SITE_URL}/zh/compare/models/claude-opus-5-vs-gpt-6-astra`);
  assert.match(String(meta.title), /Claude Opus 5 vs GPT[- ]6 Astra/);
});
