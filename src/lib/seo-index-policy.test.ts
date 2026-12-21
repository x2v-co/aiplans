import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { buildMetadata } from './seo';
import {
  isLowValueModel, isLowValuePlanComparison, modelShouldIndex, compareSeoFallback,
  selectSeoModels, selectSeoComparisons, SEO_COMPARISON_ALLOWLIST, isRouterAliasSlug, isBatchVariantSlug,
  isGeminiAnchorSlug, modelCanonicalSlug, type SeoIndexFacts,
} from './seo-index-policy';

export const facts = (overrides: Partial<SeoIndexFacts> = {}): SeoIndexFacts => ({
  slug: 'example-model', description: null, active: true, is_llm: true,
  available_api_count: 1, api_price_count: 0, priced_plan_count: 0,
  usage_price_count: 0, plan_count: 2, priced_subscription_count: 0,
  priced_subscription_provider_count: 0, ...overrides,
});

test('model without any price or independent prose is low value; each price source is sufficient', () => {
  assert.equal(isLowValueModel(facts()), true);
  for (const field of ['api_price_count', 'priced_plan_count', 'usage_price_count'] as const) {
    assert.equal(isLowValueModel(facts({ [field]: 1 })), false, field);
  }
  assert.equal(isLowValueModel(facts({ description: 'A model trained for multilingual document retrieval.' })), false);
  for (const description of ['', ' \n ', 'TODO: write a description', 'Status: announced.', '[needs-verification] fix later']) {
    assert.equal(isLowValueModel(facts({ description })), true, description);
  }
});

test('empty, single priced vendor, and unknown price comparisons are low value', () => {
  for (const row of [facts(), facts({ priced_subscription_count: 1, priced_subscription_provider_count: 1 }),
    facts({ priced_subscription_count: 4, priced_subscription_provider_count: 1 })]) {
    assert.equal(isLowValuePlanComparison(row), true);
    assert.equal(selectSeoComparisons([row]).length, 0);
  }
  const useful = facts({ priced_subscription_count: 2, priced_subscription_provider_count: 2 });
  assert.equal(isLowValuePlanComparison(useful), false);
  assert.deepEqual(selectSeoComparisons([useful]), [useful]);
});

test('model robots and sitemap make identical low-value decisions, including free/API/usage/plan-only facts', () => {
  for (const row of [facts(), facts({ api_price_count: 1 }), facts({ usage_price_count: 1 }),
    facts({ priced_plan_count: 1 }), facts({ description: 'Independent model description.' })]) {
    const robots = buildMetadata({ locale: 'en', path: `/models/${row.slug}`,
      title: { en: row.slug, zh: row.slug }, description: { en: '', zh: '' }, noindex: !modelShouldIndex(row) }).robots;
    assert.equal(typeof robots === 'object' && robots?.index, selectSeoModels([row]).length === 1);
    assert.equal(typeof robots === 'object' && robots?.follow, true);
    assert.equal(typeof robots === 'object' && robots != null && typeof robots.googleBot === 'object' && robots.googleBot.index,
      selectSeoModels([row]).length === 1);
  }
  // Prior API-only eligibility is retained, rather than expanding sitemap scope.
  const planOnly = facts({ available_api_count: 0, priced_plan_count: 1 });
  assert.equal(modelShouldIndex(planOnly), true);
  assert.equal(selectSeoModels([planOnly]).length, 0);
});

test('retired, glued slugs and old/operational comparison variants stay excluded', () => {
  const good = { plan_count: 3, priced_subscription_count: 3, priced_subscription_provider_count: 2 };
  const rows = [
    facts({ ...good, slug: 'claude-opus-4.5', released_at: '2025-11-01' }),
    facts({ ...good, slug: 'claude-opus-4.8', released_at: '2026-08-01' }),
    facts({ ...good, slug: 'claude-opus-4.8-(batch)', released_at: '2026-08-01' }),
    facts({ ...good, slug: 'retired-model', active: false }),
  ];
  assert.deepEqual(selectSeoComparisons(rows).map(row => row.slug), ['claude-opus-4.8']);
  assert.equal(modelShouldIndex(rows[3]), false);
  assert.ok(selectSeoComparisons(rows).every(row => !isLowValuePlanComparison(row)));
});

