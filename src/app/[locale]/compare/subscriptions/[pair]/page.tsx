import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Gauge,
  Globe,
  HelpCircle,
  Layers,
  Scale,
  Sparkles,
} from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AFFILIATE_LINK_REL,
  affiliateDisclosureText,
  getServerAffiliateConfig,
  resolveOutboundLink,
  type AffiliateConfig,
} from '@/lib/affiliate-links';
import {
  buildPlanPairComparison,
  generateWhitelistPlanPairs,
  getRelatedPlanPairs,
  parseSubscriptionPairSlug,
  type PlanComparisonSide,
} from '@/lib/compare-plan-pairs';
import { formatPrice, type CurrencyCode } from '@/lib/currency';
import { outboundChannelDataset } from '@/lib/funnel-analytics';
import { getPlans } from '@/lib/plans';
import { getProviderLogoFallback, getProviderLogoSrc } from '@/lib/provider-branding';
import { getProviderVisitRel, getProviderVisitUrl } from '@/lib/provider-links';
import { getVerifiedQuotaEstimates } from '@/lib/quota/data';
import { decodeSlugParam } from '@/lib/route-params';
import { breadcrumbList, buildMetadata, faqPage, SITE_NAME, SITE_URL, type Locale } from '@/lib/seo';

export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

function formatMoney(value: number | null, currency: CurrencyCode, locale: Locale): string {
  if (value == null) return '—';
  return formatPrice(value, currency, locale);
}

function formatMultipleRange(low: number, high: number, mid: number): string {
  const f = (n: number) => (n >= 10 ? `${Math.round(n)}×` : `${n.toFixed(1)}×`);
  if (Math.round(low) === Math.round(high)) return `≈ ${f(mid)}`;
  return `≈ ${f(low)}–${f(high)}`;
}

/**
 * Request-deduplicated loader shared between `generateMetadata` and the page
 * body so a single render queries Postgres only once.
 */
const resolveSubscriptionPairRequest = cache(async (rawLocale: string, rawPair: string) => {
  const locale: Locale = rawLocale === 'zh' ? 'zh' : 'en';
  const decoded = decodeSlugParam(rawPair);
  const plans = await getPlans({ includeModels: true });
  const bySlug = new Map(plans.map((plan) => [plan.slug, plan]));
  const parsed = parseSubscriptionPairSlug(decoded, new Set(bySlug.keys()));
  if (!parsed) notFound();

  const planA = bySlug.get(parsed.ordered[0]);
  const planB = bySlug.get(parsed.ordered[1]);
  if (!planA || !planB) notFound();

  if (!parsed.isCanonicalOrder) {
    permanentRedirect(`/${locale}/compare/subscriptions/${encodeURIComponent(parsed.canonicalPair)}`);
  }

  const whitelistPairs = generateWhitelistPlanPairs(plans);
  const isWhitelisted = whitelistPairs.some((pair) => pair.pairSlug === parsed.canonicalPair);

  return { locale, plans, parsed, planA, planB, whitelistPairs, isWhitelisted };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; pair: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, pair: rawPair } = await params;
  const { locale, plans, parsed, planA, planB, isWhitelisted } = await resolveSubscriptionPairRequest(rawLocale, rawPair);
  const comparison = buildPlanPairComparison(planA, planB, locale, { allPlans: plans });
  const nameA = comparison.sideA.displayName;
  const nameB = comparison.sideB.displayName;
  const priceA = formatMoney(comparison.sideA.monthlyPriceUsd, 'USD', locale);
  const priceB = formatMoney(comparison.sideB.monthlyPriceUsd, 'USD', locale);

  return buildMetadata({
    locale,
    path: `/compare/subscriptions/${parsed.canonicalPair}`,
    // Indexable set strictly matches the curated sitemap whitelist; other valid pairs stay 200 (noindex, follow).
    noindex: !isWhitelisted,
    title: {
      en: `${nameA} vs ${nameB}: Price, Quota-Bench Multiple & Models | ${SITE_NAME}`,
      zh: `${nameA} vs ${nameB}：月费差价、实测额度倍数与模型对比 | ${SITE_NAME}`,
    },
    description: {
      en: `Compare ${nameA} (${priceA}/mo) vs ${nameB} (${priceB}/mo): annual discounts, included models, quota-bench measured API multiples, and China access.`,
      zh: `全面对比 ${nameA}（约 ${priceA}/月）与 ${nameB}（约 ${priceB}/月）：月费/年付差价、主力模型阵容、quota-bench 实测月费倍数及中国大陆订阅支付可用性。`,
    },
  });
}

