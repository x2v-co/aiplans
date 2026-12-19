import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
// Keep SEO coverage in the existing PR-check test entrypoint.
import './model-pricing-seo.test';
import './pricing-seo.test';
import {
  PRICING_GUIDES,
  PRICING_GUIDE_SLUGS,
  GUIDE_WEEKLY_TO_MONTHLY,
  guideForModelSlug,
  guideForProviderSlug,
  getPricingGuideModels,
  isPricingGuideSlug,
  isOpenAIModelSlug,
  OPENAI_MODEL_SLUG_PREFIXES,
  latestGuideDate,
  summarizeGuidePrices,
} from './pricing-guides';
import { buildMetadata, faqPage } from './seo';
import { STATIC_PATHS } from './sitemap-static-paths';
import { OPENAI_PRIVATE_INFERENCE_NOTE, OPENAI_PRIVATE_INFERENCE_SOURCES } from './openai-private-inference';

test('maps search-opportunity model families to their pricing guides', () => {
  assert.equal(guideForModelSlug('chatglm-4-air'), 'glm-chatglm-api-pricing');
  assert.equal(guideForModelSlug('claude-opus-5'), 'claude-anthropic-pricing');
  assert.equal(guideForModelSlug('grok-4-fast'), 'grok-pricing');
  assert.equal(guideForModelSlug('kimi-k2.5'), 'kimi-api-pricing');
  assert.equal(guideForModelSlug('gpt-5'), 'openai-api-pricing');
  assert.equal(guideForModelSlug('openai-gpt-6-1-sol'), 'openai-api-pricing');
  assert.equal(guideForModelSlug('GPT-4.1'), 'openai-api-pricing');
  assert.equal(guideForModelSlug('gemini-2.5-flash'), 'gemini-api-pricing');
  assert.equal(guideForModelSlug('deepseek-v3'), 'deepseek-subscription');
  assert.equal(guideForModelSlug('cursor'), null);
});

test('maps relevant providers and validates only own guide slugs', () => {
  assert.equal(guideForProviderSlug('anthropic'), 'claude-anthropic-pricing');
  assert.equal(guideForProviderSlug('moonshot-china'), 'kimi-api-pricing');
  assert.equal(guideForProviderSlug('openai'), 'openai-api-pricing');
  assert.equal(guideForProviderSlug('google'), 'gemini-api-pricing');
  assert.equal(guideForProviderSlug('cursor'), null);
  assert.equal(guideForProviderSlug('xai'), 'cursor-x-subscription-pricing');
  assert.equal(guideForProviderSlug('openrouter'), 'openrouter-pricing-guide');
  assert.equal(isPricingGuideSlug('openai-api-pricing'), true);
  assert.equal(isPricingGuideSlug('grok-pricing'), true);
  for (const slug of ['not-a-guide', 'toString', 'constructor', '__proto__']) {
    assert.equal(isPricingGuideSlug(slug), false);
  }
});

test('the sitemap and guides index discover every slug from the shared catalog', () => {
  // Fixed sitemap paths live in sitemap-static-paths.ts (with their lastmod source).
  const sitemap = readFileSync(new URL('./sitemap-static-paths.ts', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../app/[locale]/guides/page.tsx', import.meta.url), 'utf8');
  assert.match(sitemap, /PRICING_GUIDE_SLUGS\.map/);
  assert.ok(sitemap.includes('`/guides/${slug}`'));
  assert.match(index, /PRICING_GUIDE_SLUGS\.map/);
  assert.ok(index.includes('`/${locale}/guides/${slug}`'));
  for (const slug of PRICING_GUIDE_SLUGS) {
    assert.equal(PRICING_GUIDES[slug].slug, slug);
    assert.equal(isPricingGuideSlug(slug), true);
    assert.ok(STATIC_PATHS.some((entry) => entry.path === `/guides/${slug}`));
  }
});

test('all research guides remain discoverable in both IndexNow locales', () => {
  const indexnow = readFileSync(new URL('../../scripts/submit-indexnow.ts', import.meta.url), 'utf8');
  for (const slug of PRICING_GUIDE_SLUGS) {
    // The submission script has a curated research list, separate from the full sitemap.
    for (const locale of ['en', 'zh'] as const) {
      assert.ok(indexnow.includes(`'/${locale}/guides/${slug}'`));
    }
  }
});

test('Codex Pro 200 benchmark preserves measurement limits and the final editorial policy', () => {
  const guide = PRICING_GUIDES['codex-pro-200-quota-benchmark'];
  assert.equal(guide.priceTable, false);
  assert.equal(guide.planTable, undefined);
  assert.deepEqual(guide.queryPatterns, ['%gpt-6-astra%', '%gpt-6-1-sol%']);
  assert.deepEqual(guide.providerSlugs, ['openai']);
  assert.equal(guide.reviewedAt, '2026-10-30');

  for (const locale of ['en', 'zh'] as const) {
    const text = [guide.intro[locale], ...guide.sections.map((section) => section.body[locale]),
      ...(guide.faqs ?? []).map((faq) => faq.answer[locale]),
      ...(guide.sources ?? []).map((source) => source.label[locale])].join('\n');
    assert.doesNotMatch(`${guide.title[locale]} ${guide.description[locale]}`, /翻倍|doubl(?:e|ed|ing)/i);
    assert.doesNotMatch(text, /凌晨|early 2026-10-30|15 hours ago|15:50/i);
    assert.doesNotMatch(text, /\[[^\]]+\]\([^)]+\)|^> /m, 'draft markup must not reach plain-text rendering');
    assert.match(text, /139,508,475/);
    assert.match(text, /111,606,780/);
    assert.match(text, /186,011,300/);
    assert.match(text, /274,225,750/);
    assert.match(text, /2026-10-29/);
    assert.match(guide.intro[locale], locale === 'zh'
      ? /9 月 29 日之后的原额度档位未核实/ : /allowance tier after September 29 has not been verified/);
    assert.match(guide.faqs![0].answer[locale], locale === 'zh'
      ? /既不能证明也不能否定官方说法/ : /neither prove nor disprove/);
    const metadata = buildMetadata({ locale, path: `/guides/${guide.slug}`, title: guide.title, description: guide.description });
    assert.equal(metadata.alternates?.canonical, `https://aiplans.dev/${locale}/guides/${guide.slug}`);
  }
});

