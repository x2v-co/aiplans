import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Globe,
  HelpCircle,
  Layers,
  MapPin,
  Scale,
  Sparkles,
} from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import { ToolkitFunCallout } from '@/components/toolkit-fun-callout';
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
  buildProviderCatalog,
  buildProviderPairComparison,
  generateWhitelistProviderPairs,
  getRelatedProviderPairs,
  parseProviderPairSlug,
  type ProviderComparisonSide,
} from '@/lib/compare-provider-pairs';
import { formatPrice, type CurrencyCode } from '@/lib/currency';
import { outboundChannelDataset } from '@/lib/funnel-analytics';
import { getGroupedProducts } from '@/lib/grouped-products';
import { getProviderLogoFallback, getProviderLogoSrc } from '@/lib/provider-branding';
import { providerDisplayName } from '@/lib/provider-display-name';
import { getProviderVisitRel, getProviderVisitUrl } from '@/lib/provider-links';
import { decodeSlugParam } from '@/lib/route-params';
import { breadcrumbList, buildMetadata, faqPage, SITE_NAME, SITE_URL, type Locale } from '@/lib/seo';

export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

function formatUsdCell(value: number | null, locale: Locale): string {
  if (value == null) return '—';
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return formatPrice(value, 'USD' as CurrencyCode, locale);
}