test('glued multi-entity rows stay outside both sitemaps while thinking/free models remain indexable', () => {
  const priced = { api_price_count: 1, plan_count: 3, priced_subscription_count: 3, priced_subscription_provider_count: 2 };
  for (const slug of ['kimi-k2-thinkingkimi-k2-instruct-0905kimi-k2-instructkimi-k2-base', 'glm-5glm-5.1',
    'z-ai-glm-5glm-5.1', 'moonshotai-kimi-k2-thinkingkimi-k2-instruct-0905kimi-k2-base']) {
    const row = facts({ ...priced, slug });
    assert.equal(modelShouldIndex(row), false);
    assert.deepEqual(selectSeoModels([row]), []);
    assert.deepEqual(selectSeoComparisons([row]), []);
  }
  for (const slug of ['claude-3.7-sonnet-(thinking)', 'inclusionai-ling-3-2-flash-free']) {
    const row = facts({ ...priced, slug });
    assert.equal(modelShouldIndex(row), true);
    assert.deepEqual(selectSeoModels([row]), [row]);
    assert.equal(modelCanonicalSlug(slug), slug);
  }
});

test('allowlisted older comparisons with Search demand stay indexable, bypassing only the vendor-count bar', () => {
  const good = { plan_count: 6, priced_subscription_count: 6, priced_subscription_provider_count: 3 };
  const rows = [
    facts({ ...good, slug: 'gemini-3-pro', released_at: '2025-11-18' }),
    facts({ ...good, slug: 'gemini-3.5-pro', released_at: '2026-06-01' }),
    facts({ ...good, slug: 'claude-opus-4.5', released_at: '2025-11-01' }),
    facts({ ...good, slug: 'claude-opus-4.8', released_at: '2026-08-01' }),
  ];
  assert.ok(SEO_COMPARISON_ALLOWLIST.has('gemini-3-pro'));
  assert.deepEqual(selectSeoComparisons(rows).map(row => row.slug).sort(),
    ['claude-opus-4.8', 'gemini-3-pro', 'gemini-3.5-pro']);
  // Allowlisted slugs skip only the >= 2 vendors rule (production: Google-only tiers).
  for (const slug of SEO_COMPARISON_ALLOWLIST) {
    const single = facts({ ...good, slug, priced_subscription_provider_count: 1 });
    assert.deepEqual(selectSeoComparisons([single, rows[1]]).map(r => r.slug).sort(),
      [slug, 'gemini-3.5-pro'].sort());
  }
  // A non-allowlisted page with one priced vendor still fails the bar.
  assert.deepEqual(selectSeoComparisons([
    facts({ ...good, slug: 'claude-opus-4.8', released_at: '2026-08-01', priced_subscription_provider_count: 1 }),
  ]), []);
  // Allowlisted but < 2 priced subscriptions, no longer active, or < 2 plans is excluded.
  for (const row of [
    facts({ ...good, slug: 'gemini-3-pro', priced_subscription_count: 1, priced_subscription_provider_count: 1 }),
    facts({ ...good, slug: 'gemini-3-pro', active: false }),
    facts({ ...good, slug: 'gemini-3-pro', plan_count: 1 }),
  ]) assert.deepEqual(selectSeoComparisons([row, rows[1]]).map(r => r.slug), ['gemini-3.5-pro']);
  // A report run without the policy keeps the old candidate set plus the allowlist.
  assert.equal(selectSeoComparisons(rows, false).filter(r => r.slug === 'gemini-3-pro').length, 1);
});