test('Codex benchmark links retain official evidence, aiplans reports and locale-specific canonical paths', () => {
  const guide = PRICING_GUIDES['codex-pro-200-quota-benchmark'];
  assert.deepEqual(guide.sourcesTitle, {
    en: 'Sources, measurement reports and review date', zh: '来源、实测报告与核对日期',
  });
  const sources = new Set(guide.sources?.map((source) => source.url));
  for (const url of [
    'https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers',
    'https://help.openai.com/en/articles/20001516-managing-usage-with-gpt-6-astra-in-work-and-codex',
    'https://x.com/thsottiaux/status/2115850175868727621',
    'https://x.com/thsottiaux/status/2104951965184925941',
    'https://developers.openai.com/codex/pricing',
    'https://aiplans.dev/reports/codex-models-2026-10-30.md',
    'https://aiplans.dev/reports/codex-models-2026-10-28.md',
  ]) assert.ok(sources.has(url), `missing source: ${url}`);
  for (const source of guide.sources ?? []) {
    if (new URL(source.url).hostname !== 'help.openai.com') continue;
    for (const locale of ['en', 'zh'] as const) assert.match(source.label[locale], /2026-10-30/);
  }
  for (const locale of ['en', 'zh'] as const) {
    const links = new Set(guide.relatedLinks?.map((link) => link.url[locale]));
    for (const path of [
      '/providers/openai#chatgpt-pro-200', '/models/openai-gpt-6-astra', '/models/openai-gpt-6-1-sol',
      '/compare/plans/openai-gpt-6-astra', '/compare/plans/openai-gpt-6-1-sol',
      '/quota-bench', '/guides/openai-api-pricing',
    ]) assert.ok(links.has(`/${locale}${path}`), `missing ${locale} link: ${path}`);
    assert.ok(links.has('/reports/codex-models-2026-10-30.json'));
    for (const url of links) assert.ok(url.startsWith(`/${locale}/`) || url.startsWith('/reports/'));
  }
});

test('every guide has reviewed sources, at least three FAQs and complete bilingual text', () => {
  const checkText = (value: unknown, path: string): void => {
    if (typeof value === 'string') {
      assert.ok(value.trim().length > 0, `empty text at ${path}`);
      assert.doesNotMatch(value, /最低价|the cheapest/i, `unsupported price claim at ${path}`);
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => checkText(item, `${path}[${index}]`));
    } else if (value && typeof value === 'object') {
      if ('en' in value || 'zh' in value) {
        for (const locale of ['en', 'zh'] as const) {
          assert.ok(locale in value, `missing ${locale} at ${path}`);
          const localizedText: unknown = (value as Record<string, unknown>)[locale];
          assert.ok(typeof localizedText === 'string', `invalid ${locale} at ${path}`);
          assert.ok(localizedText.trim().length > 0, `empty ${locale} at ${path}`);
        }
      }
      Object.entries(value).forEach(([key, item]) => checkText(item, `${path}.${key}`));
    }
  };
  for (const slug of PRICING_GUIDE_SLUGS) {
    const guide = PRICING_GUIDES[slug];
    assert.ok(guide.sources && guide.sources.length >= 1, `missing sources for ${slug}`);
    const reviewedAt = slug === 'codex-pro-200-quota-benchmark' ? '2026-10-30'
      : slug === 'claude-pro-opus-5-5-quota' ? '2026-11-04'
      : slug === 'claude-anthropic-pricing' ? '2026-10-18'
      : slug === 'cursor-x-subscription-pricing' ? '2026-11-06'
      : slug === 'deepseek-subscription' ? '2026-12-19'
      : slug === 'llm-document-parsing-token-cost'
        || slug === 'china-ai-api-providers-guide'
        || slug === 'ai-coding-subscriptions-china' ? '2026-12-01'
      : slug === 'gemini-api-pricing'
        || slug === 'openrouter-pricing-guide'
        || slug === 'mcp-agent-api-cost-guide' ? '2026-12-03' : '2026-10-13';
    assert.equal(guide.reviewedAt, reviewedAt);
    assert.ok(guide.reviewedAt && Number.isFinite(Date.parse(guide.reviewedAt)));
    assert.ok(guide.faqs && guide.faqs.length >= 3, `missing FAQs for ${slug}`);
    guide.sources.forEach((source) => assert.equal(new URL(source.url).protocol, 'https:'));
    checkText(guide, slug);
  }
});

test('Cursor is a static subscription guide with related-model patterns; empty patterns never load model prices', async () => {
  const guide = PRICING_GUIDES['cursor-x-subscription-pricing'];
  assert.equal(guide.priceTable, false);
  assert.deepEqual(guide.queryPatterns, ['%grok%', 'claude-%', 'gpt-%']);
  assert.deepEqual(guide.providerSlugs, ['xai']);
  assert.ok(guide.planTable && guide.planTable.length > 0);
  assert.equal(guide.faqs?.length, 5);
  assert.deepEqual(await getPricingGuideModels({ ...PRICING_GUIDES['openai-api-pricing'], queryPatterns: [] }), []);
});

test('OpenAI guide has bilingual FAQ, official citations and locale metadata', () => {
  const guide = PRICING_GUIDES['openai-api-pricing'];
  assert.ok(guide.sources && guide.sources.length >= 2);
  assert.ok(guide.reviewedAt && Number.isFinite(Date.parse(guide.reviewedAt)));
  assert.ok(guide.faqs && guide.faqs.length >= 4);
  for (const locale of ['en', 'zh'] as const) {
    const faqs: Array<{ question: string; answer: string }> = guide.faqs.map((faq) => ({ question: faq.question[locale], answer: faq.answer[locale] }));
    const schema = JSON.parse(faqPage(faqs));
    assert.equal(schema.mainEntity.length, faqs.length);
    for (let i = 0; i < faqs.length; i++) {
      assert.ok(faqs[i].question && faqs[i].answer);
      assert.equal(schema.mainEntity[i].name, faqs[i].question);
      assert.equal(schema.mainEntity[i].acceptedAnswer.text, faqs[i].answer);
    }
    guide.sources.forEach((source) => {
      assert.ok(source.label[locale]);
      if (source.url !== 'https://openai.com/business/private-intelligence/') {
        assert.equal(new URL(source.url).hostname, 'developers.openai.com');
      }
    });
    const metadata = buildMetadata({ locale, path: `/guides/${guide.slug}`, title: guide.title, description: guide.description });
    assert.equal(metadata.alternates?.canonical, `https://aiplans.dev/${locale}/guides/${guide.slug}`);
    assert.equal(metadata.alternates?.languages?.['zh-CN'], `https://aiplans.dev/zh/guides/${guide.slug}`);
    assert.equal(metadata.alternates?.languages?.en, `https://aiplans.dev/en/guides/${guide.slug}`);
  }
});

test('OpenAI guide reuses the separate Private Inference footnote without adding price rows', () => {
  const guide = PRICING_GUIDES['openai-api-pricing'];
  const notes = guide.sections.filter(section => section.heading.en === OPENAI_PRIVATE_INFERENCE_NOTE.heading.en);
  assert.deepEqual(notes, [OPENAI_PRIVATE_INFERENCE_NOTE]);
  assert.equal(notes[0].table, undefined);
  assert.equal(guide.planTable, undefined);
  assert.deepEqual(guide.providerSlugs, ['openai']);
  assert.deepEqual(guide.queryPatterns, OPENAI_MODEL_SLUG_PREFIXES.map(prefix => `${prefix}%`));
  assert.equal(guide.updatedAt, '2026-12-05');
  for (const source of OPENAI_PRIVATE_INFERENCE_SOURCES) assert.ok(guide.sources?.includes(source));
  for (const locale of ['en', 'zh'] as const) {
    const text = guide.sections.map(section => section.body[locale]).join('\n');
    assert.doesNotMatch(text, /FedRAMP|10%|1\.4[×*]/i);
    assert.match(notes[0].body[locale], /40%/);
    assert.match(notes[0].body[locale], /account team/);
    assert.match(notes[0].body[locale], /Private Inference \(Alpha\)/);
  }
});

