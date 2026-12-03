import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as navigation from 'next/navigation';
import * as calculatorScenarios from './calculator-scenarios';
import {
  CALCULATOR_SCENARIOS,
  CALCULATOR_SCENARIO_SLUGS,
  getCalculatorScenario,
  isCalculatorScenarioSlug,
  scenarioToCalculatorInitialState,
  selectScenarioDefaultModels,
} from './calculator-scenarios';
import type { ChannelPrice, GroupedProduct } from './grouped-products';
import * as routeParams from './route-params';
import * as seo from './seo';
import { STATIC_PATHS } from './sitemap-static-paths';
import { loadQueryModule } from './test-helpers/query-module';

function makeProduct(overrides: {
  id: number;
  slug: string;
  name: string;
  providerName: string;
  providerSlug: string;
  region?: 'china' | 'global';
  elo?: number;
  input?: number;
  output?: number;
}): GroupedProduct {
  const region = overrides.region ?? 'global';
  const channel: ChannelPrice = {
    id: overrides.id * 10,
    model_id: overrides.id,
    provider_id: overrides.id,
    input_price_per_1m: overrides.input ?? 2,
    output_price_per_1m: overrides.output ?? 8,
    cached_input_price_per_1m: 0.5,
    currency: region === 'china' ? 'CNY' : 'USD',
    price_unit: 'per_1m_tokens',
    is_available: true,
    providers: {
      id: overrides.id,
      name: overrides.providerName,
      slug: overrides.providerSlug,
      type: 'official',
      region,
      access_from_china: region === 'china' ? true : null,
    },
  };
  return {
    id: overrides.id,
    name: overrides.name,
    slug: overrides.slug,
    provider_ids: [overrides.id],
    context_window: 128_000,
    benchmark_arena_elo: overrides.elo ?? 85,
    benchmarks: [],
    released_at: '2026-10-01',
    created_at: '2026-10-01',
    providers: {
      id: overrides.id,
      name: overrides.providerName,
      slug: overrides.providerSlug,
      logo: '',
      region,
    },
    modelCategory: 'text',
    baseName: overrides.slug,
    versions: [channel],
    hasChinaVersion: region === 'china',
    hasGlobalVersion: region === 'global',
    versionCounts: 1,
  };
}

test('defines all 8 high-intent calculator scenarios with complete bilingual copy and valid presets', () => {
  assert.deepEqual(CALCULATOR_SCENARIO_SLUGS, [
    'rag-document-qa',
    'pdf-summarization',
    'coding-agent',
    'customer-support-bot',
    'batch-translation',
    'china-api-cost',
    'mcp-agent-workflow',
    'ocr-pdf-extraction',
  ]);

  for (const slug of CALCULATOR_SCENARIO_SLUGS) {
    assert.equal(isCalculatorScenarioSlug(slug), true);
    const scenario = CALCULATOR_SCENARIOS[slug];
    assert.equal(scenario.slug, slug);
    assert.ok(scenario.defaults.requestsPerDay > 0);
    assert.ok(scenario.defaults.avgInputTokens > 0);
    assert.ok(scenario.defaults.avgOutputTokens > 0);
    assert.ok(scenario.defaults.cacheHitRate >= 0 && scenario.defaults.cacheHitRate <= 100);
    assert.ok(scenario.defaults.batchRate >= 0 && scenario.defaults.batchRate <= 100);
    assert.ok(scenario.faqs.length >= 3 && scenario.faqs.length <= 4, `${slug} FAQ count`);

    for (const locale of ['en', 'zh'] as const) {
      assert.ok(scenario.shortLabel[locale].trim().length > 0);
      assert.ok(scenario.title[locale].trim().length > 10);
      assert.ok(scenario.metaDescription[locale].trim().length > 30);
      assert.ok(scenario.h1[locale].trim().length > 5);
      assert.ok(scenario.intro[locale].trim().length > 30);
      assert.ok(scenario.assumptionsNote[locale].trim().length > 20);
      for (const faq of scenario.faqs) {
        assert.ok(faq.question[locale].trim().length > 8);
        assert.ok(faq.answer[locale].trim().length > 20);
      }
    }
  }

  // Toolkit.fun strong bindings & China-only preset flags
  assert.equal(CALCULATOR_SCENARIOS['rag-document-qa'].strongToolkitFun, true);
  assert.equal(CALCULATOR_SCENARIOS['pdf-summarization'].strongToolkitFun, true);
  assert.equal(CALCULATOR_SCENARIOS['mcp-agent-workflow'].strongToolkitFun, true);
  assert.equal(CALCULATOR_SCENARIOS['ocr-pdf-extraction'].strongToolkitFun, true);
  assert.equal(CALCULATOR_SCENARIOS['china-api-cost'].defaults.chinaOnly, true);

  for (const bad of ['unknown-scenario', '', 'toString', 'constructor', '__proto__']) {
    assert.equal(isCalculatorScenarioSlug(bad), false);
    assert.equal(getCalculatorScenario(bad), null);
  }
});

