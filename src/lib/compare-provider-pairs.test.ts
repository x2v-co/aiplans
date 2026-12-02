import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as navigation from 'next/navigation';
import { buildDynamicComparisonPaths, collectIndexNowUrls } from '../../scripts/submit-indexnow';
import type { PriceIndexSnapshot } from './api-price-index';
import * as compareModelPairs from './compare-model-pairs';
import * as compareProviderPairs from './compare-provider-pairs';
import {
  buildProviderCatalog,
  buildProviderPairComparison,
  canonicalProviderPairSlug,
  generateWhitelistProviderPairs,
  getRelatedProviderPairs,
  parseProviderPairSlug,
} from './compare-provider-pairs';
import * as currency from './currency';
import type { ChannelPrice, GroupedProduct } from './grouped-products';
import {
  buildPriceIndexMarkdownSummary,
  buildPriceIndexOgPayload,
  buildPriceIndexShareIntentUrl,
} from './price-index-share';
import * as providerDisplayName from './provider-display-name';
import * as routeParams from './route-params';
import * as seo from './seo';
import * as policy from './seo-index-policy';
import { loadQueryModule } from './test-helpers/query-module';

interface MockChannelSpec {
  id: number;
  providerSlug: string;
  providerName: string;
  type: 'official' | 'producer' | 'cloud' | 'aggregator' | 'reseller';
  region?: 'global' | 'china';
  input: number;
  output: number;
  currency?: 'USD' | 'CNY';
  priceUnit?: 'per_1m_tokens' | 'per_1k_tokens' | 'per_request' | 'per_image';
  variant?: string[];
  supportedRegions?: string[] | null;
  regionsSourceUrl?: string | null;
}

function makeProduct(opts: {
  id: number;
  slug: string;
  name: string;
  elo?: number | null;
  contextWindow?: number;
  modelCategory?: string;
  channels: MockChannelSpec[];
}): GroupedProduct {
  const versions: ChannelPrice[] = opts.channels.map((ch) => ({
    id: ch.id,
    model_id: opts.id,
    provider_id: ch.id,
    input_price_per_1m: ch.input,
    output_price_per_1m: ch.output,
    cached_input_price_per_1m: null,
    currency: ch.currency ?? (ch.region === 'china' ? 'CNY' : 'USD'),
    price_unit: (ch.priceUnit ?? 'per_1m_tokens') as ChannelPrice['price_unit'],
    is_available: true,
    variant: ch.variant,
    providers: {
      id: ch.id,
      name: ch.providerName,
      slug: ch.providerSlug,
      type: ch.type,
      region: ch.region ?? 'global',
      access_from_china: ch.region === 'china' ? true : null,
      supported_regions: ch.supportedRegions ?? null,
      regions_source_url: ch.regionsSourceUrl ?? null,
      website: `https://${ch.providerSlug}.example.com`,
      pricing_url: `https://${ch.providerSlug}.example.com/pricing`,
    },
  }));

  return {
    id: opts.id,
    name: opts.name,
    slug: opts.slug,
    provider_ids: [opts.id],
    context_window: opts.contextWindow ?? 128_000,
    benchmark_arena_elo: opts.elo ?? null,
    benchmarks: [],
    released_at: '2026-10-01',
    created_at: '2026-10-01',
    providers: {
      id: opts.id,
      name: opts.channels[0]?.providerName ?? 'Vendor',
      slug: opts.channels[0]?.providerSlug ?? 'vendor',
      logo: '',
      region: opts.channels[0]?.region ?? 'global',
    },
    modelCategory: opts.modelCategory ?? 'text',
    baseName: opts.slug,
    versions,
    hasChinaVersion: versions.some((v) => v.providers.region === 'china'),
    hasGlobalVersion: versions.some((v) => v.providers.region !== 'china'),
    versionCounts: versions.length,
  };
}

