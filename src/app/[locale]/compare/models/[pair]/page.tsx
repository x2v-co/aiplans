import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  ExternalLink,
  Globe,
  HelpCircle,
  Layers,
  MapPin,
  Scale,
  Sparkles,
  Trophy,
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
import { benchmarkKey, benchmarkValue } from '@/lib/benchmarks';
import { normalizeChannelType } from '@/lib/channel-price-utils';
import {
  buildModelPairComparison,
  channelInputPer1M,
  channelOutputPer1M,
  generateWhitelistModelPairs,
  getRelatedPairsForModel,
  isZeroPricedChannel,
  parseComparePairSlug,
  type ModelComparisonSide,
} from '@/lib/compare-model-pairs';
import { formatPrice, type CurrencyCode } from '@/lib/currency';
import { outboundChannelDataset } from '@/lib/funnel-analytics';
import { getGroupedProducts, type ChannelPrice } from '@/lib/grouped-products';
import { formatModelName } from '@/lib/model-names';
import { getProviderLogoFallback, getProviderLogoSrc } from '@/lib/provider-branding';
import { getProviderVisitRel, getProviderVisitUrl } from '@/lib/provider-links';
import { decodeSlugParam } from '@/lib/route-params';
import { breadcrumbList, buildMetadata, faqPage, SITE_NAME, SITE_URL, type Locale } from '@/lib/seo';
import { chinaAccessMark, deriveProviderRegions } from '@/lib/supported-regions';

export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

function formatContext(ctx: number | null | undefined, locale: Locale): string {
  if (!ctx || ctx <= 0) return '—';
  if (ctx >= 1_000_000) {
    return `${(ctx / 1_000_000).toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 1 })}M`;
  }
  return `${Math.round(ctx / 1000).toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US')}K`;
}

function formatUsdCell(value: number | null, locale: Locale): string {
  if (value == null) return '—';
  if (value > 0 && value < 0.01) return `$${value.toFixed(4)}`;
  return formatPrice(value, 'USD' as CurrencyCode, locale);
}

function channelTypeLabel(type: string | null | undefined, locale: Locale): string {
  const normalized = normalizeChannelType(type);
  if (locale === 'zh') {
    return { official: '官方', cloud: '云厂商', aggregator: '聚合平台', reseller: '代理渠道' }[normalized];
  }
  return { official: 'Official', cloud: 'Cloud', aggregator: 'Aggregator', reseller: 'Reseller' }[normalized];
}

/**
 * Request-deduplicated pair loader shared between `generateMetadata` and the
 * page component so a single render queries Postgres only once.
 */
const resolvePairRequest = cache(async (rawLocale: string, rawPair: string) => {
  const locale: Locale = rawLocale === 'zh' ? 'zh' : 'en';
  const decoded = decodeSlugParam(rawPair);
  const products = await getGroupedProducts('llm');
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  const parsed = parseComparePairSlug(decoded, new Set(bySlug.keys()));
  if (!parsed) notFound();

  const modelA = bySlug.get(parsed.ordered[0]);
  const modelB = bySlug.get(parsed.ordered[1]);
  if (!modelA || !modelB) notFound();

  if (!parsed.isCanonicalOrder) {
    permanentRedirect(`/${locale}/compare/models/${encodeURIComponent(parsed.canonicalPair)}`);
  }

  const whitelistPairs = generateWhitelistModelPairs(products);
  const isWhitelisted = whitelistPairs.some((pair) => pair.pairSlug === parsed.canonicalPair);

  return { locale, products, parsed, modelA, modelB, whitelistPairs, isWhitelisted };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; pair: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, pair: rawPair } = await params;
  const { locale, parsed, modelA, modelB, isWhitelisted } = await resolvePairRequest(rawLocale, rawPair);
  const comparison = buildModelPairComparison(modelA, modelB, locale);
  const nameA = comparison.sideA.displayName;
  const nameB = comparison.sideB.displayName;
  const tier10m = comparison.usageTiers[1];

  return buildMetadata({
    locale,
    path: `/compare/models/${parsed.canonicalPair}`,
    // Only curated whitelist pairs are indexable; arbitrary valid pairs stay reachable (200) as noindex, follow.
    noindex: !isWhitelisted,
    title: {
      en: `${nameA} vs ${nameB}: API Pricing, Monthly Cost & Benchmarks | ${SITE_NAME}`,
      zh: `${nameA} vs ${nameB}：API 价格、月费估算与性能对比 | ${SITE_NAME}`,
    },
    description: {
      en: `Compare ${nameA} vs ${nameB} API token prices across ${comparison.sideA.channelCount + comparison.sideB.channelCount} channels. At 10M tokens/mo: ${formatUsdCell(tier10m.modelACheapestUsd, 'en')} vs ${formatUsdCell(tier10m.modelBCheapestUsd, 'en')}. Includes official vs aggregator savings, benchmarks, and China access.`,
      zh: `全面对比 ${nameA} 与 ${nameB} 的全网 ${comparison.sideA.channelCount + comparison.sideB.channelCount} 个 API 渠道报价。按 10M tokens/月估算分别为 ${formatUsdCell(tier10m.modelACheapestUsd, 'zh')} 与 ${formatUsdCell(tier10m.modelBCheapestUsd, 'zh')}，含官方与聚合渠道价差、性能基准及中国大陆直连可用性。`,
    },
  });
}