type PriceRow = Parameters<typeof summarizeGuidePrices>[0][number];
const row = (overrides: Partial<PriceRow> = {}): PriceRow => ({
  model_id: 1,
  model_name: 'GPT Test',
  model_slug: 'gpt-test',
  released_at: null,
  provider_name: 'Test Channel',
  provider_slug: 'test-channel',
  provider_type: 'aggregator',
  input_price: 2,
  output_price: 10,
  currency: 'USD',
  last_verified: '2026-10-01',
  ...overrides,
});

test('calculates the stated 1M input plus 250K output workload', () => {
  const [model] = summarizeGuidePrices([row()]);
  assert.equal(model.exampleCostUsd, 4.5);
  assert.equal(model.cheapest.inputPrice, 2);
  assert.equal(model.channelCount, 1);
});

test('missing or invalid output prices are unknown, never a zero-cost estimate', () => {
  for (const output_price of [null, -1, NaN, Infinity]) {
    const [model] = summarizeGuidePrices([row({ output_price })]);
    assert.equal(model.exampleCostUsd, null);
    assert.equal(model.cheapest.outputPrice, null);
  }
  const [free] = summarizeGuidePrices([row({ input_price: 0, output_price: 0 })]);
  assert.equal(free.exampleCostUsd, 0);
});

test('selects by input rate and preserves the selected channel verification date', () => {
  const [model] = summarizeGuidePrices([
    row({ provider_slug: 'low-input', input_price: 1, output_price: 100, last_verified: '2026-09-01' }),
    row({ provider_slug: 'openai', provider_type: 'official', input_price: 2, output_price: 2, last_verified: '2026-10-13' }),
  ]);
  assert.equal(model.cheapest.providerSlug, 'low-input');
  assert.equal(model.exampleCostUsd, 26);
  assert.equal(model.lastVerified, '2026-09-01');
  assert.equal(model.official?.inputPrice, 2);
  assert.equal(model.channelCount, 2);
});

test('does not publish invalid input prices and limits the snapshot to 12 models', () => {
  assert.deepEqual(summarizeGuidePrices([]), []);
  for (const input_price of [null, -1, NaN, Infinity]) {
    assert.deepEqual(summarizeGuidePrices([row({ input_price })]), []);
  }
  const rows = Array.from({ length: 15 }, (_, i) => row({ model_id: i, model_slug: `gpt-test-${i}` }));
  const models = summarizeGuidePrices(rows);
  assert.equal(models.length, 12);
  assert.equal(models[0].slug, 'gpt-test-0');
  assert.equal(models[11].slug, 'gpt-test-11');
});

test('guide price query keeps legacy rows with NULL price_unit and does not require legacy models.type = llm', () => {
  const source = readFileSync(new URL('./pricing-guides.ts', import.meta.url), 'utf8');
  const query = source.slice(source.indexOf('export async function getPricingGuideModels'), source.indexOf('export function summarizeGuidePrices'));
  assert.match(query, /COALESCE\(cp\.price_unit, 'per_1m_tokens'\) = 'per_1m_tokens'/);
  assert.doesNotMatch(query, /AND cp\.price_unit = /);
  assert.doesNotMatch(query, /m\.type = 'llm'/);
  assert.match(query, /COALESCE\(m\.model_category, 'text'\) = 'text'/);
});

test('dateModified uses the newer of reviewedAt and latest data verification', () => {
  assert.equal(latestGuideDate('2026-10-13', '2026-11-02T08:00:00Z'), '2026-11-02T08:00:00.000Z');
  assert.equal(latestGuideDate('2026-10-13', '2026-09-01T00:00:00Z'), '2026-10-13T00:00:00.000Z');
  assert.equal(latestGuideDate('2026-10-13', null), '2026-10-13T00:00:00.000Z');
  assert.equal(latestGuideDate(undefined, null), undefined);
});

test('OpenAI family: SQL patterns and internal links share one definition', () => {
  const guide = PRICING_GUIDES['openai-api-pricing'];
  assert.deepEqual(guide.queryPatterns, OPENAI_MODEL_SLUG_PREFIXES.map((p) => `${p}%`));
  const likeToRegex = (p: string) => new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.')}$`);
  const sqlMatches = (slug: string) => guide.queryPatterns.some((p) => likeToRegex(p).test(slug.toLowerCase()));
  const family = [
    'gpt-5', 'gpt-4.1-mini', 'gpt-4o', 'GPT-4.1', 'gpt-oss-120b', 'gpt-oss-20b',
    'openai-gpt-6-1-sol', 'openai-gpt-oss-120b', '~openai-gpt-5', '~openai-gpt-oss-20b',
  ];
  for (const slug of family) {
    assert.equal(sqlMatches(slug), true, `SQL should match ${slug}`);
    assert.equal(isOpenAIModelSlug(slug), true, slug);
    assert.equal(guideForModelSlug(slug), 'openai-api-pricing', slug);
  }
  for (const slug of ['community-gpt-tuned', 'chatgpt-clone', 'deepseek-v3', 'claude-opus-5']) {
    assert.equal(sqlMatches(slug), isOpenAIModelSlug(slug), slug);
    assert.notEqual(guideForModelSlug(slug), 'openai-api-pricing', slug);
  }
});

test('guide examples and cheapest selection use scheduled regular prices after introductory expiry', () => {
  const prices = [row({ provider_slug: 'google', input_price: 2, output_price: 10,
    promo_ends_at: '2026-12-01T08:00:00Z', regular_input_price_per_1m: 4, regular_output_price_per_1m: 20 }),
    row({ provider_slug: 'other', input_price: 3, output_price: 15 })];
  assert.equal(summarizeGuidePrices(prices, new Date('2026-12-01T07:59:59Z'))[0].cheapest.providerSlug, 'google');
  const after = summarizeGuidePrices(prices, new Date('2026-12-01T08:00:00Z'))[0];
  assert.equal(after.cheapest.providerSlug, 'other');
  assert.equal(after.exampleCostUsd, 6.75);
});