function buildRealisticProviderProducts(): GroupedProduct[] {
  const allSharedChannels: Omit<MockChannelSpec, 'id' | 'input' | 'output'>[] = [
    { providerSlug: 'openrouter', providerName: 'OpenRouter', type: 'aggregator', region: 'global' },
    { providerSlug: 'siliconflow', providerName: 'SiliconFlow', type: 'aggregator', region: 'china', currency: 'CNY', supportedRegions: ['CN'], regionsSourceUrl: 'https://siliconflow.cn/supported-regions' },
    { providerSlug: 'seed', providerName: 'Volcengine Seed', type: 'cloud', region: 'china', currency: 'CNY', supportedRegions: ['CN'], regionsSourceUrl: 'https://volcengine.com/supported-regions' },
    { providerSlug: 'aliyun', providerName: 'Aliyun Bailian', type: 'cloud', region: 'china', currency: 'CNY', supportedRegions: ['CN'], regionsSourceUrl: 'https://aliyun.com/supported-regions' },
    { providerSlug: 'deepseek', providerName: 'DeepSeek', type: 'official', region: 'china', currency: 'CNY', supportedRegions: ['CN'], regionsSourceUrl: 'https://deepseek.com/supported-regions' },
    { providerSlug: 'together-ai', providerName: 'Together AI', type: 'aggregator', region: 'global' },
    { providerSlug: 'fireworks', providerName: 'Fireworks AI', type: 'aggregator', region: 'global' },
    { providerSlug: 'groq', providerName: 'Groq', type: 'aggregator', region: 'global' },
    { providerSlug: 'aws-bedrock', providerName: 'AWS Bedrock', type: 'cloud', region: 'global' },
    { providerSlug: 'vertex-ai', providerName: 'Google Vertex AI', type: 'cloud', region: 'global' },
    { providerSlug: 'azure-openai', providerName: 'Azure OpenAI', type: 'cloud', region: 'global', supportedRegions: ['US', 'GB'], regionsSourceUrl: 'https://azure.microsoft.com/supported-regions' },
  ];

  const deepseekModel = makeProduct({
    id: 1,
    slug: 'deepseek-v3',
    name: 'DeepSeek V3',
    elo: 91,
    channels: [
      { id: 101, ...allSharedChannels[0], input: 0.9, output: 1.8 }, // OpenRouter: $0.90 / $1.80
      { id: 102, ...allSharedChannels[1], input: 2.0, output: 8.0 }, // SiliconFlow: ¥2 / ¥8 (~$0.28/$1.12)
      { id: 103, ...allSharedChannels[2], input: 2.0, output: 8.0 }, // Seed: ¥2 / ¥8
      { id: 104, ...allSharedChannels[3], input: 2.5, output: 8.0 }, // Aliyun: ¥2.5 / ¥8
      { id: 105, ...allSharedChannels[4], input: 2.0, output: 8.0 }, // DeepSeek: ¥2 / ¥8
      { id: 106, ...allSharedChannels[5], input: 1.25, output: 1.25 }, // Together
      { id: 107, ...allSharedChannels[6], input: 0.9, output: 0.9 }, // Fireworks
      { id: 108, ...allSharedChannels[7], input: 0.75, output: 1.0 }, // Groq
      { id: 109, ...allSharedChannels[8], input: 1.35, output: 5.4 }, // Bedrock
      { id: 110, ...allSharedChannels[9], input: 1.2, output: 4.8 }, // Vertex
    ],
  });

  const claudeModel = makeProduct({
    id: 2,
    slug: 'claude-opus-4-6',
    name: 'Claude Opus 4.6',
    elo: 95,
    contextWindow: 200_000,
    channels: [
      { id: 201, providerSlug: 'anthropic', providerName: 'Anthropic', type: 'official', region: 'global', input: 15, output: 75, supportedRegions: ['US', 'GB'], regionsSourceUrl: 'https://anthropic.com/supported-countries' },
      { id: 202, ...allSharedChannels[0], input: 15, output: 75 }, // OpenRouter
      { id: 203, ...allSharedChannels[8], input: 15, output: 75 }, // Bedrock
      { id: 204, ...allSharedChannels[9], input: 16.5, output: 82.5 }, // Vertex
    ],
  });

  const gptModel = makeProduct({
    id: 3,
    slug: 'gpt-5',
    name: 'GPT-5',
    elo: 94,
    contextWindow: 256_000,
    channels: [
      { id: 301, providerSlug: 'openai', providerName: 'OpenAI', type: 'official', region: 'global', input: 5, output: 15, supportedRegions: ['US', 'GB'], regionsSourceUrl: 'https://openai.com/supported-countries' },
      { id: 302, ...allSharedChannels[0], input: 5.5, output: 16.5 }, // OpenRouter
      { id: 303, ...allSharedChannels[10], input: 5, output: 15 }, // Azure OpenAI
    ],
  });

  const geminiModel = makeProduct({
    id: 4,
    slug: 'gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    elo: 93,
    contextWindow: 1_000_000,
    channels: [
      { id: 401, providerSlug: 'google', providerName: 'Google', type: 'official', region: 'global', input: 1.25, output: 10 },
      { id: 402, ...allSharedChannels[0], input: 1.25, output: 10 }, // OpenRouter
      { id: 403, ...allSharedChannels[9], input: 1.25, output: 10 }, // Vertex
    ],
  });

  const glmModel = makeProduct({
    id: 5,
    slug: 'glm-5',
    name: 'GLM-5',
    elo: 89,
    channels: [
      { id: 501, providerSlug: 'zhipu-china', providerName: '智谱 AI', type: 'official', region: 'china', currency: 'CNY', input: 4, output: 16, supportedRegions: ['CN'], regionsSourceUrl: 'https://bigmodel.cn/supported-regions' },
      { id: 502, ...allSharedChannels[1], input: 3.5, output: 14 }, // SiliconFlow
      { id: 503, ...allSharedChannels[3], input: 4, output: 16 }, // Aliyun
    ],
  });

  const kimiModel = makeProduct({
    id: 6,
    slug: 'kimi-k2',
    name: 'Kimi K2',
    elo: 88,
    channels: [
      { id: 601, providerSlug: 'moonshot-china', providerName: '月之暗面', type: 'official', region: 'china', currency: 'CNY', input: 4, output: 16, supportedRegions: ['CN'], regionsSourceUrl: 'https://moonshot.cn/supported-regions' },
      { id: 602, ...allSharedChannels[2], input: 3.6, output: 14 }, // Seed
      { id: 603, ...allSharedChannels[1], input: 4, output: 16 }, // SiliconFlow
    ],
  });

  return [deepseekModel, claudeModel, gptModel, geminiModel, glmModel, kimiModel];
}

