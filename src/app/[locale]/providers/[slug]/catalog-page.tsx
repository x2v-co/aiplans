import { PlanLimitedTimeOfferMark } from '@/components/plan-limited-time-offer';
import { isMalformedOrJunkModelSlug } from '@/lib/seo-index-policy';
import { derivePlanRegions, chinaAccessMark, formatAvailableIn } from '@/lib/supported-regions';
import { getPlansByProvider } from '@/lib/provider-plans-query';
import { publicModelName, publicProviderDescription } from '@/lib/public-catalog-copy';
import { providerSearchProfile } from '@/lib/provider-search';
import { subscriptionSearchCopy } from '@/lib/subscription-search';
import { formatModelName } from '@/lib/model-names';
import { ProviderPlanPrice, providerPlanPrice } from '@/components/provider-plan-price';
import Link from "next/link";
import { ProviderLogo } from '@/components/provider-logo';
import { AFFILIATE_LINK_REL, affiliateDisclosureText, resolveOutboundLink } from "@/lib/affiliate-links";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, CheckCircle2, SquarePen } from "lucide-react";
import { sql } from "@/lib/db";
import { CurrencyCode } from "@/lib/currency";
import { getPlanYearlyMonthly } from "@/lib/schema-adapters";
import { groupPlansByKind, planKindDescription, planKindIcon, planKindLabel } from "@/lib/plan-kinds";
import { gatewaySubscriptionEconomics, gatewaySubscriptionSummary } from "@/lib/gateway-subscription";
import { describeEconomics, planEconomics, type EconomicPlan } from "@/lib/plan-economics";
import { PlanRate } from "@/components/plan-rate";
import { ChannelTermsBadges } from '@/components/channel-terms-badges';
import { DataTrustLabel, EntitlementLine } from '@/components/data-trust-label';
import { CopilotPlanNotes } from '@/components/copilot-plan-notes';
import { ChatGptVoiceNote } from '@/components/chatgpt-voice-note';
import { ChatGptDotsNote } from '@/components/chatgpt-dots-note';
import { PlanCoverage } from "@/components/plan-coverage";
import { PlanQuotaEstimates } from '@/components/quota-estimates';
import { QuotaBenchBadge } from '@/components/quota-bench-usd';
import { getVerifiedQuotaEstimates } from '@/lib/quota/data';
import { buildMetadata, breadcrumbList, priceItemList, faqPage, SITE_URL, type Locale } from "@/lib/seo";
import { buildProviderCopy, type ProviderCopyPlan } from "@/lib/provider-copy";
import { getTranslations } from 'next-intl/server';
import { getGroupedProducts } from '@/lib/grouped-products';
import { ProviderApiModels } from '@/components/provider-api-models';
import { OpenAIPrivateInferenceNote } from '@/components/openai-private-inference-note';
import { OpenAIChatWorkMergeNote } from '@/components/openai-chat-work-merge-note';
import { ModelLifecycleBadge } from '@/components/model-lifecycle-badge';
import { ProviderOutboundLink } from '@/components/provider-outbound-link';
import { outboundChannelDataset } from '@/lib/funnel-analytics';
import { providerOrganization, providerModelPath } from '@/lib/provider-page';
import type { ProviderRecord } from '@/lib/provider-page';
import { decodeSlugParam } from "@/lib/route-params";
import SiteHeader from '@/components/SiteHeader';
import { CouponBadge } from '@/components/coupon-badge';
import { getActiveCouponMap } from '@/lib/coupons';
import { XUltraQuota } from '@/components/x-ultra-quota';
import { QoderMiniMaxM4FreeNote } from '@/components/qoder-minimax-m4-free-note';
import { QwenTokenPlanNote } from '@/components/qwen-token-plan-note';
import { VolcengineAgentPlanNote } from '@/components/volcengine-agent-plan-note';
import { DoubaoWorkNote } from '@/components/doubao-work-note';
import { BailianDeepSeekFlashNote } from '@/components/bailian-deepseek-flash-note';
import { QwenOmniRealtimeNote } from '@/components/qwen-omni-realtime-note';
import { TogetherDeepSeekFlash1214Note } from '@/components/together-deepseek-flash-1214-note';
import { PerplexityHydra1FlashNote } from '@/components/perplexity-hydra-1-flash-note';
import { MiniMaxM4UsHostingNote } from '@/components/minimax-m4-us-hosting-note';
import { guideForProviderSlug, PRICING_GUIDES } from '@/lib/pricing-guides';
import {
  featureLooksEstimated,
  isTrustProviderSlug,
  planCreditTrust,
  planEntitlementTrust,
  planPriceTrust,
  reviewedPlanSource,
} from '@/lib/data-trust';
import { buildProviderPricingCopy } from '@/lib/pricing-seo';
import { getProviderSeoPlans } from '@/lib/pricing-seo-data';
import { FeaturedProviderPairs } from '@/components/featured-provider-pairs';
import { getCachedWhitelistProviderPairsForProvider } from '@/lib/compare-provider-pairs-cache';


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug: rawProvider } = await params;
  const providerSlug = decodeSlugParam(rawProvider);
  const [provider] = await sql<Array<Pick<ProviderRecord, 'id' | 'name'>>>`
    SELECT id, name
    FROM providers
    WHERE slug = ${providerSlug}
    LIMIT 1
  `;
  // Unknown slug has to 404 here rather than in the page body, and no
  // loading.tsx may be added above this route — see the longer note in
  // models/[slug]/page.tsx. An ancestor Suspense boundary flushes the shell
  // first, which turns the page's own notFound() into a 200 soft 404.
  if (!provider) notFound();
  const providerName = provider.name ?? providerSlug;
  const plans = await getProviderSeoPlans(provider.id);
  const en = buildProviderPricingCopy(providerName, plans, 'en', undefined, providerSlug);
  const zh = buildProviderPricingCopy(providerName, plans, 'zh', undefined, providerSlug);
  return buildMetadata({
    locale: (locale === 'zh' ? 'zh' : 'en') as Locale,
    path: `/providers/${encodeURIComponent(providerSlug)}`,
    title: { en: en.title, zh: zh.title },
    description: { en: en.description, zh: zh.description },
  });
}