test('Claude guide reflects subscriber API credits from the official doc', () => {
  const guide = PRICING_GUIDES['claude-anthropic-pricing'];
  const text = JSON.stringify(guide);
  assert.doesNotMatch(text, /订阅通常不包含通用 API 额度|does not normally include general-purpose API credits/);
  for (const needle of ['100 美元', '200 美元', '500 美元', '$100', '$200', '$500', 'Claude Code', '不滚存', 'no rollover']) assert.ok(text.includes(needle), needle);
  assert.ok(guide.sources?.some(s => s.url === 'https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers'));
});

test('cursor-x-subscription guide keeps legacy plans and shows annual prices and quota math', () => {
  const g = PRICING_GUIDES['cursor-x-subscription-pricing'];
  const plans = (g.planTable ?? []).map((r) => r.plan.en);
  for (const n of ['Pro', 'Pro+', 'Ultra']) assert.ok(plans.includes(`Legacy Cursor ${n} (renewable)`));
  const ultra = g.planTable?.find((r) => r.plan.en === 'X Subscription Ultra');
  assert.equal(ultra?.monthlyPrice.en, '$200 ($2,000/yr ≈ $166.67/mo)');
  const math = g.sections?.find((s) => s.heading.en.startsWith('Quota math'));
  assert.ok(math?.body.en.includes('Ultra 50 ÷ $200 = 0.25'));
  assert.ok(math?.body.zh.includes('未公布基准池的绝对大小'));
});

test('Cursor guide explains the Grok Build brand and integration transition in both locales', () => {
  const guide = PRICING_GUIDES['cursor-x-subscription-pricing'];
  assert.equal(guide.updatedAt, '2026-12-03');
  // This editorial update does not re-review the existing billing guidance.
  assert.equal(guide.reviewedAt, '2026-11-06');
  const note = guide.sections.find((section) => section.heading.en.startsWith('Brand note:'));
  assert.ok(note);
  for (const locale of ['en', 'zh'] as const) {
    assert.match(guide.intro[locale], /Cursor.*Grok Build/);
    for (const term of ['SpaceXSI', 'Cursor', 'Grok Build', 'IDE', 'agent', 'Slack', 'GitHub', 'Linear', 'Jira', '@Build', '@Cursor', 'API']) {
      assert.ok(note.body[locale].includes(term), `${locale}: ${term}`);
    }
  }
  assert.match(note.body.en, /Grok Build desktop app/);
  assert.match(note.body.zh, /Grok Build 桌面应用/);
  assert.match(note.body.en, /core experience is unchanged: the IDE, agent sessions and third-party models/);
  assert.match(note.body.zh, /核心体验不变：IDE、agent 会话与第三方模型/);
  assert.match(note.body.en, /Starting December 7, 2026, use @Build in place of @Cursor/);
  assert.match(note.body.zh, /从 2026 年 12 月 7 日起.*使用 @Build 代替 @Cursor/);
  assert.match(note.body.en, /Command-line and API automations calling agent keep working as written/);
  assert.match(note.body.zh, /调用 agent 的命令行与 API 自动化仍可按原样运行/);
  assert.match(note.body.en, /does not state any plan price, quota or billing changes/);
  assert.match(note.body.zh, /未宣布套餐价格、额度或计费变更/);
  for (const url of ['https://cursor.com/', 'https://grok.com/news/cursor-is-now-grok-build']) {
    assert.ok(guide.sources?.some((source) => source.url === url), url);
  }
});