test('canonicalProviderPairSlug and parseProviderPairSlug enforce exact canonical order and disambiguate multi-hyphen slugs', () => {
  assert.equal(canonicalProviderPairSlug('siliconflow', 'openrouter'), 'openrouter-vs-siliconflow');
  assert.equal(canonicalProviderPairSlug('openrouter', 'siliconflow'), 'openrouter-vs-siliconflow');

  const canonical = parseProviderPairSlug('azure-openai-vs-vertex-ai');
  assert.deepEqual(canonical, {
    left: 'azure-openai',
    right: 'vertex-ai',
    ordered: ['azure-openai', 'vertex-ai'],
    canonicalPair: 'azure-openai-vs-vertex-ai',
    isCanonicalOrder: true,
  });

  const reversed = parseProviderPairSlug('vertex-ai-vs-azure-openai');
  assert.deepEqual(reversed, {
    left: 'vertex-ai',
    right: 'azure-openai',
    ordered: ['azure-openai', 'vertex-ai'],
    canonicalPair: 'azure-openai-vs-vertex-ai',
    isCanonicalOrder: false,
  });

  const padded = parseProviderPairSlug(' openrouter-vs-siliconflow ');
  assert.ok(padded);
  assert.equal(padded.canonicalPair, 'openrouter-vs-siliconflow');
  assert.equal(padded.isCanonicalOrder, false);

  // Disambiguates slugs containing `-vs-` when knownSlugs is supplied
  const known = new Set(['foo-vs-bar', 'baz-cloud']);
  const disambiguated = parseProviderPairSlug('foo-vs-bar-vs-baz-cloud', known);
  assert.deepEqual(disambiguated, {
    left: 'foo-vs-bar',
    right: 'baz-cloud',
    ordered: ['baz-cloud', 'foo-vs-bar'],
    canonicalPair: 'baz-cloud-vs-foo-vs-bar',
    isCanonicalOrder: false,
  });

  assert.equal(parseProviderPairSlug('openrouter-vs-openrouter'), null);
  assert.equal(parseProviderPairSlug('openrouter'), null);
  assert.equal(parseProviderPairSlug('-vs-openrouter'), null);
  assert.equal(parseProviderPairSlug('openrouter/bad-vs-siliconflow'), null);
});

