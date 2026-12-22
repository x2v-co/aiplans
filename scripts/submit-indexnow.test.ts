import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  buildDynamicComparisonPaths,
  collectIndexNowUrls,
  normalizeIndexNowUrl,
  RESEARCH_PATHS,
} from './submit-indexnow';
import { CALCULATOR_SCENARIO_SLUGS } from '../src/lib/calculator-scenarios';
import { PRICING_GUIDE_SLUGS } from '../src/lib/pricing-guides';
import { QUOTA_BENCH_SPOKE_SLUGS } from '../src/lib/quota-bench-spokes';
import { STATIC_PATHS } from '../src/lib/sitemap-static-paths';
import type { GroupedProduct } from '../src/lib/grouped-products';
import type { ListedPlan } from '../src/lib/plans';

test('RESEARCH_PATHS covers every pricing guide and calculator scenario in both en and zh, and every path is in STATIC_PATHS', () => {
  const pathSet = new Set<string>(RESEARCH_PATHS);
  const sitemapPathSet = new Set<string>(STATIC_PATHS.map((entry) => entry.path));

  for (const locale of ['en', 'zh'] as const) {
    for (const slug of PRICING_GUIDE_SLUGS) {
      assert.ok(pathSet.has(`/${locale}/guides/${slug}`), `Missing /${locale}/guides/${slug}`);
    }
    for (const slug of CALCULATOR_SCENARIO_SLUGS) {
      assert.ok(pathSet.has(`/${locale}/calculator/${slug}`), `Missing /${locale}/calculator/${slug}`);
    }
    assert.ok(pathSet.has(`/${locale}/quota-bench`), `Missing /${locale}/quota-bench`);
    for (const slug of QUOTA_BENCH_SPOKE_SLUGS) {
      assert.ok(pathSet.has(`/${locale}/quota-bench/${slug}`), `Missing /${locale}/quota-bench/${slug}`);
    }
    assert.ok(pathSet.has(`/${locale}/calculator`), `Missing /${locale}/calculator`);
  }

  for (const localizedPath of RESEARCH_PATHS) {
    const barePath = localizedPath.replace(/^\/(en|zh)(?=\/|$)/, '');
    assert.ok(sitemapPathSet.has(barePath), `IndexNow path ${localizedPath} (${barePath}) missing from STATIC_PATHS`);
  }
});

test('normalizeIndexNowUrl strips hashes, enforces https, and rejects foreign hosts', () => {
  assert.equal(
    normalizeIndexNowUrl('/zh/calculator/rag-document-qa#faq'),
    'https://aiplans.dev/zh/calculator/rag-document-qa',
  );
  assert.throws(() => normalizeIndexNowUrl('http://aiplans.dev/en/guides'), /must use https:\/\/ on aiplans\.dev/);
  assert.throws(() => normalizeIndexNowUrl('https://evil.example.com/en/guides'), /must use https:\/\/ on aiplans\.dev/);

  const scriptSource = readFileSync(new URL('./submit-indexnow.ts', import.meta.url), 'utf8');
  assert.match(scriptSource, /sql\.end\(\{ timeout: 5 \}\)/);
});

