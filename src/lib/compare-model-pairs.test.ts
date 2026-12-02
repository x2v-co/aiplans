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
  channelInputPer1M,
  channelOutputPer1M,
  generateWhitelistModelPairs,
  getRelatedPairsForModel,
  isEligibleComparisonModel,
  parseComparePairSlug,
  standardChannels,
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
    variant: overrides.variant,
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

test('canonicalComparePairSlug and parseComparePairSlug enforce deterministic alphabetical order and trim check', () => {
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

  // Leading/trailing whitespace is non-canonical so the route redirects to clean URL
  const padded = parseComparePairSlug(' claude-opus-4-vs-gpt-5 ');
  assert.ok(padded);
  assert.equal(padded.isCanonicalOrder, false);
  assert.equal(padded.canonicalPair, 'claude-opus-4-vs-gpt-5');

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

test('filters out variant rows, non-token units, duplicate/junk slugs, and separates free rate-limited channels', () => {
  // Duplicate and junk slugs are excluded from eligible models
  const dup = makeProduct({ id: 90, slug: 'openai-gpt-5-4', name: 'GPT-5.4', providerName: 'OpenAI', providerSlug: 'openai' });
  const junk = makeProduct({ id: 91, slug: 'chat', name: 'chat', providerName: 'OpenAI', providerSlug: 'openai' });
  assert.equal(isEligibleComparisonModel(dup), false);
  assert.equal(isEligibleComparisonModel(junk), false);

  // Model with ONLY mini/batch variants or per_request rows is not eligible
  const variantOnly = makeProduct({
    id: 92,
    slug: 'gpt-variant-only',
    name: 'GPT Variant Only',
    providerName: 'OpenAI',
    providerSlug: 'openai',
    versions: [
      makeChannel({
        id: 9201,
        providerName: 'OpenAI',
        providerSlug: 'openai',
        input_price_per_1m: 0.15,
        output_price_per_1m: 0.6,
        variant: ['mini'],
      }),
      makeChannel({
        id: 9202,
        providerName: 'OpenAI',
        providerSlug: 'openai',
        input_price_per_1m: 1,
        output_price_per_1m: 4,
        price_unit: 'per_request',
      }),
    ],
  });
  assert.equal(isEligibleComparisonModel(variantOnly), false);

  // Model with standard paid channel + cheaper mini/batch variant + free $0 channel + per_1k_tokens channel
  const modelWithMixedChannels = makeProduct({
    id: 1,
    slug: 'claude-opus-5',
    name: 'Claude Opus 5',
    providerName: 'Anthropic',
    providerSlug: 'anthropic',
    versions: [
      // Variant row (much cheaper) MUST NOT hijack standard model price
      makeChannel({
        id: 100,
        providerName: 'Anthropic',
        providerSlug: 'anthropic',
        providerType: 'official',
        input_price_per_1m: 0.5,
        output_price_per_1m: 2,
        variant: ['batch'],
      }),
      // Free $0/$0 channel MUST NOT hijack lowest paid price or claim -100% savings
      makeChannel({
        id: 101,
        providerName: 'FreeGateway',
        providerSlug: 'freegateway',
        providerType: 'aggregator',
        input_price_per_1m: 0,
        output_price_per_1m: 0,
      }),
      // Standard official channel: $10 / $30 per 1M
      makeChannel({
        id: 102,
        providerName: 'Anthropic',
        providerSlug: 'anthropic',
        providerType: 'official',
        input_price_per_1m: 10,
        output_price_per_1m: 30,
      }),
      // Standard aggregator billed per_1k_tokens: $0.008 / $0.024 per 1K => $8 / $24 per 1M (20% off official)
      makeChannel({
        id: 103,
        providerName: 'OpenRouter',
        providerSlug: 'openrouter',
        providerType: 'aggregator',
        input_price_per_1m: 0.008,
        output_price_per_1m: 0.024,
        price_unit: 'per_1k_tokens',
      }),
    ],
  });

  const modelB = makeProduct({
    id: 2,
    slug: 'gpt-6-astra',
    name: 'GPT-6 Astra',
    providerName: 'OpenAI',
    providerSlug: 'openai',
    versions: [
      makeChannel({
        id: 201,
        providerName: 'OpenAI',
        providerSlug: 'openai',
        providerType: 'official',
        input_price_per_1m: 10,
        output_price_per_1m: 30,
      }),
    ],
  });

  assert.equal(standardChannels(modelWithMixedChannels).length, 3);
  assert.equal(channelInputPer1M(modelWithMixedChannels.versions[3]), 8);
  assert.equal(channelOutputPer1M(modelWithMixedChannels.versions[3]), 24);

  const cmp = buildModelPairComparison(modelWithMixedChannels, modelB, 'en');
  assert.equal(cmp.sideA.cheapestChannel?.id, 103); // Paid per_1k_tokens channel ($8/1M), NOT batch ($0.5) and NOT free ($0)
  assert.equal(cmp.sideA.cheapestInputUsd, 8);
  assert.equal(cmp.sideA.cheapestOutputUsd, 24);
  assert.equal(cmp.sideA.officialVsCheapestSavingsPct, 20);
  assert.equal(cmp.sideA.freeChannelCount, 1);
  // 1M tier (800K in + 200K out) at $8/$24 => 6.4 + 4.8 = $11.20 (NOT $0.00)
  assert.ok(Math.abs((cmp.usageTiers[0].modelACheapestUsd ?? 0) - 11.2) < 0.01);
});

test('generateWhitelistModelPairs produces 40-60 canonical high-intent pairs and ranks newer releases higher', () => {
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
    // Excluded variants / thin / duplicate models
    makeProduct({ id: 13, slug: 'gpt-6-astra-batch', name: 'GPT-6 Astra Batch', providerName: 'OpenAI', providerSlug: 'openai', elo: 92 }),
    makeProduct({ id: 14, slug: '~deepseek-latest', name: 'DeepSeek Alias', providerName: 'OpenRouter', providerSlug: 'openrouter', elo: 90 }),
    makeProduct({ id: 15, slug: 'gpt-audio-preview', name: 'GPT Audio', providerName: 'OpenAI', providerSlug: 'openai', elo: 80 }),
    makeProduct({ id: 16, slug: 'openai-gpt-5-4', name: 'GPT-5.4 Duplicate', providerName: 'OpenAI', providerSlug: 'openai', elo: 88 }),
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
    assert.ok(!pair.pairSlug.includes('openai-gpt-5-4'));
  }

  const top10Slugs = pairs.slice(0, 10).map((p) => p.pairSlug);
  assert.ok(top10Slugs.includes('claude-opus-5-vs-gpt-6-astra'));

  // Freshness bonus distinguishes 2024 vs 2026 releases when Elo/channels match
  const olderModel = makeProduct({ id: 50, slug: 'alpha-old', name: 'Alpha Old', providerName: 'Acme', providerSlug: 'acme', elo: 80, releasedAt: '2024-02-01' });
  const newerModel = makeProduct({ id: 51, slug: 'beta-new', name: 'Beta New', providerName: 'Beta', providerSlug: 'beta', elo: 80, releasedAt: '2026-10-01' });
  const anchorModel = makeProduct({ id: 52, slug: 'gamma-anchor', name: 'Gamma Anchor', providerName: 'Gamma', providerSlug: 'gamma', elo: 90, releasedAt: '2026-10-01' });
  const smallPool = generateWhitelistModelPairs([olderModel, newerModel, anchorModel], { poolSize: 2, maxPairs: 1 });
  assert.equal(smallPool.length, 1);
  assert.equal(smallPool[0].pairSlug, 'beta-new-vs-gamma-anchor');
});

test('buildModelPairComparison handles 10M tie verdict cleanly, deduplicates China direct channels and shared benchmarks', () => {
  // Different input prices ($1 vs $2) but identical 10M blended cost (80% in + 20% out):
  // Model A: 0.8*1 + 0.2*6 = 0.8 + 1.2 = $2.00 / 1M => $20.00 / 10M
  // Model B: 0.8*2 + 0.2*2 = 1.6 + 0.4 = $2.00 / 1M => $20.00 / 10M
  const bench = {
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
  };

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
        providerName: 'DeepSeek CN',
        providerSlug: 'deepseek',
        providerType: 'official',
        region: 'china',
        currency: 'USD',
        input_price_per_1m: 1,
        output_price_per_1m: 6,
        supportedRegions: ['CN'],
        regionsSourceUrl: 'https://platform.deepseek.com/docs/supported-regions',
      }),
    ],
    // Duplicate benchmark rows on modelA must be deduplicated
    benchmarks: [bench, { ...bench }],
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
        region: 'global',
        currency: 'USD',
        input_price_per_1m: 2,
        output_price_per_1m: 2,
      }),
    ],
    benchmarks: [{ ...bench, value: 74.5 }],
  });

  const en = buildModelPairComparison(modelA, modelB, 'en');
  assert.equal(en.usageTiers[1].cheapestWinner, 'tie');
  // Must report Price tie — NOT contradict 10M tie using input-only price!
  assert.equal(en.verdict.priceWinnerLabel, 'Price tie');
  assert.match(en.verdict.headline, /cost the same/i);

  // China channel matching BOTH sourcedRegions=['CN'] and region='china' must only appear once in directChannels
  assert.equal(en.sideA.chinaAccess.sourcedChinaChannels.length, 1);
  assert.equal(en.sideA.chinaAccess.chinaRegionChannels.length, 1);
  assert.equal(en.sideA.chinaAccess.directChannels.length, 1);

  // Duplicate benchmark rows on modelA produce exactly one shared benchmark row
  assert.equal(en.sharedBenchmarks.length, 1);
  assert.equal(en.sharedBenchmarks[0].winner, 'a');
  assert.equal(en.faqs.length, 4);
});

