import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as navigation from 'next/navigation';
import * as comparePlanPairs from './compare-plan-pairs';
import {
  buildPlanPairComparison,
  canonicalSubscriptionPairSlug,
  generateWhitelistPlanPairs,
  getRelatedPlanPairs,
  matchQuotaBenchForPlan,
  parseSubscriptionPairSlug,
} from './compare-plan-pairs';
import * as currency from './currency';
import type { ListedPlan } from './plans';
import * as policy from './seo-index-policy';
import * as routeParams from './route-params';
import * as seo from './seo';
import { loadQueryModule } from './test-helpers/query-module';

function makePlan(overrides: {
  id: number;
  slug: string;
  name: string;
  price: number | null;
  currency?: string;
  annual_price?: number | null;
  plan_kind?: string;
  providerName: string;
  providerSlug: string;
  providerRegion?: 'china' | 'global';
  supportedRegions?: string[] | null;
  regionsSourceUrl?: string | null;
  monthly_api_credit_usd?: number | null;
  quotas?: ListedPlan['quotas'];
  models?: ListedPlan['models'];
  notes?: string | null;
  is_contact_sales?: boolean;
  pricing_model?: string;
  updated_at?: string;
}): ListedPlan {
  const providerRegion = overrides.providerRegion ?? 'global';
  return {
    id: overrides.id,
    slug: overrides.slug,
    name: overrides.name,
    tier: 'individual',
    pricing_model: overrides.pricing_model ?? 'subscription',
    plan_kind: overrides.plan_kind ?? 'chat',
    provider_id: overrides.id,
    price: overrides.price,
    annual_price: overrides.annual_price ?? null,
    currency: overrides.currency ?? (providerRegion === 'china' ? 'CNY' : 'USD'),
    price_unit: 'per_month',
    is_official: true,
    is_contact_sales: overrides.is_contact_sales ?? false,
    pack_validity_days: null,
    quotas: overrides.quotas ?? [],
    notes: overrides.notes ?? null,
    monthly_api_credit_usd: overrides.monthly_api_credit_usd ?? null,
    third_party_coverage: 'unknown' as const,
    third_party_coverage_note: null,
    updated_at: overrides.updated_at ?? '2026-11-28T00:00:00.000Z',
    provider: {
      id: overrides.id,
      name: overrides.providerName,
      slug: overrides.providerSlug,
      logo: null,
      logo_url: null,
      region: providerRegion,
      supported_regions: overrides.supportedRegions ?? null,
      regions_source_url: overrides.regionsSourceUrl ?? null,
      website: `https://${overrides.providerSlug}.example.com`,
    },
    models: overrides.models ?? [
      { id: overrides.id * 100, name: `${overrides.providerName} Flagship`, slug: `${overrides.providerSlug}-flagship`, provider_ids: [overrides.id], type: 'llm', context_window: 200_000 },
    ],
  } as ListedPlan;
}