test('buildProviderCatalog excludes mini/nano/batch variants, per_request units, duplicate/junk models, and free-only providers', () => {
  const products: GroupedProduct[] = [
    makeProduct({
      id: 1,
      slug: 'deepseek-v3',
      name: 'DeepSeek V3',
      channels: [
        // Valid standard paid per_1m_tokens
        { id: 1, providerSlug: 'openrouter', providerName: 'OpenRouter', type: 'aggregator', input: 1.0, output: 2.0 },
        // Valid standard paid per_1k_tokens (must normalize x1000 -> $0.50 / $1.50 per 1M)
        { id: 2, providerSlug: 'fireworks', providerName: 'Fireworks AI', type: 'aggregator', input: 0.0005, output: 0.0015, priceUnit: 'per_1k_tokens' },
        // Excluded: variant ['mini']
        { id: 3, providerSlug: 'mini-only', providerName: 'Mini Only', type: 'aggregator', input: 0.1, output: 0.2, variant: ['mini'] },
        // Excluded: variant ['batch']
        { id: 4, providerSlug: 'batch-only', providerName: 'Batch Only', type: 'aggregator', input: 0.2, output: 0.4, variant: ['batch'] },
        // Excluded: non-token per_request unit
        { id: 5, providerSlug: 'per-req-only', providerName: 'Per Req', type: 'aggregator', input: 0.01, output: 0.01, priceUnit: 'per_request' },
        // Excluded: free-only provider (zero paid models)
        { id: 6, providerSlug: 'free-only', providerName: 'Free Only', type: 'aggregator', input: 0, output: 0 },
      ],
    }),
    // Excluded: junk model slug
    makeProduct({
      id: 2,
      slug: 'gpt-4o-mini-realtime',
      name: 'Junk Realtime',
      channels: [
        { id: 7, providerSlug: 'junk-only', providerName: 'Junk Only', type: 'aggregator', input: 1, output: 2 },
      ],
    }),
    // Excluded: non-text category
    makeProduct({
      id: 3,
      slug: 'flux-pro',
      name: 'Flux Pro',
      modelCategory: 'image',
      channels: [
        { id: 8, providerSlug: 'image-only', providerName: 'Image Only', type: 'official', input: 1, output: 2 },
      ],
    }),
  ];

  const catalog = buildProviderCatalog(products);
  assert.deepEqual([...catalog.keys()].sort(), ['fireworks', 'openrouter']);

  const fw = catalog.get('fireworks')!;
  assert.equal(fw.cheapestInputUsd, 0.5);
  assert.equal(fw.cheapestOutputUsd, 1.5);
  assert.equal(fw.paidModelCount, 1);
});

test('generateWhitelistProviderPairs yields 15-25 deduplicated canonical pairs on realistic catalog and skips missing providers cleanly', () => {
  assert.deepEqual(generateWhitelistProviderPairs([]), []);

  const products = buildRealisticProviderProducts();
  const pairs = generateWhitelistProviderPairs(products);
  assert.ok(pairs.length >= 15 && pairs.length <= 25, `Expected 15-25 provider pairs, got ${pairs.length}`);

  const slugSet = new Set(pairs.map((p) => p.pairSlug));
  assert.equal(slugSet.size, pairs.length, 'Provider pairs must be deduplicated');
  for (const pair of pairs) {
    assert.ok(pair.slugA < pair.slugB, `Expected alphabetical order: ${pair.pairSlug}`);
  }
  assert.ok(slugSet.has('openrouter-vs-siliconflow'));
  assert.ok(slugSet.has('seed-vs-siliconflow'));
  assert.ok(slugSet.has('aliyun-vs-siliconflow'));
  assert.ok(slugSet.has('aws-bedrock-vs-vertex-ai'));

  const related = getRelatedProviderPairs('openrouter', products, {
    excludePairSlug: 'openrouter-vs-siliconflow',
    whitelistPairs: pairs,
    limit: 5,
  });
  assert.ok(related.length > 0 && related.length <= 5);
  assert.ok(related.every((r) => slugSet.has(r.pairSlug) && r.pairSlug !== 'openrouter-vs-siliconflow'));
});