test('Cursor agreement note attributes the blog update and OpenAI post in both locales', () => {
  const guide = PRICING_GUIDES['cursor-x-subscription-pricing'];
  const note = guide.sections[1];
  assert.match(guide.sections[0].heading.en, /^Brand note:/);
  assert.match(guide.sections[2].heading.en, /^Quota math:/);
  assert.deepEqual(note.heading, {
    en: 'Agreement note: OpenAI models remain available in Grok Build',
    zh: '协议注记：OpenAI 模型继续在 Grok Build 提供',
  });
  assert.match(note.body.en, /December 2, 2026 blog update, OpenAI announced a new agreement with SpaceX that keeps OpenAI models available in Grok Build \(formerly Cursor\) and will expand access to Astra models to more developers and businesses\./);
  assert.match(note.body.en, /An OpenAI post states the agreement brings OpenAI models, including Astra, to Grok Build \(formerly Cursor\)\./);
  assert.match(note.body.en, /Neither source states an agreement term, plan price, or API price change; the pricing, quotas and billing guidance in this comparison are unchanged\./);
  assert.match(note.body.zh, /2026 年 12 月 2 日的博客更新中，OpenAI 宣布已与 SpaceX 达成新协议，使 OpenAI 模型继续在 Grok Build（原 Cursor）中提供，并将把 Astra 模型的访问扩大到更多开发者与商业用户。/);
  assert.match(note.body.zh, /OpenAI 的帖文写明，该协议将 OpenAI 模型（包括 Astra）带到 Grok Build（原 Cursor）。/);
  assert.match(note.body.zh, /两则来源均未公布协议期限、套餐价格或 API 调价；本页的价格、额度与计费说明保持不变。/);
  for (const [url, dates] of [
    ['https://openai.com/index/our-decision-on-cursor-following-its-acquisition-by-spacex/', { en: 'December 2, 2026 update', zh: '2026-12-02 更新' }],
    ['https://x.com/OpenAI/status/2128275305320399293', { en: '2026-12-03 07:49 Asia/Singapore', zh: '2026-12-03 07:49 Asia/Singapore' }],
  ] as const) {
    const source = guide.sources?.find((source) => source.url === url);
    assert.ok(source, url);
    for (const locale of ['en', 'zh'] as const) assert.ok(source.label[locale].includes(dates[locale]));
  }
  assert.ok(guide.sources?.every((source) => !/^https:\/\/x\.com\/build\//i.test(source.url)));
  assert.doesNotMatch(JSON.stringify({ note, sources: guide.sources }), /Sol\s+\d|entire\s+GPT|enterprises|企业/i);
});

test('every guide has publishedAt/updatedAt dates and a TL;DR summary', () => {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  for (const slug of PRICING_GUIDE_SLUGS) {
    const g = PRICING_GUIDES[slug];
    assert.match(g.publishedAt ?? '', iso, `${slug} publishedAt`);
    assert.match(g.updatedAt ?? '', iso, `${slug} updatedAt`);
    assert.ok(Number.isFinite(new Date(g.publishedAt).getTime()), `${slug} publishedAt valid`);
    assert.ok(g.publishedAt <= g.updatedAt, `${slug} publishedAt <= updatedAt`);
    if (g.reviewedAt) assert.ok(g.reviewedAt <= g.updatedAt, `${slug} reviewedAt <= updatedAt`);
    for (const locale of ['en', 'zh'] as const) {
      assert.ok(g.summary?.conclusion?.[locale]?.trim(), `${slug} summary.conclusion.${locale}`);
      for (const fact of g.summary.keyFacts ?? []) assert.ok(fact[locale]?.trim(), `${slug} keyFact.${locale}`);
      const checkRow = (row: { pool?: { en: string; zh: string }; value: { en: string; zh: string }; basis: { en: string; zh: string } }, label: string) => {
        if (row.pool) assert.ok(row.pool[locale]?.trim(), `${label}.pool.${locale}`);
        assert.ok(row.value[locale].trim(), `${label}.value.${locale}`);
        assert.ok(row.basis[locale].trim(), `${label}.basis.${locale}`);
      };
      if (g.summary.apiValue) checkRow(g.summary.apiValue, `${slug} apiValue`);
      for (const [i, row] of (g.summary.apiValues ?? []).entries()) checkRow(row, `${slug} apiValues[${i}]`);
      for (const [gi, group] of (g.summary.apiValueGroups ?? []).entries()) {
        assert.ok(group.title[locale]?.trim(), `${slug} apiValueGroups[${gi}].title.${locale}`);
        assert.ok(group.rows.length >= 1, `${slug} apiValueGroups[${gi}] rows`);
        for (const [ri, row] of group.rows.entries()) checkRow(row, `${slug} apiValueGroups[${gi}].rows[${ri}]`);
      }
    }
  }
});

test('plan-quota guides state API-equivalent value(s) with basis, using numbers from the article', () => {
  const quotaGuides = ['cursor-x-subscription-pricing', 'codex-pro-200-quota-benchmark', 'claude-pro-opus-5-5-quota'] as const;
  for (const slug of quotaGuides) {
    const g = PRICING_GUIDES[slug];
    const rows = [
      ...(g.summary.apiValue ? [g.summary.apiValue] : []),
      ...(g.summary.apiValues ?? []),
      ...(g.summary.apiValueGroups ?? []).flatMap((group) => group.rows),
    ];
    assert.ok(rows.length > 0, `${slug} has api value rows`);
    const body = JSON.stringify({ sections: g.sections, faqs: g.faqs, intro: g.intro, description: g.description });
    for (const row of rows) {
      const absence = /未测|无此|无内含|not measured|No (?:same|included)|no included/i.test(`${row.value.en} ${row.value.zh}`);
      if (absence) continue;
      for (const n of row.value.en.match(/\$[\d,]+/g) ?? []) {
        assert.ok(body.includes(n), `${slug}: ${n} must already appear in the article`);
      }
    }
  }

  for (const slug of ['codex-pro-200-quota-benchmark', 'claude-pro-opus-5-5-quota'] as const) {
    const api = PRICING_GUIDES[slug].summary.apiValue;
    assert.ok(api, `${slug} apiValue`);
    assert.match(api!.value.zh, /约等于 \$[\d,]+.*API 用量\/(周|月)/, `${slug} zh value`);
    assert.match(api!.basis.zh, /按 .*API 标价折算/, `${slug} zh basis`);
  }

  assert.equal(GUIDE_WEEKLY_TO_MONTHLY, 4.35);
  const cursor = PRICING_GUIDES['cursor-x-subscription-pricing'];
  assert.ok(cursor.summary.apiValueGroups && cursor.summary.apiValueGroups.length === 3, 'cursor has 3 pool groups');
  const [grok, models, other] = cursor.summary.apiValueGroups!;
  assert.match(grok.rows[0].value.en, /\$1,500\/week/);
  assert.match(grok.rows[0].value.en, /\$6,525\/month/);
  assert.match(grok.rows[0].basis.en, /4\.35/);
  assert.match(grok.rows[0].basis.en, /365\.25÷12÷7/);
  assert.match(grok.rows[0].basis.en, /grok-4\.7-medium/);
  assert.match(grok.rows[1].value.zh, /无此池|未测/);
  assert.equal(models.rows[0].pool?.en, 'Legacy Cursor Ultra');
  assert.equal(models.rows[0].pool?.zh, '旧套餐 Ultra');
  assert.match(models.rows[0].value.en, /\$3,022/);
  assert.match(models.rows[0].basis.en, /composer-2\.5/);
  assert.match(models.rows[0].basis.en, /legacy Cursor Ultra/);
  assert.match(models.rows[0].basis.zh, /旧套餐 Ultra/);
  assert.match(models.rows[0].basis.en, /sample not complete|incomplete/i);
  assert.match(models.rows[0].basis.en, /Cursor Models/);
  assert.match(models.rows[0].basis.zh, /不含 Other Models/);
  assert.match(models.rows[0].basis.en, /\$200\/month/);
  assert.match(models.rows[0].basis.zh, /\$400（=月费×2）/);
  assert.match(models.rows[0].basis.zh, /10 亿 token/);
  assert.match(models.rows[0].basis.zh, /composer-2\.5/);
  assert.match(grok.rows[1].basis.zh, /10 亿 token/);
  assert.match(grok.rows[1].value.zh, /无此池/);
  assert.match(other.rows[0].basis.zh, /20×/);
  assert.match(other.rows[0].basis.en, /forum\.cursor\.com/);
  assert.doesNotMatch(`${models.rows[0].pool?.en} ${models.rows[0].pool?.zh} ${models.rows[0].basis.en} ${models.rows[0].basis.zh}`, /tier unverified|档位未核验|套餐档位未核验/);
  assert.doesNotMatch(models.rows[0].basis.en, /week ×|× ?4\.35/);
  assert.match(other.rows[0].value.en, /\$20 \/ \$70 \/ \$400/);
  assert.match(other.rows[1].value.zh, /无内含|API 标价/);
  const claude = PRICING_GUIDES['claude-pro-opus-5-5-quota'].summary.apiValue!;
  assert.match(claude.value.en, /\$800/);
  assert.doesNotMatch(JSON.stringify(claude), /4\.35|×4/);
});

test('guide summary card renders groups, flat rows and single apiValue', () => {
  const card = readFileSync(new URL('../components/guide-summary-card.tsx', import.meta.url), 'utf8');
  assert.match(card, /apiValueGroups/);
  assert.match(card, /resolveGuideApiPresentation/);
  assert.match(card, /guide-api-value-group/);
});

test('guide page renders dates, TL;DR card and JSON-LD datePublished', () => {
  const page = readFileSync(new URL('../app/[locale]/guides/[slug]/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /<GuideDates /);
  assert.match(page, /<GuideSummaryCard /);
  assert.match(page, /datePublished: guide\.publishedAt/);
  assert.match(page, /dateModified: latestGuideDate\(guide\.updatedAt/);
  assert.match(page, /guide\.badge/);
  assert.match(page, /section\.table/);
  assert.match(page, /guide\.sourcesNote/);
});

test('DeepSeek subscription guide quotes official rate cards and does not export live channel prices', async () => {
  const guide = PRICING_GUIDES['deepseek-subscription'];
  assert.equal(guide.priceTable, false);
  assert.deepEqual(guide.queryPatterns, []);
  assert.deepEqual(guide.providerSlugs, ['deepseek']);
  assert.equal(guide.planTable, undefined);
  assert.equal(guide.publishedAt, '2026-11-30');
  assert.equal(guide.updatedAt, '2026-12-19');
  assert.equal(guide.reviewedAt, '2026-12-19');
  assert.deepEqual(guide.title, {
    zh: 'DeepSeek订阅、套餐与包月：官方无订阅，最新 Flash 为 V4.1-Flash-1214',
    en: 'DeepSeek subscription, plans, and monthly billing: no official subscription; latest Flash is V4.1-Flash-1214',
  });
  assert.deepEqual(guide.description, {
    zh: 'DeepSeek 官方没有订阅，当前最新的 Flash 版本是 DeepSeek-V4.1-Flash-1214。官方于 2026-12-14 把 Web、App 与 API 同步到该版本；调用名仍是 deepseek-flash，价格不变。搜索「DeepSeek 订阅」「套餐」「包月」时，能买到的是第三方渠道自己的订阅。2026-12-19 复核 Vercel Token Pass（含 Token Pass 与 Token Pass Plus）时，已面向 Hobby 与 Pro 团队开放并覆盖 DeepSeek V4.1 Flash（含 1017 / 1214）；2026-12-14 晚间核对的阿里云百炼 Token Plan、腾讯云通用 Token Plan、百度千帆 Token Plan、华为云 Token Plan、OpenCode Go 等渠道页当时仍写明 1017 或路由到 1017。官方 API 先充值、按量计费。',
    en: 'DeepSeek has no official subscription, and its latest Flash release is DeepSeek-V4.1-Flash-1214. On 2026-12-14 DeepSeek updated Web, App, and API to that version; the API model name remains deepseek-flash and pricing is unchanged. Searches for a DeepSeek subscription, plan, or monthly billing lead to subscriptions sold by third-party channels. Re-checked on 2026-12-19, Vercel Token Pass (Token Pass and Token Pass Plus) is available to both Hobby and Pro teams and covers DeepSeek V4.1 Flash (including 1017 and 1214); on the evening of 2026-12-14, Alibaba Cloud Model Studio Token Plan, Tencent Cloud general Token Plan, Baidu Qianfan Token Plan, Huawei Cloud Token Plan, and OpenCode Go still listed 1017 or routed to 1017. The official API is prepaid and billed by usage.',
  });
  assert.doesNotMatch(`${guide.title.en} ${guide.title.zh} ${guide.description.en} ${guide.description.zh}`, /\| aiplans\.dev/);
  assert.deepEqual(await getPricingGuideModels(guide), []);
  assert.equal(guideForModelSlug('deepseek-v4-pro'), 'deepseek-subscription');
  assert.equal(guideForModelSlug('deepseek-v3'), 'deepseek-subscription');
  assert.equal(guideForModelSlug('deepseek-v4.1-flash'), 'deepseek-subscription');
  assert.equal(guideForProviderSlug('deepseek'), 'deepseek-subscription');

  const serialized = JSON.stringify(guide);
  assert.doesNotMatch(serialized, /最火|最低价|lowest price|cheapest/i);
  assert.doesNotMatch(serialized, /待发布|未发布稿|do_not_publish|尚未上线/);
  assert.doesNotMatch(serialized, /\[[^\]]+\]\([^)]+\)/);
  assert.doesNotMatch(serialized, /本轮未逐条核验这些第三方报价|未在本轮核验的第三方报价|third-party quotes (?:were not checked|that were not checked)/i);
  assert.deepEqual(guide.introLink, {
    text: {
      zh: '第三方渠道里包含 DeepSeek 的套餐，见',
      en: 'For third-party plans that include DeepSeek, see the',
    },
    label: {
      zh: 'DeepSeek V4 Pro 订阅套餐对比',
      en: 'DeepSeek V4 Pro subscription comparison',
    },
    url: {
      zh: '/zh/compare/plans/deepseek-v4-pro',
      en: '/en/compare/plans/deepseek-v4-pro',
    },
  });
  const currentFlash = guide.sections[0];
  assert.deepEqual(currentFlash.heading, { zh: '当前 Flash 版本', en: 'Current Flash version' });
  assert.deepEqual(currentFlash.body, {
    zh: '2026-12-14，DeepSeek 官方更新日志发布 DeepSeek-V4.1-Flash-1214，并写明这是 V4.1 Flash 的最新版本；官方网页端、App 与 API 已同步。API 仍使用模型名 `deepseek-flash`，调用方式与价格不变。官方价目表「模型版本」栏现为 DeepSeek-V4.1-Flash-1214；旧模型名 `deepseek-v4-flash`、`deepseek-v4-flash-vision-exp` 的请求由 1214 提供服务，并按 Flash 价格计费。此前的 DeepSeek-V4.1-Flash-1017 是 2026-10-17 的迭代，已被本次更新取代为最新 Flash。',
    en: 'On 2026-12-14, DeepSeek’s changelog released DeepSeek-V4.1-Flash-1214 and describes it as the latest V4.1 Flash. Web, App, and API were updated together. The API model name remains `deepseek-flash`; calling method and pricing are unchanged. The official pricing table’s model-version field is now DeepSeek-V4.1-Flash-1214; legacy names `deepseek-v4-flash` and `deepseek-v4-flash-vision-exp` are served by 1214 at Flash rates. DeepSeek-V4.1-Flash-1017 was the 2026-10-17 iteration and is no longer the latest Flash.',
  });
  const channels = guide.sections[2];
  assert.equal(guide.sections[1].heading.zh, '先分清三种产品');
  assert.deepEqual(channels.heading, {
    zh: '第三方渠道里包含 DeepSeek 的订阅',
    en: 'Third-party subscriptions that include DeepSeek',
  });
  assert.deepEqual(channels.body, {
    zh: '第三方渠道里包含 DeepSeek 的订阅，按各渠道官方页面核对情况分开说明（其余渠道核对于 2026-12-14 晚间，Vercel Token Pass 复核更新于 2026-12-19）。这些套餐的收款方是相应渠道，不是 DeepSeek 官方会员。月费、额度和可用的模型版本，以渠道自己的说明为准。2026-12-19 复核显示，Vercel Token Pass 现提供 Token Pass 与 Token Pass Plus 两档，面向 Hobby 和 Pro 团队开放，并覆盖 DeepSeek V4.1 Flash（含 1017 / 1214）；2026-12-14 晚间核对的其余渠道页当时均未写明 1214。\n\n2026-12-14 晚间写明仍包含 DeepSeek-V4.1-Flash-1017，或写明路由到 1017 的，有阿里云百炼 Token Plan 个人版和团队版、腾讯云 TokenHub 通用 Token Plan 个人版、百度千帆 Token Plan 个人版（1017 仅积分制可用）、华为云 MaaS Token Plan 个人版、OpenCode Go 和 Go Plus。\n\nQoder Lite 单独说明：10 月 21 日上线公告仍写明 DeepSeek-V4.1-Flash-1017 限时免费；当前模型选择页只列出 DeepSeek-V4-Pro 和 DeepSeek-Flash，没有标注 1017 或 1214，并写明以客户端选择器为准。DeepSeek-Flash 实际对应哪一版，页面没有说明。\n\n列出 DeepSeek V4.1 Flash、但没有标注 1017 或 1214 的，有火山方舟 Coding Plan 个人版、火山方舟 Agent Plan 个人版、MiniMax M Plan、TRAE 国内版会员。这些渠道实际提供的是不是 1214，页面没有说明。\n\n只包含旧版 DeepSeek 的，是讯飞星辰 Astron Coding Plan。它标注最后更新 2026 年 7 月 22 日，列出 DeepSeek-V4-Pro、DeepSeek-V4-Flash 和 DeepSeek-V3.2。',
    en: 'Subscriptions on third-party channels that include DeepSeek are grouped below based on each channel’s official pages (other channels checked on the evening of 2026-12-14; Vercel Token Pass re-checked on 2026-12-19). The merchant for these plans is the channel, not a DeepSeek official membership. Monthly price, quota, and which model build you get are defined by the channel. Re-checked on 2026-12-19, Vercel Token Pass now offers Token Pass and Token Pass Plus, is available to both Hobby and Pro teams, and covers DeepSeek V4.1 Flash (including 1017 and 1214); none of the other channel pages checked on the evening of 2026-12-14 listed 1214.\n\nIn the 2026-12-14 evening check, the channels whose pages still stated DeepSeek-V4.1-Flash-1017, or that they route to 1017, were Alibaba Cloud Model Studio Token Plan Personal and Team, Tencent Cloud TokenHub general Token Plan Personal, Baidu Qianfan Token Plan Personal (1017 on the points plan only), Huawei Cloud MaaS Token Plan Personal, and OpenCode Go and Go Plus.\n\nQoder Lite is separate: the October 21 launch announcement still states that DeepSeek-V4.1-Flash-1017 is free for a limited time, but the current model selector lists only DeepSeek-V4-Pro and DeepSeek-Flash, marks neither 1017 nor 1214, and says the client selector is authoritative. The pages do not say which Flash build DeepSeek-Flash is.\n\nThe channels that list DeepSeek V4.1 Flash without marking 1017 or 1214 are Volcengine Ark Coding Plan Personal, Volcengine Ark Agent Plan Personal, MiniMax M Plan, and TRAE China membership. Those pages do not say whether the served build is 1214.\n\nThe channel that includes only older DeepSeek versions is iFlytek Astron Coding Plan. Its documentation is marked last updated 22 July 2026 and lists DeepSeek-V4-Pro, DeepSeek-V4-Flash, and DeepSeek-V3.2.',
  });
  for (const locale of ['en', 'zh'] as const) {
    assert.equal(channels.body[locale].split('\n\n').length, 5);
    for (const name of ['2026-12-14', '2026-12-19', 'OpenCode Go', 'Go Plus', 'Vercel Token Pass', 'Token Pass Plus', 'Hobby', 'Pro', 'Qoder Lite', 'MiniMax M Plan', 'TRAE', 'Astron Coding Plan']) {
      assert.ok(channels.body[locale].includes(name), `${locale}: ${name}`);
    }
    assert.doesNotMatch(channels.body[locale], /Early Access/i);
    assert.doesNotMatch(channels.body[locale], /[$￥¥]|\d+(?:\.\d+)?\s*(?:元|USD|CNY)/i);
  }
  assert.match(channels.body.zh, /1017 仅积分制可用/);
  assert.match(channels.body.en, /1017 on the points plan only/);
  assert.match(channels.body.zh, /DeepSeek-Flash 实际对应哪一版，页面没有说明/);
  assert.match(channels.body.en, /The pages do not say which Flash build DeepSeek-Flash is/);
  for (const needle of [
    '2026-11-30 17:02 SGT',
    'www.deepseek.com/platform/',
    '请以 API 文档价格页为准',
    '暂无分级套餐',
    '0.02 元',
    '0.04 元',
    '1 元',
    '2 元',
    '4 元',
    '8 元',
    '0.15 元',
    '0.30 元',
    '4.5 元',
    '9.0 元',
    '13.5 元',
    '27.0 元',
    '2500',
    '500',
    '$0.003',
    '$0.006',
    '$0.15',
    '$0.30',
    '$0.60',
    '$1.20',
    '$0.022',
    '$0.044',
    '$0.66',
    '$1.32',
    '$1.98',
    '$3.96',
    '7.875 元',
    '15.75 元',
    '1.51 元',
    'DeepSeek-V4.1-Flash-1214',
    'DeepSeek-V4.1-Flash-1017',
    'DeepSeek-V4-Pro-0813',
    '9:00–12:00、14:00–18:00',
    '01:00–04:00 与 06:00–10:00 UTC',
    '2026-11-18 12:00',
    '$0.225',
    '$0.058',
    '0.39 元',
    'chat.deepseek.com/pricing',
  ]) assert.ok(serialized.includes(needle), needle);

  const cny = guide.sections.find((section) => section.heading.zh.startsWith('官方 API 价格（人民币'));
  const usd = guide.sections.find((section) => section.heading.zh.startsWith('官方 API 价格（美元'));
  assert.ok(cny?.table && usd?.table);
  const examples = guide.sections.find((section) => section.heading.zh.startsWith('用量示例'))!;
  const chat = guide.sections.find((section) => section.heading.zh.startsWith('官方对话产品'))!;
  const changelog = guide.sources!.find((source) => source.url.endsWith('/updates/'))!;
  for (const locale of ['en', 'zh'] as const) {
    for (const copy of [JSON.stringify(guide.summary!.keyFacts), cny.body[locale], cny.after![locale], examples.body[locale]]) {
      assert.match(copy, /DeepSeek-V4\.1-Flash-1214/);
      assert.doesNotMatch(copy, /DeepSeek-V4\.1-Flash-1017/);
    }
    assert.match(chat.body[locale], /2026-10-17[^\n]*DeepSeek-V4\.1-Flash-1017[。.]\s*(?:On )?2026-12-14/);
    assert.match(changelog.label[locale], /2026-12-14.*V4\.1-Flash-1214/);
  }
  assert.equal(cny!.table!.columns.length, 6);
  assert.equal(usd!.table!.columns.length, 5);
  assert.deepEqual(cny!.table!.rows.map((row) => row.map((cell) => cell.zh)), [
    ['deepseek-flash / DeepSeek-V4.1-Flash-1214', '空闲', '0.02 元', '1 元', '4 元', '2500'],
    ['deepseek-flash / DeepSeek-V4.1-Flash-1214', '高峰', '0.04 元', '2 元', '8 元', '2500'],
    ['deepseek-v4-pro / DeepSeek-V4-Pro-0813', '空闲', '0.15 元', '4.5 元', '13.5 元', '500'],
    ['deepseek-v4-pro / DeepSeek-V4-Pro-0813', '高峰', '0.30 元', '9.0 元', '27.0 元', '500'],
  ]);
  assert.deepEqual(usd!.table!.rows.map((row) => row.map((cell) => cell.zh)), [
    ['deepseek-flash / DeepSeek-V4.1-Flash-1214', '空闲（off-peak）', '$0.003', '$0.15', '$0.60'],
    ['deepseek-flash / DeepSeek-V4.1-Flash-1214', '高峰（peak）', '$0.006', '$0.30', '$1.20'],
    ['deepseek-v4-pro / DeepSeek-V4-Pro-0813', '空闲（off-peak）', '$0.022', '$0.66', '$1.98'],
    ['deepseek-v4-pro / DeepSeek-V4-Pro-0813', '高峰（peak）', '$0.044', '$1.32', '$3.96'],
  ]);
  for (const section of guide.sections) {
    if (!section.table) continue;
    for (const row of section.table.rows) assert.equal(row.length, section.table.columns.length);
  }

  const zhLinks = new Set(guide.relatedLinks?.map((link) => link.url.zh));
  for (const path of [
    '/zh/providers/deepseek',
    '/zh/compare/plans/deepseek-v4-pro',
    '/zh/compare/plans/deepseek-v4.1-flash',
    '/zh/models/deepseek-v4-pro',
    '/zh/models/deepseek-v4.1-flash',
    '/zh/voice-models/deepseek-tts',
    '/zh/voice-models/deepseek-asr',
    '/zh/guides',
  ]) assert.ok(zhLinks.has(path), path);
  for (const link of guide.relatedLinks ?? []) {
    assert.match(link.url.zh, /^\/zh\//);
    assert.match(link.url.en, /^\/en\//);
    assert.equal(link.url.en, link.url.zh.replace(/^\/zh\//, '/en/'));
  }

  for (const locale of ['en', 'zh'] as const) {
    const metadata = buildMetadata({
      locale,
      path: `/guides/${guide.slug}`,
      title: { en: `${guide.title.en} | aiplans.dev`, zh: `${guide.title.zh} | aiplans.dev` },
      description: guide.description,
    });
    assert.equal(metadata.description, guide.description[locale]);
    assert.equal(metadata.openGraph?.description, guide.description[locale]);
    assert.equal(metadata.twitter?.description, guide.description[locale]);
    assert.equal(metadata.alternates?.canonical, `https://aiplans.dev/${locale}/guides/${guide.slug}`);
    assert.equal(metadata.alternates?.languages?.['zh-CN'], `https://aiplans.dev/zh/guides/${guide.slug}`);
    assert.equal(metadata.alternates?.languages?.en, `https://aiplans.dev/en/guides/${guide.slug}`);
    assert.equal(typeof metadata.robots === 'object' && metadata.robots?.index, true);
    assert.equal(typeof metadata.robots === 'object' && metadata.robots?.follow, true);
  }
});

test('P1 high-intent guides follow schema, stay factual, and guides/[slug] uses 300s ISR', () => {
  const newSlugs = [
    'llm-document-parsing-token-cost',
    'china-ai-api-providers-guide',
    'ai-coding-subscriptions-china',
  ] as const;

  for (const slug of newSlugs) {
    const guide = PRICING_GUIDES[slug];
    assert.ok(guide, `missing guide ${slug}`);
    assert.equal(guide.slug, slug);
    assert.equal(guide.publishedAt, '2026-12-01');
    assert.equal(guide.updatedAt, '2026-12-01');
    assert.equal(guide.reviewedAt, '2026-12-01');
    assert.ok(guide.sections.length >= 4, `${slug} sections`);
    assert.ok((guide.faqs?.length ?? 0) >= 4, `${slug} faqs`);
    assert.ok((guide.sources?.length ?? 0) >= 3, `${slug} sources`);
    assert.ok((guide.relatedLinks?.length ?? 0) >= 4, `${slug} relatedLinks`);
    assert.ok(STATIC_PATHS.some((entry) => entry.path === `/guides/${slug}`), `${slug} in sitemap`);
    for (const link of guide.relatedLinks ?? []) {
      assert.match(link.url.en, /^\/en\//);
      assert.match(link.url.zh, /^\/zh\//);
      assert.equal(link.url.en, link.url.zh.replace(/^\/zh\//, '/en/'));
    }
  }

  assert.notEqual(PRICING_GUIDES['llm-document-parsing-token-cost'].priceTable, false);
  assert.match(JSON.stringify(PRICING_GUIDES['llm-document-parsing-token-cost']), /toolkit\.fun\/document-to-markdown/);
  assert.notEqual(PRICING_GUIDES['china-ai-api-providers-guide'].priceTable, false);
  assert.equal(PRICING_GUIDES['ai-coding-subscriptions-china'].priceTable, false);

  const guidePage = readFileSync(new URL('../app/[locale]/guides/[slug]/page.tsx', import.meta.url), 'utf8');
  assert.match(guidePage, /export const revalidate = 300;/);
  assert.match(guidePage, /export function generateStaticParams\(\)/);
  assert.doesNotMatch(guidePage, /force-dynamic/);
});

test('P3 wave-3 guides follow bilingual schema, live price table wiring, and sitemap/IndexNow registration', () => {
  const wave3Slugs = [
    'gemini-api-pricing',
    'openrouter-pricing-guide',
    'mcp-agent-api-cost-guide',
  ] as const;

  for (const slug of wave3Slugs) {
    const guide = PRICING_GUIDES[slug];
    assert.ok(guide, `missing guide ${slug}`);
    assert.equal(guide.slug, slug);
    assert.equal(guide.publishedAt, '2026-12-03');
    assert.equal(guide.updatedAt, '2026-12-03');
    assert.equal(guide.reviewedAt, '2026-12-03');
    assert.notEqual(guide.priceTable, false, `${slug} should render live channel table & ToolkitFunCallout`);
    assert.ok(guide.sections.length >= 3, `${slug} sections`);
    assert.ok((guide.faqs?.length ?? 0) >= 3, `${slug} faqs`);
    assert.ok((guide.sources?.length ?? 0) >= 2, `${slug} sources`);
    assert.ok((guide.relatedLinks?.length ?? 0) >= 3, `${slug} relatedLinks`);
    assert.ok(STATIC_PATHS.some((entry) => entry.path === `/guides/${slug}`), `${slug} in sitemap`);
    for (const link of guide.relatedLinks ?? []) {
      assert.match(link.url.en, /^\/en\//);
      assert.match(link.url.zh, /^\/zh\//);
      assert.equal(link.url.en, link.url.zh.replace(/^\/zh\//, '/en/'));
    }
  }
  assert.match(JSON.stringify(PRICING_GUIDES['gemini-api-pricing']), /toolkit\.fun\/document-to-markdown/);
  assert.match(JSON.stringify(PRICING_GUIDES['mcp-agent-api-cost-guide']), /toolkit\.fun\/document-to-markdown/);
});