function buildRealisticPlanCatalog(): ListedPlan[] {
  return [
    makePlan({ id: 1, slug: 'chatgpt-plus', name: 'ChatGPT Plus', price: 20, providerName: 'OpenAI', providerSlug: 'openai', supportedRegions: ['US', 'GB'], regionsSourceUrl: 'https://help.openai.com/en/articles/7947663-chatgpt-supported-countries' }),
    makePlan({ id: 2, slug: 'claude-pro', name: 'Claude Pro', price: 20, annual_price: 204, providerName: 'Anthropic', providerSlug: 'anthropic', supportedRegions: ['US', 'GB'], regionsSourceUrl: 'https://www.anthropic.com/supported-countries' }),
    makePlan({ id: 3, slug: 'gemini-advanced', name: 'Google AI Pro', price: 19.99, providerName: 'Google', providerSlug: 'google' }),
    makePlan({ id: 4, slug: 'chatgpt-pro-200', name: 'ChatGPT Pro 200', price: 200, providerName: 'OpenAI', providerSlug: 'openai' }),
    makePlan({ id: 5, slug: 'claude-max-5x', name: 'Claude Max 5x', price: 100, monthly_api_credit_usd: 100, providerName: 'Anthropic', providerSlug: 'anthropic' }),
    makePlan({ id: 6, slug: 'claude-max-20x', name: 'Claude Max 20x', price: 200, monthly_api_credit_usd: 200, providerName: 'Anthropic', providerSlug: 'anthropic' }),
    makePlan({ id: 7, slug: 'x-subscription-premium', name: 'X Subscription Premium', price: 30, annual_price: 300, plan_kind: 'coding', providerName: 'xAI', providerSlug: 'xai' }),
    makePlan({ id: 8, slug: 'x-subscription-super', name: 'X Subscription Super', price: 100, annual_price: 1000, plan_kind: 'coding', providerName: 'xAI', providerSlug: 'xai' }),
    makePlan({ id: 9, slug: 'x-subscription-ultra', name: 'X Subscription Ultra', price: 200, annual_price: 2000, plan_kind: 'coding', providerName: 'xAI', providerSlug: 'xai' }),
    makePlan({ id: 10, slug: 'copilot-pro', name: 'Copilot Pro', price: 10, plan_kind: 'coding', providerName: 'GitHub', providerSlug: 'github' }),
    makePlan({ id: 11, slug: 'copilot-pro-plus', name: 'Copilot Pro+', price: 39, plan_kind: 'coding', providerName: 'GitHub', providerSlug: 'github' }),
    makePlan({ id: 12, slug: 'glm-coding-pro', name: 'GLM Coding Pro', price: 299, currency: 'CNY', plan_kind: 'coding', providerName: 'Zhipu AI', providerSlug: 'zhipu-china', providerRegion: 'china', supportedRegions: ['CN'], regionsSourceUrl: 'https://bigmodel.cn/supported-regions' }),
    makePlan({ id: 13, slug: 'aliyun-bailian-coding-pro', name: 'Aliyun Bailian Coding Pro', price: 200, currency: 'CNY', plan_kind: 'coding', providerName: 'Aliyun', providerSlug: 'aliyun', providerRegion: 'china', supportedRegions: ['CN'], regionsSourceUrl: 'https://help.aliyun.com/supported-regions' }),
    makePlan({ id: 14, slug: 'volcengine-coding-pro', name: 'Volcengine Coding Plan Pro', price: 200, currency: 'CNY', plan_kind: 'coding', providerName: 'Volcengine', providerSlug: 'volcengine', providerRegion: 'china', supportedRegions: ['CN'], regionsSourceUrl: 'https://volcengine.com/supported-regions' }),
    makePlan({ id: 15, slug: 'kimi-pro', name: 'Kimi Pro', price: 99, currency: 'CNY', providerName: 'Moonshot AI', providerSlug: 'moonshot-china', providerRegion: 'china' }),
    makePlan({ id: 16, slug: 'le-chat-pro', name: 'Le Chat Pro', price: 14.99, providerName: 'Mistral', providerSlug: 'mistral' }),
    makePlan({ id: 17, slug: 'google-ai-ultra', name: 'Google AI Ultra', price: 249.99, providerName: 'Google', providerSlug: 'google' }),
    // Excluded rows: free, contact sales, legacy closed, api_tier
    makePlan({ id: 90, slug: 'claude-free', name: 'Claude Free', price: 0, providerName: 'Anthropic', providerSlug: 'anthropic' }),
    makePlan({ id: 91, slug: 'chatgpt-enterprise', name: 'ChatGPT Enterprise', price: null, is_contact_sales: true, providerName: 'OpenAI', providerSlug: 'openai' }),
    makePlan({ id: 92, slug: 'cursor-pro-legacy', name: 'Cursor Pro (Legacy)', price: 20, notes: 'Closed to new users as of 2026-10.', providerName: 'Cursor', providerSlug: 'cursor' }),
    makePlan({ id: 93, slug: 'openai-api-tier-1', name: 'OpenAI Tier 1', price: 5, plan_kind: 'api_tier', providerName: 'OpenAI', providerSlug: 'openai' }),
  ];
}