test('buildProviderPairComparison computes overlapping model diffs, CNY-to-USD normalization, China/payment support, and 4 bilingual FAQs', () => {
  const products = buildRealisticProviderProducts();
  const catalog = buildProviderCatalog(products);
  const openrouter = catalog.get('openrouter')!;
  const siliconflow = catalog.get('siliconflow')!;

  const zh = buildProviderPairComparison(openrouter, siliconflow, 'zh');
  assert.equal(zh.canonicalPair, 'openrouter-vs-siliconflow');
  assert.equal(zh.overlappingModels.length, 1);
  assert.equal(zh.overlappingModels[0].modelSlug, 'deepseek-v3');
  // SiliconFlow ¥2/¥8 (~$0.28/$1.12) vs OpenRouter $0.90/$1.80 -> SiliconFlow ('b') is cheaper
  assert.equal(zh.overlappingModels[0].blendedDiff.cheaper, 'b');
  assert.ok((zh.overlappingModels[0].blendedDiff.savingsPct ?? 0) > 40);
  assert.equal(zh.overlapSummary.bCheaperCount, 1);
  assert.equal(zh.sideB.chinaPayment.hasDirectAccess, true);
  assert.equal(zh.sideB.chinaPayment.alipayWechatStatus, 'supported');
  assert.equal(zh.faqs.length, 4);
  assert.match(zh.faqs[2].question, /支付宝|微信/);

  const en = buildProviderPairComparison(openrouter, siliconflow, 'en');
  assert.equal(en.faqs.length, 4);
  assert.match(en.verdict.pricingWinnerLabel, /SiliconFlow/);

  // Zero-overlap pair (Anthropic vs OpenAI) still builds valid verdict & exclusive highlights
  const anthropic = catalog.get('anthropic')!;
  const openai = catalog.get('openai')!;
  const zeroOverlap = buildProviderPairComparison(anthropic, openai, 'en');
  assert.equal(zeroOverlap.overlappingModels.length, 0);
  assert.equal(zeroOverlap.sideA.topExclusiveModels.length, 1);
  assert.equal(zeroOverlap.sideB.topExclusiveModels.length, 1);
  assert.equal(zeroOverlap.faqs.length, 4);
});

test('compare/providers/[pair] enforces 308 redirect, 404 for unknown/unpaid, and whitelist indexability parity', async () => {
  const routeUrl = new URL('../app/[locale]/compare/providers/[pair]/page.tsx', import.meta.url);
  const rawSource = readFileSync(routeUrl, 'utf8');
  assert.match(rawSource, /export const revalidate = 300;/);
  assert.match(rawSource, /export function generateStaticParams\(\)/);
  assert.match(rawSource, /const resolveProviderPairRequest = cache\(/);
  assert.match(rawSource, /getServerAffiliateConfig\(\)/);
  assert.match(rawSource, /AFFILIATE_LINK_REL/);

  const source = ts.createSourceFile(routeUrl.pathname, rawSource, ts.ScriptTarget.Latest);
  const mocks: Record<string, unknown> = {};
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      mocks[statement.moduleSpecifier.text] = {};
    }
  }

  // Add an obscure extra paid provider so its pair with another provider is valid (200) but non-whitelisted (noindex)
  const products = [
    ...buildRealisticProviderProducts(),
    makeProduct({
      id: 99,
      slug: 'obscure-llm',
      name: 'Obscure LLM',
      channels: [
        { id: 991, providerSlug: 'obscure-host', providerName: 'Obscure Host', type: 'reseller', input: 3, output: 9 },
        { id: 992, providerSlug: 'tiny-host', providerName: 'Tiny Host', type: 'reseller', input: 4, output: 10 },
      ],
    }),
  ];

  const mod = loadQueryModule(routeUrl, {
    ...mocks,
    react: { cache: <T extends (...args: never[]) => unknown>(fn: T) => fn },
    'next/navigation': navigation,
    '@/lib/route-params': routeParams,
    '@/lib/seo': seo,
    '@/lib/currency': currency,
    '@/lib/provider-display-name': providerDisplayName,
    '@/lib/compare-provider-pairs': compareProviderPairs,
    '@/lib/grouped-products': { getGroupedProducts: async () => products },
    '@/lib/affiliate-links': {
      AFFILIATE_LINK_REL: 'sponsored nofollow noopener noreferrer',
      affiliateDisclosureText: () => '',
      getServerAffiliateConfig: () => ({}),
      resolveOutboundLink: () => null,
    },
  });

  type MetaFn = (args: { params: Promise<{ locale: string; pair: string }> }) => Promise<ReturnType<typeof seo.buildMetadata>>;
  const generateMetadata = mod.generateMetadata as MetaFn;

  // Reversed alphabetical order => 308 permanentRedirect
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'zh', pair: 'siliconflow-vs-openrouter' }) }),
    { digest: 'NEXT_REDIRECT;replace;/zh/compare/providers/openrouter-vs-siliconflow;308;' },
  );

  // Leading/trailing whitespace => 308 permanentRedirect
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'en', pair: ' openrouter-vs-siliconflow ' }) }),
    { digest: 'NEXT_REDIRECT;replace;/en/compare/providers/openrouter-vs-siliconflow;308;' },
  );

  // Unknown provider => 404
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'en', pair: 'openrouter-vs-missing-vendor' }) }),
    { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' },
  );

  // Whitelisted pair => index: true, follow: true, self-canonical
  const whitelistedMeta = await generateMetadata({
    params: Promise.resolve({ locale: 'zh', pair: 'openrouter-vs-siliconflow' }),
  });
  assert.equal(whitelistedMeta.alternates?.canonical, `${seo.SITE_URL}/zh/compare/providers/openrouter-vs-siliconflow`);
  assert.equal(typeof whitelistedMeta.robots === 'object' && whitelistedMeta.robots?.index, true);
  assert.equal(typeof whitelistedMeta.robots === 'object' && whitelistedMeta.robots?.follow, true);

  // Valid non-whitelisted pair => 200 with noindex, follow (strict sitemap parity)
  const nonWhitelistMeta = await generateMetadata({
    params: Promise.resolve({ locale: 'en', pair: 'obscure-host-vs-tiny-host' }),
  });
  assert.equal(typeof nonWhitelistMeta.robots === 'object' && nonWhitelistMeta.robots?.index, false);
  assert.equal(typeof nonWhitelistMeta.robots === 'object' && nonWhitelistMeta.robots?.follow, true);
});