function formatNativeRate(value: number, currency: CurrencyCode, locale: Locale): string {
  if (value === 0) return locale === 'zh' ? '免费' : 'Free';
  if (currency === 'USD' && value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return formatPrice(value, currency, locale);
}

/**
 * Request-deduplicated provider pair loader shared between `generateMetadata`
 * and the page body so a single render queries Postgres only once.
 */
const resolveProviderPairRequest = cache(async (rawLocale: string, rawPair: string) => {
  const locale: Locale = rawLocale === 'zh' ? 'zh' : 'en';
  const decoded = decodeSlugParam(rawPair);
  const products = await getGroupedProducts('llm');
  const catalog = buildProviderCatalog(products);
  const parsed = parseProviderPairSlug(decoded, new Set(catalog.keys()));
  if (!parsed) notFound();

  const providerA = catalog.get(parsed.ordered[0]);
  const providerB = catalog.get(parsed.ordered[1]);
  if (!providerA || !providerB) notFound();

  if (!parsed.isCanonicalOrder) {
    permanentRedirect(`/${locale}/compare/providers/${encodeURIComponent(parsed.canonicalPair)}`);
  }

  const whitelistPairs = generateWhitelistProviderPairs(products, { catalog });
  const isWhitelisted = whitelistPairs.some((pair) => pair.pairSlug === parsed.canonicalPair);

  return { locale, products, parsed, providerA, providerB, whitelistPairs, isWhitelisted };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; pair: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, pair: rawPair } = await params;
  const { locale, parsed, providerA, providerB, isWhitelisted } = await resolveProviderPairRequest(rawLocale, rawPair);
  const comparison = buildProviderPairComparison(providerA, providerB, locale);
  const nameA = comparison.sideA.displayName;
  const nameB = comparison.sideB.displayName;
  const overlap = comparison.overlapSummary.totalOverlap;

  return buildMetadata({
    locale,
    path: `/compare/providers/${parsed.canonicalPair}`,
    // Indexable set strictly matches the curated sitemap whitelist; other valid pairs stay 200 (noindex, follow).
    noindex: !isWhitelisted,
    title: {
      en: `${nameA} vs ${nameB}: API Pricing, Model Coverage & Billing | ${SITE_NAME}`,
      zh: `${nameA} vs ${nameB}：API 渠道价格、重叠模型差价与支付对比 | ${SITE_NAME}`,
    },
    description: {
      en: `Compare ${nameA} (${providerA.standardModelCount} models) vs ${nameB} (${providerB.standardModelCount} models) API token prices${overlap > 0 ? ` across ${overlap} shared models` : ''}. Includes per-1M input/output diffs, median rates, and China/payment support.`,
      zh: `全面对比 ${nameA}（${providerA.standardModelCount} 款标准模型）与 ${nameB}（${providerB.standardModelCount} 款标准模型）的 API 渠道报价${overlap > 0 ? `，含 ${overlap} 款重叠模型逐一比价与差价百分比` : ''}，以及中位单价、中国大陆直连与支付宝/微信支付支持对比。`,
    },
  });
}

function ProviderOverviewCard({
  side,
  locale,
  affiliateConfig,
  isCheaperOverall,
}: {
  side: ProviderComparisonSide;
  locale: Locale;
  affiliateConfig: AffiliateConfig;
  isCheaperOverall: boolean;
}) {
  const isZh = locale === 'zh';
  const rawHref = getProviderVisitUrl(side.entry.provider, 'api');
  const outbound = resolveOutboundLink(rawHref, side.entry.slug, affiliateConfig);
  const logoSrc = getProviderLogoSrc(side.entry.provider);

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {logoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoSrc}
                alt={side.displayName}
                className="h-9 w-9 shrink-0 rounded object-contain"
              />
            ) : (
              <span className="text-2xl" aria-hidden="true">
                {getProviderLogoFallback(side.entry.provider, '🏢')}
              </span>
            )}
            <div className="min-w-0">
              <CardTitle className="text-xl leading-tight">
                <Link href={`/${locale}/providers/${side.entry.slug}`} className="hover:text-blue-600 hover:underline">
                  {side.displayName}
                </Link>
              </CardTitle>
              <CardDescription className="mt-0.5">
                {side.channelTypeLabel} · {side.entry.primaryCurrency}
              </CardDescription>
            </div>
          </div>
          {isCheaperOverall && (
            <Badge className="shrink-0 bg-emerald-600 text-white">
              {isZh ? '比价更省' : 'Lower rates'}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 rounded-md bg-zinc-50 p-3.5 dark:bg-zinc-900">
          <div>
            <div className="text-xs text-zinc-500">{isZh ? '标准模型总数' : 'Standard models'}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{side.entry.standardModelCount}</div>
            <div className="text-[11px] text-zinc-500">
              {isZh
                ? `${side.entry.paidModelCount} 付费${side.entry.freeModelCount > 0 ? ` / ${side.entry.freeModelCount} 免费` : ''}`
                : `${side.entry.paidModelCount} paid${side.entry.freeModelCount > 0 ? ` / ${side.entry.freeModelCount} free` : ''}`}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">{isZh ? '中位付费价 (USD/1M)' : 'Median paid (USD/1M)'}</div>
            <div className="mt-1 font-mono text-base font-bold">
              {formatUsdCell(side.entry.medianInputUsd, locale)}
              <span className="text-zinc-400 font-normal"> / </span>
              {formatUsdCell(side.entry.medianOutputUsd, locale)}
            </div>
            <div className="text-[11px] text-zinc-500">
              {isZh ? '输入 / 输出' : 'input / output'}
            </div>
          </div>
        </div>

        <dl className="space-y-2 text-sm">
          <div className="flex items-start justify-between gap-2">
            <dt className="text-zinc-500">{isZh ? '最低付费单价 (USD/1M)' : 'Lowest paid rate (USD/1M)'}</dt>
            <dd className="text-right">
              <div className="font-mono font-medium">
                {formatUsdCell(side.entry.cheapestPaidQuote?.inputUsdPer1M ?? side.entry.cheapestInputUsd, locale)}
                {' / '}
                {formatUsdCell(side.entry.cheapestPaidQuote?.outputUsdPer1M ?? side.entry.cheapestOutputUsd, locale)}
              </div>
              {side.entry.cheapestPaidQuote && (
                <div className="text-[11px] text-zinc-500">
                  {side.entry.cheapestPaidQuote.modelName}
                </div>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-zinc-500">{isZh ? '中国大陆直连' : 'Mainland China direct'}</dt>
            <dd className="text-right font-medium">
              {side.chinaPayment.hasDirectAccess === true
                ? (isZh ? '支持直连' : 'Direct access')
                : side.chinaPayment.hasDirectAccess === false
                  ? (isZh ? '官方不支持' : 'Not supported')
                  : (isZh ? '待核验（国际）' : 'Global / verify')}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-zinc-500">{isZh ? '币种与支付' : 'Currency & billing'}</dt>
            <dd className="text-right text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {side.chinaPayment.paymentLabel}
            </dd>
          </div>
        </dl>

        <div className="mt-auto pt-2 flex flex-col gap-2">
          {outbound && (
            <>
              <Button asChild className="w-full gap-1.5">
                <a
                  href={outbound.href}
                  target="_blank"
                  rel={outbound.affiliate ? AFFILIATE_LINK_REL : getProviderVisitRel(side.entry.provider, 'api')}
                  {...outboundChannelDataset({
                    channelSlug: side.entry.slug,
                    channelType: side.entry.provider.type,
                  })}
                >
                  <span>{isZh ? `前往 ${side.displayName} API 控制台` : `Open ${side.displayName} API`}</span>
                  <ExternalLink className="h-4 w-4 shrink-0" />
                </a>
              </Button>
              {outbound.affiliate && (
                <p className="text-[11px] leading-snug text-zinc-500">
                  {affiliateDisclosureText(locale)}{' '}
                  <Link href={`/${locale}/disclosure`} className="underline">
                    {isZh ? '披露说明' : 'Disclosure'}
                  </Link>
                </p>
              )}
            </>
          )}
          <Button asChild variant="outline" size="sm" className="w-full gap-1">
            <Link href={`/${locale}/providers/${side.entry.slug}`}>
              <span>{isZh ? `查看 ${side.displayName} 全部报价与套餐` : `All ${side.displayName} pricing & plans`}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function CompareProviderPairPage({
  params,
}: {
  params: Promise<{ locale: string; pair: string }>;
}) {
  const { locale: rawLocale, pair: rawPair } = await params;
  const { locale, products, parsed, providerA, providerB, whitelistPairs } = await resolveProviderPairRequest(
    rawLocale,
    rawPair,
  );
  const isZh = locale === 'zh';
  const affiliateConfig = getServerAffiliateConfig();

  const comparison = buildProviderPairComparison(providerA, providerB, locale);
  const { sideA, sideB, overlappingModels, overlapSummary, verdict, faqs } = comparison;

  const relatedPairs = getRelatedProviderPairs([providerA.slug, providerB.slug], products, {
    excludePairSlug: parsed.canonicalPair,
    whitelistPairs,
    limit: 8,
  });

  const aCheaperOverall =
    overlapSummary.paidOverlap > 0
      ? overlapSummary.aCheaperCount > overlapSummary.bCheaperCount
      : comparison.medianInputDiff.cheaper === 'a';
  const bCheaperOverall =
    overlapSummary.paidOverlap > 0
      ? overlapSummary.bCheaperCount > overlapSummary.aCheaperCount
      : comparison.medianInputDiff.cheaper === 'b';

  const hasFreeOverlap = overlappingModels.some((row) => row.quoteA.isFree || row.quoteB.isFree);

  const breadcrumbs = breadcrumbList([
    { name: isZh ? '首页' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: isZh ? '供应商' : 'Providers', url: `${SITE_URL}/${locale}/providers` },
    {
      name: `${sideA.displayName} vs ${sideB.displayName}`,
      url: `${SITE_URL}/${locale}/compare/providers/${parsed.canonicalPair}`,
    },
  ]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-zinc-50 dark:from-black dark:to-zinc-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbs }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqPage(faqs) }} />
      <SiteHeader locale={locale} />

      <main className="container mx-auto max-w-6xl px-4 py-8">
        {/* Visible Breadcrumb — 1:1 mirror of BreadcrumbList JSON-LD */}
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
          <Link href={`/${locale}`} className="hover:text-blue-600">
            {isZh ? '首页' : 'Home'}
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={`/${locale}/providers`} className="hover:text-blue-600">
            {isZh ? '供应商' : 'Providers'}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            {sideA.displayName} vs {sideB.displayName}
          </span>
        </nav>

        {/* Hero header */}
        <header className="mb-8">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1">
              <Scale className="h-3.5 w-3.5" />
              {isZh ? 'API 渠道与聚合商深度对比' : 'Head-to-head API provider comparison'}
            </Badge>
            <Badge variant="secondary">
              {overlapSummary.totalOverlap > 0
                ? (isZh ? `${overlapSummary.totalOverlap} 款重叠模型同台比价` : `${overlapSummary.totalOverlap} shared models compared`)
                : (isZh ? `${providerA.standardModelCount + providerB.standardModelCount} 款收录标准模型` : `${providerA.standardModelCount + providerB.standardModelCount} standard models indexed`)}
            </Badge>
          </div>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {sideA.displayName} <span className="font-normal text-zinc-400">vs</span> {sideB.displayName}
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-zinc-600 dark:text-zinc-400">
            {isZh
              ? `基于 aiplans.dev 实时收录的标准 Token 报价，逐一对比 ${sideA.displayName} 与 ${sideB.displayName} 的重叠模型每百万 Token 单价差价、覆盖模型数、中位费率，以及中国大陆直连与支付宝/微信支付支持。`
              : `Live token-metered API pricing comparison between ${sideA.displayName} and ${sideB.displayName}: shared model rate diffs per 1M tokens, model catalog coverage, median paid rates, and regional billing options.`}
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild variant="outline" className="gap-2">
              <Link href={`/${locale}/calculator`}>
                <Calculator className="h-4 w-4" />
                {isZh ? '按月用量测算 API 账单' : 'Estimate monthly API spend'}
              </Link>
            </Button>
            <Button asChild variant="outline" className="gap-1.5">
              <Link href={`/${locale}/api-pricing`}>
                {isZh ? '浏览全网 API 价格表' : 'Browse full API price table'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </header>

        {/* TL;DR Verdict Card */}
        <Card className="mb-8 border-blue-200 bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/50 dark:border-blue-900 dark:from-blue-950/30 dark:via-zinc-950 dark:to-indigo-950/20">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
              <Sparkles className="h-4 w-4" />
              <span>{isZh ? 'TL;DR 选型结论' : 'TL;DR Verdict'}</span>
            </div>
            <CardTitle className="text-xl sm:text-2xl">{verdict.headline}</CardTitle>
            <CardDescription className="text-sm leading-6 text-zinc-700 dark:text-zinc-300">
              {verdict.summary}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border bg-white/90 p-3.5 dark:bg-zinc-900/90">
                <div className="text-xs text-zinc-500">{isZh ? '价格胜出' : 'Price advantage'}</div>
                <div className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  {verdict.pricingWinnerLabel}
                </div>
              </div>
              <div className="rounded-lg border bg-white/90 p-3.5 dark:bg-zinc-900/90">
                <div className="text-xs text-zinc-500">{isZh ? '标准模型覆盖' : 'Model coverage'}</div>
                <div className="mt-1 font-semibold">{verdict.coverageWinnerLabel}</div>
              </div>
              <div className="rounded-lg border bg-white/90 p-3.5 dark:bg-zinc-900/90">
                <div className="text-xs text-zinc-500">{isZh ? '中位输入单价' : 'Median paid input'}</div>
                <div className="mt-1 font-semibold">{verdict.medianRateLabel}</div>
              </div>
              <div className="rounded-lg border bg-white/90 p-3.5 dark:bg-zinc-900/90">
                <div className="text-xs text-zinc-500">{isZh ? '国内直连与支付' : 'China access & billing'}</div>
                <div className="mt-1 font-semibold">{verdict.chinaPaymentLabel}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Side-by-Side Provider Overview + Server Affiliate CTAs */}
        <section className="mb-10" aria-labelledby="provider-overview-heading">
          <h2 id="provider-overview-heading" className="mb-4 text-2xl font-bold">
            {isZh ? '核心参数与官方直达对比' : 'Core metrics & direct console links'}
          </h2>
          <div className="grid gap-6 md:grid-cols-2">
            <ProviderOverviewCard
              side={sideA}
              locale={locale}
              affiliateConfig={affiliateConfig}
              isCheaperOverall={aCheaperOverall}
            />
            <ProviderOverviewCard
              side={sideB}
              locale={locale}
              affiliateConfig={affiliateConfig}
              isCheaperOverall={bCheaperOverall}
            />
          </div>
        </section>

        {/* Overlapping Models Price Comparison Table */}
        <section className="mb-10" aria-labelledby="overlapping-models-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="overlapping-models-heading" className="flex items-center gap-2 text-2xl font-bold">
                <Layers className="h-5 w-5 text-blue-600" />
                {isZh ? '共同托管的重叠模型价格对比' : 'Overlapping models price comparison'}
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                {isZh
                  ? '仅统计标准文本模型（过滤 mini/nano/batch 变体与按次接口），统一归一化为每 1M tokens 单价；跨币种按美元折算判定差价百分比。'
                  : 'Standard text LLMs only (excluding mini/nano/batch variants and per-request endpoints), normalized per 1M tokens; percentage diffs compare USD-normalized 80% input / 20% output blended paid cost.'}
              </p>
            </div>
          </div>

          {overlappingModels.length > 0 ? (
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{isZh ? '模型' : 'Model'}</TableHead>
                      <TableHead className="text-right">
                        {sideA.displayName} ({isZh ? '输入 / 输出 per 1M' : 'In / Out per 1M'})
                      </TableHead>
                      <TableHead className="text-right">
                        {sideB.displayName} ({isZh ? '输入 / 输出 per 1M' : 'In / Out per 1M'})
                      </TableHead>
                      <TableHead className="text-right">{isZh ? '哪家更便宜 / 差价' : 'Cheaper / Diff'}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overlappingModels.slice(0, 30).map((row) => {
                      const aNative = `${formatNativeRate(row.quoteA.inputNativePer1M, row.quoteA.currency, locale)} / ${formatNativeRate(row.quoteA.outputNativePer1M, row.quoteA.currency, locale)}`;
                      const bNative = `${formatNativeRate(row.quoteB.inputNativePer1M, row.quoteB.currency, locale)} / ${formatNativeRate(row.quoteB.outputNativePer1M, row.quoteB.currency, locale)}`;
                      const showUsdA = !row.quoteA.isFree && row.quoteA.currency !== 'USD';
                      const showUsdB = !row.quoteB.isFree && row.quoteB.currency !== 'USD';
                      return (
                        <TableRow key={row.modelSlug}>
                          <TableCell className="font-medium">
                            <Link
                              href={`/${locale}/models/${row.modelSlug}`}
                              className="text-blue-600 hover:underline"
                            >
                              {row.modelName}
                            </Link>
                            {row.arenaScore != null && (
                              <span className="ml-2 text-xs text-zinc-500">
                                Arena {row.arenaScore}%
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right font-mono text-sm">
                            <div>
                              {aNative}
                              {row.quoteA.isFree && (
                                <Badge variant="secondary" className="ml-1.5 text-[10px]">
                                  {isZh ? '免费限流' : 'Free tier'}
                                </Badge>
                              )}
                            </div>
                            {showUsdA && (
                              <div className="font-sans text-[11px] text-zinc-500">
                                ≈ {formatUsdCell(row.quoteA.inputUsdPer1M, locale)} / {formatUsdCell(row.quoteA.outputUsdPer1M, locale)}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right font-mono text-sm">
                            <div>
                              {bNative}
                              {row.quoteB.isFree && (
                                <Badge variant="secondary" className="ml-1.5 text-[10px]">
                                  {isZh ? '免费限流' : 'Free tier'}
                                </Badge>
                              )}
                            </div>
                            {showUsdB && (
                              <div className="font-sans text-[11px] text-zinc-500">
                                ≈ {formatUsdCell(row.quoteB.inputUsdPer1M, locale)} / {formatUsdCell(row.quoteB.outputUsdPer1M, locale)}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-sm">
                            {row.blendedDiff.cheaper === 'a' ? (
                              <div className="inline-flex flex-col items-end">
                                <Badge className="bg-emerald-600 text-[11px] text-white">
                                  {sideA.displayName}
                                  {row.blendedDiff.savingsPct != null && row.blendedDiff.savingsPct > 0
                                    ? ` -${row.blendedDiff.savingsPct}%`
                                    : ''}
                                </Badge>
                              </div>
                            ) : row.blendedDiff.cheaper === 'b' ? (
                              <div className="inline-flex flex-col items-end">
                                <Badge className="bg-emerald-600 text-[11px] text-white">
                                  {sideB.displayName}
                                  {row.blendedDiff.savingsPct != null && row.blendedDiff.savingsPct > 0
                                    ? ` -${row.blendedDiff.savingsPct}%`
                                    : ''}
                                </Badge>
                              </div>
                            ) : row.blendedDiff.cheaper === 'tie' ? (
                              <Badge variant="outline" className="text-[11px]">
                                {isZh ? '同价' : 'Same price'}
                              </Badge>
                            ) : (
                              <span className="text-xs text-zinc-500">
                                {isZh ? '含免费限流路由' : 'Includes free tier'}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                {overlappingModels.length > 30 && (
                  <p className="border-t px-4 py-2.5 text-xs text-zinc-500">
                    {isZh
                      ? `已按主流热度展示前 30 款重叠模型（共 ${overlappingModels.length} 款）。点击模型名称可查看全网全部渠道。`
                      : `Showing top 30 of ${overlappingModels.length} overlapping models ranked by popularity. Click any model to view all channels.`}
                  </p>
                )}
                {hasFreeOverlap && (
                  <p className="border-t px-4 py-2 text-xs text-zinc-500">
                    {isZh
                      ? '注：标价为零的免费路由通常有严格并发与配额限制，不参与付费差价百分比计算。'
                      : 'Note: Zero-priced free-tier routes typically carry strict rate limits and are excluded from paid savings percentage diffs.'}
                  </p>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-6">
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {isZh
                    ? `${sideA.displayName} 与 ${sideB.displayName} 当前收录的标准模型没有重叠（常见于两家原厂官方 API 对比）。下方列出各自代表性主力付费模型价格以便横向参考：`
                    : `${sideA.displayName} and ${sideB.displayName} currently have no overlapping standard models (common when comparing two first-party model creators). Below are each provider's leading paid models for side-by-side reference:`}
                </p>
              </CardContent>
            </Card>
          )}
        </section>

        {/* Highlighted Exclusive / Flagship Models on Each Side */}
        {(sideA.topExclusiveModels.length > 0 || sideB.topExclusiveModels.length > 0) && (
          <section className="mb-10" aria-labelledby="exclusive-models-heading">
            <h2 id="exclusive-models-heading" className="mb-4 text-2xl font-bold">
              {overlappingModels.length > 0
                ? (isZh ? '各自独有主力模型精选' : 'Notable exclusive models on each platform')
                : (isZh ? '各自代表性主力模型单价' : 'Leading paid models by provider')}
            </h2>
            <div className="grid gap-6 md:grid-cols-2">
              {[sideA, sideB].map((side) => (
                <Card key={side.entry.slug}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">{side.displayName}</CardTitle>
                    <CardDescription>
                      {isZh
                        ? `展示最多 6 款高热度付费模型（每 1M tokens 输入 / 输出）`
                        : `Up to 6 top paid models (input / output per 1M tokens)`}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-0">
                    {side.topExclusiveModels.length > 0 ? (
                      <Table>
                        <TableBody>
                          {side.topExclusiveModels.map((q) => (
                            <TableRow key={q.modelSlug}>
                              <TableCell className="font-medium">
                                <Link href={`/${locale}/models/${q.modelSlug}`} className="text-blue-600 hover:underline">
                                  {q.modelName}
                                </Link>
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-right font-mono text-xs">
                                {formatNativeRate(q.inputNativePer1M, q.currency, locale)} / {formatNativeRate(q.outputNativePer1M, q.currency, locale)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    ) : (
                      <p className="px-6 py-4 text-sm text-zinc-500">
                        {isZh ? '该渠道全部收录付费模型均已包含在上方重叠表中。' : 'All tracked paid models for this provider appear in the overlap table above.'}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* China Direct Access & Payment Methods Comparison */}
        <section className="mb-10" aria-labelledby="china-payment-heading">
          <h2 id="china-payment-heading" className="mb-4 flex items-center gap-2 text-2xl font-bold">
            <MapPin className="h-5 w-5 text-blue-600" />
            {isZh ? '中国大陆直连与支付宝 / 微信支付支持对比' : 'Mainland China direct access & payment methods'}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {[sideA, sideB].map((side) => (
              <Card key={side.entry.slug}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between gap-2 text-lg">
                    <span>{side.displayName}</span>
                    <Badge
                      variant={side.chinaPayment.hasDirectAccess === true ? 'default' : 'outline'}
                      className={side.chinaPayment.hasDirectAccess === true ? 'bg-emerald-600 text-white' : undefined}
                    >
                      {side.chinaPayment.hasDirectAccess === true ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isZh ? '国内直连' : 'CN Direct'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3.5 w-3.5" />
                          {side.chinaPayment.hasDirectAccess === false
                            ? (isZh ? '不支持直连' : 'Not in CN')
                            : (isZh ? '国际渠道' : 'Global')}
                        </span>
                      )}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5 shrink-0" />
                    <span>{side.chinaPayment.paymentLabel}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                    {side.chinaPayment.detail}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Visible FAQ — 1:1 mirror of FAQPage JSON-LD */}
        <section className="mb-8" aria-labelledby="provider-pair-faq-heading">
          <h2 id="provider-pair-faq-heading" className="mb-4 flex items-center gap-2 text-2xl font-bold">
            <HelpCircle className="h-6 w-6 text-blue-600" />
            {isZh ? '常见问题' : 'Frequently asked questions'}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {faqs.map((faq) => (
              <Card key={faq.question}>
                <CardContent className="pt-5">
                  <h3 className="mb-2 font-semibold">{faq.question}</h3>
                  <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">{faq.answer}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Sister-product contextual callout */}
        <ToolkitFunCallout
          variant="compare"
          locale={locale}
          modelSlug={parsed.canonicalPair}
          className="mb-10"
        />

        {/* Related Whitelisted Provider Comparisons */}
        {relatedPairs.length > 0 && (
          <section className="border-t pt-8" aria-labelledby="related-provider-pairs-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 id="related-provider-pairs-heading" className="text-xl font-bold">
                {isZh ? '相关热门 API 渠道对比' : 'Related API provider comparisons'}
              </h2>
              <div className="flex flex-wrap gap-4 text-sm">
                <Link href={`/${locale}/providers/${providerA.slug}`} className="text-blue-600 hover:underline">
                  {sideA.displayName} {isZh ? '详情' : 'pricing'} →
                </Link>
                <Link href={`/${locale}/providers/${providerB.slug}`} className="text-blue-600 hover:underline">
                  {sideB.displayName} {isZh ? '详情' : 'pricing'} →
                </Link>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {relatedPairs.map((pair) => {
                const relA = providerDisplayName(pair.providerA.provider, locale) || pair.providerA.provider.name || pair.slugA;
                const relB = providerDisplayName(pair.providerB.provider, locale) || pair.providerB.provider.name || pair.slugB;
                return (
                  <Link
                    key={pair.pairSlug}
                    href={`/${locale}/compare/providers/${pair.pairSlug}`}
                    className="group rounded-lg border bg-white p-3.5 transition-colors hover:border-blue-400 hover:bg-blue-50/40 dark:bg-zinc-900 dark:hover:border-blue-700"
                  >
                    <div className="text-sm font-semibold group-hover:text-blue-600">
                      {relA} vs {relB}
                    </div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {pair.overlapCount > 0
                        ? (isZh ? `${pair.overlapCount} 款重叠模型对比` : `${pair.overlapCount} shared models`)
                        : `${pair.providerA.standardModelCount} vs ${pair.providerB.standardModelCount} ${isZh ? '款模型' : 'models'}`}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