test('collectIndexNowUrls appends dynamic model and subscription comparison pairs alongside static paths', async () => {
  const products: GroupedProduct[] = [
    {
      id: 1,
      name: 'Claude Opus 5',
      slug: 'claude-opus-5',
      provider_ids: [1],
      context_window: 200_000,
      benchmark_arena_elo: 93,
      benchmarks: [],
      released_at: '2026-10-01',
      created_at: '2026-10-01',
      providers: { id: 1, name: 'Anthropic', slug: 'anthropic', logo: '', region: 'global' },
      modelCategory: 'text',
      baseName: 'claude-opus-5',
      versions: [
        {
          id: 11,
          model_id: 1,
          provider_id: 1,
          input_price_per_1m: 15,
          output_price_per_1m: 75,
          cached_input_price_per_1m: null,
          currency: 'USD',
          price_unit: 'per_1m_tokens',
          is_available: true,
          providers: { id: 1, name: 'Anthropic', slug: 'anthropic', type: 'official', region: 'global', access_from_china: null },
        },
      ],
      hasChinaVersion: false,
      hasGlobalVersion: true,
      versionCounts: 1,
    },
    {
      id: 2,
      name: 'GPT-6 Astra',
      slug: 'gpt-6-astra',
      provider_ids: [2],
      context_window: 256_000,
      benchmark_arena_elo: 92,
      benchmarks: [],
      released_at: '2026-10-15',
      created_at: '2026-10-15',
      providers: { id: 2, name: 'OpenAI', slug: 'openai', logo: '', region: 'global' },
      modelCategory: 'text',
      baseName: 'gpt-6-astra',
      versions: [
        {
          id: 21,
          model_id: 2,
          provider_id: 2,
          input_price_per_1m: 10,
          output_price_per_1m: 50,
          cached_input_price_per_1m: null,
          currency: 'USD',
          price_unit: 'per_1m_tokens',
          is_available: true,
          providers: { id: 2, name: 'OpenAI', slug: 'openai', type: 'official', region: 'global', access_from_china: null },
        },
      ],
      hasChinaVersion: false,
      hasGlobalVersion: true,
      versionCounts: 1,
    },
  ];

  const plans: ListedPlan[] = [
    {
      id: 1,
      slug: 'chatgpt-plus',
      name: 'ChatGPT Plus',
      tier: 'individual',
      pricing_model: 'subscription',
      plan_kind: 'chat',
      provider_id: 1,
      price: 20,
      annual_price: null,
      currency: 'USD',
      price_unit: 'per_month',
      is_official: true,
      is_contact_sales: false,
      pack_validity_days: null,
      quotas: [],
      provider: { id: 1, name: 'OpenAI', slug: 'openai', logo: null, logo_url: null, region: 'global' },
    } as ListedPlan,
    {
      id: 2,
      slug: 'claude-pro',
      name: 'Claude Pro',
      tier: 'individual',
      pricing_model: 'subscription',
      plan_kind: 'chat',
      provider_id: 2,
      price: 20,
      annual_price: null,
      currency: 'USD',
      price_unit: 'per_month',
      is_official: true,
      is_contact_sales: false,
      pack_validity_days: null,
      quotas: [],
      provider: { id: 2, name: 'Anthropic', slug: 'anthropic', logo: null, logo_url: null, region: 'global' },
    } as ListedPlan,
  ];

  const dynamicPaths = await buildDynamicComparisonPaths(products, plans);
  assert.ok(dynamicPaths.includes('/en/compare/models/claude-opus-5-vs-gpt-6-astra'));
  assert.ok(dynamicPaths.includes('/zh/compare/models/claude-opus-5-vs-gpt-6-astra'));
  assert.ok(dynamicPaths.includes('/en/compare/providers/anthropic-vs-openai'));
  assert.ok(dynamicPaths.includes('/zh/compare/providers/anthropic-vs-openai'));
  assert.ok(dynamicPaths.includes('/en/compare/subscriptions/chatgpt-plus-vs-claude-pro'));
  assert.ok(dynamicPaths.includes('/zh/compare/subscriptions/chatgpt-plus-vs-claude-pro'));

  const urls = await collectIndexNowUrls({ products, plans });
  assert.ok(urls.includes('https://aiplans.dev/zh/guides/llm-document-parsing-token-cost'));
  assert.ok(urls.includes('https://aiplans.dev/zh/calculator/rag-document-qa'));
  assert.ok(urls.includes('https://aiplans.dev/zh/compare/models/claude-opus-5-vs-gpt-6-astra'));
  assert.ok(urls.includes('https://aiplans.dev/zh/compare/providers/anthropic-vs-openai'));
  assert.ok(urls.includes('https://aiplans.dev/zh/compare/subscriptions/chatgpt-plus-vs-claude-pro'));
});