test('buildSitemap and submit-indexnow include whitelisted provider comparison pages with priority 0.74', async () => {
  const products = buildRealisticProviderProducts();
  const providerRows = [
    { slug: 'openrouter', updated_at: '2026-11-20T00:00:00.000Z' },
    { slug: 'siliconflow', updated_at: '2026-11-29T12:00:00.000Z' },
  ];

  const mod = loadQueryModule(new URL('./build-sitemap.ts', import.meta.url), {
    './plan-lifecycle-query': { currentPlanCondition: () => true },
    '@/lib/ai-vertical-catalog': { AI_VERTICAL_CATALOG: [] },
    '@/lib/model-shutdown': { modelLifecycleStatus: () => 'active' },
    '@/lib/vertical-model-aliases': { isIndexableVerticalDbSlug: () => false },
    '@/lib/db': {
      sql: async (strings: TemplateStringsArray) =>
        strings.join('').includes('FROM providers') ? providerRows : [],
    },
    '@/lib/seo-index-policy': policy,
    '@/lib/seo-index-data': { getSeoIndexCatalog: async () => [] },
    '@/lib/sitemap-static-paths': { STATIC_PATHS: [] },
    '@/lib/quota/data': { getVerifiedQuotaEstimates: async () => [] },
    '@/lib/quota/estimates': { quotaChanges: () => [] },
    '@/lib/grouped-products': { getGroupedProducts: async () => products },
    '@/lib/compare-model-pairs': compareModelPairs,
    '@/lib/compare-provider-pairs': compareProviderPairs,
    '@/lib/plans': { getPlans: async () => [] },
  });

  const entries = await (mod.buildSitemap as () => Promise<Array<{ url: string; priority?: number; lastModified?: Date }>>)();
  for (const locale of ['en', 'zh']) {
    const entry = entries.find(
      (item) => item.url === `${seo.SITE_URL}/${locale}/compare/providers/openrouter-vs-siliconflow`,
    );
    assert.ok(entry, `Missing ${locale} provider compare sitemap entry`);
    assert.equal(entry.priority, 0.74);
    assert.equal(entry.lastModified?.toISOString(), '2026-11-29T12:00:00.000Z');
  }

  // IndexNow integration
  const dynamicPaths = await buildDynamicComparisonPaths(products, []);
  assert.ok(dynamicPaths.includes('/en/compare/providers/openrouter-vs-siliconflow'));
  assert.ok(dynamicPaths.includes('/zh/compare/providers/openrouter-vs-siliconflow'));

  const indexNowUrls = await collectIndexNowUrls({ products, plans: [] });
  assert.ok(indexNowUrls.includes('https://aiplans.dev/en/compare/providers/openrouter-vs-siliconflow'));
  assert.ok(indexNowUrls.includes('https://aiplans.dev/zh/compare/providers/openrouter-vs-siliconflow'));
});