test('metadata and sitemap use the shared query and policy, without a second SQL eligibility implementation', () => {
  const model = readFileSync('src/app/[locale]/models/[slug]/page.tsx', 'utf8');
  const comparison = readFileSync('src/app/[locale]/compare/plans/[model]/layout.tsx', 'utf8');
  const sitemap = readFileSync('src/lib/build-sitemap.ts', 'utf8');
  for (const source of [model, comparison, sitemap]) assert.match(source, /getSeoIndexCatalog/);
  assert.match(model, /noindex: !indexFacts \|\| !modelShouldIndex\(indexFacts\)/);
  assert.match(comparison, /selectSeoComparisons\(comparable\)/);
  assert.match(sitemap, /selectSeoModels\(catalog, applyIndexPolicy\)/);
  assert.match(sitemap, /selectSeoComparisons\(catalog, applyIndexPolicy\)/);
});

test('non-indexable compare URLs 301 to the model page when it is indexable', () => {
  const emptyCompare = facts({ slug: 'glm-5.2-fast', api_price_count: 1, plan_count: 0,
    priced_subscription_count: 0, priced_subscription_provider_count: 0 });
  const newest = facts({ slug: 'glm-5.3', plan_count: 6, priced_subscription_count: 6,
    priced_subscription_provider_count: 2, released_at: '2026-10-01' });
  const catalog = [emptyCompare, newest];
  assert.equal(compareSeoFallback('en', 'glm-5.2-fast', catalog), '/en/models/glm-5.2-fast');
  assert.equal(compareSeoFallback('zh', 'glm-5.2-fast', catalog), '/zh/models/glm-5.2-fast');
  assert.equal(compareSeoFallback('en', 'glm-5.3', catalog), null);
  const retired = facts({ slug: 'openai-gpt-4', active: false, api_price_count: 0 });
  assert.equal(compareSeoFallback('en', 'openai-gpt-4', [retired, newest]), '/en/compare/plans');
  const allowlisted = facts({ slug: 'gemini-3-pro', plan_count: 6, priced_subscription_count: 6,
    priced_subscription_provider_count: 1, released_at: '2025-11-18' });
  assert.equal(compareSeoFallback('en', 'gemini-3-pro', [allowlisted, newest]), null);
  const layout = readFileSync('src/app/[locale]/compare/plans/[model]/layout.tsx', 'utf8');
  const page = readFileSync('src/app/[locale]/compare/plans/[model]/page.tsx', 'utf8');
  for (const source of [layout, page]) assert.match(source, /compareSeoFallback/);
});

test('OpenRouter ~alias routing pages are noindex and out of the sitemap', () => {
  const alias = facts({ slug: '~deepseek-deepseek-v4-flash-latest', api_price_count: 3 });
  const concrete = facts({ slug: 'deepseek-v4-flash', api_price_count: 3 });
  assert.equal(isRouterAliasSlug(alias.slug), true);
  assert.equal(isRouterAliasSlug(concrete.slug), false);
  assert.equal(modelShouldIndex(alias), false);
  assert.equal(modelShouldIndex(concrete), true);
  assert.deepEqual(selectSeoModels([alias, concrete]).map(row => row.slug), ['deepseek-v4-flash']);
  // The read-only report's "before" view (policy off) keeps the old candidate set.
  assert.equal(selectSeoModels([alias], false).length, 1);
});

test('Gemini anchor detection is limited to observed AI Studio suffixes', () => {
  for (const slug of [
    'gemini-4-carbonlink', 'gemini-2.5-flash-litelink', 'gemini-3.5-transcribelink',
    'gemini-3-pro-previewlink', 'gemini-2.5-flashlink', 'gemini-advanced-argonlink',
    'gemini-4-hydrogenlink', 'gemini-4-neonlink',
  ]) {
    assert.equal(isGeminiAnchorSlug(slug), true, slug);
  }
  for (const slug of [
    'gemini-4-carbon', 'gemini-4-neon', 'gemini-2.5-flash-lite', 'gemini-3.5-transcribe',
    'gemini-4-uplink', 'gemini-4-prolink', 'gemini-4-carbon-link',
    'gemini-4-carbonlink-preview', 'other-4-carbonlink',
  ]) {
    assert.equal(isGeminiAnchorSlug(slug), false, slug);
  }
});