test('getRelatedPairsForModel restricts to whitelist-only pairs by default (no fabricated non-whitelist links)', () => {
  const catalog = Array.from({ length: 14 }, (_, idx) =>
    makeProduct({
      id: idx + 1,
      slug: `vendor-${String(idx + 1).padStart(2, '0')}-model`,
      name: `Model ${idx + 1}`,
      providerName: `Vendor ${idx + 1}`,
      providerSlug: `vendor-${idx + 1}`,
      elo: 95 - idx,
    }),
  );

  const whitelist = generateWhitelistModelPairs(catalog, { poolSize: 6, maxPairs: 10 });
  // Long-tail model #14 is NOT in the whitelist pool -> must get 0 fabricated links by default
  const longTail = getRelatedPairsForModel('vendor-14-model', catalog, { limit: 6, whitelistPairs: whitelist });
  assert.deepEqual(longTail, []);

  // Whitelisted model #1 gets only pairs present in the whitelist
  const flagship = getRelatedPairsForModel('vendor-01-model', catalog, { limit: 6, whitelistPairs: whitelist });
  const whitelistSlugs = new Set(whitelist.map((p) => p.pairSlug));
  assert.ok(flagship.length > 0);
  for (const pair of flagship) {
    assert.ok(whitelistSlugs.has(pair.pairSlug));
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
    '@/lib/compare-provider-pairs': { generateWhitelistProviderPairs: () => [] },
    '@/lib/plans': { getPlans: async () => [] },
  });

  const entries = await (mod.buildSitemap as () => Promise<Array<{ url: string; priority?: number; lastModified?: Date }>>)();
  for (const locale of ['en', 'zh']) {
    const entry = entries.find((item) => item.url === `${seo.SITE_URL}/${locale}/compare/models/claude-opus-5-vs-gpt-6-astra`);
    assert.ok(entry, `Expected sitemap entry for ${locale}`);
    assert.equal(entry.priority, 0.72);
    assert.equal(entry.lastModified?.toISOString(), '2026-11-05T12:00:00.000Z');
  }
});