test('canonicalSubscriptionPairSlug and parseSubscriptionPairSlug enforce deterministic alphabetical order', () => {
  assert.equal(canonicalSubscriptionPairSlug('claude-pro', 'chatgpt-plus'), 'chatgpt-plus-vs-claude-pro');
  assert.equal(canonicalSubscriptionPairSlug('chatgpt-plus', 'claude-pro'), 'chatgpt-plus-vs-claude-pro');

  const canonical = parseSubscriptionPairSlug('chatgpt-plus-vs-claude-pro');
  assert.deepEqual(canonical, {
    left: 'chatgpt-plus',
    right: 'claude-pro',
    ordered: ['chatgpt-plus', 'claude-pro'],
    canonicalPair: 'chatgpt-plus-vs-claude-pro',
    isCanonicalOrder: true,
  });

  const reversed = parseSubscriptionPairSlug('claude-pro-vs-chatgpt-plus');
  assert.deepEqual(reversed, {
    left: 'claude-pro',
    right: 'chatgpt-plus',
    ordered: ['chatgpt-plus', 'claude-pro'],
    canonicalPair: 'chatgpt-plus-vs-claude-pro',
    isCanonicalOrder: false,
  });

  const padded = parseSubscriptionPairSlug(' chatgpt-plus-vs-claude-pro ');
  assert.ok(padded);
  assert.equal(padded.canonicalPair, 'chatgpt-plus-vs-claude-pro');
  assert.equal(padded.isCanonicalOrder, false);

  assert.equal(parseSubscriptionPairSlug('claude-pro-vs-claude-pro'), null);
  assert.equal(parseSubscriptionPairSlug('only-one-plan'), null);
  assert.equal(parseSubscriptionPairSlug('-vs-claude-pro'), null);
});

test('generateWhitelistPlanPairs produces 15-20 canonical active pairs and returns empty when catalog is empty', () => {
  assert.deepEqual(generateWhitelistPlanPairs([]), []);
  assert.deepEqual(generateWhitelistPlanPairs([buildRealisticPlanCatalog()[0]]), []);

  const catalog = buildRealisticPlanCatalog();
  const pairs = generateWhitelistPlanPairs(catalog);
  assert.ok(pairs.length >= 15 && pairs.length <= 20, `Expected 15-20 pairs, got ${pairs.length}`);

  const slugs = new Set(pairs.map((p) => p.pairSlug));
  assert.equal(slugs.size, pairs.length);
  assert.ok(slugs.has('chatgpt-plus-vs-claude-pro'));
  assert.ok(slugs.has('chatgpt-pro-200-vs-claude-max-20x'));
  assert.ok(slugs.has('chatgpt-pro-200-vs-x-subscription-ultra'));

  for (const pair of pairs) {
    assert.ok(pair.slugA < pair.slugB, `Expected alphabetical order: ${pair.pairSlug}`);
    assert.ok(!pair.pairSlug.includes('claude-free'));
    assert.ok(!pair.pairSlug.includes('chatgpt-enterprise'));
    assert.ok(!pair.pairSlug.includes('cursor-pro-legacy'));
    assert.ok(!pair.pairSlug.includes('openai-api-tier-1'));
  }

  // getRelatedPlanPairs returns only whitelisted pairs
  const related = getRelatedPlanPairs('claude-pro', catalog, {
    excludePairSlug: 'chatgpt-plus-vs-claude-pro',
    whitelistPairs: pairs,
    limit: 5,
  });
  assert.ok(related.length > 0 && related.length <= 5);
  for (const item of related) {
    assert.ok(slugs.has(item.pairSlug));
    assert.notEqual(item.pairSlug, 'chatgpt-plus-vs-claude-pro');
  }
});