test('resolveProviderSlot matches google-gemini and selects the highest paidModelCount sibling across exactSlugs', () => {
  const models: GroupedProduct[] = [
    // 10 paid models on `seed`, only 1 legacy paid model on `volcengine`, plus `google-gemini`, `openai`, `anthropic`
    ...Array.from({ length: 10 }, (_, idx) =>
      makeProduct({
        id: 500 + idx,
        slug: `seed-model-${idx + 1}`,
        name: `Seed Model ${idx + 1}`,
        channels: [
          { id: 5000 + idx, providerSlug: 'seed', providerName: 'Volcengine Seed', type: 'cloud', region: 'china', currency: 'CNY', input: 2 + idx * 0.1, output: 6 + idx * 0.2 },
          ...(idx === 0
            ? [
                { id: 6001, providerSlug: 'volcengine', providerName: 'Volcengine Legacy', type: 'cloud' as const, region: 'china' as const, currency: 'CNY' as const, input: 3, output: 9 },
                { id: 6002, providerSlug: 'siliconflow', providerName: 'SiliconFlow', type: 'aggregator' as const, region: 'china' as const, currency: 'CNY' as const, input: 2, output: 8 },
              ]
            : []),
        ],
      }),
    ),
    makeProduct({
      id: 520,
      slug: 'gemini-2.5-pro',
      name: 'Gemini 2.5 Pro',
      channels: [
        { id: 6010, providerSlug: 'google-gemini', providerName: 'Google Gemini', type: 'official', region: 'global', input: 1.25, output: 10 },
        { id: 6011, providerSlug: 'vertex-ai', providerName: 'Google Vertex AI', type: 'cloud', region: 'global', input: 1.25, output: 10 },
      ],
    }),
    makeProduct({
      id: 521,
      slug: 'gpt-5',
      name: 'GPT-5',
      channels: [
        { id: 6012, providerSlug: 'openai', providerName: 'OpenAI', type: 'official', region: 'global', input: 5, output: 15 },
      ],
    }),
    makeProduct({
      id: 522,
      slug: 'claude-opus-4-6',
      name: 'Claude Opus 4.6',
      channels: [
        { id: 6013, providerSlug: 'anthropic', providerName: 'Anthropic', type: 'official', region: 'global', input: 15, output: 75 },
      ],
    }),
  ];

  const pairs = generateWhitelistProviderPairs(models);
  const slugs = new Set(pairs.map((p) => p.pairSlug));
  assert.ok(slugs.has('google-gemini-vs-openai'), 'google-gemini must match google slot and pair with openai');
  assert.ok(slugs.has('anthropic-vs-google-gemini'), 'google-gemini must pair with anthropic');
  assert.ok(slugs.has('google-gemini-vs-vertex-ai'), 'google-gemini must pair with vertex-ai');
  assert.ok(slugs.has('seed-vs-siliconflow'), 'seed (10 models) must beat legacy volcengine (1 model) for the volcengine slot');
  assert.ok(
    pairs.find((p) => p.pairSlug === 'seed-vs-siliconflow')!.intentScore
      > (pairs.find((p) => p.pairSlug === 'siliconflow-vs-volcengine')?.intentScore ?? 0),
    'seed-vs-siliconflow should outrank any backfill legacy volcengine pair',
  );
});