test('compare/models/[pair] redirects non-canonical/padded order, 404s invalid pairs, indexes only whitelist pairs', async () => {
  const pairRouteUrl = new URL('../app/[locale]/compare/models/[pair]/page.tsx', import.meta.url);
  const source = ts.createSourceFile(pairRouteUrl.pathname, readFileSync(pairRouteUrl, 'utf8'), ts.ScriptTarget.Latest);
  const mocks: Record<string, unknown> = {};
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      mocks[statement.moduleSpecifier.text] = {};
    }
  }

  // Create 13 eligible models so model #13 falls outside the 12-model whitelist pool
  const models: GroupedProduct[] = [
    makeProduct({ id: 1, slug: 'claude-opus-5', name: 'Claude Opus 5', providerName: 'Anthropic', providerSlug: 'anthropic', elo: 93 }),
    makeProduct({ id: 2, slug: 'gpt-6-astra', name: 'GPT-6 Astra', providerName: 'OpenAI', providerSlug: 'openai', elo: 92 }),
    ...Array.from({ length: 11 }, (_, idx) =>
      makeProduct({
        id: idx + 3,
        slug: `peer-${String(idx + 1).padStart(2, '0')}`,
        name: `Peer ${idx + 1}`,
        providerName: `Vendor ${idx + 1}`,
        providerSlug: `vendor-${idx + 1}`,
        elo: 90 - idx,
      }),
    ),
  ];

  const mod = loadQueryModule(pairRouteUrl, {
    ...mocks,
    'react': { cache: <T extends (...args: never[]) => unknown>(fn: T) => fn },
    'next/navigation': navigation,
    '@/lib/route-params': routeParams,
    '@/lib/seo': seo,
    '@/lib/currency': currency,
    '@/lib/compare-model-pairs': comparePairs,
    '@/lib/grouped-products': { getGroupedProducts: async () => models },
  });

  type MetaFn = (args: { params: Promise<{ locale: string; pair: string }> }) => Promise<ReturnType<typeof seo.buildMetadata>>;
  const generateMetadata = mod.generateMetadata as MetaFn;

  // Non-canonical alphabetical order => permanentRedirect (308)
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'en', pair: 'gpt-6-astra-vs-claude-opus-5' }) }),
    { digest: 'NEXT_REDIRECT;replace;/en/compare/models/claude-opus-5-vs-gpt-6-astra;308;' },
  );

  // Whitespace-padded pair => permanentRedirect (308) to trimmed canonical slug
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'en', pair: '%20claude-opus-5-vs-gpt-6-astra%20' }) }),
    { digest: 'NEXT_REDIRECT;replace;/en/compare/models/claude-opus-5-vs-gpt-6-astra;308;' },
  );

  // Unknown model => 404
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'zh', pair: 'claude-opus-5-vs-nonexistent' }) }),
    { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' },
  );

  // Whitelisted canonical pair => index: true
  const indexedMeta = await generateMetadata({
    params: Promise.resolve({ locale: 'zh', pair: 'claude-opus-5-vs-gpt-6-astra' }),
  });
  assert.equal(indexedMeta.alternates?.canonical, `${seo.SITE_URL}/zh/compare/models/claude-opus-5-vs-gpt-6-astra`);
  assert.equal(indexedMeta.alternates?.languages?.['en'], `${seo.SITE_URL}/en/compare/models/claude-opus-5-vs-gpt-6-astra`);
  assert.equal(indexedMeta.alternates?.languages?.['zh-CN'], `${seo.SITE_URL}/zh/compare/models/claude-opus-5-vs-gpt-6-astra`);
  assert.match(String(indexedMeta.title), /Claude Opus 5 vs GPT[- ]6 Astra/);
  assert.equal(typeof indexedMeta.robots === 'object' && indexedMeta.robots?.index, true);

  // Valid non-whitelisted pair (peer-11 is outside top-12 pool) => 200 metadata with noindex: true, follow: true
  const noindexMeta = await generateMetadata({
    params: Promise.resolve({ locale: 'en', pair: 'claude-opus-5-vs-peer-11' }),
  });
  assert.equal(typeof noindexMeta.robots === 'object' && noindexMeta.robots?.index, false);
  assert.equal(typeof noindexMeta.robots === 'object' && noindexMeta.robots?.follow, true);
});