test('matchQuotaBenchForPlan matches verified measured tiers only and never extrapolates to sibling tiers', () => {
  const catalog = buildRealisticPlanCatalog();
  const bySlug = new Map(catalog.map((p) => [p.slug, p]));

  const claudePro = matchQuotaBenchForPlan(bySlug.get('claude-pro')!);
  assert.ok(claudePro);
  assert.ok(claudePro.monthlyMultipleLow >= 35 && claudePro.monthlyMultipleHigh <= 80);

  const codexPro = matchQuotaBenchForPlan(bySlug.get('chatgpt-pro-200')!);
  assert.ok(codexPro);
  assert.ok(codexPro.monthlyMultipleMid >= 20 && codexPro.monthlyMultipleMid <= 35);

  const xUltra = matchQuotaBenchForPlan(bySlug.get('x-subscription-ultra')!);
  assert.ok(xUltra);
  assert.ok(xUltra.monthlyMultipleMid >= 25 && xUltra.monthlyMultipleMid <= 40);

  const volcPro = matchQuotaBenchForPlan(bySlug.get('volcengine-coding-pro')!);
  assert.ok(volcPro);
  assert.ok(volcPro.monthlyMultipleMid >= 18 && volcPro.monthlyMultipleMid <= 28);

  // Unverified sibling tiers MUST NOT inherit another tier's quota-bench multiple
  assert.equal(matchQuotaBenchForPlan(bySlug.get('claude-max-5x')!), null);
  assert.equal(matchQuotaBenchForPlan(bySlug.get('claude-max-20x')!), null);
  assert.equal(matchQuotaBenchForPlan(bySlug.get('x-subscription-premium')!), null);
  assert.equal(matchQuotaBenchForPlan(bySlug.get('chatgpt-plus')!), null);

  // Production Volcengine Ark slugs (`seed-pro` / provider `seed`) match quota-bench; `seed-lite` stays unmeasured
  const seedPro = makePlan({
    id: 201,
    slug: 'seed-pro',
    name: 'Volcengine Coding Plan Pro',
    price: 200,
    currency: 'CNY',
    plan_kind: 'coding',
    providerName: 'Volcengine Seed',
    providerSlug: 'seed',
    providerRegion: 'china',
  });
  const seedLite = makePlan({
    id: 202,
    slug: 'seed-lite',
    name: 'Volcengine Coding Plan Lite',
    price: 40,
    currency: 'CNY',
    plan_kind: 'coding',
    providerName: 'Volcengine Seed',
    providerSlug: 'seed',
    providerRegion: 'china',
  });
  const seedProBench = matchQuotaBenchForPlan(seedPro);
  assert.ok(seedProBench, 'seed-pro must match Volcengine Pro quota-bench');
  assert.ok(seedProBench.monthlyMultipleMid >= 18 && seedProBench.monthlyMultipleMid <= 28);
  assert.equal(matchQuotaBenchForPlan(seedLite), null, 'seed-lite must not inherit Pro quota-bench');
});