function ChannelPriceTable({
  side,
  locale,
  affiliateConfig,
}: {
  side: ModelComparisonSide;
  locale: Locale;
  affiliateConfig: AffiliateConfig;
}) {
  const isZh = locale === 'zh';
  const channels = side.sortedChannels.slice(0, 8);
  const rows = channels.map((channel) => {
    const rawHref = getProviderVisitUrl(channel.providers, 'api');
    const outbound = resolveOutboundLink(rawHref, channel.providers.slug, affiliateConfig);
    return { channel, outbound };
  });
  const hasAffiliate = rows.some((row) => row.outbound?.affiliate);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {getProviderLogoSrc(side.product.providers) ? (
              <img
                src={getProviderLogoSrc(side.product.providers)!}
                alt={side.vendorName}
                className="h-7 w-7 shrink-0 rounded object-contain"
              />
            ) : (
              <span className="text-xl" aria-hidden="true">
                {getProviderLogoFallback(side.product.providers, '🤖')}
              </span>
            )}
            <div className="min-w-0">
              <CardTitle className="text-lg">
                <Link href={`/${locale}/models/${side.product.slug}`} className="hover:text-blue-600 hover:underline">
                  {side.displayName}
                </Link>
              </CardTitle>
              <CardDescription>
                {side.vendorName} · {side.channelCount} {isZh ? '个标准渠道' : 'standard channels'}
                {side.officialVsCheapestSavingsPct != null && side.officialVsCheapestSavingsPct > 0 && (
                  <span className="ml-2 font-medium text-emerald-600">
                    {isZh ? `最低付费渠道比官方省 ${side.officialVsCheapestSavingsPct}%` : `Up to ${side.officialVsCheapestSavingsPct}% off official`}
                  </span>
                )}
              </CardDescription>
            </div>
          </div>
          <Link href={`/${locale}/models/${side.product.slug}`}>
            <Button variant="ghost" size="xs" className="gap-1">
              {isZh ? '全部渠道' : 'All channels'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{isZh ? '渠道' : 'Channel'}</TableHead>
                <TableHead>{isZh ? '类型' : 'Type'}</TableHead>
                <TableHead className="text-right">{isZh ? '输入 / 1M' : 'Input / 1M'}</TableHead>
                <TableHead className="text-right">{isZh ? '输出 / 1M' : 'Output / 1M'}</TableHead>
                {isZh && <TableHead className="text-center">国内直连</TableHead>}
                <TableHead className="text-right">{isZh ? '前往' : 'Visit'}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ channel, outbound }) => {
                const isOfficial = channel.providers.type === 'official' || channel.providers.type === 'producer';
                const isFree = isZeroPricedChannel(channel);
                const isCheapestPaid = !isFree && side.cheapestChannel?.id === channel.id;
                const currency = (channel.currency || 'USD') as CurrencyCode;
                const inputPer1M = channelInputPer1M(channel);
                const outputPer1M = channelOutputPer1M(channel);
                return (
                  <TableRow key={channel.id} className={isCheapestPaid ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : undefined}>
                    <TableCell className="font-medium">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{channel.providers.name}</span>
                        {isFree && (
                          <Badge variant="secondary" className="text-[10px]">
                            {isZh ? '免费限流' : 'Free tier'}
                          </Badge>
                        )}
                        {isCheapestPaid && (
                          <Badge className="bg-emerald-600 text-[10px]">
                            {isZh ? '最低付费' : 'Lowest paid'}
                          </Badge>
                        )}
                        {isOfficial && (
                          <Badge variant="outline" className="text-[10px]">
                            {isZh ? '官方' : 'Official'}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {channelTypeLabel(channel.providers.type, locale)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm whitespace-nowrap">
                      {formatPrice(inputPer1M, currency, locale)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm whitespace-nowrap">
                      {formatPrice(outputPer1M, currency, locale)}
                    </TableCell>
                    {isZh && (
                      <TableCell className="text-center text-sm">
                        {chinaAccessMark(deriveProviderRegions(channel.providers))}
                      </TableCell>
                    )}
                    <TableCell className="text-right whitespace-nowrap">
                      {outbound ? (
                        <div className="flex flex-col items-end gap-1">
                          <Button asChild variant="outline" size="xs">
                            <a
                              href={outbound.href}
                              target="_blank"
                              rel={outbound.affiliate ? AFFILIATE_LINK_REL : getProviderVisitRel(channel.providers, 'api')}
                              {...outboundChannelDataset({
                                channelSlug: channel.providers.slug,
                                channelType: channel.providers.type,
                                modelSlug: side.product.slug,
                              })}
                            >
                              {isZh ? '访问' : 'Visit'}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </Button>
                          {outbound.affiliate && (
                            <span className="max-w-[160px] whitespace-normal text-right text-[10px] leading-tight text-zinc-500">
                              {affiliateDisclosureText(locale)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        {side.freeChannelCount > 0 && (
          <p className="border-t px-4 py-2 text-xs text-zinc-500">
            {isZh
              ? `注：标价为零的免费渠道（${side.freeChannelCount} 个）通常含速率或配额限制，不参与最低付费价与省钱比例对比。`
              : `Note: ${side.freeChannelCount} zero-priced free-tier channel(s) typically enforce strict rate/quota limits and are excluded from lowest-paid and savings comparisons.`}
          </p>
        )}
        {hasAffiliate && (
          <p className="border-t px-4 py-2.5 text-xs text-zinc-500">
            {affiliateDisclosureText(locale)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ChinaChannelPills({ channels, locale }: { channels: ChannelPrice[]; locale: Locale }) {
  if (channels.length === 0) return null;
  const allUniqueNames = [...new Set(channels.map((cp) => cp.providers.name))];
  const shown = allUniqueNames.slice(0, 6);
  const remaining = allUniqueNames.length - shown.length;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {shown.map((name) => (
        <Badge key={name} variant="secondary" className="text-xs">
          {name}
        </Badge>
      ))}
      {remaining > 0 && (
        <Badge variant="outline" className="text-xs">
          +{remaining} {locale === 'zh' ? '个渠道' : 'more'}
        </Badge>
      )}
    </div>
  );
}

export default async function CompareModelPairPage({
  params,
}: {
  params: Promise<{ locale: string; pair: string }>;
}) {
  const { locale: rawLocale, pair: rawPair } = await params;
  const { locale, products, parsed, modelA, modelB, whitelistPairs } = await resolvePairRequest(rawLocale, rawPair);
  const isZh = locale === 'zh';
  const affiliateConfig = getServerAffiliateConfig();

  const comparison = buildModelPairComparison(modelA, modelB, locale);
  const { sideA, sideB, usageTiers, sharedBenchmarks, verdict, faqs } = comparison;

  const relatedA = getRelatedPairsForModel(modelA.slug, products, { limit: 6, whitelistPairs, whitelistOnly: true });
  const relatedB = getRelatedPairsForModel(modelB.slug, products, { limit: 6, whitelistPairs, whitelistOnly: true });
  const relatedMerged = [...relatedA, ...relatedB].filter(
    (item, idx, arr) =>
      item.pairSlug !== parsed.canonicalPair
      && arr.findIndex((other) => other.pairSlug === item.pairSlug) === idx,
  ).slice(0, 8);

  const calculatorHref = `/${locale}/calculator?models=${encodeURIComponent(modelA.slug)},${encodeURIComponent(modelB.slug)}`;
  const interactiveCompareHref = `/${locale}/compare/models?models=${encodeURIComponent(modelA.slug)},${encodeURIComponent(modelB.slug)}`;

  const breadcrumbs = breadcrumbList([
    { name: isZh ? '首页' : 'Home', url: `${SITE_URL}/${locale}` },
    { name: isZh ? '模型对比' : 'Compare Models', url: `${SITE_URL}/${locale}/compare/models` },
    { name: `${sideA.displayName} vs ${sideB.displayName}`, url: `${SITE_URL}/${locale}/compare/models/${parsed.canonicalPair}` },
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
          <Link href={`/${locale}/compare/models`} className="hover:text-blue-600">
            {isZh ? '模型对比' : 'Compare Models'}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-zinc-900 dark:text-zinc-100 font-medium">
            {sideA.displayName} vs {sideB.displayName}
          </span>
        </nav>

        {/* Hero header */}
        <header className="mb-8">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <Badge variant="outline" className="gap-1">
              <Scale className="h-3.5 w-3.5" />
              {isZh ? 'API 价格与性能深度对比' : 'Head-to-head API comparison'}
            </Badge>
            <Badge variant="secondary">
              {sideA.channelCount + sideB.channelCount} {isZh ? '个实时报价渠道' : 'tracked channels'}
            </Badge>
          </div>

          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {sideA.displayName} <span className="text-zinc-400 font-normal">vs</span> {sideB.displayName}
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-zinc-600 dark:text-zinc-400">
            {isZh
              ? `对比 ${sideA.vendorName} ${sideA.displayName} 与 ${sideB.vendorName} ${sideB.displayName} 的官方与第三方聚合渠道报价、1M/10M/100M tokens 月度费用估算、性能基准与中国大陆直连可用性。`
              : `Side-by-side comparison of ${sideA.vendorName} ${sideA.displayName} and ${sideB.vendorName} ${sideB.displayName}: official vs third-party channel rates, 1M/10M/100M monthly spend estimates, benchmark scores, and Mainland China accessibility.`}
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild className="gap-2">
              <Link href={calculatorHref}>
                <Calculator className="h-4 w-4" />
                {isZh ? '带入计算器按实际用量测算' : 'Calculate custom monthly cost'}
              </Link>
            </Button>
            <Button asChild variant="outline" className="gap-1.5">
              <Link href={interactiveCompareHref}>
                {isZh ? '加入更多模型横向对比' : 'Add more models to compare'}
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
              <span>{isZh ? 'TL;DR 对比结论' : 'TL;DR Verdict'}</span>
            </div>
            <CardTitle className="text-xl sm:text-2xl">{verdict.headline}</CardTitle>
            {verdict.summary && (
              <CardDescription className="text-sm leading-6 text-zinc-700 dark:text-zinc-300">
                {verdict.summary}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border bg-white/90 p-3.5 dark:bg-zinc-900/90">
                <div className="text-xs text-zinc-500">{isZh ? '最低付费胜出' : 'Lower paid API cost'}</div>
                <div className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  {verdict.priceWinnerLabel}
                </div>
              </div>
              <div className="rounded-lg border bg-white/90 p-3.5 dark:bg-zinc-900/90">
                <div className="text-xs text-zinc-500">{isZh ? 'Agent Arena 基准' : 'Agent Arena benchmark'}</div>
                <div className="mt-1 font-semibold">{verdict.performanceWinnerLabel}</div>
              </div>
              <div className="rounded-lg border bg-white/90 p-3.5 dark:bg-zinc-900/90">
                <div className="text-xs text-zinc-500">{isZh ? '上下文窗口' : 'Context window'}</div>
                <div className="mt-1 font-semibold">{verdict.contextWinnerLabel}</div>
              </div>
              <div className="rounded-lg border bg-white/90 p-3.5 dark:bg-zinc-900/90">
                <div className="text-xs text-zinc-500">{isZh ? '中国大陆直连' : 'Mainland China access'}</div>
                <div className="mt-1 font-semibold">{verdict.chinaAccessWinnerLabel}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Side-by-Side Pricing Summary */}
        <section className="mb-8" aria-labelledby="pricing-summary-heading">
          <h2 id="pricing-summary-heading" className="text-2xl font-bold mb-4">
            {isZh ? '官方价与多渠道最低付费价对比' : 'Official vs lowest multi-channel paid pricing'}
          </h2>

          <Card className="mb-6">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-48">{isZh ? '价格维度' : 'Pricing metric'}</TableHead>
                    <TableHead className="text-right">{sideA.displayName}</TableHead>
                    <TableHead className="text-right">{sideB.displayName}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">{isZh ? '官方价（输入 / 输出 per 1M）' : 'Official rate (in / out per 1M)'}</TableCell>
                    <TableCell className="text-right font-mono">
                      {sideA.officialChannel
                        ? `${formatPrice(channelInputPer1M(sideA.officialChannel), (sideA.officialChannel.currency || 'USD') as CurrencyCode, locale)} / ${formatPrice(channelOutputPer1M(sideA.officialChannel), (sideA.officialChannel.currency || 'USD') as CurrencyCode, locale)}`
                        : '—'}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {sideB.officialChannel
                        ? `${formatPrice(channelInputPer1M(sideB.officialChannel), (sideB.officialChannel.currency || 'USD') as CurrencyCode, locale)} / ${formatPrice(channelOutputPer1M(sideB.officialChannel), (sideB.officialChannel.currency || 'USD') as CurrencyCode, locale)}`
                        : '—'}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">{isZh ? '全网最低付费渠道（折算 USD / 1M）' : 'Cheapest paid channel (USD-normalised / 1M)'}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {formatUsdCell(sideA.cheapestInputUsd, locale)} / {formatUsdCell(sideA.cheapestOutputUsd, locale)}
                      {comparison.cheapestInputDiff.cheaper === 'a' && (
                        <Badge className="ml-2 bg-emerald-600 text-[10px]">
                          {isZh ? '更低' : 'Lower'}
                        </Badge>
                      )}
                      {sideA.cheapestChannel && (
                        <span className="block font-sans text-xs font-normal text-zinc-500">
                          {sideA.cheapestChannel.providers.name}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {formatUsdCell(sideB.cheapestInputUsd, locale)} / {formatUsdCell(sideB.cheapestOutputUsd, locale)}
                      {comparison.cheapestInputDiff.cheaper === 'b' && (
                        <Badge className="ml-2 bg-emerald-600 text-[10px]">
                          {isZh ? '更低' : 'Lower'}
                        </Badge>
                      )}
                      {sideB.cheapestChannel && (
                        <span className="block font-sans text-xs font-normal text-zinc-500">
                          {sideB.cheapestChannel.providers.name}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">{isZh ? '聚合/第三方渠道相对官方最高省' : 'Savings vs official via cheapest paid channel'}</TableCell>
                    <TableCell className="text-right">
                      {sideA.officialVsCheapestSavingsPct != null && sideA.officialVsCheapestSavingsPct > 0 ? (
                        <span className="font-semibold text-emerald-600">-{sideA.officialVsCheapestSavingsPct}%</span>
                      ) : sideA.officialChannel ? (
                        <span className="text-zinc-500 text-xs">{isZh ? '官方即最低' : 'Official is lowest'}</span>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {sideB.officialVsCheapestSavingsPct != null && sideB.officialVsCheapestSavingsPct > 0 ? (
                        <span className="font-semibold text-emerald-600">-{sideB.officialVsCheapestSavingsPct}%</span>
                      ) : sideB.officialChannel ? (
                        <span className="text-zinc-500 text-xs">{isZh ? '官方即最低' : 'Official is lowest'}</span>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChannelPriceTable side={sideA} locale={locale} affiliateConfig={affiliateConfig} />
            <ChannelPriceTable side={sideB} locale={locale} affiliateConfig={affiliateConfig} />
          </div>
        </section>

        {/* 3-Tier Monthly Cost Estimation */}
        <section className="mb-8" aria-labelledby="monthly-cost-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="monthly-cost-heading" className="text-2xl font-bold">
                {isZh ? '3 档典型用量月费估算（1M / 10M / 100M tokens）' : 'Monthly cost at 1M, 10M, and 100M tokens'}
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                {isZh
                  ? '按 80% 输入 + 20% 输出典型比例估算，所有币种统一换算为美元；未叠加缓存或 Batch 折扣。'
                  : 'Estimated using an 80% input / 20% output split, normalized to USD without prompt caching or batch discounts.'}
              </p>
            </div>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href={calculatorHref}>
                <Calculator className="h-4 w-4" />
                {isZh ? '自定义输入输出比例与缓存' : 'Customize ratio & caching'}
              </Link>
            </Button>
          </div>

          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{isZh ? '月用量档位' : 'Monthly tier'}</TableHead>
                    <TableHead className="text-right">{sideA.displayName} ({isZh ? '最低付费' : 'lowest paid'})</TableHead>
                    <TableHead className="text-right">{sideB.displayName} ({isZh ? '最低付费' : 'lowest paid'})</TableHead>
                    <TableHead className="text-right">{isZh ? '月费差额' : 'Monthly diff'}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usageTiers.map((row) => (
                    <TableRow key={row.tier.id}>
                      <TableCell>
                        <div className="font-medium">{row.tier.label[locale]}</div>
                        <div className="text-xs text-zinc-500">{row.tier.tokensLabel[locale]}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold whitespace-nowrap">
                        {formatUsdCell(row.modelACheapestUsd, locale)}
                        {row.cheapestWinner === 'a' && (
                          <Badge className="ml-2 bg-emerald-600 text-[10px]">
                            {isZh ? '更省' : 'Cheaper'}
                          </Badge>
                        )}
                        {row.modelAOfficialUsd != null && sideA.officialChannel?.id !== sideA.cheapestChannel?.id && (
                          <span className="block font-sans text-xs font-normal text-zinc-500">
                            {isZh ? '官方' : 'Official'}: {formatUsdCell(row.modelAOfficialUsd, locale)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold whitespace-nowrap">
                        {formatUsdCell(row.modelBCheapestUsd, locale)}
                        {row.cheapestWinner === 'b' && (
                          <Badge className="ml-2 bg-emerald-600 text-[10px]">
                            {isZh ? '更省' : 'Cheaper'}
                          </Badge>
                        )}
                        {row.modelBOfficialUsd != null && sideB.officialChannel?.id !== sideB.cheapestChannel?.id && (
                          <span className="block font-sans text-xs font-normal text-zinc-500">
                            {isZh ? '官方' : 'Official'}: {formatUsdCell(row.modelBOfficialUsd, locale)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {row.cheapestDiffUsd != null && row.cheapestWinner && row.cheapestWinner !== 'tie' ? (
                          <div>
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatUsdCell(row.cheapestDiffUsd, locale)}/mo
                            </span>
                            {row.cheapestDiffPct != null && row.cheapestDiffPct > 0 && (
                              <span className="block text-xs text-zinc-500">
                                {row.cheapestWinner === 'a' ? sideA.displayName : sideB.displayName} -{row.cheapestDiffPct}%
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        {/* Benchmarks & Context Window */}
        <section className="mb-8" aria-labelledby="benchmarks-heading">
          <h2 id="benchmarks-heading" className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-600" />
            {isZh ? '基准分数与上下文窗口对比' : 'Benchmarks & context window'}
          </h2>
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{isZh ? '指标' : 'Metric'}</TableHead>
                    <TableHead className="text-center">{sideA.displayName}</TableHead>
                    <TableHead className="text-center">{sideB.displayName}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">Agent Arena</TableCell>
                    <TableCell className="text-center font-semibold">
                      {sideA.arenaScore != null ? `${sideA.arenaScore}%` : '—'}
                      {comparison.arenaDiff.winner === 'a' && (
                        <Badge className="ml-2 bg-emerald-600 text-[10px]">{isZh ? '领先' : 'Higher'}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-semibold">
                      {sideB.arenaScore != null ? `${sideB.arenaScore}%` : '—'}
                      {comparison.arenaDiff.winner === 'b' && (
                        <Badge className="ml-2 bg-emerald-600 text-[10px]">{isZh ? '领先' : 'Higher'}</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="h-4 w-4 text-zinc-400" />
                        {isZh ? '上下文窗口' : 'Context window'}
                      </span>
                    </TableCell>
                    <TableCell className="text-center font-semibold">
                      {formatContext(sideA.contextWindow, locale)}
                      {comparison.contextDiff.winner === 'a' && (
                        <Badge className="ml-2 bg-orange-500 text-[10px]">{isZh ? '更大' : 'Larger'}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-center font-semibold">
                      {formatContext(sideB.contextWindow, locale)}
                      {comparison.contextDiff.winner === 'b' && (
                        <Badge className="ml-2 bg-orange-500 text-[10px]">{isZh ? '更大' : 'Larger'}</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                  {sharedBenchmarks.map(({ benchmark, scoreA, scoreB, winner }) => (
                    <TableRow key={benchmarkKey(benchmark)}>
                      <TableCell className="font-medium">
                        {benchmark.official_url ? (
                          <a
                            href={benchmark.official_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-blue-600 hover:underline"
                          >
                            {benchmark.benchmark_name}
                          </a>
                        ) : (
                          benchmark.benchmark_name
                        )}
                        <span className="block text-xs font-normal text-zinc-500">
                          {benchmark.version_label} · {benchmark.task_name} · {benchmark.metric_name}
                        </span>
                      </TableCell>
                      <TableCell className="text-center font-semibold">
                        {benchmarkValue(scoreA, locale)}
                        {winner === 'a' && (
                          <Badge className="ml-2 bg-emerald-600 text-[10px]">{isZh ? '领先' : 'Best'}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-semibold">
                        {benchmarkValue(scoreB, locale)}
                        {winner === 'b' && (
                          <Badge className="ml-2 bg-emerald-600 text-[10px]">{isZh ? '领先' : 'Best'}</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        {/* China Accessibility Comparison */}
        <section className="mb-8" aria-labelledby="china-access-heading">
          <h2 id="china-access-heading" className="text-2xl font-bold mb-4 flex items-center gap-2">
            <MapPin className="h-5 w-5 text-blue-600" />
            {isZh ? '中国大陆直连与支付可用性对比' : 'Mainland China direct access & billing availability'}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {[sideA, sideB].map((side) => (
              <Card key={side.product.slug}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between gap-2 text-lg">
                    <span>{side.displayName}</span>
                    <Badge variant={side.chinaAccess.hasDirectAccess ? 'default' : 'outline'} className={side.chinaAccess.hasDirectAccess ? 'bg-emerald-600' : undefined}>
                      {side.chinaAccess.hasDirectAccess ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isZh ? '支持国内/直连' : 'CN / Direct'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3.5 w-3.5" />
                          {isZh ? '国际渠道' : 'Global only'}
                        </span>
                      )}
                    </Badge>
                  </CardTitle>
                  <CardDescription>{side.chinaAccess.label}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                    {side.chinaAccess.detail}
                  </p>
                  <ChinaChannelPills
                    channels={side.chinaAccess.directChannels}
                    locale={locale}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* FAQ — exact visible mirror of FAQPage JSON-LD */}
        <section className="mb-8" aria-labelledby="pair-faq-heading">
          <h2 id="pair-faq-heading" className="text-2xl font-bold mb-4 flex items-center gap-2">
            <HelpCircle className="h-6 w-6 text-blue-600" />
            {isZh ? '常见问题' : 'Frequently asked questions'}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {faqs.map((faq) => (
              <Card key={faq.question}>
                <CardContent className="pt-5">
                  <h3 className="font-semibold mb-2">{faq.question}</h3>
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

        {/* Related Model Comparisons */}
        {relatedMerged.length > 0 && (
          <section className="border-t pt-8" aria-labelledby="related-pairs-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 id="related-pairs-heading" className="text-xl font-bold">
                {isZh ? '相关热门模型对比' : 'Related model comparisons'}
              </h2>
              <div className="flex flex-wrap gap-4 text-sm">
                <Link href={`/${locale}/models/${modelA.slug}`} className="text-blue-600 hover:underline">
                  {sideA.displayName} {isZh ? '详情' : 'pricing'} →
                </Link>
                <Link href={`/${locale}/models/${modelB.slug}`} className="text-blue-600 hover:underline">
                  {sideB.displayName} {isZh ? '详情' : 'pricing'} →
                </Link>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {relatedMerged.map((item) => (
                <Link key={item.pairSlug} href={`/${locale}/compare/models/${item.pairSlug}`}>
                  <Card className="h-full transition-colors hover:border-blue-400">
                    <CardContent className="p-4">
                      <div className="text-sm font-semibold">
                        {formatModelName(item.modelA.name)} vs {formatModelName(item.modelB.name)}
                      </div>
                      <div className="mt-1 text-xs text-blue-600">
                        {isZh ? '查看价格与月费对比 →' : 'Compare pricing & cost →'}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