test('cheapestPaidQuote comes from a single two-way paid model and ignores $0.04/$0 anomalies', () => {
  const products: GroupedProduct[] = [
    // Anomalous one-sided $0.04 / $0 model on OpenRouter
    makeProduct({
      id: 701,
      slug: 'weird-zero-output',
      name: 'Weird Zero Output',
      channels: [
        { id: 7001, providerSlug: 'openrouter', providerName: 'OpenRouter', type: 'aggregator', input: 0.04, output: 0 },
      ],
    }),
    // Lower input ($0.20) but expensive output ($5.00) -> blended = 0.2*0.8 + 5*0.2 = 1.16
    makeProduct({
      id: 702,
      slug: 'high-output-model',
      name: 'High Output Model',
      channels: [
        { id: 7002, providerSlug: 'openrouter', providerName: 'OpenRouter', type: 'aggregator', input: 0.2, output: 5.0 },
      ],
    }),
    // True lowest blended two-way paid model: $0.50 / $1.00 -> blended = 0.5*0.8 + 1*0.2 = 0.60
    makeProduct({
      id: 703,
      slug: 'balanced-cheap-model',
      name: 'Balanced Cheap Model',
      channels: [
        { id: 7003, providerSlug: 'openrouter', providerName: 'OpenRouter', type: 'aggregator', input: 0.5, output: 1.0 },
      ],
    }),
  ];

  const catalog = buildProviderCatalog(products);
  const or = catalog.get('openrouter')!;
  assert.equal(or.cheapestPaidQuote?.modelSlug, 'balanced-cheap-model');
  // Must come from the exact same single model (never stitched $0.04 / $0 or $0.20 / $1.00)
  assert.equal(or.cheapestInputUsd, 0.5);
  assert.equal(or.cheapestOutputUsd, 1.0);
});

test('price-index share helpers generate truncated OG cards, Markdown citation snippets, and X intent links', () => {
  const snapshot: PriceIndexSnapshot = {
    modelCount: 312,
    channelCount: 1480,
    providerCount: 38,
    verifiedAt: '2026-12-01T08:00:00.000Z',
    cheapestPaidModels: [
      {
        modelName: 'Tiny Micro LLM',
        modelSlug: 'tiny-micro-llm',
        providerName: 'OpenRouter',
        providerSlug: 'openrouter',
        inputPrice: 0.005,
        outputPrice: 0.015,
        currency: 'USD',
        inputUsd: 0.005,
      },
      {
        modelName: 'DeepSeek V3',
        modelSlug: 'deepseek-v3',
        providerName: 'SiliconFlow',
        providerSlug: 'siliconflow',
        inputPrice: 2,
        outputPrice: 8,
        currency: 'CNY',
        inputUsd: 0.28,
      },
    ],
    recentChanges: [
      {
        modelName: 'Super Long Experimental Model Name That Should Be Safely Truncated In Satori',
        modelSlug: 'long-model',
        providerName: 'OpenRouter',
        providerSlug: 'openrouter',
        oldInputPrice: 10,
        newInputPrice: 5,
        oldOutputPrice: 30,
        newOutputPrice: 15,
        changePercent: -50,
        currency: 'USD',
        recordedAt: '2026-11-30T00:00:00.000Z',
      },
    ],
  };

  for (const locale of ['zh', 'en'] as const) {
    const og = buildPriceIndexOgPayload(snapshot, locale);
    assert.ok(og.title.length <= 50);
    assert.ok(og.subtitle.length <= 70);
    assert.equal(og.stats.length, 3);
    assert.equal(og.stats[0].value, '38');
    assert.match(og.subtitle, /-50%/);

    const fallbackOg = buildPriceIndexOgPayload(null, locale);
    assert.ok(fallbackOg.title.length <= 50);
    assert.ok(fallbackOg.subtitle.length <= 70);
    assert.equal(fallbackOg.stats.length, 3);

    const md = buildPriceIndexMarkdownSummary(snapshot, locale);
    assert.match(md, new RegExp(`https://aiplans\\.dev/${locale}/reports/api-price-index`));
    assert.match(md, /0\.0050/);
    assert.match(md, /DeepSeek V3/);
    assert.match(md, /-50\.0%/);

    const tweetUrl = new URL(buildPriceIndexShareIntentUrl(snapshot, locale));
    assert.equal(tweetUrl.origin + tweetUrl.pathname, 'https://x.com/intent/tweet');
    assert.equal(tweetUrl.searchParams.get('url'), `https://aiplans.dev/${locale}/reports/api-price-index`);
    assert.match(tweetUrl.searchParams.get('text') ?? '', /38/);
  }
});