test('production slugs seed-pro and google-ai-ultra-20x resolve into curated whitelist and getRelatedPlanPairs merges both sides', () => {
  const prodCatalog: ListedPlan[] = [
    ...buildRealisticPlanCatalog().filter((p) => p.slug !== 'volcengine-coding-pro' && p.slug !== 'google-ai-ultra'),
    makePlan({
      id: 301,
      slug: 'seed-pro',
      name: 'Volcengine Coding Plan Pro',
      price: 200,
      currency: 'CNY',
      plan_kind: 'coding',
      providerName: 'Volcengine Seed',
      providerSlug: 'seed',
      providerRegion: 'china',
    }),
    makePlan({
      id: 302,
      slug: 'google-ai-ultra-20x',
      name: 'Google AI Ultra',
      price: 249.99,
      providerName: 'Google',
      providerSlug: 'google',
    }),
  ];

  const pairs = generateWhitelistPlanPairs(prodCatalog);
  const slugs = new Set(pairs.map((p) => p.pairSlug));
  assert.ok(slugs.has('claude-pro-vs-seed-pro'), 'seed-pro should pair with claude-pro');
  assert.ok(slugs.has('glm-coding-pro-vs-seed-pro'), 'seed-pro should pair with glm-coding-pro');
  assert.ok(slugs.has('chatgpt-pro-200-vs-google-ai-ultra-20x'), 'google-ai-ultra-20x should pair with chatgpt-pro-200');

  // Merging both sides captures pairs involving either planA or planB
  const merged = getRelatedPlanPairs(['google-ai-ultra-20x', 'seed-pro'], prodCatalog, {
    excludePairSlug: 'chatgpt-pro-200-vs-google-ai-ultra-20x',
    whitelistPairs: pairs,
    limit: 6,
  });
  assert.ok(merged.some((p) => p.slugA === 'seed-pro' || p.slugB === 'seed-pro'));
  assert.ok(merged.every((p) => p.pairSlug !== 'chatgpt-pro-200-vs-google-ai-ultra-20x'));
});

test('buildPlanPairComparison computes USD-normalized diffs, quota-bench comparison, China access, and 4 bilingual FAQs', () => {
  const catalog = buildRealisticPlanCatalog();
  const bySlug = new Map(catalog.map((p) => [p.slug, p]));
  const claudePro = bySlug.get('claude-pro')!;
  const volcPro = bySlug.get('volcengine-coding-pro')!;

  const zh = buildPlanPairComparison(claudePro, volcPro, 'zh', { allPlans: catalog });
  assert.equal(zh.canonicalPair, 'claude-pro-vs-volcengine-coding-pro');
  assert.equal(zh.monthlyDiff.cheaper, 'a'); // $20 < ¥200 (~$29)
  assert.equal(zh.quotaBenchComparison.hasBoth, true);
  assert.equal(zh.quotaBenchComparison.higherMultiple, 'a'); // Claude Pro ~56x > Volcengine ~22x
  assert.equal(zh.sideA.chinaAccess.hasDirectAccess, false);
  assert.equal(zh.sideB.chinaAccess.hasDirectAccess, true);
  assert.equal(zh.sideB.chinaAccess.supportsCnyBilling, true);
  assert.equal(zh.faqs.length, 4);
  assert.match(zh.faqs[1].answer, /quota-bench/);
  assert.match(zh.faqs[3].question, /中国大陆/);

  const en = buildPlanPairComparison(claudePro, volcPro, 'en', { allPlans: catalog });
  assert.equal(en.faqs.length, 4);
  assert.match(en.verdict.quotaBenchLabel, /×/);
});

test('buildSitemap includes whitelisted subscription A vs B pages with priority 0.74', async () => {
  const catalog = buildRealisticPlanCatalog();
  const mod = loadQueryModule(new URL('./build-sitemap.ts', import.meta.url), {
    './plan-lifecycle-query': { currentPlanCondition: () => true },
    '@/lib/ai-vertical-catalog': { AI_VERTICAL_CATALOG: [] },
    '@/lib/model-shutdown': { modelLifecycleStatus: () => 'active' },
    '@/lib/vertical-model-aliases': { isIndexableVerticalDbSlug: () => false },
    '@/lib/db': { sql: async () => [] },
    '@/lib/seo-index-policy': policy,
    '@/lib/seo-index-data': { getSeoIndexCatalog: async () => [] },
    '@/lib/sitemap-static-paths': { STATIC_PATHS: [] },
    '@/lib/quota/data': { getVerifiedQuotaEstimates: async () => [] },
    '@/lib/quota/estimates': { quotaChanges: () => [] },
    '@/lib/grouped-products': { getGroupedProducts: async () => [] },
    '@/lib/compare-provider-pairs': { generateWhitelistProviderPairs: () => [] },
    '@/lib/plans': { getPlans: async () => catalog },
    '@/lib/compare-plan-pairs': comparePlanPairs,
  });

  const entries = await (mod.buildSitemap as () => Promise<Array<{ url: string; priority?: number }>>)();
  for (const locale of ['en', 'zh']) {
    const entry = entries.find((item) => item.url === `${seo.SITE_URL}/${locale}/compare/subscriptions/chatgpt-plus-vs-claude-pro`);
    assert.ok(entry, `Missing ${locale} subscription compare sitemap entry`);
    assert.equal(entry.priority, 0.74);
  }
});