function renderEconomicsText(side: PlanComparisonSide): string {
  const e = side.economics;
  switch (e.kind) {
    case 'rate':
      return `${e.basis} (${e.rate})${e.caveat ? ` · ${e.caveat}` : ''}`;
    case 'ratios':
      return e.items.join(' · ') || e.label;
    case 'allowances':
      return e.items.join(' · ') || e.label;
    case 'note':
      return e.text;
  }
}

function PlanSideCard({
  side,
  locale,
  isCheaperMonthly,
  affiliateConfig,
}: {
  side: PlanComparisonSide;
  locale: Locale;
  isCheaperMonthly: boolean;
  affiliateConfig: AffiliateConfig;
}) {
  const isZh = locale === 'zh';
  const rawHref = getProviderVisitUrl(side.plan.provider ?? undefined, 'plan');
  const outbound = resolveOutboundLink(rawHref, side.providerSlug, affiliateConfig);
  const logoSrc = getProviderLogoSrc(side.plan.provider ?? undefined);

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {logoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoSrc}
                alt={side.providerName}
                className="h-9 w-9 shrink-0 rounded object-contain"
              />
            ) : (
              <span className="text-2xl" aria-hidden="true">
                {getProviderLogoFallback(side.plan.provider ?? undefined, '💳')}
              </span>
            )}
            <div className="min-w-0">
              <CardTitle className="text-xl leading-tight">{side.displayName}</CardTitle>
              <CardDescription className="mt-0.5">
                {side.providerSlug ? (
                  <Link href={`/${locale}/providers/${side.providerSlug}`} className="hover:text-blue-600 hover:underline">
                    {side.providerName}
                  </Link>
                ) : (
                  side.providerName
                )}
                {' · '}
                {side.planKindLabel}
              </CardDescription>
            </div>
          </div>
          {isCheaperMonthly && (
            <Badge className="shrink-0 bg-emerald-600 text-white">
              {isZh ? '月费更低' : 'Lower monthly'}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="rounded-md bg-zinc-50 p-3.5 dark:bg-zinc-900">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold tabular-nums">
              {side.monthlyPriceNative != null
                ? formatMoney(side.monthlyPriceNative, side.currency, locale)
                : '—'}
            </span>
            <span className="text-sm text-zinc-500">{isZh ? '/ 月' : '/ month'}</span>
          </div>
          {side.currency !== 'USD' && side.monthlyPriceUsd != null && (
            <p className="mt-1 text-xs text-zinc-500">
              {isZh
                ? `折合约 ${formatMoney(side.monthlyPriceUsd, 'USD', locale)} / 月`
                : `Approx. ${formatMoney(side.monthlyPriceUsd, 'USD', locale)} / mo`}
            </p>
          )}
          {side.annualPriceNative != null && (
            <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {isZh
                ? `年付 ${formatMoney(side.annualPriceNative, side.currency, locale)}/年${side.annualSavingsPct ? `（省约 ${side.annualSavingsPct}%）` : ''}`
                : `Annual: ${formatMoney(side.annualPriceNative, side.currency, locale)}/yr${side.annualSavingsPct ? ` (save ~${side.annualSavingsPct}%)` : ''}`}
            </p>
          )}
        </div>

        {side.quotaBench && (
          <div className="rounded-md border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900 dark:bg-blue-950/30">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-blue-800 dark:text-blue-300">
              <span className="inline-flex items-center gap-1">
                <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                {isZh ? 'quota-bench 实测月费倍数' : 'Quota-Bench fee multiple'}
              </span>
              <span className="text-sm font-bold tabular-nums">
                {formatMultipleRange(
                  side.quotaBench.monthlyMultipleLow,
                  side.quotaBench.monthlyMultipleHigh,
                  side.quotaBench.monthlyMultipleMid,
                )}
              </span>
            </div>
            <p className="mt-1 text-xs text-blue-900/80 dark:text-blue-200/80">
              {isZh
                ? `折合约 $${Math.round(side.quotaBench.monthlyUsdLow).toLocaleString('en-US')}–$${Math.round(side.quotaBench.monthlyUsdHigh).toLocaleString('en-US')}/月 API 标价（测试模型：${side.quotaBench.measuredModel}）`
                : `≈ $${Math.round(side.quotaBench.monthlyUsdLow).toLocaleString('en-US')}–$${Math.round(side.quotaBench.monthlyUsdHigh).toLocaleString('en-US')}/mo list API value (${side.quotaBench.measuredModel})`}
            </p>
          </div>
        )}

        <div className="space-y-2 text-xs text-zinc-600 dark:text-zinc-400">
          {side.monthlyApiCreditUsd != null && (
            <p className="flex items-start gap-1.5">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>
                {isZh
                  ? `附赠月度 API 额度：$${side.monthlyApiCreditUsd}/月`
                  : `Included monthly API credit: $${side.monthlyApiCreditUsd}/mo`}
              </span>
            </p>
          )}
          <p className="flex items-start gap-1.5">
            <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
            <span>{side.chinaAccess.label}</span>
          </p>
        </div>

        {side.includedModels.length > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-medium text-zinc-500">
              {isZh ? `包含主力模型（${side.includedModels.length}）` : `Included models (${side.includedModels.length})`}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {side.includedModels.slice(0, 6).map((model) => (
                <Link
                  key={model.slug}
                  href={`/${locale}/models/${model.slug}`}
                  className="rounded border bg-white px-2 py-0.5 text-xs font-medium text-zinc-700 hover:border-blue-400 hover:text-blue-600 dark:bg-zinc-950 dark:text-zinc-300"
                >
                  {model.name}
                </Link>
              ))}
              {side.includedModels.length > 6 && (
                <span className="self-center text-xs text-zinc-500">
                  +{side.includedModels.length - 6}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="mt-auto pt-2">
          {outbound ? (
            <div className="space-y-1.5">
              <Button asChild className="w-full gap-1.5">
                <a
                  href={outbound.href}
                  target="_blank"
                  rel={outbound.affiliate ? AFFILIATE_LINK_REL : getProviderVisitRel(side.plan.provider ?? undefined, 'plan')}
                  {...outboundChannelDataset({
                    channelSlug: side.providerSlug ?? side.plan.slug,
                    modelSlug: side.plan.slug,
                  })}
                >
                  <span>{isZh ? `前往订阅 ${side.displayName}` : `Subscribe to ${side.displayName}`}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </Button>
              {outbound.affiliate && (
                <p className="text-[11px] leading-snug text-zinc-500">
                  {affiliateDisclosureText(locale)}
                </p>
              )}
            </div>
          ) : side.providerSlug ? (
            <Button asChild variant="outline" className="w-full gap-1.5">
              <Link href={`/${locale}/providers/${side.providerSlug}`}>
                <span>{isZh ? `查看 ${side.providerName} 全部套餐` : `View ${side.providerName} plans`}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export default async function CompareSubscriptionPairPage({
  params,
}: {
  params: Promise<{ locale: string; pair: string }>;
}) {
  const { locale: rawLocale, pair: rawPair } = await params;
  const { locale, plans, parsed, planA, planB, whitelistPairs } = await resolveSubscriptionPairRequest(rawLocale, rawPair);
  const isZh = locale === 'zh';
  const affiliateConfig = getServerAffiliateConfig();

  const quotaEstimates = await getVerifiedQuotaEstimates([planA.slug, planB.slug]);
  const comparison = buildPlanPairComparison(planA, planB, locale, {
    allPlans: plans,
    quotaEstimates,
  });
  const { sideA, sideB } = comparison;
  const relatedPairs = getRelatedPlanPairs([planA.slug, planB.slug], plans, {
    excludePairSlug: parsed.canonicalPair,
    limit: 6,
    whitelistPairs,
  });

  const crumbs = breadcrumbList([
    { name: isZh ? '首页' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: isZh ? '订阅套餐' : 'Plans', url: `${SITE_URL}/${locale}/plans` },
    { name: isZh ? '套餐对比' : 'Compare plans', url: `${SITE_URL}/${locale}/compare/plans` },
    {
      name: `${sideA.displayName} vs ${sideB.displayName}`,
      url: `${SITE_URL}/${locale}/compare/subscriptions/${parsed.canonicalPair}`,
    },
  ]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-zinc-50 dark:from-black dark:to-zinc-950">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: crumbs }} />
      {comparison.faqs.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPage(comparison.faqs) }} />
      )}
      <SiteHeader locale={locale} />

      <main className="container mx-auto max-w-6xl px-4 py-8 md:py-12">
        <nav aria-label={isZh ? '面包屑导航' : 'Breadcrumb'} className="mb-5 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
          <Link href={`/${locale}`} className="hover:text-blue-600 hover:underline">
            {isZh ? '首页' : 'Home'}
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={`/${locale}/plans`} className="hover:text-blue-600 hover:underline">
            {isZh ? '订阅套餐' : 'Plans'}
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={`/${locale}/compare/plans`} className="hover:text-blue-600 hover:underline">
            {isZh ? '套餐对比' : 'Compare plans'}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-zinc-700 dark:text-zinc-300">{sideA.displayName} vs {sideB.displayName}</span>
        </nav>

        <header className="mb-8 max-w-4xl">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1">
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              {isZh ? '订阅套餐对比' : 'Subscription Comparison'}
            </Badge>
            {comparison.quotaBenchComparison.hasAny && (
              <Badge className="gap-1 bg-blue-600 text-white">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                {isZh ? '含 quota-bench 实测倍数' : 'Includes Quota-Bench Multiples'}
              </Badge>
            )}
          </div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            {sideA.displayName} vs {sideB.displayName}
          </h1>
          <p className="mt-3 text-base leading-7 text-zinc-600 dark:text-zinc-400">
            {comparison.verdict.summary}
          </p>
        </header>

        {/* TL;DR Verdict Card */}
        <section className="mb-8 rounded-xl border border-blue-200 bg-blue-50/70 p-5 dark:border-blue-900 dark:bg-blue-950/30" aria-labelledby="tldr-heading">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span id="tldr-heading">{isZh ? '一句话选型结论 (TL;DR)' : 'Quick verdict (TL;DR)'}</span>
          </div>
          <p className="mt-2 text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {comparison.verdict.headline}
          </p>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border bg-white/90 p-3 dark:bg-zinc-900/90">
              <dt className="text-xs text-zinc-500">{isZh ? '月费对比' : 'Monthly price'}</dt>
              <dd className="mt-1 text-sm font-semibold">{comparison.verdict.priceWinnerLabel}</dd>
            </div>
            <div className="rounded-lg border bg-white/90 p-3 dark:bg-zinc-900/90">
              <dt className="text-xs text-zinc-500">{isZh ? '实测月费倍数' : 'Quota-Bench multiple'}</dt>
              <dd className="mt-1 text-sm font-semibold">{comparison.verdict.quotaBenchLabel}</dd>
            </div>
            <div className="rounded-lg border bg-white/90 p-3 dark:bg-zinc-900/90">
              <dt className="text-xs text-zinc-500">{isZh ? '收录模型数' : 'Tracked models'}</dt>
              <dd className="mt-1 text-sm font-semibold">{comparison.verdict.modelsSummaryLabel}</dd>
            </div>
            <div className="rounded-lg border bg-white/90 p-3 dark:bg-zinc-900/90">
              <dt className="text-xs text-zinc-500">{isZh ? '大陆可达性' : 'China access'}</dt>
              <dd className="mt-1 text-sm font-semibold">{comparison.verdict.chinaAccessLabel}</dd>
            </div>
          </dl>
        </section>

        {/* Side-by-side plan cards */}
        <section className="mb-10 grid gap-6 md:grid-cols-2" aria-label={isZh ? '套餐核心参数与直达' : 'Plan overview cards'}>
          <PlanSideCard
            side={sideA}
            locale={locale}
            isCheaperMonthly={comparison.monthlyDiff.cheaper === 'a'}
            affiliateConfig={affiliateConfig}
          />
          <PlanSideCard
            side={sideB}
            locale={locale}
            isCheaperMonthly={comparison.monthlyDiff.cheaper === 'b'}
            affiliateConfig={affiliateConfig}
          />
        </section>

        {/* Detailed comparison matrix */}
        <section className="mb-10" aria-labelledby="matrix-heading">
          <h2 id="matrix-heading" className="mb-4 flex items-center gap-2 text-2xl font-bold">
            <Layers className="h-5 w-5 text-blue-600" aria-hidden="true" />
            {isZh ? '关键维度逐项对比' : 'Side-by-side comparison table'}
          </h2>
          <Card className="overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-44">{isZh ? '对比项' : 'Metric'}</TableHead>
                    <TableHead>{sideA.displayName}</TableHead>
                    <TableHead>{sideB.displayName}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">{isZh ? '官方月费（原币 / USD）' : 'Monthly price (native / USD)'}</TableCell>
                    <TableCell className="font-semibold">
                      {formatMoney(sideA.monthlyPriceNative, sideA.currency, locale)}
                      {sideA.currency !== 'USD' && sideA.monthlyPriceUsd != null && (
                        <span className="ml-1.5 text-xs font-normal text-zinc-500">
                          (≈ {formatMoney(sideA.monthlyPriceUsd, 'USD', locale)})
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-semibold">
                      {formatMoney(sideB.monthlyPriceNative, sideB.currency, locale)}
                      {sideB.currency !== 'USD' && sideB.monthlyPriceUsd != null && (
                        <span className="ml-1.5 text-xs font-normal text-zinc-500">
                          (≈ {formatMoney(sideB.monthlyPriceUsd, 'USD', locale)})
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">{isZh ? '年付价格与折扣' : 'Annual billing & discount'}</TableCell>
                    <TableCell>
                      {sideA.annualPriceNative != null
                        ? `${formatMoney(sideA.annualPriceNative, sideA.currency, locale)} / ${isZh ? '年' : 'yr'}${sideA.annualSavingsPct ? ` (-${sideA.annualSavingsPct}%)` : ''}`
                        : (isZh ? '未公布年付价' : 'Not published')}
                    </TableCell>
                    <TableCell>
                      {sideB.annualPriceNative != null
                        ? `${formatMoney(sideB.annualPriceNative, sideB.currency, locale)} / ${isZh ? '年' : 'yr'}${sideB.annualSavingsPct ? ` (-${sideB.annualSavingsPct}%)` : ''}`
                        : (isZh ? '未公布年付价' : 'Not published')}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">{isZh ? '套餐类别' : 'Plan category'}</TableCell>
                    <TableCell>{sideA.planKindLabel}</TableCell>
                    <TableCell>{sideB.planKindLabel}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="whitespace-normal font-medium">{isZh ? '厂商公开限额 / 单价' : 'Vendor published quota'}</TableCell>
                    <TableCell className="whitespace-normal break-words text-sm">{renderEconomicsText(sideA)}</TableCell>
                    <TableCell className="whitespace-normal break-words text-sm">{renderEconomicsText(sideB)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">
                      <Link href={`/${locale}/quota-bench`} className="text-blue-600 hover:underline">
                        {isZh ? 'quota-bench 实测倍数' : 'Quota-Bench multiple'}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {sideA.quotaBench ? (
                        <div>
                          <div className="font-bold text-blue-700 dark:text-blue-400">
                            {formatMultipleRange(
                              sideA.quotaBench.monthlyMultipleLow,
                              sideA.quotaBench.monthlyMultipleHigh,
                              sideA.quotaBench.monthlyMultipleMid,
                            )}
                          </div>
                          <div className="text-xs text-zinc-500">
                            ≈ ${Math.round(sideA.quotaBench.monthlyUsdLow).toLocaleString('en-US')}–${Math.round(sideA.quotaBench.monthlyUsdHigh).toLocaleString('en-US')}/{isZh ? '月' : 'mo'} ({sideA.quotaBench.measuredModel})
                          </div>
                        </div>
                      ) : (
                        <span className="text-zinc-500">{isZh ? '暂未实测' : 'Not yet measured'}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {sideB.quotaBench ? (
                        <div>
                          <div className="font-bold text-blue-700 dark:text-blue-400">
                            {formatMultipleRange(
                              sideB.quotaBench.monthlyMultipleLow,
                              sideB.quotaBench.monthlyMultipleHigh,
                              sideB.quotaBench.monthlyMultipleMid,
                            )}
                          </div>
                          <div className="text-xs text-zinc-500">
                            ≈ ${Math.round(sideB.quotaBench.monthlyUsdLow).toLocaleString('en-US')}–${Math.round(sideB.quotaBench.monthlyUsdHigh).toLocaleString('en-US')}/{isZh ? '月' : 'mo'} ({sideB.quotaBench.measuredModel})
                          </div>
                        </div>
                      ) : (
                        <span className="text-zinc-500">{isZh ? '暂未实测' : 'Not yet measured'}</span>
                      )}
                    </TableCell>
                  </TableRow>
                  {(sideA.monthlyApiCreditUsd != null || sideB.monthlyApiCreditUsd != null) && (
                    <TableRow>
                      <TableCell className="font-medium">{isZh ? '附赠月度 API 额度' : 'Included API credit'}</TableCell>
                      <TableCell>{sideA.monthlyApiCreditUsd != null ? `$${sideA.monthlyApiCreditUsd}/mo` : '—'}</TableCell>
                      <TableCell>{sideB.monthlyApiCreditUsd != null ? `$${sideB.monthlyApiCreditUsd}/mo` : '—'}</TableCell>
                    </TableRow>
                  )}
                  {(sideA.verifiedQuotaLabels.length > 0 || sideB.verifiedQuotaLabels.length > 0) && (
                    <TableRow>
                      <TableCell className="font-medium">{isZh ? '数据库核验额度记录' : 'Verified DB quota records'}</TableCell>
                      <TableCell className="text-xs">{sideA.verifiedQuotaLabels.join(' · ') || '—'}</TableCell>
                      <TableCell className="text-xs">{sideB.verifiedQuotaLabels.join(' · ') || '—'}</TableCell>
                    </TableRow>
                  )}
                  <TableRow>
                    <TableCell className="whitespace-normal font-medium">{isZh ? '中国大陆访问与支付' : 'China access & billing'}</TableCell>
                    <TableCell className="whitespace-normal break-words text-sm">
                      <div className="font-medium">{sideA.chinaAccess.label}</div>
                      <p className="mt-0.5 text-xs leading-5 text-zinc-500">{sideA.chinaAccess.detail}</p>
                    </TableCell>
                    <TableCell className="whitespace-normal break-words text-sm">
                      <div className="font-medium">{sideB.chinaAccess.label}</div>
                      <p className="mt-0.5 text-xs leading-5 text-zinc-500">{sideB.chinaAccess.detail}</p>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        {/* Quota-Bench Measurement Caveats Spotlight */}
        {comparison.quotaBenchComparison.hasAny && (
          <section className="mb-10 rounded-lg border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900/70 dark:bg-amber-950/20" aria-labelledby="bench-notes-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="bench-notes-heading" className="flex items-center gap-2 text-base font-bold text-amber-950 dark:text-amber-200">
                <Gauge className="h-4 w-4" aria-hidden="true" />
                {isZh ? 'quota-bench 实测口径与局限说明' : 'Quota-Bench measurement basis & caveats'}
              </h2>
              <Link
                href={`/${locale}/quota-bench`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
              >
                {isZh ? '查看完整实测排行与原始账本' : 'View full quota leaderboard & ledgers'}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-3 space-y-2 text-xs leading-5 text-amber-950/90 dark:text-amber-200/90">
              {sideA.quotaBench && (
                <p>
                  <strong>{sideA.displayName}:</strong> {sideA.quotaBench.note[locale]} ({sideA.quotaBench.measuredDate})
                </p>
              )}
              {sideB.quotaBench && (
                <p>
                  <strong>{sideB.displayName}:</strong> {sideB.quotaBench.note[locale]} ({sideB.quotaBench.measuredDate})
                </p>
              )}
              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                {isZh
                  ? '以上倍数均为 x2v 有条件实测，按公开 API 标价折算，不构成官方承诺额度或可提现余额。'
                  : 'All multiples are x2v conditional measurements valued at public API list prices—not official vendor allowances or cash balances.'}
              </p>
            </div>
          </section>
        )}

        {/* FAQ */}
        <section className="mb-10 rounded-lg border bg-white p-6 dark:bg-zinc-900" aria-labelledby="sub-faq-heading">
          <h2 id="sub-faq-heading" className="flex items-center gap-2 text-2xl font-bold">
            <HelpCircle className="h-5 w-5 text-blue-600" aria-hidden="true" />
            {isZh ? '常见问题' : 'Frequently asked questions'}
          </h2>
          <div className="mt-5 space-y-5">
            {comparison.faqs.map((faq, idx) => (
              <div key={idx} className="border-b pb-4 last:border-b-0 last:pb-0">
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">{faq.question}</h3>
                <p className="mt-1.5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Related subscription A vs B comparisons */}
        {relatedPairs.length > 0 && (
          <section className="mb-10" aria-labelledby="related-sub-pairs">
            <h2 id="related-sub-pairs" className="mb-4 flex items-center gap-2 text-xl font-bold">
              <CreditCard className="h-5 w-5 text-blue-600" aria-hidden="true" />
              {isZh ? '更多热门订阅套餐对比' : 'More popular subscription comparisons'}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {relatedPairs.map((item) => (
                <Link
                  key={item.pairSlug}
                  href={`/${locale}/compare/subscriptions/${item.pairSlug}`}
                  className="flex items-center justify-between gap-2 rounded-lg border bg-white px-4 py-3 text-sm font-medium transition-colors hover:border-blue-400 hover:text-blue-600 dark:bg-zinc-900"
                >
                  <span className="truncate">
                    {item.planA.name} vs {item.planB.name}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Footer navigation */}
        <div className="flex flex-wrap gap-4 border-t pt-6 text-sm font-medium">
          <Link href={`/${locale}/quota-bench`} className="text-blue-600 hover:underline">
            {isZh ? '订阅额度实测榜 (Quota-Bench)' : 'Subscription quota leaderboard'}
          </Link>
          <Link href={`/${locale}/plans`} className="text-blue-600 hover:underline">
            {isZh ? '浏览全部订阅套餐' : 'Browse all subscription plans'}
          </Link>
          <Link href={`/${locale}/calculator/coding-agent`} className="text-blue-600 hover:underline">
            {isZh ? '对比按量 API 编程成本' : 'Compare against pay-as-you-go coding API'}
          </Link>
          <Link href={`/${locale}/guides/ai-coding-subscriptions-china`} className="text-blue-600 hover:underline">
            {isZh ? '国内开发者 AI 编程订阅指南' : 'AI coding subscriptions guide'}
          </Link>
        </div>
      </main>
    </div>
  );
}