test('Gemini anchor duplicates are excluded from the model sitemap and robots in both locales', () => {
  const anchors = ['gemini-4-carbonlink', 'gemini-2.5-flash-litelink', 'gemini-3.5-transcribelink']
    .map(slug => facts({ slug, api_price_count: 1 }));
  const models = ['gemini-4-carbon', 'gemini-4-neon', 'gemini-2.5-flash-lite', 'gemini-3.5-transcribe']
    .map(slug => facts({ slug, api_price_count: 1 }));
  assert.deepEqual(selectSeoModels([...anchors, ...models]), models);
  // A stored anchor is excluded even without its base model in the candidate set.
  for (const row of anchors) assert.deepEqual(selectSeoModels([row]), []);
  // Keep the read-only report's policy-off baseline, as for batch/router variants.
  assert.deepEqual(selectSeoModels(anchors, false), anchors);
  for (const row of [...anchors, ...models]) {
    const indexable = models.includes(row);
    assert.equal(modelShouldIndex(row), indexable, row.slug);
    for (const locale of ['en', 'zh'] as const) {
      const metadata = buildMetadata({ locale, path: `/models/${row.slug}`,
        title: { en: row.slug, zh: row.slug }, description: { en: '', zh: '' },
        noindex: !modelShouldIndex(row) });
      assert.equal(typeof metadata.robots === 'object' && metadata.robots?.index, indexable, row.slug);
      assert.equal(typeof metadata.robots === 'object' && metadata.robots?.follow, true, row.slug);
      assert.equal(typeof metadata.robots === 'object' && metadata.robots != null && typeof metadata.robots.googleBot === 'object'
        && metadata.robots.googleBot.index, indexable, row.slug);
      assert.equal(metadata.alternates?.canonical, `https://aiplans.dev/${locale}/models/${row.slug}`);
      assert.equal(modelCanonicalSlug(row.slug), row.slug);
    }
  }
});

test('batch-API variants are noindex, out of the sitemap and self-canonical', () => {
  for (const slug of ['openai-gpt-5-2-batch', 'claude-opus-5:batch', 'gpt-5.2-(batch)', 'gemma-4-31b-batch']) {
    assert.equal(isBatchVariantSlug(slug), true, slug);
  }
  for (const slug of ['gpt-5.2', 'batch-runner', 'openai-gpt-5-2']) {
    assert.equal(isBatchVariantSlug(slug), false, slug);
  }
  const priced = { api_price_count: 2 };
  const batch = facts({ slug: 'openai-gpt-5-2-batch', ...priced });
  const base = facts({ slug: 'gpt-5.2', ...priced });
  assert.equal(modelShouldIndex(batch), false);
  assert.equal(modelShouldIndex(base), true);
  assert.deepEqual(selectSeoModels([batch, base]).map(row => row.slug), ['gpt-5.2']);
  // A batch duplicate does not point its canonical at another noindex batch row.
  assert.equal(modelCanonicalSlug('gpt-5.2-(batch)'), 'gpt-5.2-(batch)');
  assert.equal(modelCanonicalSlug('openai-gpt-5-4'), 'gpt-5.4');
});

test('OpenRouter-only models without plans or authored descriptions are omitted from the sitemap but stay indexable', () => {
  const orOnly = facts({ slug: 'aion-labs-aion-2-0', api_price_count: 1, openrouter_only_api: true });
  const orWithPlan = facts({ slug: 'or-with-plan', api_price_count: 1, openrouter_only_api: true, priced_plan_count: 1 });
  const orWithCopy = facts({
    slug: 'or-with-copy',
    api_price_count: 1,
    openrouter_only_api: true,
    description: 'Independent editorial benchmark summary written by aiplans analysts.',
  });
  const multiChannel = facts({ slug: 'kimi-k3', api_price_count: 2, openrouter_only_api: false });

  assert.equal(modelShouldIndex(orOnly), true);
  assert.deepEqual(
    selectSeoModels([orOnly, orWithPlan, orWithCopy, multiChannel]).map(row => row.slug),
    ['or-with-plan', 'or-with-copy', 'kimi-k3'],
  );
  assert.equal(selectSeoModels([orOnly], false).length, 1);
});