test('scenarioToCalculatorInitialState locks china region and selects China-priced models for china-api-cost', () => {
  const products: GroupedProduct[] = [
    makeProduct({ id: 1, slug: 'gpt-5', name: 'GPT-5', providerName: 'OpenAI', providerSlug: 'openai', region: 'global', elo: 95 }),
    makeProduct({ id: 2, slug: 'claude-sonnet-5', name: 'Claude Sonnet 5', providerName: 'Anthropic', providerSlug: 'anthropic', region: 'global', elo: 94 }),
    makeProduct({ id: 3, slug: 'deepseek-v4', name: 'DeepSeek V4', providerName: 'DeepSeek', providerSlug: 'deepseek', region: 'china', elo: 91 }),
    makeProduct({ id: 4, slug: 'qwen-3-max', name: 'Qwen 3 Max', providerName: 'Aliyun', providerSlug: 'aliyun', region: 'china', elo: 89 }),
    makeProduct({ id: 5, slug: 'glm-5', name: 'GLM-5', providerName: 'Zhipu', providerSlug: 'zhipu-china', region: 'china', elo: 88 }),
    makeProduct({ id: 6, slug: 'kimi-k3', name: 'Kimi K3', providerName: 'Moonshot', providerSlug: 'moonshot-china', region: 'china', elo: 87 }),
  ];

  const chinaState = scenarioToCalculatorInitialState(CALCULATOR_SCENARIOS['china-api-cost'], products);
  assert.equal(chinaState.region, 'china');
  assert.equal(chinaState.requests, 2000);
  assert.equal(chinaState.modelSlugs.length, 4);
  assert.ok(!chinaState.modelSlugs.includes('gpt-5'));
  assert.ok(!chinaState.modelSlugs.includes('claude-sonnet-5'));
  assert.ok(chinaState.modelSlugs.includes('deepseek-v4'));

  const ragModels = selectScenarioDefaultModels(CALCULATOR_SCENARIOS['rag-document-qa'], products, 4);
  assert.equal(ragModels.length, 4);
  assert.ok(ragModels.includes('gpt-5'));
  assert.ok(ragModels.includes('claude-sonnet-5'));
});

test('selectScenarioDefaultModels excludes router aliases, batch/non-primary variants, and non-text models', () => {
  const dirtyCatalog: GroupedProduct[] = [
    makeProduct({ id: 1, slug: '~gpt-5-alias', name: 'GPT-5 Alias', providerName: 'OpenRouter', providerSlug: 'openrouter', elo: 99 }),
    makeProduct({ id: 2, slug: 'gpt-5-(batch)', name: 'GPT-5 Batch', providerName: 'OpenAI', providerSlug: 'openai', elo: 98 }),
    {
      ...makeProduct({ id: 3, slug: 'veo-3-video', name: 'Veo 3', providerName: 'Google', providerSlug: 'google', elo: 97 }),
      modelCategory: 'video',
    },
    makeProduct({ id: 4, slug: 'gpt-5', name: 'GPT-5', providerName: 'OpenAI', providerSlug: 'openai', elo: 95 }),
    makeProduct({ id: 5, slug: 'claude-sonnet-5', name: 'Claude Sonnet 5', providerName: 'Anthropic', providerSlug: 'anthropic', elo: 94 }),
  ];

  const picked = selectScenarioDefaultModels(CALCULATOR_SCENARIOS['rag-document-qa'], dirtyCatalog, 4);
  assert.deepEqual(picked, ['gpt-5', 'claude-sonnet-5']);
});

test('all 6 calculator scenarios are registered in STATIC_PATHS for sitemap discovery', () => {
  const staticPathSet = new Set(STATIC_PATHS.map((entry) => entry.path));
  assert.ok(staticPathSet.has('/calculator'));
  for (const slug of CALCULATOR_SCENARIO_SLUGS) {
    assert.ok(staticPathSet.has(`/calculator/${slug}`), `Missing /calculator/${slug} in STATIC_PATHS`);
  }
});

test('calculator/[scenario]/page.tsx returns 404 on invalid slugs, emits self-canonical metadata, uses ISR 300 and server affiliate config', async () => {
  const routeUrl = new URL('../app/[locale]/calculator/[scenario]/page.tsx', import.meta.url);
  const rawSource = readFileSync(routeUrl, 'utf8');
  assert.match(rawSource, /export const revalidate = 300;/);
  assert.match(rawSource, /export function generateStaticParams\(\)/);
  assert.match(rawSource, /getServerAffiliateConfig\(\)/);
  assert.doesNotMatch(rawSource, /force-dynamic/);

  const source = ts.createSourceFile(routeUrl.pathname, rawSource, ts.ScriptTarget.Latest);
  const mocks: Record<string, unknown> = {};
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      mocks[statement.moduleSpecifier.text] = {};
    }
  }

  const mod = loadQueryModule(routeUrl, {
    ...mocks,
    'next/navigation': navigation,
    '@/lib/calculator-scenarios': calculatorScenarios,
    '@/lib/route-params': routeParams,
    '@/lib/seo': seo,
    '@/lib/affiliate-links': { getServerAffiliateConfig: () => ({}) },
    '@/lib/grouped-products': { getGroupedProducts: async () => [] },
  });

  type MetaFn = (args: { params: Promise<{ locale: string; scenario: string }> }) => Promise<ReturnType<typeof seo.buildMetadata>>;
  type PageFn = (args: { params: Promise<{ locale: string; scenario: string }> }) => Promise<unknown>;

  await assert.rejects(
    (mod.generateMetadata as MetaFn)({ params: Promise.resolve({ locale: 'zh', scenario: 'invalid-scenario' }) }),
    { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' },
  );
  await assert.rejects(
    (mod.default as PageFn)({ params: Promise.resolve({ locale: 'en', scenario: 'does-not-exist' }) }),
    { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' },
  );

  const meta = await (mod.generateMetadata as MetaFn)({
    params: Promise.resolve({ locale: 'zh', scenario: 'rag-document-qa' }),
  });
  assert.equal(meta.alternates?.canonical, `${seo.SITE_URL}/zh/calculator/rag-document-qa`);
  assert.equal(meta.alternates?.languages?.en, `${seo.SITE_URL}/en/calculator/rag-document-qa`);
  assert.equal(meta.alternates?.languages?.['zh-CN'], `${seo.SITE_URL}/zh/calculator/rag-document-qa`);
  assert.match(String(meta.title), /RAG/);
});