test('compare/subscriptions/[pair] redirects reversed order (308), 404s invalid pairs, and enforces whitelist indexability parity', async () => {
  const routeUrl = new URL('../app/[locale]/compare/subscriptions/[pair]/page.tsx', import.meta.url);
  const rawSource = readFileSync(routeUrl, 'utf8');
  assert.match(rawSource, /export const revalidate = 300;/);
  assert.match(rawSource, /const resolveSubscriptionPairRequest = cache\(/);
  assert.match(rawSource, /getServerAffiliateConfig\(\)/);

  const source = ts.createSourceFile(routeUrl.pathname, rawSource, ts.ScriptTarget.Latest);
  const mocks: Record<string, unknown> = {};
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      mocks[statement.moduleSpecifier.text] = {};
    }
  }

  // Add an extra non-whitelisted active plan so we can verify noindex parity on valid non-whitelist pairs
  const catalog = [
    ...buildRealisticPlanCatalog(),
    makePlan({ id: 77, slug: 'obscure-chat-plan', name: 'Obscure Chat Plan', price: 15, providerName: 'Obscure', providerSlug: 'obscure' }),
  ];

  const mod = loadQueryModule(routeUrl, {
    ...mocks,
    react: { cache: <T extends (...args: never[]) => unknown>(fn: T) => fn },
    'next/navigation': navigation,
    '@/lib/route-params': routeParams,
    '@/lib/seo': seo,
    '@/lib/currency': currency,
    '@/lib/compare-plan-pairs': comparePlanPairs,
    '@/lib/plans': { getPlans: async () => catalog },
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
    generateMetadata({ params: Promise.resolve({ locale: 'en', pair: 'claude-pro-vs-chatgpt-plus' }) }),
    { digest: 'NEXT_REDIRECT;replace;/en/compare/subscriptions/chatgpt-plus-vs-claude-pro;308;' },
  );

  // Unknown plan => 404
  await assert.rejects(
    generateMetadata({ params: Promise.resolve({ locale: 'zh', pair: 'claude-pro-vs-nonexistent-plan' }) }),
    { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' },
  );

  // Whitelisted canonical pair => index: true, self-canonical
  const whitelistedMeta = await generateMetadata({
    params: Promise.resolve({ locale: 'zh', pair: 'chatgpt-plus-vs-claude-pro' }),
  });
  assert.equal(whitelistedMeta.alternates?.canonical, `${seo.SITE_URL}/zh/compare/subscriptions/chatgpt-plus-vs-claude-pro`);
  assert.equal(typeof whitelistedMeta.robots === 'object' && whitelistedMeta.robots?.index, true);
  assert.equal(typeof whitelistedMeta.robots === 'object' && whitelistedMeta.robots?.follow, true);

  // Valid non-whitelisted canonical pair => noindex, follow (strict sitemap parity)
  const nonWhitelistMeta = await generateMetadata({
    params: Promise.resolve({ locale: 'en', pair: 'le-chat-pro-vs-obscure-chat-plan' }),
  });
  assert.equal(typeof nonWhitelistMeta.robots === 'object' && nonWhitelistMeta.robots?.index, false);
  assert.equal(typeof nonWhitelistMeta.robots === 'object' && nonWhitelistMeta.robots?.follow, true);
});