export default async function ProviderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ period?: string }>;
}) {
  const { locale, slug: rawProvider } = await params;
  const providerSlug = decodeSlugParam(rawProvider);
  const { period } = await searchParams;
  const showYearly = period === 'yearly';
  const [data, couponByProvider] = await Promise.all([
    getPlansByProvider(providerSlug, { includePriceOffers: true }),
    getActiveCouponMap('plan'),
  ]);

  if (!data) {
    notFound();
  }

  const { provider, models: rawModels, plans, comparisons } = data;
  // Filter scraper artifacts (Gemini *link, glued slugs, junk rows), but keep
  // unmerged duplicate rows so provider-specific channel prices remain visible
  // until DB rows are merged (see duplicate-model-slugs.ts).
  const models = rawModels.filter((model) => !isMalformedOrJunkModelSlug(model.slug));
  const searchProfile = providerSearchProfile(providerSlug, provider.name, locale === 'zh' ? 'zh' : 'en');
  const now = new Date();
  const [rawApiModels, t, quotaEstimates, providerComparePairs] = await Promise.all([
    getGroupedProducts(null, provider.id, now),
    getTranslations({ locale, namespace: 'providerPage' }),
    getVerifiedQuotaEstimates(plans.map(plan => plan.slug)),
    getCachedWhitelistProviderPairsForProvider(providerSlug, 6),
  ]);
  const apiModels = rawApiModels.filter((model) => !isMalformedOrJunkModelSlug(model.slug));
  const providerCoupons = couponByProvider[providerSlug] ?? [];
  const guideSlug = guideForProviderSlug(providerSlug);
  const claimIssueUrl = `https://github.com/x2v-co/aiplans/issues/new?template=provider-listing.yml&title=${encodeURIComponent(`Provider listing: ${provider.name}`)}&provider_name=${encodeURIComponent(provider.name)}&website_url=${encodeURIComponent(provider.website || provider.pricing_url || '')}`;
  const updateMailHref = `mailto:contact@aiplans.dev?subject=${encodeURIComponent(`Provider update: ${provider.name}`)}`;

  // Provider region is only the fallback. Each plan carries its own currency,
  // and a china-region provider can still sell a USD plan (and vice versa),
  // so rendering every price with the provider-level currency mislabels them.
  const currency: CurrencyCode = provider.region === 'china' ? 'CNY' : 'USD';
  const planCurrency = (plan: { currency?: string | null }): CurrencyCode =>
    (plan.currency as CurrencyCode) || currency;

  // Effective unit rates. The lookup is over this provider's own plans, which is
  // exactly the scope relative quotas are quoted in -- Claude Max's "20x Pro"
  // means Anthropic's Pro, so a cross-provider map would resolve nothing extra.
  const planBySlug = new Map(plans.map((p) => [p.slug, p as EconomicPlan]));
  const economicsFor = (plan: EconomicPlan) =>
    describeEconomics(planEconomics(plan, (slug) => planBySlug.get(slug)), locale);

  // Structured data: breadcrumb + ItemList of Offers (one per plan)
  const isZh = locale === 'zh';
  const showTrust = isTrustProviderSlug(provider.slug);
  const planSource = reviewedPlanSource(provider.slug, locale, provider);
  const breadcrumbJson = breadcrumbList([
    { name: isZh ? '首页' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: isZh ? '供应商' : 'Providers', url: `${SITE_URL}/${locale}/providers` },
    { name: provider.name, url: `${SITE_URL}/${locale}/providers/${providerSlug}` },
  ]);
  // This page is a plan comparison, so plans go out as one ItemList of Offers
  // (itemOffered: Service), not one Product per plan. A Product here made
  // Search Console ask for aggregateRating/review, which we do not have and
  // will not invent.
  const pricedPlans = plans
    // Contact-sales rows are omitted rather than emitted with a price.
    // They store price=0 to mean "no public price", so including them would
    // tell search engines that ChatGPT Enterprise and Claude Enterprise are free.
    .filter(p => p.price != null && !p.is_contact_sales);
  const planListJson = pricedPlans.length === 0 ? null : priceItemList(
    isZh ? `${provider.name} 套餐价格` : `${provider.name} plan pricing`,
    pricedPlans.map((p, i) => ({
      position: i + 1,
      name: `${provider.name} ${p.name}`,
      price: p.price as number | string,
      currency: p.currency ?? currency,
      seller: provider.name,
      url: `${SITE_URL}/${locale}/providers/${providerSlug}#${p.slug}`,
      description: p.notes ?? `${provider.name} ${p.name} subscription plan`,
    })),
  );

  // Data-driven summary + FAQ for GEO. Built from the same plan rows the page
  // already renders — no invented facts. The visible FAQ and the FAQPage
  // JSON-LD both source from this so they stay in lockstep.
  const providerCopy = buildProviderCopy(
    {
      name: provider.name,
      type: provider.type,
      region: provider.region,
      access_from_china: provider.access_from_china,
      supported_regions: provider.supported_regions,
      regions_source_url: provider.regions_source_url,
      regions_verified_at: provider.regions_verified_at,
      notes: provider.notes,
      description: publicProviderDescription(provider.description) || null,
      modelCount: models.length,
      // `plans` is the untyped SQL result; annotate the return shape only.
      plans: plans.map((p): ProviderCopyPlan => ({
        name: p.name,
        price: p.price ?? null,
        price_unit: p.price_unit ?? null,
        annual_price: p.annual_price ?? null,
        price_yearly_monthly: getPlanYearlyMonthly(p) ?? null,
        tier: p.tier ?? null,
        plan_kind: p.plan_kind ?? null,
        monthly_message_limit: p.monthly_message_limit ?? null,
        context_window: p.context_window ?? null,
        access_from_china: p.access_from_china ?? null,
        supported_regions: p.supported_regions,
        regions_source_url: p.regions_source_url,
        regions_verified_at: p.regions_verified_at,
        notes: p.notes, last_verified: p.last_verified,
        is_contact_sales: p.is_contact_sales ?? null,
        currency: p.currency ?? null,
      })),
    },
    (isZh ? 'zh' : 'en') as Locale,
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-zinc-50 dark:from-black dark:to-zinc-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbJson }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPage(providerCopy.faqs) }} />
      {planListJson && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: planListJson }} />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: providerOrganization(provider, locale) }} />
      <SiteHeader locale={locale} />

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-zinc-500 mb-6">
          <Link href={`/${locale}/providers`} className="flex items-center gap-1 hover:text-blue-600">
            <ArrowLeft className="w-4 h-4" /> {t('backToProviders')}
          </Link>
        </div>

        {/* Provider Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <ProviderLogo provider={provider} size={64} />
              <div>
                <h1 className="text-3xl font-bold">{searchProfile.name} {isZh ? '价格与套餐' : 'Pricing & Plans'}</h1>
                {publicProviderDescription(provider.description) && (
                  <p className="mt-2 max-w-3xl break-words text-zinc-600 dark:text-zinc-400">
                    {publicProviderDescription(provider.description)}
                  </p>
                )}
                <div className="mt-3">
                  <ProviderOutboundLink url={provider.website} providerSlug={providerSlug} locale={locale} label={t('website')} channelType={provider.type} />
                </div>
                <p className="text-zinc-700 dark:text-zinc-300 mt-2 max-w-3xl leading-relaxed">
                  {providerCopy.summary}
                </p>
                {providerCoupons.length > 0 && (
                  <div className="mt-3">
                    <CouponBadge
                      coupons={providerCoupons}
                      locale={locale}
                      placement="provider"
                      channelSlug={providerSlug}
                      channelType={provider.type}
                      size="sm"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <section className="mb-8 max-w-4xl" aria-labelledby="provider-pricing-guide">
          <h2 id="provider-pricing-guide" className="text-xl font-bold">{isZh ? `${searchProfile.name} API 费用、订阅与免费额度怎么选？` : `${searchProfile.name} API costs, subscriptions and free allowances`}</h2>
          <p className="mt-3 leading-7 text-zinc-600 dark:text-zinc-400">{searchProfile.guidance}</p>
          <nav className="mt-4 flex flex-wrap gap-4" aria-label={isZh ? '价格与套餐入口' : 'Pricing and plan links'}>
            <Link href="#provider-api-heading" className="text-blue-600 hover:underline">{searchProfile.name} {isZh ? 'API 价格' : 'API pricing'}</Link>
            <Link href="#provider-plans-heading" className="text-blue-600 hover:underline">{searchProfile.name} {isZh ? '套餐价格与计费方式' : 'plan prices & billing options'}</Link>
            <Link href={`/${locale}/calculator`} className="text-blue-600 hover:underline">{isZh ? 'API 用量成本计算器' : 'API usage cost calculator'}</Link>
            {guideSlug && <Link href={`/${locale}/guides/${guideSlug}`} className="text-blue-600 hover:underline">{PRICING_GUIDES[guideSlug].title[isZh ? 'zh' : 'en']}</Link>}
          </nav>
        </section>

        {providerSlug === 'xai' && <XUltraQuota locale={locale} />}
        {providerSlug === 'qoder' && <QoderMiniMaxM4FreeNote locale={locale} now={now} />}
        {providerSlug === 'qwen' && <QwenTokenPlanNote locale={locale} />}
        {providerSlug === 'volcengine' && <VolcengineAgentPlanNote locale={locale} />}
        {(providerSlug === 'volcengine' || providerSlug === 'seed') && <DoubaoWorkNote locale={locale} />}

        {comparisons.length > 0 && (
          <section aria-labelledby="provider-subscriptions-heading" className="mb-10 rounded-xl border p-6">
            <h2 id="provider-subscriptions-heading" className="text-xl font-bold">
              {isZh ? `${provider.name} 模型订阅套餐对比` : `${provider.name} model subscription plans`}
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              {isZh ? '想按月订阅使用某个模型？查看包含该模型的跨供应商套餐，比较价格、额度与使用限制。第三方套餐不等于原厂会员；API 按量费用另列于下方。'
                : 'Looking for a monthly model subscription? Compare plans across providers by price, quota and usage limits. Third-party plans are distinct from the creator’s own membership; pay-as-you-go API prices are listed below.'}
            </p>
            <ul className="mt-4 grid gap-3 md:grid-cols-2">
              {comparisons.map(model => (
                <li key={model.slug}>
                  <Link className="text-blue-600 hover:underline" href={`/${locale}/compare/plans/${encodeURIComponent(model.slug)}`}>
                    {subscriptionSearchCopy(model.slug, formatModelName(model.name), locale).linkLabel} →
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="provider-api-heading" className="mb-10">
          <h2 id="provider-api-heading" className="mb-4 text-2xl font-bold">{t('api')}</h2>
          <div className="mb-5 flex flex-wrap gap-4">
            <ProviderOutboundLink url={provider.api_docs_url} providerSlug={providerSlug} locale={locale} label={t('apiDocs')} channelType={provider.type} />
            <ProviderOutboundLink url={provider.pricing_url} providerSlug={providerSlug} locale={locale} label={t('pricing')} channelType={provider.type} />
            <ProviderOutboundLink url={provider.console_url} providerSlug={providerSlug} locale={locale} label={t('console')} channelType={provider.type} />
          </div>
          {providerSlug === 'openai' && <OpenAIPrivateInferenceNote locale={locale} />}
          {providerSlug === 'together-ai' && <TogetherDeepSeekFlash1214Note locale={locale} />}
          {providerSlug === 'perplexity' && <PerplexityHydra1FlashNote locale={locale} />}
          {providerSlug === 'minimax-global' && <MiniMaxM4UsHostingNote locale={locale} />}
          {providerSlug === 'qwen' && <QwenOmniRealtimeNote locale={locale} />}
          {providerSlug === 'qwen' && <BailianDeepSeekFlashNote locale={locale} />}
          <ProviderApiModels products={apiModels} locale={locale} now={now} />
        </section>

        {showTrust && (
          <p className="mb-5 max-w-4xl text-sm text-zinc-600 dark:text-zinc-300">
            {isZh
              ? '本页属于根据首页热门入口选取的核验页面。每条套餐标价和权益都标出来源、适用条件、最近核验时间，以及是否过期或估算。估算不是确定权益。'
              : 'This page was selected for review using homepage popular entries. Each plan price and entitlement shows its source, conditions, last verification, and whether it is expired or an estimate. Estimates are not confirmed entitlements.'}
          </p>
        )}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <h2 id="provider-plans-heading" className="text-2xl font-bold">{searchProfile.name} {isZh ? '套餐价格与计费方式' : 'plan prices & billing options'}</h2>
          <div className="flex items-center gap-2 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
            <Link href={`/${locale}/providers/${providerSlug}`} className={`rounded-md px-4 py-2 text-sm font-medium ${!showYearly ? 'bg-white shadow-sm dark:bg-zinc-700' : 'text-zinc-500'}`}>
              {t('monthly')}
            </Link>
            <Link href={`/${locale}/providers/${providerSlug}?period=yearly`} className={`rounded-md px-4 py-2 text-sm font-medium ${showYearly ? 'bg-white shadow-sm dark:bg-zinc-700' : 'text-zinc-500'}`}>
              {t('yearly')}
            </Link>
          </div>
        </div>

        {providerSlug === 'openai' && <OpenAIChatWorkMergeNote locale={locale} />}

        {/* Plans, grouped by product line. Two plans are only alternatives to
            each other when they share a plan_kind, so each kind gets its own
            section rather than one undifferentiated grid. */}
        {plans.length > 0 ? (
          <div className="mb-8">
            {groupPlansByKind(plans, (p) => p.plan_kind).map(({ kind, plans: kindPlans }) => (
              <section key={kind} className="mb-10 last:mb-0">
                <div className="mb-4">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <span aria-hidden="true">{planKindIcon(kind)}</span>
                    {planKindLabel(kind, locale)}
                    <Badge variant="outline">
                      {isZh ? `${kindPlans.length} 个套餐` : `${kindPlans.length} ${kindPlans.length === 1 ? 'plan' : 'plans'}`}
                    </Badge>
                  </h2>
                  <p className="text-sm text-zinc-500 mt-1">
                    {planKindDescription(kind, locale)}
                  </p>
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {kindPlans.map((plan) => {
                    // Expiry takes priority even outside the selected trust-label pages.
                    const priceTrust = planPriceTrust({ ...plan, ...providerPlanPrice(plan, showYearly) }, planSource, locale, now, provider.slug);
                    const isPopular = plan.tier === 'pro' && !priceTrust.flags.expired;
                    return (
                <Card key={plan.id} id={plan.slug} className={isPopular ? 'border-blue-500' : ''}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <CardTitle>{plan.name}</CardTitle>
                      {isPopular && (
                        <Badge className="bg-blue-600">{isZh ? '热门' : 'Popular'}</Badge>
                      )}
                    </div>
                    <CardDescription>
                      {/* The section heading already states the product line,
                          so the card says who the plan is for -- which is all
                          `tier` means now that plan_kind carries the rest. */}
                      {plan.tier == null
                        ? (isZh ? '档位未知' : 'Tier unknown')
                        : plan.tier === 'team'
                        ? (isZh ? '团队（按席位）' : 'Team, per seat')
                        : plan.tier === 'enterprise'
                          ? (isZh ? '企业版' : 'Enterprise')
                          : plan.price === 0
                            ? (isZh ? '免费额度' : 'Free tier')
                            : (isZh ? '个人版' : 'Individual')}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="mb-4">
                      <ProviderPlanPrice plan={plan} showYearly={showYearly} currency={planCurrency(plan)} locale={locale} now={now} />
                      <PlanLimitedTimeOfferMark plan={{ ...plan, providers: { slug: providerSlug, region: provider.region } }} locale={locale} now={now} yearly={showYearly} />
                      {showTrust && (
                        <DataTrustLabel fact={priceTrust} locale={locale} />
                      )}
                      <div className="mt-1"><QuotaBenchBadge planSlug={plan.slug} locale={locale} /></div>
                    </div>

                    {typeof plan.notes === 'string' && plan.notes.startsWith('[needs-verification]') && (
                      <p className="mb-3 text-xs text-amber-700 dark:text-amber-400">
                        {t('needsVerification')}
                      </p>
                    )}
                    {plan.legacy_ends_on && <p className="mb-4 text-sm text-amber-700 dark:text-amber-400">
                      {isZh ? '旧套餐，宽限期截止：' : 'Legacy tier; grace period ends: '}{plan.legacy_ends_on}
                    </p>}
                    {plan.monthly_api_credit_status === 'needs-verification' && <div className="mb-4 text-sm text-amber-700 dark:text-amber-400">
                      <p>
                        {isZh ? '包含每月 API 额度；具体金额待核验。' : 'Includes monthly API credit; amount needs verification.'}{' '}
                        <a href="https://claude.com/pricing" target="_blank" rel="noreferrer" className="underline">{isZh ? '官方定价' : 'Official pricing'}</a>
                      </p>
                      {showTrust && <DataTrustLabel fact={planCreditTrust(planSource, locale, now)} locale={locale} />}
                    </div>}

                    {/* Effective unit rate, directly under the headline price:
                        the two answer "what does it cost" and "what does that
                        buy", and separating them invites reading one alone. */}
                    <div className="mb-4 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/60">
                      <PlanRate display={economicsFor(plan as EconomicPlan)} locale={locale} />
                    </div>

                    {(() => {
                      const gateway = gatewaySubscriptionEconomics(plan);
                      return gateway ? (
                        <ul className="mb-4 space-y-1 text-sm text-zinc-600 dark:text-zinc-300">
                          {gatewaySubscriptionSummary(gateway, locale).map((line) => <li key={line}>{line}</li>)}
                        </ul>
                      ) : null;
                    })()}

                    {Array.isArray(plan.features) && (
                      <ul className="space-y-2 mb-4">
                        {plan.features.filter((feature): feature is string => typeof feature === 'string').slice(0, 4).map((feature, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-sm">
                            {!(showTrust && featureLooksEstimated(feature)) && (
                              <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                            )}
                            <span>{showTrust ? <EntitlementLine text={feature} locale={locale} /> : feature}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <CopilotPlanNotes slug={plan.slug} notes={plan.notes} />
                    <ChatGptVoiceNote slug={plan.slug} locale={locale} />
                    <ChatGptDotsNote slug={plan.slug} locale={locale} />
                    <PlanQuotaEstimates estimates={quotaEstimates} planSlug={plan.slug} locale={locale} showTrust={showTrust} />
                    <Separator className="my-4" />

                    <div className="space-y-2 text-sm">
                      <ChannelTermsBadges terms={plan} />
                      <PlanCoverage coverage={plan.third_party_coverage} note={plan.third_party_coverage_note} locale={locale} />
                      {plan.monthly_message_limit !== null && (
                        <div className="flex justify-between">
                          <span className="text-zinc-500">{isZh ? '消息数' : 'Messages'}</span>
                          <span>{plan.monthly_message_limit === 0 ? (isZh ? '无限' : 'Unlimited') : `${plan.monthly_message_limit}${isZh ? '/月' : '/month'}`}</span>
                        </div>
                      )}
                      {plan.context_window && (
                        <div className="flex justify-between">
                          <span className="text-zinc-500">{isZh ? '上下文' : 'Context'}</span>
                          <span>{plan.context_window.toLocaleString()} tokens</span>
                        </div>
                      )}
                      {plan.rate_limit && (
                        <div className="flex justify-between">
                          <span className="text-zinc-500">{isZh ? '速率限制' : 'Rate Limit'}</span>
                          <span>{plan.rate_limit}/min</span>
                        </div>
                      )}
                      {isZh && <div className="flex justify-between">
                        <span className="text-zinc-500">中国大陆支持</span>
                        <span>{chinaAccessMark(derivePlanRegions(plan, provider))}</span>
                      </div>}
                      {!isZh && formatAvailableIn(derivePlanRegions(plan, provider), { locale }) && (
                        <div className="text-xs text-zinc-500">Available in: <a href={derivePlanRegions(plan, provider).sourceUrl!} target="_blank" rel="noopener noreferrer" className="underline">{formatAvailableIn(derivePlanRegions(plan, provider), { locale })}</a></div>
                      )}
                      {showTrust && (
                        <DataTrustLabel fact={planEntitlementTrust(plan, planSource, locale, now)} locale={locale} />
                      )}
                    </div>

                    {(() => {
                      const rawHref = provider.pricing_url || provider.invite_url || provider.website;
                      const outbound = rawHref ? resolveOutboundLink(rawHref, providerSlug) : null;
                      if (!outbound) return null;
                      const rel = outbound.affiliate
                        ? AFFILIATE_LINK_REL
                        : provider.invite_url && rawHref === provider.invite_url
                          ? 'noopener noreferrer sponsored'
                          : 'noopener noreferrer';
                      return (
                        <>
                          <a
                            href={outbound.href}
                            target="_blank"
                            rel={rel}
                            className="mt-4 block w-full text-center rounded-md bg-blue-600 text-white px-4 py-2 text-sm font-medium hover:bg-blue-700 transition-colors"
                            {...outboundChannelDataset({ channelSlug: providerSlug, channelType: provider.type })}
                          >
                            {plan.is_contact_sales
                              ? (isZh ? '联系销售 →' : 'Contact Sales →')
                              : (isZh ? '去订阅 →' : 'Subscribe →')}
                          </a>
                          {outbound.affiliate && (
                            <p className="mt-2 text-xs text-zinc-500">
                              {affiliateDisclosureText(isZh ? 'zh' : 'en')}{' '}
                              <Link href={`/${isZh ? 'zh' : 'en'}/disclosure`} className="underline">{isZh ? '披露说明' : 'Disclosure'}</Link>
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </CardContent>
                </Card>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-zinc-500">
                {isZh ? '该厂商暂无套餐数据。' : 'No plans available for this provider yet.'}
              </p>
            </CardContent>
          </Card>
        )}

        <section className="mt-12 rounded-2xl border bg-white p-6 shadow-sm dark:bg-zinc-950">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-xl font-bold">
                {isZh ? '代表这个供应商？' : 'Represent this provider?'}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {isZh
                  ? '提交价格更新、认领联系方式，或提供 aiplans.dev 用户专属优惠。我们会标记已验证信息，并保持价格比较中立透明。'
                  : 'Submit pricing updates, claim official contact details, or add an exclusive offer for aiplans.dev users. Verified data is labeled, and comparisons stay neutral.'}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <a
                href={resolveOutboundLink(claimIssueUrl)?.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
              >
                <SquarePen className="h-4 w-4" />
                {isZh ? '提交更新' : 'Submit update'}
              </a>
              <a
                href={resolveOutboundLink(updateMailHref)?.href}
                className="inline-flex items-center justify-center rounded-md border bg-white px-4 py-2 text-sm font-medium transition-colors hover:bg-zinc-50 dark:bg-zinc-950 dark:hover:bg-zinc-900"
              >
                {isZh ? '邮件联系' : 'Email us'}
              </a>
            </div>
          </div>
        </section>

        {/* FAQ — visible mirror of the FAQPage JSON-LD, sourced from the
            same data-driven providerCopy so the two never drift apart. */}
        {providerCopy.faqs.length > 0 && (
          <section className="mt-12">
            <h2 className="text-xl font-bold mb-4">
              {isZh ? '常见问题' : 'Frequently asked questions'}
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              {providerCopy.faqs.map((faq, i) => (
                <Card key={i}>
                  <CardContent className="py-4">
                    <h3 className="font-semibold mb-1">{faq.question}</h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {faq.answer}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {guideSlug && (
          <section className="mt-8 border-y py-7">
            <p className="text-sm font-medium text-blue-600">{isZh ? '相关价格研究' : 'Related pricing research'}</p>
            <h2 className="mt-2 text-xl font-bold">{PRICING_GUIDES[guideSlug].title[isZh ? 'zh' : 'en']}</h2>
            <Link href={`/${locale}/guides/${guideSlug}`} className="mt-3 inline-flex text-sm font-medium text-blue-600 hover:underline">
              {isZh ? '阅读完整指南 →' : 'Read the full guide →'}
            </Link>
          </section>
        )}

        {/* Popular API Provider Comparisons (authoritative cached whitelist only) */}
        {providerComparePairs.length > 0 && (
          <FeaturedProviderPairs
            locale={locale}
            pairs={providerComparePairs}
            heading={isZh ? `${provider.name} 热门渠道对比` : `Popular ${provider.name} provider comparisons`}
          />
        )}

        {/* Models Section */}
        {models.length > 0 && (
          <div className="mt-8">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              {t('models')}
              <Badge variant="outline">{models.length}</Badge>
            </h2>
            <div className="grid md:grid-cols-3 lg:grid-cols-4 gap-4">
              {models.map((model) => (
                <Link key={model.id} href={`/${locale}${providerModelPath(model.slug, model.model_category)}`}>
                  <Card className="hover:shadow-md transition-shadow cursor-pointer">
                    <CardContent className="py-4">
                      <h3 className="font-medium">{publicModelName(model.name)}</h3>
                      {model.shutdown_date && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <ModelLifecycleBadge shutdownDate={model.shutdown_date} replacement={model.replacement_model} />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

